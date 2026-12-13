import type { Line, Text } from '@codemirror/state'
import { cellBars } from '../../../shared/tableRows'

/**
 * Where the rows and cells of a table are in a note: for the table keys
 * (tableEditing.ts) and for editing cells in place (tableCells.ts).
 */

/** A line written as a table row: what comes before it (quote marks, indent) and its cells' bars. */
export interface Row {
  line: Line
  prefix: string
  /** Positions in the document of the bars that start and end the cells. */
  bars: number[]
}

export function rowAt(line: Line): Row | null {
  const match = /^([ \t]*(?:>[ \t]?)*)(\|.*\|)[ \t]*$/.exec(line.text)
  if (!match) return null
  const prefix = match[1]
  // Not the bars inside math, as in `$|x|$`, or inside a wiki link.
  const bars = cellBars(line.text, prefix.length).map((at) => line.from + at)
  // Both outer bars divide: a row that ends in an escaped bar, as `| x | y\\|`, has no closing one.
  const last = line.from + prefix.length + match[2].length - 1
  return bars.length >= 2 && bars[0] === line.from + prefix.length && bars[bars.length - 1] === last ? { line, prefix, bars } : null
}

/** The text of the cell between two bars, without the spaces around it. */
export function cellRange(doc: Text, start: number, end: number): { from: number; to: number } {
  const text = doc.sliceString(start + 1, end)
  const lead = text.length - text.trimStart().length
  const trail = text.length - text.trimEnd().length
  if (text.trim() === '') {
    const middle = start + 1 + Math.min(1, text.length)
    return { from: middle, to: middle }
  }
  return { from: start + 1 + lead, to: end - trail }
}

/** The table whose cells are being edited: from its first line's start to its last line's end. */
export interface CellTable {
  from: number
  to: number
}

/** A cell of the table being edited. */
export interface CellPlace {
  /** The row as the table shows it: 0 for the header, then the body rows, without the delimiter row. */
  row: number
  column: number
  /** The cell's text in the note, without the spaces around it. */
  from: number
  to: number
}

/** The cell at `pos` in the table, or null where there is none, as on the delimiter row. */
export function cellAt(doc: Text, table: CellTable, pos: number): CellPlace | null {
  if (pos < table.from || pos > table.to) return null
  const line = doc.lineAt(pos)
  const row = rowAt(line)
  if (!row) return null
  const index = line.number - doc.lineAt(table.from).number
  if (index === 1) return null
  const after = row.bars.findIndex((bar, at) => at > 0 && pos <= bar)
  const column = Math.max(0, Math.min(after < 0 ? row.bars.length - 2 : after - 1, row.bars.length - 2))
  const range = cellRange(doc, row.bars[column], row.bars[column + 1])
  return { row: index === 0 ? 0 : index - 1, column, ...range }
}

/** The cell at a row and column of the table, as the table shows them, or null. */
export function cellOfTable(doc: Text, table: CellTable, row: number, column: number): CellPlace | null {
  const number = doc.lineAt(table.from).number + (row === 0 ? 0 : row + 1)
  if (number > doc.lineAt(table.to).number) return null
  const line = doc.line(number)
  const parsed = rowAt(line)
  if (!parsed) return null
  const index = Math.max(0, Math.min(column, parsed.bars.length - 2))
  return { row, column: index, ...cellRange(doc, parsed.bars[index], parsed.bars[index + 1]) }
}

/** The number of rows the table shows: the header and the body rows. */
export function rowCount(doc: Text, table: CellTable): number {
  return doc.lineAt(table.to).number - doc.lineAt(table.from).number
}

/**
 * `text` put into a cell between `from` and `to` of its text, with its bars
 * that would divide the cell written `\|`. Whether a bar is in math is told
 * by the whole cell as it will read, so that a bar pasted into a formula,
 * as `|v|` into `$x$`, stays as it is.
 */
export function escapeInserted(cell: string, from: number, to: number, text: string): string {
  const line = `|${cell.slice(0, from)}${text}${cell.slice(to)}|`
  const start = 1 + from
  const bars = cellBars(line, 0).filter((bar) => bar >= start && bar < start + text.length)
  let out = text
  for (const bar of bars.reverse()) out = `${out.slice(0, bar - start)}\\${out.slice(bar - start)}`
  return out
}

/**
 * Keeps a cell being edited one cell of its row. `before` and `after` are
 * the row's text around the cell; `escapes` are the backslashes this
 * function put in the cell earlier. Whatever would change where the row's
 * cells are gets one: a bar that would divide the cell, as when the closing
 * dollar of `$|x|$` is deleted, or a dollar (or `[[`) that would pair with
 * one in another cell and take the bar between them into a formula (or a
 * link), as when `$` is typed before `a` in `| a | $z$ |`; a backslash at
 * the end that would escape the bar after the cell, as in `|a\|b|`. Each of those
 * backslashes goes again once it is no longer needed, as when the formula
 * is closed. Gives the changes to `cell` (positions in it, in order),
 * where the backslashes are after them, and whether the row then has its
 * shape.
 */
export function keepCellWhole(
  cell: string,
  escapes: number[],
  before = '|',
  after = '|'
): { changes: { from: number; to: number; insert: string }[]; escapes: number[]; fits: boolean } {
  const own = new Set(escapes.filter((at) => cell[at] === '\\' && '|$[\\'.includes(cell[at + 1] ?? '')))
  // The cell without those backslashes, and where each of its characters is in `cell`.
  let bare = ''
  const origin: number[] = []
  for (let at = 0; at < cell.length; at++) {
    if (own.has(at)) continue
    origin.push(at)
    bare += cell[at]
  }
  const prefix = /^[ \t]*(?:>[ \t]?)*/.exec(before)![0].length
  const start = before.length
  const dividing = (text: string): number[] => cellBars(`${before}${text}${after}`, prefix)
  // Where the row's cells are, the cell's own text aside: as with any text in it that keeps to it.
  const shape = (text: string): string =>
    dividing(text)
      .map((bar) => (bar < start ? bar : bar >= start + text.length ? `+${bar - start - text.length}` : 'in'))
      .join()
  const wanted = shape('x')
  // The cell with backslashes before the characters at `need`, and where each character went.
  const need = new Set<number>()
  const build = (): { text: string; at: number[] } => {
    let text = ''
    const at: number[] = []
    for (let index = 0; index < bare.length; index++) {
      if (need.has(index)) text += '\\'
      at.push(text.length)
      text += bare[index]
    }
    return { text, at }
  }
  const fits = (): boolean => shape(build().text) === wanted
  // Bars that divide the cell.
  for (let round = 0; round < 2 && !fits(); round++) {
    const { text, at } = build()
    const inside = new Set(dividing(text).filter((bar) => bar >= start && bar < start + text.length).map((bar) => bar - start))
    at.forEach((position, index) => {
      if (inside.has(position)) need.add(index)
    })
  }
  // A dollar or `[[` that pairs with one in another cell: the last one that, escaped, puts things right.
  // Escaped from the last on, as many as it takes, as for `$$a` beside `$$z$$`.
  if (!fits()) {
    const added: number[] = []
    for (let index = bare.length - 1; index >= 0 && !fits(); index--) {
      const char = bare[index]
      if (need.has(index) || (char !== '$' && !(char === '[' && bare[index + 1] === '['))) continue
      if (index > 0 && bare[index - 1] === '\\') continue
      need.add(index)
      added.push(index)
    }
    if (!fits()) for (const index of added) need.delete(index)
  }
  // A backslash at the end that would escape the bar after the cell, in a row without spaces.
  if (!fits() && /(^|[^\\])(\\\\)*\\$/.test(bare)) {
    need.add(bare.length - 1)
    if (!fits()) need.delete(bare.length - 1)
  }
  const changes: { from: number; to: number; insert: string }[] = []
  const placed: number[] = []
  let shift = 0
  let next = 0
  for (let at = 0; at < cell.length; at++) {
    if (own.has(at)) {
      if (need.has(next)) placed.push(at + shift)
      else {
        changes.push({ from: at, to: at + 1, insert: '' })
        shift--
      }
      continue
    }
    if (need.has(next) && !own.has(at - 1)) {
      changes.push({ from: at, to: at, insert: '\\' })
      placed.push(at + shift)
      shift++
    }
    next++
  }
  return { changes, escapes: placed, fits: fits() }
}
