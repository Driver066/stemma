import { StateEffect } from '@codemirror/state'
import type { Extension, Range } from '@codemirror/state'
import { Decoration, EditorView, ViewPlugin, WidgetType } from '@codemirror/view'
import type { DecorationSet, ViewUpdate } from '@codemirror/view'
import { exerciseDone, findExercises } from '../../../shared/exercises'
import type { Exercise, ExerciseGroup } from '../../../shared/exercises'
import { findWikiLinks, isNote, resolveWikiTarget } from '../../../shared/links'
import { splitExtension } from '../../../shared/paths'
import {
  allProgress, currentFacts, factChanges, keepProgress, lastDone, linkedExercises,
  noteProgress, progressChanges, progressScope
} from '../exercises/store'
import { getLocale, onLocaleChange, t } from '../i18n'
import { workspaceFiles } from '../links/fileIndex'
import { notePath } from './notePath'
import { selectionTouches } from './reading'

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
const refreshHistory = StateEffect.define<null>()

export type ExerciseState = 'done' | 'before' | 'open'

/**
 * The name a note's progress is kept by: the open folder and the note's
 * path in it without the extension, so that notes of the same name in two
 * places stay apart, and the sandbox, made afresh each time, keeps its names.
 */
export function progressName(path: string): string {
  const scope = progressScope()
  // Sandbox topics used to live at the root. Keep their old keys when a
  // topic is grouped or moves between groups, including on the learning path.
  if (scope === 'sandbox') path = path.replace(/^[A-Z] [^/]+\/(?=\d{2} [^/]+\/)/, '')
  const slash = path.lastIndexOf('/') + 1
  return `${scope}|${path.slice(0, slash)}${splitExtension(path.slice(slash)).stem}`
}

/** Each exercise of a note with whether it is done now, was done before, or not yet. */
export function exerciseStates(text: string, path: string, readOnly = false): { exercise: Exercise; state: ExerciseState }[] {
  const exercises = findExercises(text)
  if (exercises.length === 0) return []
  const name = progressName(path)
  let now: boolean[]
  if (readOnly) {
    // A preview or a history update from another window only displays the
    // last local result. Never write it back over the other window's work.
    const last = lastDone(name)
    now = exercises.map((exercise, index) => last[index] === exercise.title)
  } else {
    const facts = currentFacts()
    now = exercises.map((exercise) => exerciseDone(exercise, text, path, facts) === true)
    keepProgress(
      name,
      exercises.map((exercise) => exercise.title),
      now
    )
  }
  const before = new Set(noteProgress(name)?.done ?? [])
  return exercises.map((exercise, index) => ({
    exercise,
    state: now[index] ? 'done' : before.has(exercise.title) ? 'before' : 'open'
  }))
}

class BadgeWidget extends WidgetType {
  private readonly locale = getLocale()

  constructor(
    private readonly state: ExerciseState,
    private readonly broken: boolean,
    private readonly optional: boolean
  ) {
    super()
  }

  eq(other: BadgeWidget): boolean {
    return other.locale === this.locale && other.state === this.state && other.broken === this.broken && other.optional === this.optional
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
    if (this.optional) badge.textContent = `${t('exercise.optional')} · ${badge.textContent}`
    badge.title = t(this.broken ? 'exercise.brokenHint' : this.state === 'before' ? 'exercise.doneBeforeHint' : 'exercise.hint')
    return badge
  }

  ignoreEvent(): boolean {
    return false
  }
}

class ProgressWidget extends WidgetType {
  private readonly locale = getLocale()

  constructor(
    private readonly kind: ExerciseGroup,
    private readonly done: number,
    private readonly total: number
  ) {
    super()
  }

  eq(other: ProgressWidget): boolean {
    return other.locale === this.locale && other.kind === this.kind && other.done === this.done && other.total === this.total
  }

  toDOM(): HTMLElement {
    const badge = document.createElement('span')
    badge.className = 'cm-exercise-progress'
    badge.dataset.state = this.done === this.total ? 'done' : this.done > 0 ? 'started' : 'open'
    const count = exerciseCount(this.kind, this.done, this.total)
    badge.textContent = this.done === this.total ? `✓ ${count}` : count
    badge.title = this.kind === 'all'
      ? t('exercise.progressHint', { done: String(this.done), total: String(this.total) })
      : count
    return badge
  }
}

export function exerciseCount(kind: ExerciseGroup, done: number, total: number): string {
  const label = kind === 'all' ? '' : t(kind === 'basic' ? 'exercise.basic' : 'exercise.optional') + ' '
  return `${label}${done}/${total}`
}

type ExerciseMode = 'live' | 'source' | 'preview'

function build(view: EditorView, mode: ExerciseMode, historyOnly = false): DecorationSet {
  const hide = mode !== 'source'
  const { state } = view
  const text = state.doc.toString()
  if (!text.includes('%%')) return Decoration.none
  const path = state.facet(notePath)()
  const decorations: Range<Decoration>[] = []
  const states = exerciseStates(text, path, mode === 'preview' || historyOnly)
  // Keep tracking progress without adding badges to the raw source.
  if (mode === 'source' && state.readOnly) return Decoration.none
  for (const { exercise, state: done } of states) {
    const firstLine = state.doc.lineAt(exercise.lineFrom).number
    const lastLine = state.doc.lineAt(Math.max(exercise.lineFrom, exercise.answerFrom - 1)).number
    if (done === 'done') {
      for (let number = firstLine; number <= Math.min(lastLine, state.doc.lines); number++) {
        const line = state.doc.line(number)
        if (number > firstLine && !/^[ \t]*>/.test(line.text)) break
        decorations.push(Decoration.line({ class: 'cm-exercise-done' }).range(line.from))
      }
    }
    const touched = selectionTouches(state, exercise.lineFrom, exercise.lineTo)
    if (hide && !touched) {
      for (const comment of exercise.comments) {
        // The space before a hidden comment goes with it.
        const from = text[comment.from - 1] === ' ' ? comment.from - 1 : comment.from
        decorations.push(Decoration.replace({}).range(from, comment.to))
      }
    }
    decorations.push(
      Decoration.widget({ widget: new BadgeWidget(done, exercise.broken.length > 0, exercise.optional), side: 2 }).range(exercise.lineTo)
    )
  }
  if (text.includes(PROGRESS_MARKER)) {
    const history = allProgress()
    for (let number = 1; number <= state.doc.lines; number++) {
      const line = state.doc.line(number)
      if (hide && line.text.trim() === PROGRESS_MARKER && !selectionTouches(state, line.from, line.to)) {
        decorations.push(Decoration.replace({}).range(line.from, line.to))
        continue
      }
      const link = findWikiLinks(line.text)[0]
      const target = link ? resolveWikiTarget(link.target, path, workspaceFiles()) : null
      if (target === null || !isNote(target)) continue
      const group = linkedExercises(target)
      if (!group) continue
      const done = history[progressName(target)]?.done.filter((title) => group.titles.includes(title)) ?? []
      decorations.push(
        Decoration.widget({ widget: new ProgressWidget(group.kind, done.length, group.titles.length), side: 2 }).range(line.to)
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
 * Live editors and hover previews hide checks while the cursor is elsewhere.
 * Only tabs run checks. A hover preview follows the progress they report.
 */
export function exercises(mode: ExerciseMode): Extension {
  return [
    theme,
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet
        private destroyed = false
        private readonly stops: (() => void)[]

        constructor(readonly view: EditorView) {
          this.decorations = build(view, mode)
          // Later, as progress can change while an editor draws itself.
          let pending = false
          const again = (): void => {
            if (pending) return
            pending = true
            setTimeout(() => {
              pending = false
              if (!this.destroyed) view.dispatch({ effects: recheck.of(null) })
            })
          }
          const showsProgress = (): boolean => view.state.doc.toString().includes(PROGRESS_MARKER)
          this.stops = [
            onLocaleChange(again),
            factChanges.subscribe(() => {
              // A preview only needs file reads for its linked exercise counts.
              if (mode !== 'preview' || showsProgress()) again()
            }),
            progressChanges.subscribe((kind) => {
              // Storage events arrive outside editor updates. Local checks can
              // publish while this view is drawing, so defer their effects.
              if (kind === 'external') view.dispatch({ effects: refreshHistory.of(null) })
              else if (mode === 'preview' || kind === 'reset' || showsProgress()) again()
            })
          ]
        }

        update(update: ViewUpdate): void {
          if (
            update.docChanged ||
            update.selectionSet ||
            update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(recheck)))
          ) {
            this.decorations = build(update.view, mode)
          } else if (update.transactions.some((transaction) => transaction.effects.some((effect) => effect.is(refreshHistory)))) {
            this.decorations = build(update.view, mode, true)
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
