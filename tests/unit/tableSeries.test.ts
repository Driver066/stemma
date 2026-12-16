import { describe, expect, it } from 'vitest'
import { moveAxis, series, sortBody, summarize } from '../../src/shared/tableSeries'
import type { Table } from '../../src/shared/tableFormat'

describe('series', () => {
  for (const [a, b, c] of [
    ['2', '4', '6'], ['-0.10', '0.00', '0.10'], ['run01', 'run02', 'run03'],
    ['第九次', '第十次', '第十一次'], ['2024-02-28', '2024-02-29', '2024-03-01'],
    ['red', 'blue', 'red'], ['1 cm', '2 kg', '1 cm'],
    ['run001', 'run000', 'run-001'], ['01', '00', '-01'], ['-02', '-03', '-04']
  ]) it(`extends ${a}, ${b}`, () => expect(series([a, b])(2)).toBe(c))

  it('repeats a single seed and irregular blocks', () => {
    expect(series(['$x$'])(3)).toBe('$x$')
    expect(series(['1', '3', '9'])(4)).toBe('3')
    expect(series(['1000000000000', '1000000000001', '1000000000009'])(3)).toBe('1000000000000')
    expect(series(['0.00000000001', '0.00000000002', '0.00000000004'])(3)).toBe('0.00000000001')
    expect(series(['0.1', '0.2', '0.3'])(3)).toBe('0.4')
  })
})

it('sorts signed decimals as numbers and keeps blanks last and the header fixed', () => {
  const table: Table = { prefix: '> ', aligns: ['left', 'right'], hasDelimiter: true,
    rows: [['name', 'x'], ['first', '2.3'], ['empty', ''], ['third', '-2'], ['last', '2.30']] }
  sortBody(table, 1, true, 'en')
  expect(table.rows.map((row) => row[0])).toEqual(['name', 'first', 'last', 'third', 'empty'])
  moveAxis(table, true, 0, 1)
  expect(table.aligns).toEqual(['right', 'left'])
  expect(table.rows[3]).toEqual(['-2', 'third'])
  moveAxis(table, false, 2, 0)
  expect(table.rows[0]).toEqual(['x', 'name'])
})

it('summarizes nonempty values only and does not coerce text', () => {
  expect(summarize(['1', '2', '', '1'])).toEqual({ count: 3, empty: 1, unique: 2, sum: 4, mean: 4 / 3, min: 1, max: 2 })
  expect(summarize(['1', 'two'])).toEqual({ count: 2, unique: 2, empty: 0 })
})
