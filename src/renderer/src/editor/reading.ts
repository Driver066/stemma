import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState } from '@codemirror/state'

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
