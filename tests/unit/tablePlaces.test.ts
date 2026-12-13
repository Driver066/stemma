import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { cellAt, cellOfTable, escapeCellBars } from '../../src/renderer/src/editor/tablePlaces'

const doc = Text.of(['above', '', '| 量 | 值 |', '| --- | --- |', '| 速度 |  |', '> x'])
const table = { from: doc.line(3).from, to: doc.line(5).to }

describe('table cells', () => {
  it('finds the cell a position is in, by row as the table shows them', () => {
    const at = doc.line(3).from + 7
    expect(cellAt(doc, table, at)).toMatchObject({ row: 0, column: 1 })
    const place = cellAt(doc, table, doc.line(5).from + 3)!
    expect(place).toMatchObject({ row: 1, column: 0 })
    expect(doc.sliceString(place.from, place.to)).toBe('速度')
    // Not on the delimiter row, nor outside the table.
    expect(cellAt(doc, table, doc.line(4).from + 2)).toBeNull()
    expect(cellAt(doc, table, 0)).toBeNull()
  })

  it('finds a cell by row and column, an empty one as a place to type', () => {
    const header = cellOfTable(doc, table, 0, 1)!
    expect(doc.sliceString(header.from, header.to)).toBe('值')
    const empty = cellOfTable(doc, table, 1, 1)!
    expect(empty.from).toBe(empty.to)
    expect(doc.sliceString(empty.from - 1, empty.from + 1)).toBe('  ')
    // Past the last row there is none; past the last column, the last.
    expect(cellOfTable(doc, table, 2, 0)).toBeNull()
    expect(cellOfTable(doc, table, 1, 9)).toMatchObject({ column: 1 })
  })

  it('writes the bars that would divide a cell as \\|, but not those in math', () => {
    expect(escapeCellBars('a|b')).toBe('a\\|b')
    expect(escapeCellBars('$|x|$ and |')).toBe('$|x|$ and \\|')
    expect(escapeCellBars('a\\|b')).toBe('a\\|b')
    expect(escapeCellBars('[[note|shown]]')).toBe('[[note|shown]]')
  })
})
