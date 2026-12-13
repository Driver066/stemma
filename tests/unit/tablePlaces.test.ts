import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { cellAt, cellOfTable, escapeInserted } from '../../src/renderer/src/editor/tablePlaces'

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
    expect(escapeInserted('', 0, 0, 'a|b')).toBe('a\\|b')
    expect(escapeInserted('', 0, 0, '$|x|$ and |')).toBe('$|x|$ and \\|')
    expect(escapeInserted('', 0, 0, 'a\\|b')).toBe('a\\|b')
    expect(escapeInserted('', 0, 0, '[[note|shown]]')).toBe('[[note|shown]]')
    // Into a formula: an absolute value, not a norm.
    expect(escapeInserted('$x$', 1, 2, '|v|')).toBe('|v|')
    expect(escapeInserted('ab', 1, 1, '|')).toBe('\\|')
  })
})

describe('the stops of a formula put into a cell', () => {
  it('are moved to the cell editor, relative to the cell', async () => {
    const { EditorState } = await import('@codemirror/state')
    const { insertExpansion, startedStops, tabstopField } = await import('../../src/renderer/src/editor/snippets/tabstops')
    const { parseTemplate } = await import('../../src/renderer/src/editor/snippets/template')
    const note = EditorState.create({ doc: '| a | b |', extensions: tabstopField })
    // Into the second cell, at 6.
    const transaction = note.update(insertExpansion(note, 6, 7, parseTemplate('\\frac{$0}{$1}$2')))
    const cell = EditorState.create({ doc: transaction.newDoc.sliceString(6, transaction.newDoc.length - 2), extensions: tabstopField })
    const effects = startedStops([transaction], 6, cell.doc.length)
    expect(effects).toHaveLength(1)
    const moved = cell.update({ effects, selection: { anchor: 6 } }).state
    expect(moved.field(tabstopField)?.groups.map((group) => group.ranges[0].from)).toEqual([6, 8, 9])
  })
})
