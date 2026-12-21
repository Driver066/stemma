import { parser } from '@lezer/cpp'

interface Cell { source: string; index: number; identity?: object }
interface Origin { cell: number; line: number; column: number; length: number }
interface Piece { text: string; line: number; column: number }

/**
 * Clangd expects a translation unit. Insert function bodies around executable
 * statements only in its private copy. Splitting a line at syntax boundaries
 * keeps even "int x = 0; x++;" visible to subsequent cells.
 */
function layout(source: string): (Piece | string)[] {
  const out: (Piece | string)[] = []
  let line = 1
  let column = 0
  let at = 0
  const copy = (end: number): void => {
    while (at < end) {
      const newline = source.indexOf('\n', at)
      const to = newline < 0 ? end : Math.min(newline, end)
      const text = source.slice(at, to)
      if (text || !column) out.push({ text, line, column })
      column += text.length
      at = to
      if (at < end) {
        line++
        column = 0
        at++
      }
    }
  }
  const tree = parser.parse(source)
  for (let node = tree.topNode.firstChild; node; node = node.nextSibling) {
    if (!node.name.endsWith('Statement') && node.name !== 'Identifier' && node.name !== 'Macro') continue
    // A bare final expression is useful in a REPL. Mark its value consumed
    // for clangd and put the suffix on its own line after any // comment.
    const bare = (node.name === 'ExpressionStatement' || node.name === 'Identifier' || node.name === 'Macro')
      && !source.slice(node.from, node.to).trimEnd().endsWith(';')
      && !source.slice(node.to).trim()
    copy(node.from)
    out.push('void stemma_cell_' + node.from + '(void) {')
    if (bare) out.push('(void)(')
    copy(node.to)
    if (bare) out.push(');')
    out.push('}')
  }
  copy(source.length)
  if (!column) out.push({ text: '', line, column })
  return out
}

/** Cache only the current version of each cell in a notebook. */
const layouts = new WeakMap<object, { source: string; pieces: (Piece | string)[] }>()

export function nativeNotebookLayout(cells: Cell[]): { text: string; origins: (Origin | null)[] } {
  const lines: string[] = []
  const origins: (Origin | null)[] = []
  for (const cell of cells) {
    let cached = layouts.get(cell.identity ?? cell)
    if (cached?.source !== cell.source) {
      cached = { source: cell.source, pieces: layout(cell.source) }
      layouts.set(cell.identity ?? cell, cached)
    }
    for (const part of cached.pieces) {
      if (typeof part === 'string') {
        lines.push(part.replace('stemma_cell_', 'stemma_cell_' + cell.index + '_'))
        origins.push(null)
      } else {
        lines.push(part.text)
        origins.push({ cell: cell.index, line: part.line, column: part.column, length: part.text.length })
      }
    }
  }
  return { text: lines.join('\n'), origins }
}

/** A visible source edit only. Kernels differ on whether a bare value is displayed. */
export function cppPrintEdit(source: string): { from: number; to: number; insert: string }[] | null {
  // Supply an optional final semicolon after trailing // comments. If the
  // expression was already terminated this creates an empty statement.
  const tree = parser.parse(source + '\n;')
  let node = tree.topNode.lastChild
  if (node?.name === 'ExpressionStatement' && node.from > source.length) node = node.prevSibling
  while (node?.name.endsWith('Comment')) node = node.prevSibling
  const expr = node?.firstChild
  if (!node || node.name !== 'ExpressionStatement' || !expr || expr.to > source.length) return null
  let invalid = false
  tree.iterate({ enter: ({ type }) => { if (type.isError) invalid = true } })
  const value = source.slice(expr.from, expr.to)
  if (invalid || /^(?:std::)?(?:cout|cerr|clog)\s*<</.test(value)) return null
  const suffix = node.to > source.length ? ';' : ''
  const edits = [{ from: expr.from, to: expr.to, insert: "std::cout << (" + value + ") << '\\n'" + suffix }]
  if (!/^\s*#\s*include\s*<iostream>/m.test(source)) {
    edits.unshift({ from: 0, to: 0, insert: '#include <iostream>\n' })
  }
  return edits
}
