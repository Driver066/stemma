import { setDiagnosticsEffect } from '@codemirror/lint'
import type { Extension } from '@codemirror/state'
import { ViewPlugin } from '@codemirror/view'
import type { EditorView, ViewUpdate } from '@codemirror/view'
import { useSyncExternalStore } from 'react'
import type { Problem } from '../../../shared/problems'
import type { OpenDocument } from '../editor/registry'
import { moves } from '../fileOps'
import { problemsIn } from './read'

/**
 * What the checks found wrong in each open editor, for the problems panel,
 * its tab, the status bar and the PDF export. Every check marks what it
 * finds in its editor as a lint diagnostic; each editor of a tab reports
 * its marks here whenever they change.
 */

const reported = new Map<OpenDocument, Problem[]>()
const listeners = new Set<() => void>()
/** Bumped at each change, so that the hooks see a new value. */
let version = 0
let emitting = false

function emit(): void {
  cache = null
  if (emitting) return
  emitting = true
  // Many editors may report at once, as when the settings change: the listeners hear once.
  queueMicrotask(() => {
    emitting = false
    version++
    for (const listener of listeners) listener()
  })
}

// A renamed file's problems go under its new name.
moves.subscribe(() => emit())

export function subscribeProblems(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

let cache: Map<string, Problem[]> | null = null

/**
 * The problems of every open file, by path. Of two views of a file, the
 * one that saves it speaks for it.
 */
export function openProblems(): ReadonlyMap<string, Problem[]> {
  if (cache) return cache
  const chosen = new Map<string, OpenDocument>()
  for (const document of reported.keys()) {
    if (document.closing) continue
    const other = chosen.get(document.path)
    if (!other || (other.follower && !document.follower)) chosen.set(document.path, document)
  }
  cache = new Map([...chosen].map(([path, document]) => [path, (reported.get(document) ?? []).map((problem) => ({ ...problem, path }))]))
  return cache
}

const NONE: Problem[] = []

/** The problems of the open file at `path`; none for a file that is not open. */
export function problemsAt(path: string | null): Problem[] {
  return path === null ? NONE : (openProblems().get(path) ?? NONE)
}

/** Forgets everything, as when another folder opens. */
export function resetProblems(): void {
  reported.clear()
  emit()
}

/**
 * Reports what was found in a document whose marks are not read from one
 * editor, as a notebook's, whose cells each have their own: these
 * problems stand for it until it reports again or closes (null).
 */
export function reportProblems(document: OpenDocument, problems: Problem[] | null): void {
  const before = reported.get(document)
  if (problems === null) {
    if (reported.delete(document)) emit()
    return
  }
  if (before && same(before, problems)) return
  reported.set(document, problems)
  emit()
}

/** How long after an edit the marks are read again: they move with the text meanwhile. */
const EDIT_DELAY_MS = 300

/** Reports the marks of the editor of `document` here as they change. */
export function problemReporter(document: OpenDocument): Extension {
  return ViewPlugin.fromClass(
    class {
      timer: ReturnType<typeof setTimeout> | undefined
      constructor(readonly view: EditorView) {
        this.report()
      }
      report(): void {
        clearTimeout(this.timer)
        this.timer = undefined
        const before = reported.get(document)
        const now = problemsIn(this.view.state, document.path)
        if (before && same(before, now)) return
        reported.set(document, now)
        emit()
      }
      update(update: ViewUpdate): void {
        // New marks, or checks taken away or added, as when a note is renamed to plain text.
        const changed = update.transactions.some(
          (transaction) => transaction.reconfigured || transaction.effects.some((effect) => effect.is(setDiagnosticsEffect))
        )
        if (changed) {
          // Read once the update is over: a plugin may not read others' state while it runs.
          clearTimeout(this.timer)
          this.timer = setTimeout(() => this.report(), 0)
        } else if (update.docChanged && this.timer === undefined) {
          this.timer = setTimeout(() => this.report(), EDIT_DELAY_MS)
        }
      }
      destroy(): void {
        clearTimeout(this.timer)
        if (reported.delete(document)) emit()
      }
    }
  )
}

function same(a: readonly Problem[], b: readonly Problem[]): boolean {
  return (
    a.length === b.length &&
    a.every((problem, index) => {
      const other = b[index]
      return (
        problem.path === other.path &&
        problem.from === other.from &&
        problem.to === other.to &&
        problem.line === other.line &&
        problem.column === other.column &&
        problem.severity === other.severity &&
        problem.message === other.message &&
        problem.source === other.source &&
        problem.cell === other.cell
      )
    })
  )
}

/** The problems of every open file, live. */
export function useOpenProblems(): ReadonlyMap<string, Problem[]> {
  useSyncExternalStore(subscribeProblems, () => version)
  return openProblems()
}

/** The problems of the open file at `path`, live. */
export function useProblemsAt(path: string | null): Problem[] {
  useSyncExternalStore(subscribeProblems, () => version)
  return problemsAt(path)
}
