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
  return bars.length >= 2 && bars[0] === line.from + prefix.length ? { line, prefix, bars } : null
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
 * Bars in text put into a cell that would divide it, written `\|`; bars
 * inside math stay as they are.
 */
export function escapeCellBars(text: string): string {
  const line = `|${text}|`
  const bars = cellBars(line, 0).filter((bar) => bar > 0 && bar < line.length - 1)
  let out = text
  for (const bar of bars.reverse()) out = `${out.slice(0, bar - 1)}\\${out.slice(bar - 1)}`
  return out
}

