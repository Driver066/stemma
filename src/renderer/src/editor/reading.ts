import { EditorState, StateEffect, StateField } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { EditorView } from '@codemirror/view'

/**
 * Whether an editor is only being read, as a link preview is until it is
 * clicked. While it is, live preview shows every line finished, even the
 * one the cursor is on, as if the cursor were nowhere.
 */

export const setReading = StateEffect.define<boolean>()

export const readingField = StateField.define<boolean>({
  create: () => false,
  update(reading, transaction) {
    for (const effect of transaction.effects) {
      if (effect.is(setReading)) reading = effect.value
    }
    return reading
  }
})

// Keep selection, keyboard navigation and copying. readOnly covers CodeMirror
// commands, editable covers native input, and the filter covers custom commands
// and widgets. Disk reloads and changes from other views bypass the filter.
export const readingMode: Extension = [
  readingField.init(() => true),
  EditorState.readOnly.of(true),
  EditorView.editable.of(false),
  EditorView.contentAttributes.of({ tabindex: '0' }),
  EditorState.transactionFilter.of((tr) => tr.docChanged ? [] : tr),
  EditorView.theme({
    '.cm-content': { userSelect: 'text' },
    '.cm-chem-block, .cm-smiles, .cm-diagram': { cursor: 'text' },
    '& > .cm-scroller > .cm-cursorLayer, .cm-dropCursor, .cm-image-resize': { display: 'none' }
  })
]

/** True if the editor is only being read; see `readingField`. */
export function isReading(state: EditorState): boolean {
  return state.field(readingField, false) ?? false
}

/**
 * True if a cursor or selection is inside the range or touches either end,
 * so that live preview shows the source there. Never while reading.
 */
export function selectionTouches(state: EditorState, from: number, to: number): boolean {
  if (isReading(state)) return false
  return state.selection.ranges.some((range) => range.from <= to && range.to >= from)
}

/**
 * Has the set of source spans shown instead of their previews changed?
 * Walk the selections and spans (in start order) together. Both ends
 * count, as in selectionTouches, including at a shared boundary.
 */
export function previewSelectionChanged(
  before: EditorState,
  after: EditorState,
  spans: readonly { from: number; to: number }[]
): boolean {
  const was = isReading(before) ? [] : before.selection.ranges
  const now = isReading(after) ? [] : after.selection.ranges
  if (was === now) return false
  let i = 0, j = 0
  for (const { from, to } of spans) {
    while (i < was.length && was[i].to < from) i++
    while (j < now.length && now[j].to < from) j++
    if (i === was.length && j === now.length) break
    if ((i < was.length && was[i].from <= to) !== (j < now.length && now[j].from <= to)) return true
  }
  return false
}
