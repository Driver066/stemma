import { syntaxTree } from '@codemirror/language'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, Extension, SelectionRange } from '@codemirror/state'
import { EditorView } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'

/**
 * Pasting a web address over selected text in a note makes the text a link
 * to it, `[text](address)`, as Obsidian and most editors do. Over nothing,
 * over an address, or in code and math, the address is pasted as it is.
 */

/** A web address alone, as pasted: `https://…`, `http://…` or `mailto:…`. */
export function pastedAddress(text: string): string | null {
  const address = text.trim()
  if (/\s/.test(address)) return null
  if (/^https?:\/\/[^\s/?#]+\S*$/i.test(address) || /^mailto:[^\s@]+@[^\s@]+$/i.test(address)) return address
  return null
}

/** Parts of a note where a link would not be one, or would be written into another. */
const NOT_HERE = new Set([
  'FencedCode',
  'CodeBlock',
  'InlineCode',
  'InlineMath',
  'BlockMath',
  'Link',
  'Image',
  'URL',
  'Autolink',
  'WikiLink',
  'Embed',
  'HTMLBlock',
  'FrontMatter'
])

function linkable(state: EditorState, range: SelectionRange): boolean {
  const text = state.sliceDoc(range.from, range.to)
  if (range.empty || text.includes('\n') || pastedAddress(text) !== null) return false
  for (const pos of [range.from, range.to]) {
    for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, pos === range.from ? 1 : -1); node; node = node.parent) {
      if (NOT_HERE.has(node.name)) return false
    }
  }
  return true
}

/** `(`, `)`, `<`, `>` and spaces in the address would end the link early. */
const ESCAPES: Record<string, string> = { '(': '%28', ')': '%29', '<': '%3C', '>': '%3E', ' ': '%20' }
export const linkAddress = (address: string): string => address.replace(/[()<> ]/g, (mark) => ESCAPES[mark])

export const pasteLink: Extension = EditorView.domEventHandlers({
  paste(event, view) {
    const data = event.clipboardData
    if (!data || data.files.length > 0) return false
    const address = pastedAddress(data.getData('text/plain'))
    if (address === null || view.state.readOnly) return false
    const { state } = view
    if (!state.selection.ranges.every((range) => linkable(state, range))) return false
    event.preventDefault()
    const target = linkAddress(address)
    view.dispatch(
      state.changeByRange((range) => {
        const text = `[${state.sliceDoc(range.from, range.to)}](${target})`
        return { changes: { from: range.from, to: range.to, insert: text }, range: EditorSelection.cursor(range.from + text.length) }
      }),
      { userEvent: 'input.paste', scrollIntoView: true }
    )
    return true
  }
})
