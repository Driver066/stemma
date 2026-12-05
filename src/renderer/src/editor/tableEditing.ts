import { syntaxTree } from '@codemirror/language'
import { EditorSelection, Prec } from '@codemirror/state'
import type { EditorState, Extension, Line } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import type { EditorView } from '@codemirror/view'
import { cellBars } from '../../../shared/tableRows'

/**
 * Light help for writing tables in a note, in a quote or callout too:
 *
 * - Enter in a row starts the next row with as many cells, and
 *   after a header row adds the `| --- |` line first. Enter on an empty
 *   row ends the table.
 * - Tab and Shift+Tab move between cells; Tab in the last cell starts a row.
 */

/** A line written as a table row: what comes before it (quote marks, indent) and its cells' bars. */
interface Row {
  line: Line
  prefix: string
  /** Positions in the document of the bars that start and end the cells. */
  bars: number[]
}

function rowAt(line: Line): Row | null {
  const match = /^([ \t]*(?:>[ \t]?)*)(\|.*\|)[ \t]*$/.exec(line.text)
  if (!match) return null
  const prefix = match[1]
  // Not the bars inside math, as in `$|x|$`, or inside a wiki link.
  const bars = cellBars(line.text, prefix.length).map((at) => line.from + at)
  return bars.length >= 2 && bars[0] === line.from + prefix.length ? { line, prefix, bars } : null
}

function inTable(state: EditorState, pos: number): boolean {
  for (let node: ReturnType<typeof syntaxTree>['topNode'] | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'Table') return true
    if (node.name === 'FencedCode' || node.name === 'InlineMath' || node.name === 'BlockMath') return false
  }
  return false
}

/**
 * Tab inside a formula belongs to the formula's snippets. A cursor just
 * after the closing dollar, as when Tab has selected a cell that holds a
 * formula, is not inside.
 */
function inMath(state: EditorState, pos: number): boolean {
  for (let node: ReturnType<typeof syntaxTree>['topNode'] | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'InlineMath' || node.name === 'BlockMath') return pos > node.from && pos < node.to
  }
  return false
}

const isDelimiter = (row: Row, state: EditorState): boolean =>
  /^\|(?:\s*:?-+:?\s*\|)+$/.test(state.doc.sliceString(row.bars[0], row.bars[row.bars.length - 1] + 1))

const emptyRow = (prefix: string, cells: number): string => `${prefix}|${'  |'.repeat(cells)}`

function enter(view: EditorView): boolean {
  const { state } = view
  const { main } = state.selection
  if (state.selection.ranges.length !== 1 || !main.empty) return false
  const line = state.doc.lineAt(main.head)
  const row = rowAt(line)
  if (!row || inMath(state, main.head)) return false
  const cells = row.bars.length - 1
  const table = inTable(state, line.from + row.prefix.length)
  if (table) {
    const texts = row.bars.slice(1).map((bar, index) => state.doc.sliceString(row.bars[index] + 1, bar).trim())
    const previous = line.number > 1 ? rowAt(state.doc.line(line.number - 1)) : null
    // An empty row that is not the header ends the table.
    if (texts.every((text) => text === '') && previous && !isDelimiter(row, state)) {
      view.dispatch({
        changes: { from: line.from, to: line.to, insert: row.prefix.trimEnd() },
        selection: { anchor: line.from + row.prefix.trimEnd().length },
        userEvent: 'input'
      })
      return true
    }
    const insert = `\n${emptyRow(row.prefix, cells)}`
    view.dispatch({
      changes: { from: line.to, insert },
      selection: { anchor: line.to + 1 + row.prefix.length + 2 },
      userEvent: 'input',
      scrollIntoView: true
    })
    return true
  }
  // A header row that nothing follows yet: the delimiter row, then the first row.
  const next = line.number < state.doc.lines ? state.doc.line(line.number + 1) : null
  const previous = line.number > 1 ? state.doc.line(line.number - 1) : null
  if ((next && rowAt(next)) || (previous && rowAt(previous))) return false
  const delimiter = `${row.prefix}|${' --- |'.repeat(cells)}`
  const insert = `\n${delimiter}\n${emptyRow(row.prefix, cells)}`
  view.dispatch({
    changes: { from: line.to, insert },
    selection: { anchor: line.to + 1 + delimiter.length + 1 + row.prefix.length + 2 },
    userEvent: 'input',
    scrollIntoView: true
  })
  return true
}

/** The text of the cell between two bars, without the spaces around it. */
function cellRange(state: EditorState, start: number, end: number): { from: number; to: number } {
  const text = state.doc.sliceString(start + 1, end)
  const lead = text.length - text.trimStart().length
  const trail = text.length - text.trimEnd().length
  if (text.trim() === '') {
    const middle = start + 1 + Math.min(1, text.length)
    return { from: middle, to: middle }
  }
  return { from: start + 1 + lead, to: end - trail }
}

function moveCell(view: EditorView, forward: boolean): boolean {
  const { state } = view
  const { main } = state.selection
  if (state.selection.ranges.length !== 1) return false
  const line = state.doc.lineAt(main.head)
  const row = rowAt(line)
  if (!row || !inTable(state, line.from + row.prefix.length) || inMath(state, main.head)) return false
  const cell = row.bars.findIndex((bar, index) => index > 0 && main.head <= bar) - 1
  const current = cell < 0 ? row.bars.length - 2 : cell
  const select = (target: Row, index: number): void => {
    const range = cellRange(state, target.bars[index], target.bars[index + 1])
    view.dispatch({ selection: EditorSelection.single(range.from, range.to), scrollIntoView: true, userEvent: 'select' })
  }
  const step = (from: Line, direction: 1 | -1): Row | null => {
    for (let number = from.number + direction; number >= 1 && number <= state.doc.lines; number += direction) {
      const next = rowAt(state.doc.line(number))
      if (!next) return null
      if (!isDelimiter(next, state)) return next
    }
    return null
  }
  if (forward) {
    if (current + 1 < row.bars.length - 1) {
      select(row, current + 1)
      return true
    }
    const below = step(line, 1)
    if (below) {
      select(below, 0)
      return true
    }
    // Past the last cell: a new row.
    const insert = `\n${emptyRow(row.prefix, row.bars.length - 1)}`
    view.dispatch({
      changes: { from: line.to, insert },
      selection: { anchor: line.to + 1 + row.prefix.length + 2 },
      userEvent: 'input',
      scrollIntoView: true
    })
    return true
  }
  if (current > 0) {
    select(row, current - 1)
    return true
  }
  const above = step(line, -1)
  if (above) select(above, above.bars.length - 2)
  return true
}

/** Enter and Tab in tables, ahead of lists, quotes and indentation. */
export const tableEditing: Extension = Prec.high(
  keymap.of([
    { key: 'Enter', run: enter },
    { key: 'Tab', run: (view) => moveCell(view, true) },
    { key: 'Shift-Tab', run: (view) => moveCell(view, false) }
  ])
)
