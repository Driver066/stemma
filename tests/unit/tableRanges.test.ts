import { EditorState } from '@codemirror/state'
import { expect, it } from 'vitest'
import { alignGrid, copyGrid, fitRange, formatGrid, gridRange, parseClipboard, pasteGrid, readGrid } from '../../src/renderer/src/editor/tableRanges'

const doc = '> | A | B | C |\n> | --- | --- | --- |\n> | 1 | 2 | 3 |\n> | 4 | 5 | 6 |'
const state = EditorState.create({ doc, extensions: [gridRange] })
const area = { from: 0, to: doc.length, anchor: { row: 2, column: 2 }, head: { row: 1, column: 1 }, extra: [] }

it('assigns axes in column order and rejects mismatched paired selections', () => {
  expect(fitRange(area, 2, false)).toEqual({ x: 1, y: 2, first: 1, last: null })
  expect(fitRange(area, 3, true)).toEqual({ x: 2, y: 1, first: 1, last: 2 })
  const column = (column: number, row = 0) => ({ anchor: { row, column }, head: { row: 3, column } })
  expect(fitRange({ ...area, ...column(0), extra: [column(2)] }, 3, false)).toEqual({ x: 0, y: 2, first: 1, last: null })
  expect(fitRange({ ...area, ...column(0), extra: [column(2, 2)] }, 3, false)).toBeNull()
})

it('aligns all columns of a reversed range including their headers', () => {
  const next = state.update(alignGrid(state, area, 'center')!).state
  const selection = next.field(gridRange)!
  expect(readGrid(next, selection)?.aligns).toEqual([null, 'center', 'center'])
  expect(selection.to).toBe(next.doc.length)
  expect(copyGrid(readGrid(next, selection)!, selection)).toBe('2\t3\n5\t6')
})

it('wraps nonempty cells only once even for overlapping selections', () => {
  const spec = formatGrid(state, { ...area, extra: [area] }, '**')!
  const next = state.update(spec).state
  expect(readGrid(next, next.field(gridRange)!)?.rows[1]).toEqual(['1', '**2**', '**3**'])
  expect(state.update(pasteGrid(state, area, [['ok']])!).state.sliceDoc()).toContain('> | 1   | ok  | ok  |')
})

it('preserves blank cells at the end of a copied column and clears their destinations', () => {
  const table = readGrid(state, area)!
  const column = { ...area, anchor: { row: 2, column: 1 } }
  table.rows[2][1] = ''
  const copied = parseClipboard(copyGrid(table, column))
  expect(copied).toEqual([['2'], ['']])
  const next = state.update(pasteGrid(state, column, copied)!).state
  expect(readGrid(next, next.field(gridRange)!)?.rows[2]).toEqual(['4', '', '6'])
  table.rows[1][1] = ''
  expect(parseClipboard(copyGrid(table, column))).toEqual([[''], ['']])
  expect(parseClipboard('2\r\n')).toEqual([['2']])
})

it('handles quoted spreadsheet fields, blank cells, formulas and wiki links', () => {
  expect(parseClipboard('a\t"b""c\nd"\r\n2\t\r\n')).toEqual([['a', 'b"c<br>d'], ['2', '']])
  const next = state.update(pasteGrid(state, area, [['$|x|$', '[[A|B]]', 'a|b']])!).state
  const table = readGrid(next, next.field(gridRange)!)!
  expect(table.rows[1]).toEqual(['1', '$|x|$', '[[A|B]]', 'a\\|b'])
  expect(table.rows[2]).toEqual(['4', '5', '6', ''])
  expect(table.prefix).toBe('> ')
})
