import { isolateHistory } from '@codemirror/commands'
import { StateEffect, StateField } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { cellOffset, formatTable, parseTable } from '../../../shared/tableFormat'
import type { Align, Table } from '../../../shared/tableFormat'
import type { FitRange } from '../../../shared/tableFit'
import { escapeInserted } from './tablePlaces'
import type { CellTable } from './tablePlaces'

export interface Point { row: number; column: number }
export interface Rectangle { anchor: Point; head: Point }
export interface GridRange extends CellTable, Rectangle { extra: Rectangle[] }

export const selectGrid = StateEffect.define<GridRange | null>()

// The text caret stays in one cell. Ranges never select Markdown delimiters,
// even when a rectangle covers several lines or lives inside a callout.
export const gridRange = StateField.define<GridRange | null>({
  create: () => null,
  update(value, transaction) {
    for (const effect of transaction.effects) if (effect.is(selectGrid)) return effect.value
    return transaction.docChanged || transaction.selection ? null : value
  }
})

export function bounds({ anchor, head }: Rectangle) {
  return {
    top: Math.min(anchor.row, head.row), bottom: Math.max(anchor.row, head.row),
    left: Math.min(anchor.column, head.column), right: Math.max(anchor.column, head.column)
  }
}

export function contains(range: GridRange, row: number, column: number): boolean {
  return [range, ...range.extra].some((area) => {
    const { top, bottom, left, right } = bounds(area)
    return row >= top && row <= bottom && column >= left && column <= right
  })
}

export function selectedColumns(range: GridRange): number[] {
  const columns = new Set<number>()
  for (const area of [range, ...range.extra]) {
    const { left, right } = bounds(area)
    for (let c = left; c <= right; c++) columns.add(c)
  }
  return [...columns].sort((a, b) => a - b)
}

/** Horizontal analysis is only for a single body row, even with Ctrl-clicks. */
export function selectedRow(range: GridRange, columns: number[]): number | null {
  const row = range.anchor.row
  return row > 0 && columns.length > 1 && [range, ...range.extra].every(
    (area) => area.anchor.row === row && area.head.row === row
  ) ? row : null
}

/** A rectangle, or two separate columns over the same contiguous rows.
 * Never fill a gap between selected cells with unselected readings. */
export function fitRange(range: GridRange, lastRow: number, swap: boolean): FitRange | null {
  const columns = selectedColumns(range)
  if (columns.length !== 2) return null
  const [x, y] = swap ? columns.reverse() : columns
  const { top, bottom } = bounds(range)
  const first = Math.max(1, top)
  if (bottom <= first || range.extra.some(area => {
    const other = bounds(area)
    return Math.max(1, other.top) !== first || other.bottom !== bottom
  })) return null
  return { x, y, first, last: first === 1 && bottom === lastRow ? null : bottom }
}

export function readGrid(state: EditorState, range: CellTable): Table | null {
  const table = parseTable(state.sliceDoc(range.from, range.to).split('\n'))
  return table?.hasDelimiter ? table : null
}

/** Change all affected cells as one isolated undo step. Reparse before
 * committing: a pasted dollar, bracket or backslash can swallow a divider. */
export function gridEdit(
  state: EditorState, range: GridRange, table: Table, selection: GridRange | null = range
): TransactionSpec | null {
  if (state.readOnly) return null
  const lines = formatTable(table)
  const parsed = parseTable(lines)
  if (!parsed?.hasDelimiter || parsed.rows.some((row, r) =>
    row.some((value, c) => value !== table.rows[r][c]?.trim()) || row.length !== table.rows[r].length
  )) return null
  const insert = lines.join('\n')
  const { row, column } = (selection ?? range).anchor
  const index = row === 0 ? 0 : row + 1
  const offset = cellOffset(lines[index], column)
  if (offset === null) return null
  const anchor = range.from + lines.slice(0, index).reduce((n, line) => n + line.length + 1, 0) + offset
  return {
    changes: insert === state.sliceDoc(range.from, range.to) ? undefined : { from: range.from, to: range.to, insert },
    selection: { anchor },
    effects: selectGrid.of(selection && { ...selection, to: range.from + insert.length }),
    annotations: isolateHistory.of('full'),
    userEvent: 'input.table'
  }
}

export function alignGrid(state: EditorState, range: GridRange, align: Align, keep = true): TransactionSpec | null {
  const table = readGrid(state, range)
  if (!table) return null
  for (const c of selectedColumns(range)) table.aligns[c] = align
  return gridEdit(state, range, table, keep ? range : null)
}

export function formatGrid(state: EditorState, range: GridRange, marker: string): TransactionSpec | null {
  const table = readGrid(state, range)
  if (!table) return null
  const cells: Point[] = []
  table.rows.forEach((row, r) => row.forEach((text, c) => {
    if (text && contains(range, r, c)) cells.push({ row: r, column: c })
  }))
  if (!cells.length) return null
  const wrapped = (s: string) => s.length > 2 * marker.length && s.startsWith(marker) && s.endsWith(marker)
    && !(marker === '*' && s.startsWith('**') && !s.startsWith('***'))
  const remove = cells.every(({ row, column }) => wrapped(table.rows[row][column]))
  for (const { row, column } of cells) {
    const value = table.rows[row][column]
    table.rows[row][column] = !marker ? '' : remove ? value.slice(marker.length, -marker.length)
      : wrapped(value) ? value : marker + value + marker
  }
  return gridEdit(state, range, table)
}

export function copyGrid(table: Table, range: GridRange, markdown = false): string {
  const columns = selectedColumns(range)
  const rows = table.rows.flatMap((row, r) => {
    const selected = columns.map((c) => contains(range, r, c))
    return selected.some(Boolean) ? [columns.map((c, i) => selected[i] ? row[c] : '')] : []
  })
  if (markdown) return formatTable({ rows, aligns: columns.map((c) => table.aligns[c]), prefix: '', hasDelimiter: true }).join('\n')
  // A final unquoted empty row looks like a spreadsheet's row terminator.
  return rows.map((row) => row.length === 1 && !row[0] ? '""'
    : row.map((s) => /["\t]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s).join('\t')).join('\n')
}

// Excel quotes cells containing newlines or tabs and doubles literal quotes.
export function parseClipboard(text: string): string[][] {
  const rows: string[][] = [[]]
  let value = ''
  let quoted = false
  const data = text.replace(/\r\n?/g, '\n').replace(/\n$/, '')
  for (let i = 0; i < data.length; i++) {
    const ch = data[i]
    if (quoted && ch === '"' && data[i + 1] === '"') { value += '"'; i++ }
    else if (ch === '"' && (quoted || !value)) quoted = !quoted
    else if (!quoted && (ch === '\n' || ch === '\t')) {
      rows.at(-1)!.push(value)
      if (ch === '\n') rows.push([])
      value = ''
    } else value += ch === '\n' ? '<br>' : ch
  }
  rows.at(-1)!.push(quoted ? '"' + value : value)
  return rows
}

export function pasteGrid(state: EditorState, range: GridRange, data: string[][]): TransactionSpec | null {
  const table = readGrid(state, range)
  if (!table || !data.length) return null
  const { top, left } = bounds(range)
  const width = Math.max(...data.map((row) => row.length))
  const single = data.length === 1 && width === 1
  const clean = (value: string) => escapeInserted('', 0, 0, value.trim())
  if (single) {
    table.rows.forEach((row, r) => row.forEach((_, c) => {
      if (contains(range, r, c)) row[c] = clean(data[0][0])
    }))
    return gridEdit(state, range, table)
  }
  if (range.extra.length) return null
  while (table.aligns.length < left + width) table.aligns.push(null)
  while (table.rows.length < top + data.length) table.rows.push([])
  for (const row of table.rows) while (row.length < table.aligns.length) row.push('')
  data.forEach((row, r) => row.forEach((value, c) => { table.rows[top + r][left + c] = clean(value) }))
  return gridEdit(state, range, table, {
    ...range, anchor: { row: top, column: left }, head: { row: top + data.length - 1, column: left + width - 1 }
  })
}
