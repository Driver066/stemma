import { IterMode } from '@lezer/common'
import type { SyntaxNode, Tree } from '@lezer/common'
import type { ChangeSpec, EditorState } from '@codemirror/state'
import { INLINE_HTML_STYLES, inlineHtmlStyle, readInlineTag } from '../../../shared/inlineHtml'

export interface Pair {
  from: number
  start: number
  end: number
  to: number
}

export const inlineMarks = new Set(['StrongEmphasis', 'Emphasis', 'Strikethrough', 'Highlight'])
export const inlineContainers = new Set(['Document', 'Paragraph', 'Blockquote', 'BulletList', 'OrderedList', 'ListItem', 'Task'])
// Tape placement remains restricted to ordinary prose. The eraser can
// also visit cell and footnote bodies, leaving labels and delimiters alone.
const extraContainers = new Set(['Table', 'TableHeader', 'TableRow', 'TableCell', 'InlineFootnote', 'FootnoteDefinition'])

/** Only discard tags whose entire effect is a supported style. Keep ids, classes and unknown CSS. */
function purelyVisual(name: string, attributes: string): boolean {
  if (!inlineHtmlStyle(name, attributes)) return false
  if (!attributes.trim()) return true
  if (name === 'font' && /^\s+color\s*=\s*(?:"[^"]+"|'[^']+'|[^\s"'<>]+)\s*$/i.test(attributes)) return true
  const style = /^\s+style\s*=\s*(["'])(.*?)\1\s*$/i.exec(attributes)
  if (!style || /["']/.test(style[2])) return false
  return style[2].split(';').every(rule => !rule.trim() ||
    Boolean(inlineHtmlStyle('span', ' style="' + rule + '"')))
}

/** The visible label is safe to edit only when the destination is independent of it.
 * In [label] and [label][] the label itself is also the reference key. */
export function independentLabel(node: SyntaxNode): { from: number; to: number } | null {
  if (node.name !== 'Link') return null
  const [open, close, destination] = node.getChildren('LinkMark')
  const reference = node.getChild('LinkLabel')
  if (!open || !close || (!destination && (!reference || reference.to - reference.from <= 2))) return null
  return { from: open.to, to: close.from }
}

/** Source ranges shared by the sweep tool and Clear Formatting. Ignore mounted languages,
 * opaque links, literal examples and image descriptions. Never match across cells or links. */
export function stylePairs(state: EditorState, tree: Tree, from: number, to: number, includeCode = false): Pair[] {
  const pairs: Pair[] = []
  type Opening = { name: string; from: number; to: number; removable: boolean }
  const stacks = new Map<number, Opening[]>()
  tree.iterate({
    from, to, mode: IterMode.IgnoreMounts,
    enter(ref) {
      const { name, from: left, to: right } = ref
      if (right <= from || left >= to) return false
      if (inlineContainers.has(name) || extraContainers.has(name) || /^(ATX|Setext)Heading\d$/.test(name)) return
      if (name === 'Link') return independentLabel(ref.node) ? undefined : false
      if (inlineMarks.has(name) || (includeCode && name === 'InlineCode')) {
        const { firstChild, lastChild } = ref.node
        if (firstChild && lastChild && firstChild.to < lastChild.from) {
          pairs.push({ from: left, start: firstChild.to, end: lastChild.from, to: right })
        }
        return
      }
      if (name !== 'HTMLTag') return false
      const tag = readInlineTag(state.sliceDoc(left, right))
      if (!tag || !Object.hasOwn(INLINE_HTML_STYLES, tag.name)) return false
      const scope = ref.node.parent!.from
      const stack = stacks.get(scope) ?? []
      if (!tag.closing) {
        stack.push({ name: tag.name, from: left, to: right, removable: purelyVisual(tag.name, tag.attributes) })
        stacks.set(scope, stack)
      } else if (stack.at(-1)?.name === tag.name) {
        const first = stack.pop()!
        if (first.removable && first.to < left && !tag.attributes.trim()) {
          pairs.push({ from: first.from, start: first.to, end: left, to: right })
        }
      }
      return false
    }
  })
  return pairs
}

/** Remove each pair of ends exactly once, preserving even nested contents. */
export function erasePairs(pairs: Iterable<Pair>): ChangeSpec {
  return [...pairs].flatMap(({ from, start, end, to }) => [{ from, to: start }, { from: end, to }])
}
