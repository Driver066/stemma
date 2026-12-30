import { cellBars } from './tableRows'

/**
 * Tables as Obsidian's Advanced Tables plugin edits them: read from their
 * lines into cells, changed by row or column, and written back with the
 * columns lined up. Chinese and other wide characters count as two columns
 * of width, as a fixed-width font shows them.
 */

export type Align = 'left' | 'center' | 'right' | null

export function columnName(index: number): string {
  let name = ''
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + (n - 1) % 26) + name
  return name
}

export interface Table {
  /** What comes before each row: indent and quote marks, as in a callout. */
  prefix: string
  /** The header first, then the body rows; the delimiter row is not among them. */
  rows: string[][]
  /** Whether the table has a delimiter row after the header. */
  hasDelimiter: boolean
  aligns: Align[]
}

const ROW = /^([ \t]*(?:>[ \t]?)*)(\|.*\|)[ \t]*$/

/** The prefix and the cells of a table row, or null for a line that is not one. */
export function parseRow(line: string): { prefix: string; cells: string[] } | null {
  const match = ROW.exec(line)
  if (!match) return null
  const prefix = match[1]
  const bars = cellBars(line, prefix.length)
  if (bars.length < 2 || bars[0] !== prefix.length) return null
  const cells: string[] = []
  for (let index = 0; index + 1 < bars.length; index++) cells.push(line.slice(bars[index] + 1, bars[index + 1]).trim())
  return { prefix, cells }
}

const DELIMITER_CELL = /^:?-+:?$/

export function isDelimiterRow(cells: string[]): boolean {
  return cells.length > 0 && cells.every((cell) => DELIMITER_CELL.test(cell))
}

function alignOf(cell: string): Align {
  const left = cell.startsWith(':')
  const right = cell.endsWith(':')
  return left && right ? 'center' : right ? 'right' : left ? 'left' : null
}

/** Reads the lines of a table. Null if they are not all rows with the same prefix. */
export function parseTable(lines: string[]): Table | null {
  const parsed = lines.map(parseRow)
  if (parsed.length === 0 || parsed.some((row) => row === null)) return null
  const rows = parsed as { prefix: string; cells: string[] }[]
  const prefix = rows[0].prefix
  if (rows.some((row) => row.prefix.trimEnd() !== prefix.trimEnd())) return null
  const hasDelimiter = rows.length > 1 && isDelimiterRow(rows[1].cells)
  const body = rows.filter((_, index) => !(hasDelimiter && index === 1)).map((row) => row.cells)
  const columns = Math.max(...body.map((cells) => cells.length), hasDelimiter ? rows[1].cells.length : 0)
  const aligns: Align[] = Array.from({ length: columns }, (_, index) =>
    hasDelimiter && index < rows[1].cells.length ? alignOf(rows[1].cells[index]) : null
  )
  return { prefix, rows: body.map((cells) => pad(cells, columns)), hasDelimiter, aligns }
}

function pad(cells: string[], columns: number): string[] {
  return [...cells, ...Array<string>(Math.max(0, columns - cells.length)).fill('')]
}

/** How wide text shows in a fixed-width font: wide characters take two columns. */
export function displayWidth(text: string): number {
  let width = 0
  for (const char of text) {
    const code = char.codePointAt(0)!
    if (/\p{Mark}/u.test(char) || code === 0x200b) continue
    width +=
      (code >= 0x1100 && code <= 0x115f) ||
      (code >= 0x2e80 && code <= 0xa4cf) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe30 && code <= 0xfe4f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x1f300 && code <= 0x1faff) ||
      (code >= 0x20000 && code <= 0x3fffd)
        ? 2
        : 1
  }
  return width
}

function fill(text: string, width: number, align: Align): string {
  const space = Math.max(0, width - displayWidth(text))
  if (align === 'right') return ' '.repeat(space) + text
  if (align === 'center') return ' '.repeat(Math.floor(space / 2)) + text + ' '.repeat(Math.ceil(space / 2))
  return text + ' '.repeat(space)
}

function delimiterCell(width: number, align: Align): string {
  if (align === 'center') return ':' + '-'.repeat(Math.max(1, width - 2)) + ':'
  if (align === 'right') return '-'.repeat(Math.max(2, width - 1)) + ':'
  if (align === 'left') return ':' + '-'.repeat(Math.max(2, width - 1))
  return '-'.repeat(Math.max(3, width))
}

/** The table's lines, with every column as wide as its widest cell. */
export function formatTable(table: Table): string[] {
  const columns = table.aligns.length
  const widths = Array.from({ length: columns }, (_, column) =>
    Math.max(3, ...table.rows.map((cells) => displayWidth(cells[column] ?? '')))
  )
  const line = (cells: string[]): string =>
    `${table.prefix}| ${cells.map((cell, column) => fill(cell, widths[column], table.aligns[column])).join(' | ')} |`
  const lines = table.rows.map(line)
  if (table.hasDelimiter) {
    lines.splice(1, 0, `${table.prefix}| ${widths.map((width, column) => delimiterCell(width, table.aligns[column])).join(' | ')} |`)
  }
  return lines
}

/** Where a cell starts in its formatted line: the offset of its text. */
export function cellOffset(line: string, column: number): number | null {
  const parsed = ROW.exec(line)
  if (!parsed) return null
  const bars = cellBars(line, parsed[1].length)
  if (column + 1 >= bars.length) return null
  const start = bars[column] + 1
  const text = line.slice(start, bars[column + 1])
  const lead = text.length - text.trimStart().length
  return text.trim() === '' ? start + Math.min(1, text.length) : start + lead
}

// ------------------------------------------------------------- Changes

export type TableChange =
  | 'format'
  | 'insert-row-above'
  | 'insert-row-below'
  | 'delete-row'
  | 'insert-column-left'
  | 'insert-column-right'
  | 'delete-column'
  | 'move-row-up'
  | 'move-row-down'
  | 'move-column-left'
  | 'move-column-right'
  | 'align-left'
  | 'align-center'
  | 'align-right'
  | 'align-none'

export const TABLE_CHANGES: readonly TableChange[] = [
  'format',
  'insert-row-above',
  'insert-row-below',
  'delete-row',
  'insert-column-left',
  'insert-column-right',
  'delete-column',
  'move-row-up',
  'move-row-down',
  'move-column-left',
  'move-column-right',
  'align-left',
  'align-center',
  'align-right',
  'align-none'
]

/**
 * Changes a table at a cell: `row` counts the header as 0 and the body
 * from 1, `column` from 0. Returns the new table and the cell the cursor
 * goes to, or null if the change cannot be made there, such as deleting
 * the only column or moving the header below the body.
 */
export function changeTable(
  table: Table,
  change: TableChange,
  row: number,
  column: number
): { table: Table; row: number; column: number } | null {
  const rows = table.rows.map((cells) => [...cells])
  const aligns = [...table.aligns]
  const columns = aligns.length
  const result = (nextRow = row, nextColumn = column) => ({
    table: { ...table, rows, aligns },
    row: Math.max(0, Math.min(nextRow, rows.length - 1)),
    column: Math.max(0, Math.min(nextColumn, aligns.length - 1))
  })
  switch (change) {
    case 'format':
      return result()
    case 'insert-row-above':
      if (row === 0) return null
      rows.splice(row, 0, Array<string>(columns).fill(''))
      return result(row)
    case 'insert-row-below':
      rows.splice(row + 1, 0, Array<string>(columns).fill(''))
      return result(row + 1)
    case 'delete-row':
      if (row === 0 || rows.length <= 1) return null
      rows.splice(row, 1)
      return result(Math.min(row, rows.length - 1))
    case 'insert-column-left':
    case 'insert-column-right': {
      const at = change === 'insert-column-left' ? column : column + 1
      for (const cells of rows) cells.splice(at, 0, '')
      aligns.splice(at, 0, null)
      return result(row, at)
    }
    case 'delete-column':
      if (columns <= 1) return null
      for (const cells of rows) cells.splice(column, 1)
      aligns.splice(column, 1)
      return result(row, Math.min(column, aligns.length - 1))
    case 'move-row-up':
    case 'move-row-down': {
      const to = change === 'move-row-up' ? row - 1 : row + 1
      // The header stays the header.
      if (row === 0 || to < 1 || to >= rows.length) return null
      ;[rows[row], rows[to]] = [rows[to], rows[row]]
      return result(to)
    }
    case 'move-column-left':
    case 'move-column-right': {
      const to = change === 'move-column-left' ? column - 1 : column + 1
      if (to < 0 || to >= columns) return null
      for (const cells of rows) [cells[column], cells[to]] = [cells[to], cells[column]]
      ;[aligns[column], aligns[to]] = [aligns[to], aligns[column]]
      return result(row, to)
    }
    case 'align-left':
    case 'align-center':
    case 'align-right':
    case 'align-none':
      if (!table.hasDelimiter) return null
      aligns[column] = change === 'align-none' ? null : (change.slice(6) as Align)
      return result()
  }
}
