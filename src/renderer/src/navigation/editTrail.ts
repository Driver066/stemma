import { Transaction } from '@codemirror/state'
import type { StateEffect } from '@codemirror/state'
import type { ViewUpdate } from '@codemirror/view'
import { isSameOrInside, pathAfterMove } from '../../../shared/paths'
import { mirrored } from '../editor/docSync'
import { focusRange } from '../editor/focus'
import type { FileKind } from '../editor/languages'
import { HISTORY_LIMIT } from './history'

/** A position, never the text, a live editor or a copy of the document. */
export interface EditPlace {
  path: string
  head: number
  scroll?: { snapshot: StateEffect<unknown>; length: number }
  cellId?: string
  notebookTop?: number
}

/**
 * Some controls change text without disturbing the caret, e.g. a picture's
 * resize handle or a task checkbox. Remember the edit, not the distant caret.
 */
function editHead(tr: Transaction): number {
  const head = tr.newSelection.main.head
  if (tr.selection || tr.isUserEvent('undo') || tr.isUserEvent('redo')) return head
  let first: number | undefined
  tr.changes.iterChanges((_from, _to, from, to, inserted) => {
    if (first !== undefined) return
    first = from
    // An inserted table or plot can start with blank separator lines.
    for (const line of inserted.iterLines()) {
      if (line || first === to) break
      first++
    }
  })
  return first ?? head
}

/** One trail per window, independent of the Back and Forward lists of its tabs. */
export class EditTrail {
  private places: EditPlace[] = []
  private visited: EditPlace | null = null

  /** Remap older positions even on disk reloads, but never count the same change in two views. */
  track(path: string, kind: FileKind, tr: Transaction, cellId?: string): EditPlace | null {
    if (!tr.docChanged || tr.annotation(mirrored)) return null
    const sameEditor = (entry: EditPlace): boolean => entry.path === path && entry.cellId === cellId
    for (const entry of this.places) {
      if (!sameEditor(entry)) continue
      // Aligning a table replaces the whole block, but preserves the cursor's cell.
      entry.head = tr.isUserEvent('format.table') && entry.head === tr.startState.selection.main.head
        ? tr.newSelection.main.head
        : tr.changes.mapPos(Math.min(entry.head, tr.startState.doc.length))
      // A file can also change while it is closed. A stale snapshot may point outside the new document.
      if (entry.scroll) {
        const mapped = entry.scroll.length === tr.startState.doc.length ? entry.scroll.snapshot.map(tr.changes) : undefined
        entry.scroll = mapped ? { snapshot: mapped, length: tr.newDoc.length } : undefined
      }
    }
    if (tr.annotation(Transaction.addToHistory) === false || tr.annotation(Transaction.remote)) return null
    if (!['input', 'delete', 'move', 'undo', 'redo'].some((event) => tr.isUserEvent(event))) return null

    const head = editHead(tr)
    const previous = this.places.at(-1)
    if (previous && sameEditor(previous)) {
      // A wrapped paragraph is one stop. In source code a different line is often a separate edit.
      const line = tr.newDoc.lineAt(head)
      const sameLine = previous.head >= line.from && previous.head <= line.to
      const block = !sameLine && (kind === 'markdown' || kind === 'text' || kind === 'latex')
        ? focusRange(tr.state, kind === 'markdown' ? 'markdown' : 'text', 'block', undefined, head)
        : line
      if (previous.head >= block.from && previous.head <= block.to) this.places.pop()
    }
    const entry = { path, head, cellId }
    this.places.push(entry)
    if (this.places.length > HISTORY_LIMIT) this.places.shift()
    this.visited = null
    return entry
  }

  /** Repeated requests walk backwards. After looking elsewhere, start again at the latest edit. */
  previous(path: string | null, head?: number): EditPlace | null {
    const last = this.visited
    const continuing = last && path === last.path && (head === undefined || head === last.head)
    const index = continuing ? this.places.indexOf(last) : this.places.length
    if (index < 1) return null
    this.visited = this.places[index - 1]
    return this.visited
  }

  movePath(from: string, to: string): void {
    for (const entry of this.places) entry.path = pathAfterMove(entry.path, from, to) ?? entry.path
  }

  forget(path: string, retainedCells?: ReadonlySet<string>): void {
    this.places = this.places.filter((entry) =>
      !isSameOrInside(entry.path, path) || (entry.cellId && retainedCells?.has(entry.cellId))
    )
    if (this.visited && !this.places.includes(this.visited)) this.visited = null
  }

  clear(): void {
    this.places = []
    this.visited = null
  }
}

export const editTrail = new EditTrail()

/** Capture scrolling once CodeMirror has brought the newly typed text into view. */
export function trackEdits(update: ViewUpdate, path: string, kind: FileKind, cellId?: string, cells?: HTMLElement | null): void {
  const { view } = update
  for (const tr of update.transactions) {
    const entry = editTrail.track(path, kind, tr, cellId)
    if (!entry) continue
    view.requestMeasure({
      key: editTrail,
      read(editor) {
        if (!editor.dom.isConnected || !editor.inView) return
        if (cells) entry.notebookTop = cells.scrollTop
        else entry.scroll = { snapshot: editor.scrollSnapshot(), length: editor.state.doc.length }
      }
    })
  }
}
