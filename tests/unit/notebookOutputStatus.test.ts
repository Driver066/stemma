import { describe, expect, it } from 'vitest'
import { newCell } from '../../src/shared/notebook'
import type { NotebookCell } from '../../src/shared/notebook'
import { beginExecution, freshMetadata, markPreviousKernel, outputWarnings, previousKernel, savedRuns } from '../../src/renderer/src/notebook/outputStatus'

function code(id: string, count: number | null, output = true): NotebookCell {
  return {
    ...newCell('code', id),
    id,
    execution_count: count,
    outputs: output ? [{ output_type: 'stream', name: 'stdout', text: '42' }] : []
  }
}

describe('notebook output warnings', () => {
  it('retains the source and warning when the kernel skips a queued cell after an earlier error', () => {
    const cell = code('a', 1)
    const runs = savedRuns([cell])
    const changed = { ...cell, source: 'new code' }
    const run = { cell: cell.id, source: changed.source, sequence: 1 }
    expect(beginExecution(runs, run, { id: 'a:1', type: 'done', status: 'aborted' })).toBe(false)
    expect(outputWarnings([changed], runs).get('a')).toBe('edited')
  })

  it('replaces a result once per execution, including output before the count and duplicate counts', () => {
    const cell = code('a', 7)
    const runs = savedRuns([cell])
    const run = { cell: cell.id, source: cell.source, sequence: 1 }
    const count = { id: 'a:1', type: 'count' as const, count: 1 }
    expect(beginExecution(runs, run, { id: 'a:1', type: 'output', output: cell.outputs[0] })).toBe(true)
    expect(beginExecution(runs, run, count)).toBe(false)
    expect(beginExecution(runs, run, { id: 'a:1', type: 'done', status: 'ok' })).toBe(false)
    const next = { ...run, sequence: 2 }
    expect(beginExecution(runs, next, { ...count, id: 'a:2' })).toBe(true)
    expect(beginExecution(runs, next, { ...count, id: 'a:2' })).toBe(false)
  })

  it('compares saved counts across the whole prefix, without guessing the order of unnumbered outputs', () => {
    const cells = [code('a', 9, false), code('b', 2), code('c', null), code('d', 7), code('e', 9), code('f', 11)]
    expect([...outputWarnings(cells, savedRuns(cells))]).toEqual([['b', 'count'], ['d', 'count']])
  })

  it('distinguishes a changed source from a change above it, and drops warnings on undo or clearing', () => {
    const cells = [code('a', 1), code('b', 2), code('c', 3)]
    const runs = savedRuns(cells)
    const edited = { ...cells[1], source: 'new code' }
    expect([...outputWarnings([cells[0], edited, cells[2]], runs)]).toEqual([['b', 'edited'], ['c', 'above']])
    expect([...outputWarnings(cells, runs)]).toEqual([])
    expect([...outputWarnings([{ ...edited, outputs: [], execution_count: null }], runs)]).toEqual([])
    // Empty cells are skipped on Run All, but still show any output from before the edit.
    expect([...outputWarnings([{ ...edited, source: '' }, cells[2]], runs)]).toEqual([['b', 'edited']])
  })

  it('ignores unexecuted, deleted, raw and Markdown cells, but notices changes to executed assignments', () => {
    const assignment = code('a', 1, false)
    const draft = code('b', null, false)
    const result = code('c', 2)
    const runs = savedRuns([assignment, draft, result])
    const rest = [{ ...draft, source: 'x = 0' }, newCell('markdown', '# Title'), newCell('raw'), result]
    const changed = { ...assignment, source: 'x = 42' }
    expect([...outputWarnings([changed, ...rest], runs)]).toEqual([['c', 'above']])
    expect([...outputWarnings(rest, runs)]).toEqual([])
    expect([...outputWarnings([{ ...changed, cell_type: 'markdown' }, ...rest], runs)]).toEqual([])
    expect([...outputWarnings([result, changed], runs)]).toEqual([])
  })

  it('uses submission order for new runs even when the kernel restarts and counts go back to one', () => {
    const a = code('a', 12, false)
    const b = code('b', 13)
    const runs = savedRuns([a, b])
    runs.set('a', { source: a.source, sequence: 1 })
    a.execution_count = 1
    expect([...outputWarnings([a, b], runs)]).toEqual([['b', 'order']])
    runs.set('b', { source: b.source, sequence: 2 })
    b.execution_count = 2
    expect([...outputWarnings([a, b], runs)]).toEqual([])
    runs.set('a', { source: a.source, sequence: 3 })
    expect([...outputWarnings([a, b], runs)]).toEqual([['b', 'order']])
    expect([...outputWarnings([a, b], savedRuns([a, b]))]).toEqual([])
  })
})

it('keeps the original kernel across switches until an individual cell actually runs', () => {
  const cells = [code('a', 1), code('b', 2), code('c', 3, false)]
  const runs = savedRuns(cells)
  const next = markPreviousKernel(markPreviousKernel(cells, 'C++20'), 'Python')
  expect(previousKernel(next[0])).toBe('C++20')
  expect(previousKernel(next[2])).toBeUndefined()
  expect(outputWarnings(next, runs).get('b')).toBe('kernel')
  next[0] = { ...next[0], metadata: freshMetadata(next[0]) }
  expect([...outputWarnings(next, runs)]).toEqual([['b', 'kernel']])
  expect(next[1].outputs).toEqual(cells[1].outputs)
})
