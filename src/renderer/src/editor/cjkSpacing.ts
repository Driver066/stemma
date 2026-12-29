import type { EditorState, TransactionSpec } from '@codemirror/state'
import { cjkSpacePositions } from '../../../shared/cjkSpacing'
import { toasts } from '../fileOps'
import { t } from '../i18n'

/**
 * The change that puts spaces between Chinese and Latin text in a note:
 * in the selected text, or in the whole note when nothing is selected or
 * `whole` is true. Each space is its own small insertion, so the cursor
 * stays where it was, and one Undo takes them all back. Unless `quiet`,
 * a toast tells how many were put in.
 */
export function cjkSpacingChange(state: EditorState, whole = false, quiet = whole): TransactionSpec | null {
  const text = state.doc.toString()
  const ranges = whole || state.selection.ranges.every((range) => range.empty) ? [{ from: 0, to: text.length }] : state.selection.ranges.filter((range) => !range.empty)
  const positions = new Set<number>()
  for (const range of ranges) for (const at of cjkSpacePositions(text, range.from, range.to)) positions.add(at)
  if (!quiet) toasts.publish(positions.size === 0 ? t('cjkSpacing.none') : t('cjkSpacing.done', { count: String(positions.size) }))
  if (positions.size === 0) return null
  return {
    changes: [...positions].sort((a, b) => a - b).map((at) => ({ from: at, insert: ' ' })),
    userEvent: quiet ? 'format.save' : 'input.format'
  }
}
