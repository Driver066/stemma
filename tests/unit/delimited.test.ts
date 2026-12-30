import { EditorState } from '@codemirror/state'
import type { ChangeSpec } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import {
  appendColumn, appendRow, editField, maxTableCells, maxTableLength, parseDelimited
} from '../../src/renderer/src/editor/delimited'

function parse(source: string, separator: ',' | '\t' = ',') {
  const table = parseDelimited(source, separator)
  if (typeof table === 'string') throw new Error(table)
  return table
}

function apply(source: string, changes: ChangeSpec): string {
  return EditorState.create({ doc: source }).update({ changes }).newDoc.toString()
}

describe('CSV and TSV editing', () => {
  it('keeps a BOM, literal spaces, escaped quotes, multiline fields, trailing separators and blank rows', () => {
    const source = '\uFEFF"first, name","a""b",\n\n"two\nlines", 007 ,🍐'
    const table = parse(source)
    expect(table.rows.map((row) => row.map((field) => field.value))).toEqual([
      ['first, name', 'a"b', ''], [''], ['two\nlines', ' 007 ', '🍐']
    ])
    expect(apply(source, editField(table, 0, 0, 'name'))).toBe(source.replace('first, name', 'name'))
    expect(apply(source, editField(table, 2, 2, 'a,"b"'))).toBe(source.replace('🍐', '"a,""b"""'))
    expect(apply(source, editField(table, 1, 2, 'new'))).toBe(source.replace('\n\n', '\n,,new\n'))
  })

  it('quotes tabs in TSV, ordinary commas in CSV, and newlines in both', () => {
    const source = 'a\tb\n'
    const table = parse(source, '\t')
    expect(apply(source, editField(table, 0, 1, 'x,y'))).toBe('a\tx,y\n')
    expect(apply(source, editField(table, 0, 1, 'x\ty'))).toBe('a\t"x\ty"\n')
    for (const separator of [',', '\t'] as const) {
      expect(apply('', editField(parse('', separator), 0, 0, 'x\ny'))).toBe('"x\ny"')
    }
  })

  it('appends a column to uneven rows and a row before the final line ending', () => {
    const source = 'a,b\n"c"\n'
    const table = parse(source)
    expect(apply(source, appendColumn(table))).toBe('a,b,\n"c",,\n')
    expect(apply(source, appendRow(table))).toBe('a,b\n"c"\n,\n')
    expect(apply('', appendColumn(parse('')))).toBe(',')
    expect(apply('a\tb', appendRow(parse('a\tb', '\t')))).toBe('a\tb\n\t')
  })

  it('keeps an empty last record distinct from a terminating newline', () => {
    for (const source of ['', 'one', 'one\n', '\n\n']) {
      const table = parse(source)
      const expanded = parse(apply(source, appendRow(table)))
      expect(expanded.rows).toHaveLength(table.rows.length + 1)
      expect(expanded.finalBreak).toBe(table.finalBreak)
    }
    expect(apply('a\nb', editField(parse('a\nb'), 1, 0, ''))).toBe('a\n""')
  })

  it('declines ambiguous quotes or oversized rectangular grids without rewriting them', () => {
    for (const source of ['"a', '"a" b', 'a"b', 'a,"b""']) {
      expect(parseDelimited(source, ',')).toBe('invalid')
    }
    expect(parseDelimited(','.repeat(maxTableCells), ',')).toBe('large')
    expect(parseDelimited('a'.repeat(maxTableLength + 1), ',')).toBe('large')
    expect(parseDelimited(','.repeat(100) + '\n'.repeat(100), ',')).toBe('large')
  })
})
