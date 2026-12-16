import { StateEffect } from '@codemirror/state'
import type { EditorState, Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { exerciseDone, findExercises } from '../../../shared/exercises'
import type { Exercise } from '../../../shared/exercises'
import { findWikiLinks, resolveWikiTarget } from '../../../shared/links'
import { splitExtension } from '../../../shared/paths'
import { currentFacts, factChanges, keepProgress, noteProgress, progressChanges, progressScope } from '../exercises/store'
import { t } from '../i18n'
import { workspaceFiles } from '../links/fileIndex'
import { notePath } from './notePath'
import { readingField, selectionTouches } from './reading'

/**
 * Exercises that check themselves (see `shared/exercises.ts`): each one's
 * title says whether it is done, its box turns green once it is, and the
 * checks written on its title line are hidden while the note shows its
 * formatting. A note that has `%%exercise-progress%%` in it shows, after
 * each link to a note of exercises, how far that note is done.
 */

/** The marker of a note that shows the progress of the notes it links to. */
export const PROGRESS_MARKER = '%%exercise-progress%%'

const recheck = StateEffect.define<null>()

export type ExerciseState = 'done' | 'before' | 'open'

/**
 * The name a note's progress is kept by: the open folder and the note's
 * path in it without the extension, so that notes of the same name in two
 * places stay apart, and the sandbox, made afresh each time, keeps its names.
 */
export function progressName(path: string): string {
  const slash = path.lastIndexOf('/') + 1
  return `${progressScope()}|${path.slice(0, slash)}${splitExtension(path.slice(slash)).stem}`
}

/** Each exercise of a note with whether it is done now, was done before, or not yet. */
export function exerciseStates(text: string, path: string): { exercise: Exercise; state: ExerciseState }[] {
  const exercises = findExercises(text)
  if (exercises.length === 0) return []
  const facts = currentFacts()
  const name = progressName(path)
  const now = exercises.map((exercise) => exerciseDone(exercise, text, path, facts) === true)
  keepProgress(
    name,
    exercises.map((exercise) => exercise.title),
    exercises.filter((_, index) => now[index]).map((exercise) => exercise.title)
  )
  const before = new Set(noteProgress(name)?.done ?? [])
  return exercises.map((exercise, index) => ({
    exercise,
    state: now[index] ? 'done' : before.has(exercise.title) ? 'before' : 'open'
  }))
}

class BadgeWidget extends WidgetType {
  constructor(
    private readonly state: ExerciseState,
    private readonly broken: boolean
  ) {
    super()
  }

  eq(other: BadgeWidget): boolean {
    return other.state === this.state && other.broken === this.broken
  }

  toDOM(): HTMLElement {
    const badge = document.createElement('span')
    badge.className = 'cm-exercise-badge'
    badge.dataset.state = this.broken ? 'broken' : this.state
    badge.textContent = this.broken
      ? t('exercise.broken')
      : this.state === 'done'
        ? `✓ ${t('exercise.done')}`
        : this.state === 'before'
          ? `✓ ${t('exercise.doneBefore')}`
          : `○ ${t('exercise.open')}`
    badge.title = t(this.broken ? 'exercise.brokenHint' : this.state === 'before' ? 'exercise.doneBeforeHint' : 'exercise.hint')
    return badge
  }

  ignoreEvent(): boolean {
    return false
  }
}

class ProgressWidget extends WidgetType {
  constructor(
    private readonly done: number,
    private readonly total: number
  ) {
    super()
  }

  eq(other: ProgressWidget): boolean {
    return other.done === this.done && other.total === this.total
  }

  toDOM(): HTMLElement {
    const badge = document.createElement('span')
    badge.className = 'cm-exercise-progress'
    badge.dataset.state = this.done === this.total ? 'done' : this.done > 0 ? 'started' : 'open'
    badge.textContent = this.done === this.total ? `✓ ${this.done}/${this.total}` : `${this.done}/${this.total}`
    badge.title = t('exercise.progressHint', { done: String(this.done), total: String(this.total) })
    return badge
  }
}

/** Hovering should hide the checks without running them or recording progress. */
export const exercisePreview = EditorView.decorations.compute(['doc', 'selection', readingField], (state) => build(state, 'preview'))

function build(state: EditorState, mode: 'preview' | 'live' | 'source'): DecorationSet {
  const text = state.doc.toString()
  if (!text.includes('%%')) return Decoration.none
  const path = state.facet(notePath)()
  const decorations: Range<Decoration>[] = []
  const items = mode === 'preview'
    ? findExercises(text).map((exercise) => ({ exercise, state: null }))
    : exerciseStates(text, path)
  for (const { exercise, state: done } of items) {
    if (mode !== 'source' && !selectionTouches(state, exercise.lineFrom, exercise.lineTo)) {
      for (const comment of exercise.comments) {
        // The space before a hidden comment goes with it.
        const from = text[comment.from - 1] === ' ' ? comment.from - 1 : comment.from
        decorations.push(Decoration.replace({}).range(from, comment.to))
      }
    }
    if (done === null) continue
    const firstLine = state.doc.lineAt(exercise.lineFrom).number
    const lastLine = state.doc.lineAt(Math.max(exercise.lineFrom, exercise.answerFrom - 1)).number
    if (done === 'done') {
      for (let number = firstLine; number <= Math.min(lastLine, state.doc.lines); number++) {
        const line = state.doc.line(number)
        if (number > firstLine && !/^[ \t]*>/.test(line.text)) break
        decorations.push(Decoration.line({ class: 'cm-exercise-done' }).range(line.from))
      }
    }
    decorations.push(
      Decoration.widget({ widget: new BadgeWidget(done, exercise.broken.length > 0), side: 2 }).range(exercise.lineTo)
    )
  }
  if (text.includes(PROGRESS_MARKER)) {
    for (let number = 1; number <= state.doc.lines; number++) {
      const line = state.doc.line(number)
      if (mode !== 'source' && line.text.trim() === PROGRESS_MARKER && !selectionTouches(state, line.from, line.to)) {
        decorations.push(Decoration.replace({}).range(line.from, line.to))
        continue
      }
      if (mode === 'preview') continue
      const link = findWikiLinks(line.text)[0]
      const target = link ? resolveWikiTarget(link.target, path, workspaceFiles()) : null
      if (target === null) continue
      const progress = noteProgress(progressName(target))
      if (!progress || progress.total === 0) continue
      decorations.push(
        Decoration.widget({ widget: new ProgressWidget(progress.done.length, progress.total), side: 2 }).range(line.to)
      )
    }
  }
  return Decoration.set(decorations, true)
}

const theme = EditorView.baseTheme({
  '.cm-line.cm-callout.cm-exercise-done': { '--callout-color': 'var(--icon-green)' },
  '.cm-exercise-badge, .cm-exercise-progress': {
    display: 'inline-block',
    marginLeft: '0.6em',
    padding: '0 0.5em',
    borderRadius: '999px',
    fontSize: '0.78em',
    fontWeight: '500',
    lineHeight: '1.6',
    verticalAlign: '0.08em',
    color: 'var(--text-muted)',
    backgroundColor: 'color-mix(in srgb, var(--text-muted) 12%, transparent)',
    whiteSpace: 'nowrap'
  },
  '.cm-exercise-badge[data-state="done"], .cm-exercise-progress[data-state="done"]': {
    color: 'var(--icon-green)',
    backgroundColor: 'color-mix(in srgb, var(--icon-green) 14%, transparent)'
  },
  '.cm-exercise-badge[data-state="before"], .cm-exercise-progress[data-state="started"]': {
    color: 'var(--icon-teal)',
    backgroundColor: 'color-mix(in srgb, var(--icon-teal) 12%, transparent)'
  },
  '.cm-exercise-badge[data-state="broken"]': {
    color: 'var(--icon-red)',
    backgroundColor: 'color-mix(in srgb, var(--icon-red) 12%, transparent)'
  }
})

/**
 * Shows whether each exercise of a note is done. With `hide`, as in the
 * live preview modes, the checks on an exercise's title line are hidden
 * while the cursor is elsewhere.
 */
export function exercises(hide: boolean): Extension {
  const mode = hide ? 'live' : 'source'
  return [
    theme,
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet
        private destroyed = false
        private readonly stops: (() => void)[]

        constructor(readonly view: EditorView) {
          this.decorations = build(view.state, mode)
          // Later, as progress can change while an editor draws itself.
          const again = (): void => {
            setTimeout(() => {
              if (!this.destroyed) view.dispatch({ effects: recheck.of(null) })
            })
          }
          this.stops = [
            factChanges.subscribe(again),
            progressChanges.subscribe((kind) => {
              // A note draws again when the progress is forgotten; otherwise only a
              // note that shows the progress of others does, as its own changes come
              // from drawing itself.
              if (kind === 'reset' || view.state.doc.toString().includes(PROGRESS_MARKER)) again()
            })
          ]
        }

        update(update: ViewUpdate): void {
          if (
            update.docChanged ||
            update.selectionSet ||
            update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(recheck)))
          ) {
            this.decorations = build(update.state, mode)
          }
        }

        destroy(): void {
          this.destroyed = true
          for (const stop of this.stops) stop()
        }
      },
      { decorations: (plugin) => plugin.decorations }
    )
  ]
}
