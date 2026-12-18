import { ensureSyntaxTree } from '@codemirror/language'
import { ChangeSet, Facet } from '@codemirror/state'
import type { EditorState } from '@codemirror/state'
import type { MathRange } from './context'
import { isDocLiteral } from '../docstring'

/** Fields in the dialog contain the unquoted text. In Python only real docstrings qualify. */
export const docMath = Facet.define<'python' | 'field', 'python' | 'field' | undefined>({
  combine: (values) => values[0]
})

/** Allow typing the closing dollar last. Inline math ends at a line break, display math can span lines. */
export function docMathAt(state: EditorState, pos: number): MathRange | null {
  let start = 0
  let end = state.doc.length
  let escapeBackslashes = false
  let pythonQuote: string | undefined
  if (state.facet(docMath) === 'python') {
    const tree = ensureSyntaxTree(state, Math.min(pos + 1, end), 20)
    let node = tree?.resolveInner(pos, -1)
    while (node && node.name !== 'String') node = node.parent ?? undefined
    if (!node || !isDocLiteral(node)) return null
    const open = /^([rRuU]?)("""|'''|"|')/.exec(state.sliceDoc(node.from, node.from + 4))
    if (!open) return null
    pythonQuote = open[2]
    start = node.from + open[0].length
    end = node.to - open[2].length
    if (pos < start || pos > end) return null
    escapeBackslashes = !/r/i.test(open[1])
  }
  const source = state.sliceDoc(start, end)
  let width = 0
  let from = 0
  const range = (to: number, closed: boolean): MathRange | null =>
    pos < from || pos > to ? null : {
      from, to, closed, outerTo: closed ? to + width : to,
      // Tab leaves the formula inside the string, even for display math.
      display: width === 2, block: false, escapeBackslashes, pythonQuote
    }
  for (let i = 0; i < source.length; i++) {
    const c = source[i]
    if (c === '\\') {
      if (escapeBackslashes && source[i + 1] === '\\') i++
      i++
    } else if (c === '\n' && width === 1) {
      if (start + i >= pos) return range(start + i, false)
      width = 0
    } else if (c === '$') {
      const double = source[i + 1] === '$'
      if (!width) {
        // $$ with the cursor in the middle is an empty inline pair.
        width = double && (start + i + 1 !== pos || source[i + 2] === '$') ? 2 : 1
        if (width === 1 && /\s/.test(source[i + 1] ?? '')) { width = 0; continue }
        from = start + i + width
        if (from > pos) return null
        i += width - 1
      } else if (width === 1 || double) {
        if (start + i >= pos) return range(start + i, true)
        i += width - 1
        width = 0
      }
    }
  }
  return width ? range(end, false) : null
}

/**
 * TeX sees one backslash for each pair in an ordinary Python string.
 * Keep the two directions of the mapping for both edits and cursor motion.
 */
export function formulaText(state: EditorState, math: MathRange) {
  const source = state.sliceDoc(math.from, math.to)
  if (!math.escapeBackslashes || !source.includes('\\\\')) {
    return {
      text: source,
      offset: (pos: number) => pos - math.from,
      position: (offset: number) => math.from + offset
    }
  }
  const changes = ChangeSet.of(
    Array.from(source.matchAll(/\\\\/g), ({ index }) => ({ from: index, to: index + 2, insert: '\\' })),
    source.length
  )
  const inverse = changes.invertedDesc
  return {
    text: source.replaceAll('\\\\', '\\'),
    offset: (pos: number) => changes.mapPos(pos - math.from),
    position: (offset: number) => math.from + inverse.mapPos(offset)
  }
}
