import { Annotation, Transaction } from '@codemirror/state'
import type { ChangeSet, Text } from '@codemirror/state'
import type { EditorView, ViewUpdate } from '@codemirror/view'

/**
 * Keeping two editors of the same note in step, such as a note's tab and a
 * link preview of it that is being edited: each change made in one is made
 * in the other.
 */

/** Marks a change that only follows one made in another editor of the same text. */
export const mirrored = Annotation.define<boolean>()

/** Hears of every change of an editor's text, with the text before and after it. */
export type ChangeListener = (changes: ChangeSet, before: Text, after: Text) => void

/** The listeners of one editor. */
export class Followers {
  private readonly listeners = new Set<ChangeListener>()

  add(listener: ChangeListener): () => void {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** Tells every listener of the change in `update`, if the text changed. */
  notify(update: ViewUpdate): void {
    if (!update.docChanged) return
    for (const listener of [...this.listeners]) listener(update.changes, update.startState.doc, update.state.doc)
  }
}

/**
 * Replaces the editor's text with `text`, changing only the part that
 * differs so that the cursor and the scroll position stay where they are.
 * Undo does not take it back.
 */
export function replaceText(view: EditorView, text: string, follows = false): void {
  const next = text.replace(/\r\n?/g, '\n')
  const current = view.state.doc.toString()
  if (current === next) return
  const shorter = Math.min(current.length, next.length)
  let start = 0
  while (start < shorter && current.charCodeAt(start) === next.charCodeAt(start)) start++
  let currentEnd = current.length
  let nextEnd = next.length
  while (
    currentEnd > start &&
    nextEnd > start &&
    current.charCodeAt(currentEnd - 1) === next.charCodeAt(nextEnd - 1)
  ) {
    currentEnd--
    nextEnd--
  }
  view.dispatch({
    changes: { from: start, to: currentEnd, insert: next.slice(start, nextEnd) },
    annotations: [Transaction.addToHistory.of(false), ...(follows ? [mirrored.of(true)] : [])],
    // External updates also reach a tab in reading mode.
    filter: !follows && !view.state.readOnly
  })
}

/**
 * Makes in `view` a change that another editor of the same text made. If
 * the two texts have come apart, `view` takes the other's text whole.
 */
export function applyChange(view: EditorView, changes: ChangeSet, before: Text, after: Text): void {
  const { doc } = view.state
  if (doc.eq(after)) return
  if (doc.eq(before)) {
    view.dispatch({ changes, annotations: mirrored.of(true), filter: false })
  } else {
    replaceText(view, after.toString(), true)
  }
}
