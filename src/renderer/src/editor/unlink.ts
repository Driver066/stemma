import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { IterMode } from '@lezer/common'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import type { SyntaxNode } from '@lezer/common'
import { findWikiLinks } from '../../../shared/links'
import { independentLabel } from './inlineStyles'
import { LINE_MARKS } from './formatting'

/** A shortcut or collapsed label is a link only if the note defines it.
 * Unlinking one occurrence leaves that shared definition untouched. */
function referenceLabel(state: EditorState, node: SyntaxNode): { from: number; to: number } | null {
  if (node.name !== 'Link') return null
  const [open, close] = node.getChildren('LinkMark')
  if (!open || !close) return null
  const normalize = (text: string): string => text.trim().replace(/\s+/g, ' ').toLowerCase().toUpperCase()
  const key = normalize(state.sliceDoc(open.to, close.from))
  if (!key) return null
  const tree = ensureSyntaxTree(state, state.doc.length, 100) ?? syntaxTree(state)
  let defined = false
  tree.iterate({
    mode: IterMode.IgnoreMounts,
    enter(ref) {
      if (defined || (!ref.type.is('Block') && !ref.type.isTop)) return false
      if (ref.name !== 'LinkReference') return
      const label = ref.node.getChild('LinkLabel')
      if (label) defined = normalize(state.sliceDoc(label.from + 1, label.to - 1)) === key
      return false
    }
  })
  return defined ? { from: open.to, to: close.from } : null
}

/** A label at the start of a paragraph, quote or list item can turn into a
 * heading, list or rule when its brackets disappear. Escape only the marker. */
function protectBlock(state: EditorState, from: number, text: string): string {
  const prefix = state.sliceDoc(state.doc.lineAt(from).from, from)
  if (LINE_MARKS.exec(prefix)?.[0] !== prefix) return text
  return text.replace(/^([ \t]*)(#{1,6}(?=\s|$)|[-+](?=\s|$)|-(?=--)|>)/, '$1\\$2')
    .replace(/^([ \t]*\d{1,9})([.)])(?=\s|$)/, '$1\\$2')
}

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
    // Entity references, tags and trailing block IDs are literal in wiki
    // labels. Don't turn them into decoded characters or hidden metadata.
    insert = text.replace(/[\\|*~$%=<>`]|(?<!\w)_|_(?!\w)|&(?=(?:#\d+|#[xX][\da-fA-F]+|[a-zA-Z]\w*);)|(?<!\S)[#^](?=\S)/g, '\\$&')
  } else {
    const label = independentLabel(node) ?? referenceLabel(state, node)
    if (!label) return null
    insert = state.sliceDoc(label.from, label.to)
  }
  if (!insert) return null
  insert = protectBlock(state, from, insert)
  return { changes: { from, to, insert }, selection: { anchor: from + insert.length }, userEvent: 'input.format' }
}
