import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { inTableRow, tableEdit } from '../../src/renderer/src/editor/tableCommands'

function apply(doc: string, cursor: number, change: Parameters<typeof tableEdit>[1]): { doc: string; cursor: number } | null {
  const state = EditorState.create({ doc, selection: EditorSelection.cursor(cursor) })
  const spec = tableEdit(state, change)
  if (!spec) return null
  const next = state.update(spec).state
  return { doc: next.doc.toString(), cursor: next.selection.main.head }
}

const table = 'Text before\n\n|a|bb|\n|-|-|\n|1|2222|\n\nAfter'

describe('table commands', () => {
  it('lines up the table around the cursor and keeps the cursor in its cell', () => {
    const at = table.indexOf('2222') + 2
    const result = apply(table, at, 'format')!
    expect(result.doc).toBe('Text before\n\n| a   | bb   |\n| --- | ---- |\n| 1   | 2222 |\n\nAfter')
    expect(result.doc.slice(result.cursor - 2, result.cursor + 2)).toBe('2222')
  })

  it('inserts a row below and puts the cursor in its cell', () => {
    const result = apply(table, table.indexOf('1|'), 'insert-row-below')!
    expect(result.doc.split('\n').slice(2, 6)).toEqual(['| a   | bb   |', '| --- | ---- |', '| 1   | 2222 |', '|     |      |'])
    expect(result.doc.slice(0, result.cursor).split('\n').length).toBe(6)
  })

  it('moves a column and its alignment', () => {
    const doc = '| a | b |\n| :-- | --: |\n| 1 | 2 |'
    const result = apply(doc, 2, 'move-column-right')!
    expect(result.doc).toBe('|   b | a   |\n| --: | :-- |\n|   2 | 1   |')
  })

  it('works in a callout', () => {
    const doc = '> [!note]\n> |x|y|\n> |-|-|\n> |1|2|'
    const result = apply(doc, doc.indexOf('1|'), 'delete-row')!
    expect(result.doc).toBe('> [!note]\n> | x   | y   |\n> | --- | --- |')
  })

  it('does nothing outside a table', () => {
    expect(apply(table, 2, 'format')).toBeNull()
    expect(inTableRow(EditorState.create({ doc: table, selection: EditorSelection.cursor(2) }))).toBe(false)
  })
})

describe('lining up from the delimiter row', () => {
  it('keeps the cursor on the delimiter row', () => {
    const doc = '|a|bb|\n|-|-|\n|1|2|'
    const result = apply(doc, doc.indexOf('|-|') + 1, 'format')!
    expect(result.doc.split('\n')[1]).toBe('| --- | --- |')
    expect(result.doc.slice(0, result.cursor).split('\n').length).toBe(2)
  })
})
