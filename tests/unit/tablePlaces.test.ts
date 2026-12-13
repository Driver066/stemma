import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { cellAt, cellOfTable, escapeInserted, keepCellWhole, rowAt } from '../../src/renderer/src/editor/tablePlaces'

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

  it('keeps a cell whole when a deleted dollar would let its bars divide it, and lets go when it no longer would', () => {
    const apply = (text: string, changes: { from: number; to: number; insert: string }[]): string => {
      let out = text
      for (const change of [...changes].reverse()) out = out.slice(0, change.from) + change.insert + out.slice(change.to)
      return out
    }
    expect(keepCellWhole('$|x|$', [])).toEqual({ changes: [], escapes: [], fits: true })
    const split = keepCellWhole('$|x|', [])
    expect(apply('$|x|', split.changes)).toBe('$\\|x\\|')
    expect(split.escapes).toEqual([1, 4])
    // The dollar typed back: the backslashes go again.
    const joined = keepCellWhole('$\\|x\\|$', split.escapes)
    expect(apply('$\\|x\\|$', joined.changes)).toBe('$|x|$')
    expect(joined.escapes).toEqual([])
    // Still needed: they stay. A backslash the user wrote is theirs.
    expect(keepCellWhole('$\\|x\\| y', [1, 4])).toMatchObject({ changes: [], escapes: [1, 4] })
    expect(keepCellWhole('a \\| b', [])).toMatchObject({ changes: [], escapes: [] })
    expect(keepCellWhole('$x\\|$', [2]).changes).toEqual([{ from: 2, to: 3, insert: '' }])
    // A dollar that would pair with one in the next cell, across the bar between them.
    const opened = keepCellWhole('$a', [], '| ', ' | $z$ |')
    expect(apply('$a', opened.changes)).toBe('\\$a')
    const closed = keepCellWhole('\\$a$', opened.escapes, '| ', ' | $z$ |')
    expect(apply('\\$a$', closed.changes)).toBe('$a$')
    expect(closed.escapes).toEqual([])
    // And a quoted row, from the cell before it.
    expect(apply('$b', keepCellWhole('$b', [], '> | x $y | ', ' |').changes)).toBe('\\$b')
    expect(keepCellWhole('$b', [], '> | x | ', ' |').changes).toEqual([])
    // A backslash at the end of a cell in a row without spaces, which would escape the bar after it.
    const slash = keepCellWhole('a\\', [], '|', '|b|')
    expect(apply('a\\', slash.changes)).toBe('a\\\\')
    expect(keepCellWhole('a\\\\x', slash.escapes, '|', '|b|').changes).toEqual([{ from: 1, to: 2, insert: '' }])
    expect(keepCellWhole('a\\', [], '| ', ' | b |').changes).toEqual([])
    // As many dollars as it takes.
    const two = keepCellWhole('$$a', [], '| ', ' | $$z$$ |')
    expect(apply('$$a', two.changes)).toBe('\\$\\$a')
    expect(two.fits).toBe(true)
    expect(keepCellWhole('a', [], '| ', ' | b |').fits).toBe(true)
  })

  it('takes a row only when both its outer bars divide cells', () => {
    const rows = Text.of(['| x | y |', '> | x | y |', '| x | y\\|', '| x | $|y|$ |'])
    expect(rowAt(rows.line(1))?.bars).toHaveLength(3)
    expect(rowAt(rows.line(2))?.bars).toHaveLength(3)
    // Ending in an escaped bar: no closing bar, so no row to edit cell by cell.
    expect(rowAt(rows.line(3))).toBeNull()
    expect(rowAt(rows.line(4))?.bars).toHaveLength(3)
  })
})
