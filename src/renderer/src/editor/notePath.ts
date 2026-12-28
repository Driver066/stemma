import { Annotation, Facet, StateEffect } from '@codemirror/state'
import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'

/**
 * Where the note being edited is, for the extensions that resolve links
 * relative to it. A function, because the note can be renamed or moved
 * while it is open.
 */
export const notePath = Facet.define<() => string, () => string>({
  combine: (values) => values[0] ?? (() => '')
})

/**
 * For an editor that shows only part of a note, the editor of a table cell:
 * the note's editor, and where the cell's text starts in it. Null in the
 * note's own editor. For what looks through the whole note, as footnotes
 * and links to the note's own headings do.
 */
export interface NoteCell {
  main: EditorView
  start: () => number
}
/**
 * The note around a table cell's editor changed other than by the cell's
 * own edit, as on a reload: what the editor keeps of the whole note, as its
 * equation numbers and footnotes, is worked out again.
 */
export const noteChanged = StateEffect.define<null>()

/** A change of a table cell's editor that brings it up to date with the note, which already has it. */
export const fromNote = Annotation.define<boolean>()

export const noteCell = Facet.define<NoteCell, NoteCell | null>({
  combine: (values) => values[0] ?? null
})

/** A notebook Markdown cell can carry pictures of its own, including in tables. */
type AttachmentResolver = (name: string) => string | null
export const resolveAttachment = Facet.define<AttachmentResolver, AttachmentResolver | undefined>({
  combine: (values) => values[0]
})

/**
 * The text of the whole note around the cell editor's `state`, with the
 * cell's text as it is in `state`. `length` is how long the cell's text is
 * in the note's editor now, which has yet to get the cell's latest edit.
 */
export function wholeNote(state: EditorState, length = state.doc.length): string {
  const cell = state.facet(noteCell)
  if (!cell) return state.doc.toString()
  const doc = cell.main.state.doc
  const start = cell.start()
  return doc.sliceString(0, start) + state.doc.toString() + doc.sliceString(start + length)
}
