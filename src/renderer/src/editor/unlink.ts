import type { EditorState, TransactionSpec } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { findWikiLinks } from '../../../shared/links'
import { independentLabel } from './inlineStyles'

/** Keep the visible label and its inline markup. A wiki alias is literal
 * text, including any pipe that must stay inside its table cell. */
export function unlink(state: EditorState, node: SyntaxNode): TransactionSpec | null {
  if (state.readOnly) return null
  const { from, to } = node
  let insert: string
  if (node.name === 'WikiLink') {
    const [wiki] = findWikiLinks(state.sliceDoc(from, to))
    if (!wiki) return null
    const text = wiki.alias || [wiki.target, wiki.heading].filter(Boolean).join(' › ')
    insert = text.replace(/[\\|*~$%=<>`]|(?<!\w)_|_(?!\w)/g, '\\$&')
  } else {
    const label = independentLabel(node)
    if (!label) return null
    insert = state.sliceDoc(label.from, label.to)
  }
  if (!insert) return null
  return { changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.format' }
}
