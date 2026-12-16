import { expect, it } from 'vitest'
import { applySuggestion, experiment, matching, measurements, suggest } from '../../src/shared/tableAnalysis'
import type { Table } from '../../src/shared/tableFormat'
import { sortBody } from '../../src/shared/tableSeries'

const grid = (rows: string[][]): Table => ({ rows, aligns: rows[0].map(() => null), hasDelimiter: true, prefix: '> ' })

it('normalizes compatible units without guessing a missing unit', () => {
  expect(measurements('时间（s）', ['2.5', '', '2520 ms', '==2.4 s=='])).toEqual({ values: [2.5, 2.52, 2.4], unit: 's' })
  expect(measurements('length', ['12 cm', '0.16 m'])?.values).toEqual([12, 16])
  expect(measurements('x', ['1 m', '2'])).toBeNull()
  expect(measurements('x', ['1', '2 s'])).toBeNull()
  expect(measurements('x (kg)', ['1 m', '3 cm'])).toBeNull()
  expect(measurements('x', ['2 weeks', '3 weeks'])).toBeNull()
  expect(measurements('x', ['0x10', '5'])).toBeNull()
  const table = grid([['time (s)'], ['3 s'], ['2300 ms']])
  sortBody(table, 0, false, 'en')
  expect(table.rows[1][0]).toBe('2300 ms')
})

it('keeps highlighted bold and math readings numeric without changing their Markdown', () => {
  const cells = ['**10 s**', '==**2 s**==', '==$ 500 ms $==']
  expect(measurements('Time', cells)).toEqual({ unit: 's', values: [10, 2, 0.5] })
  const table = grid([['Time'], ...cells.map((text) => [text])])
  sortBody(table, 0, false, 'en')
  expect(table.rows.slice(1).flat()).toEqual([cells[2], cells[1], cells[0]])
  expect(measurements('Time', ['==**2 s=='])).toBeNull()
})

it('computes sample statistics and never reports zero uncertainty for a single reading', () => {
  const data = [2.48, 2.52, 2.51, 2.49, 2.5]
  const stats = experiment(data)!
  expect(stats.mean).toBeCloseTo(2.5, 10)
  expect(stats.variance).toBeCloseTo(0.00025, 10)
  expect(stats.uncertainty).toBeCloseTo(Math.sqrt(0.00025 / 5), 10)
  expect(experiment([1])?.deviation).toBeNull()
  expect(experiment([1])?.uncertainty).toBeNull()
  expect(experiment([1, 2, 3, 4])?.median).toBe(2.5)
  expect([...matching(data, 'above')]).toEqual([1, 2])
  expect([...matching([1, 1, 2], 'duplicate')]).toEqual([0, 1])
})

it('previews splitting before inserting columns and leaves existing data intact', () => {
  const table = grid([['Reading', 'Name'], ['0.50 m', 'L'], ['42 cm', 'P']])
  const result = suggest(table, 0, [1, 2])!
  expect(table.rows[1]).toEqual(['0.50 m', 'L'])
  applySuggestion(table, result, ['Value', 'Unit'])
  expect(table.rows[1]).toEqual(['0.50 m', '0.50', 'm', 'L'])
  expect(table.aligns).toEqual([null, 'right', null, null])
})

it('learns field extraction from consistent examples and writes only blanks', () => {
  const table = grid([['Group', 'Name'], ['C1 / Eve', 'Eve'], ['C2 / Li', ''], ['C3 / Mo', 'Mo']])
  const result = suggest(table, 1, [1, 2, 3])!
  expect(result.entries).toEqual([{ row: 2, source: 'C2 / Li', output: ['Li'] }])
  applySuggestion(table, result, [])
  expect(table.rows[2]).toEqual(['C2 / Li', 'Li'])
  expect(suggest(table, 1, [1, 2, 3])).toBeNull()
})
