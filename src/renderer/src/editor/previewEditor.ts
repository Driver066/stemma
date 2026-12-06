import { EditorSelection, EditorState, StateEffect, StateField } from '@codemirror/state'
import type { Extension, Range, Text } from '@codemirror/state'
import { Decoration, EditorView } from '@codemirror/view'
import type { DecorationSet } from '@codemirror/view'
import type { PreviewRange } from '../../../shared/notePreview'

/**
 * The editor inside a link preview shows only part of a note: the section
 * or block the link names, or a footnote's text. The rest of the note is
 * hidden and cannot be changed, but stays in the editor, so that the note
 * is saved whole and links and footnotes in the part resolve as they do
 * in the note.
 */

/** Moves the shown part; for tests and for a part that was found anew. */
export const setShownRange = StateEffect.define<PreviewRange>()

const hidden = Decoration.replace({ block: true })
const hiddenInline = Decoration.replace({})

function decorationsFor(doc: Text, { from, to }: PreviewRange): DecorationSet {
  const ranges: Range<Decoration>[] = []
  const first = doc.lineAt(from)
  if (first.number > 1) ranges.push(hidden.range(0, first.from - 1))
  if (from > first.from) ranges.push(hiddenInline.range(first.from, from))
  const last = doc.lineAt(to)
  if (to < last.to) ranges.push(hiddenInline.range(to, last.to))
  if (last.number < doc.lines) ranges.push(hidden.range(last.to + 1, doc.length))
  return Decoration.set(ranges, true)
}

interface Shown {
  range: PreviewRange
  decorations: DecorationSet
}

function clamp(range: PreviewRange, doc: Text): PreviewRange {
  const to = Math.min(Math.max(range.to, 0), doc.length)
  return { from: Math.min(Math.max(range.from, 0), to), to }
}

/** The part of the note shown, kept in place as the text changes around and inside it. */
export const shownRange = StateField.define<Shown>({
  create: (state) => {
    const range = { from: 0, to: state.doc.length }
    return { range, decorations: decorationsFor(state.doc, range) }
  },
  update(shown, transaction) {
    let range = shown.range
    for (const effect of transaction.effects) {
      if (effect.is(setShownRange)) range = clamp(effect.value, transaction.newDoc)
    }
    if (transaction.docChanged && range === shown.range) {
      // What is typed at either end belongs to the part.
      range = {
        from: transaction.changes.mapPos(range.from, -1),
        to: transaction.changes.mapPos(range.to, 1)
      }
    }
    if (range === shown.range) return shown
    return { range, decorations: decorationsFor(transaction.newDoc, range) }
  },
  provide: (field) => EditorView.decorations.from(field, (shown) => shown.decorations)
})

/** The range a transaction leaves shown. */
function rangeAfter(transaction: { startState: EditorState; changes: { mapPos(pos: number, assoc?: number): number } }): PreviewRange {
  const { from, to } = transaction.startState.field(shownRange).range
  return { from: transaction.changes.mapPos(from, -1), to: transaction.changes.mapPos(to, 1) }
}

/** Shows `range` of the note, and keeps edits and the cursor inside it. */
export function showOnly(range: PreviewRange): Extension {
  return [
    shownRange.init((state) => {
      const shown = clamp(range, state.doc)
      return { range: shown, decorations: decorationsFor(state.doc, shown) }
    }),
    // Changes outside the shown part are dropped.
    EditorState.changeFilter.of((transaction) => {
      const { from, to } = transaction.startState.field(shownRange).range
      const end = transaction.startState.doc.length
      const blocked: number[] = []
      if (from > 0) blocked.push(0, from)
      if (to < end) blocked.push(to, end)
      return blocked.length === 0 ? true : blocked
    }),
    // The cursor stays in the shown part, even after Select All.
    EditorState.transactionFilter.of((transaction) => {
      if (!transaction.selection) return transaction
      const { from, to } = rangeAfter(transaction)
      const selection = transaction.selection
      const inside = (pos: number): number => Math.min(Math.max(pos, from), to)
      if (selection.ranges.every((item) => item.from >= from && item.to <= to)) return transaction
      const clamped = EditorSelection.create(
        selection.ranges.map((item) => EditorSelection.range(inside(item.anchor), inside(item.head))),
        selection.mainIndex
      )
      return [transaction, { selection: clamped, sequential: true }]
    })
  ]
}
