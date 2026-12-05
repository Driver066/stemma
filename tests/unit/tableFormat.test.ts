import { describe, expect, it } from 'vitest'
import { cellOffset, changeTable, displayWidth, formatTable, parseTable } from '../../src/shared/tableFormat'

describe('formatting tables', () => {
  it('lines up the columns, counting Chinese as two wide, and keeps alignment', () => {
    const table = parseTable(['|量|value|', '|:-|--:|', '|速度 $v$|3|', '|a|12345|'])!
    expect(formatTable(table)).toEqual([
      '| 量       | value |',
      '| :------- | ----: |',
      '| 速度 $v$ |     3 |',
      '| a        | 12345 |'
    ])
    expect(displayWidth('速度 v')).toBe(6)
  })

  it('keeps the quote marks of a table in a callout and fills short rows', () => {
    const table = parseTable(['> | a | b |', '> |---|---|', '> | 1 |'])!
    expect(formatTable(table)).toEqual(['> | a   | b   |', '> | --- | --- |', '> | 1   |     |'])
  })

  it('keeps bars inside math and wiki links in their cell', () => {
    const table = parseTable(['| $|x|$ | [[a|b]] |', '| - | - |'])!
    expect(table.rows[0]).toEqual(['$|x|$', '[[a|b]]'])
  })

  it('refuses lines that are not one table', () => {
    expect(parseTable(['| a |', 'text'])).toBeNull()
    expect(parseTable(['| a |', '> | b |'])).toBeNull()
  })
})

describe('changing tables', () => {
  const table = parseTable(['| a | b |', '| --- | :-: |', '| 1 | 2 |', '| 3 | 4 |'])!
  const lines = (result: ReturnType<typeof changeTable>) => (result ? formatTable(result.table) : null)

  it('inserts and deletes rows and columns, but keeps the header', () => {
    expect(lines(changeTable(table, 'insert-row-below', 1, 0))?.[3]).toBe('|     |     |')
    expect(changeTable(table, 'insert-row-above', 0, 0)).toBeNull()
    expect(changeTable(table, 'delete-row', 0, 0)).toBeNull()
    expect(lines(changeTable(table, 'delete-row', 1, 0))).toEqual(['| a   |  b  |', '| --- | :-: |', '| 3   |  4  |'])
    const inserted = changeTable(table, 'insert-column-left', 1, 1)!
    expect(inserted.column).toBe(1)
    expect(formatTable(inserted.table)[0]).toBe('| a   |     |  b  |')
    expect(changeTable(parseTable(['| a |'])!, 'delete-column', 0, 0)).toBeNull()
  })

  it('moves rows and columns, with their alignment', () => {
    expect(lines(changeTable(table, 'move-row-down', 1, 0))?.slice(2)).toEqual(['| 3   |  4  |', '| 1   |  2  |'])
    expect(changeTable(table, 'move-row-up', 1, 0)).toBeNull()
    const moved = changeTable(table, 'move-column-right', 0, 0)!
    expect(formatTable(moved.table).slice(0, 2)).toEqual(['|  b  | a   |', '| :-: | --- |'])
    expect(moved.column).toBe(1)
  })

  it('aligns a column', () => {
    expect(lines(changeTable(table, 'align-right', 2, 0))?.[1]).toBe('| --: | :-: |')
  })

  it('finds where a cell starts', () => {
    expect(cellOffset('| ab | c |', 1)).toBe(7)
    expect(cellOffset('> |  | c |', 0)).toBe(4)
  })
})
