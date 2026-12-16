import type { EditorState, TransactionSpec } from '@codemirror/state'
import { cellBars } from '../../../shared/tableRows'
import { cellOffset, changeTable, formatTable, parseRow, parseTable } from '../../../shared/tableFormat'
import { alignGrid, gridRange } from './tableRanges'
import type { Align, TableChange } from '../../../shared/tableFormat'

/**
 * The changes of Obsidian's Advanced Tables plugin, for the table around
 * the cursor: lining up its columns, adding, removing and moving rows and
 * columns, and aligning a column. See `shared/tableFormat.ts`.
 */

interface Found {
  /** Where the table's first line starts and its last line ends. */
  from: number
  to: number
  lines: string[]
  /** The cursor's line, from the table's first. */
  index: number
}

/** The lines of table rows around `pos`, with the same prefix, or null if its line is not a row. */
function tableAround(state: EditorState, pos: number): Found | null {
  const line = state.doc.lineAt(pos)
  const row = parseRow(line.text)
  if (!row) return null
  const same = (number: number): boolean => {
    const other = parseRow(state.doc.line(number).text)
    return other !== null && other.prefix.trimEnd() === row.prefix.trimEnd()
  }
  let first = line.number
  while (first > 1 && same(first - 1)) first--
  let last = line.number
  while (last < state.doc.lines && same(last + 1)) last++
  const lines: string[] = []
  for (let number = first; number <= last; number++) lines.push(state.doc.line(number).text)
  return { from: state.doc.line(first).from, to: state.doc.line(last).to, lines, index: line.number - first }
}

/** The cell of a row that a position in its line is in, counted from 0. */
function columnAt(text: string, prefix: number, offset: number): number {
  const bars = cellBars(text, prefix)
  const after = bars.findIndex((bar) => offset <= bar)
  // Before the first bar: the first cell; after the last: the last.
  return Math.max(0, Math.min(after < 0 ? bars.length - 2 : after - 1, bars.length - 2))
}

/**
 * The edit that makes `change` at the cursor, or null where there is no
 * table or the change cannot be made, as when deleting the only column.
 * After "format", the cursor keeps its place in its cell's text; after the
 * others it goes to the start of the cell the change leaves it in.
 */
export function tableEdit(state: EditorState, change: TableChange): TransactionSpec | null {
  if (state.selection.ranges.length !== 1) return null
  const range = state.field(gridRange, false)
  if (range && change.startsWith('align-')) {
    return alignGrid(state, range, change === 'align-none' ? null : change.slice(6) as Align)
  }
  const head = state.selection.main.head
  const found = tableAround(state, head)
  if (!found) return null
  const table = parseTable(found.lines)
  if (!table) return null
  const line = state.doc.lineAt(head)
  const cursorText = found.lines[found.index]
  const column = Math.min(columnAt(cursorText, table.prefix.length, head - line.from), table.aligns.length - 1)
  // The delimiter row counts as the header's.
  const row = table.hasDelimiter && found.index >= 1 ? Math.max(0, found.index - 1) : found.index
  const changed = changeTable(table, change, row, column)
  if (!changed) return null
  const lines = formatTable(changed.table)
  const insert = lines.join('\n')
  // Lining up keeps every line where it was, the delimiter row too.
  const lineIndex =
    change === 'format' ? found.index : changed.row === 0 || !changed.table.hasDelimiter ? changed.row : changed.row + 1
  const lineStart = found.from + lines.slice(0, lineIndex).reduce((sum, text) => sum + text.length + 1, 0)
  const cellStart = cellOffset(lines[lineIndex], changed.column) ?? 0
  let anchor = lineStart + cellStart
  if (change === 'format') {
    // As far into the cell's text as before, where it still has that much.
    const before = cellOffset(cursorText, column)
    const cellText = (parseRow(lines[lineIndex])?.cells[changed.column] ?? '').length
    if (before !== null) anchor += Math.max(0, Math.min(head - line.from - before, cellText))
  }
  const current = state.doc.sliceString(found.from, found.to)
  if (insert === current && anchor === head) return null
  return {
    changes: insert === current ? undefined : { from: found.from, to: found.to, insert },
    selection: { anchor },
    scrollIntoView: true,
    userEvent: change === 'format' ? 'input.format' : 'input'
  }
}

/** Whether the cursor is in a table row, where the table commands work. */
export function inTableRow(state: EditorState): boolean {
  return state.selection.ranges.length === 1 && tableAround(state, state.selection.main.head) !== null
}
