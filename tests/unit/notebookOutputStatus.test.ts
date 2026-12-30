import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { captureRuns, restoreRuns } from '../../src/renderer/src/notebook/outputHistory'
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

describe('local history of saved outputs', () => {
  const path = 'coursework\u0000science.ipynb'
  let stored: string | null
  beforeEach(() => {
    stored = null
    vi.stubGlobal('localStorage', {
      getItem: () => stored,
      setItem: (_: string, value: string) => { stored = value },
      removeItem: () => { stored = null }
    })
  })
  afterEach(() => { vi.unstubAllGlobals() })

  function reopen(cells: NotebookCell[], content = 'saved', key = path) {
    const runs = savedRuns(cells)
    restoreRuns(key, content, cells, runs)
    return runs
  }

  it('captures execution, not current text or a rerun that arrived during the write', () => {
    const a = { ...code('a', 1), source: 'after edit' }
    const b = code('b', 2)
    const cells = [a, b]
    const runs = savedRuns(cells)
    runs.set('a', { source: 'original code', sequence: 8 })
    runs.set('b', { source: b.source, sequence: 9 })
    const commit = captureRuns(path, 'saved', cells, runs)
    runs.set('a', { source: a.source, sequence: 10 })
    expect(stored).toBeNull()
    commit()
    expect(stored).not.toContain('original code')
    expect(stored).not.toContain('after edit')
    expect(stored).not.toContain('science.ipynb')
    const loaded = reopen(cells)
    expect([...outputWarnings(cells, loaded)]).toEqual([['a', 'edited'], ['b', 'above']])
    // A second save with an unrelated edit must not promote the unrun code.
    captureRuns(path, 'second', cells, loaded)()
    const again = reopen(cells, 'second')
    expect(again.get('a')?.sequence).toBe(8)
    expect([...outputWarnings(cells, again)]).toEqual([['a', 'edited'], ['b', 'above']])
    expect([...outputWarnings([{ ...a, source: 'original code' }, b], again)]).toEqual([])
  })

  it('retains actual order over kernel restarts and notices edits to assignments without output', () => {
    const cells = [code('a', 1, false), code('b', 5)]
    const runs = savedRuns(cells)
    runs.set('a', { source: 'a', sequence: 9 })
    runs.set('b', { source: 'b', sequence: 8 })
    captureRuns(path, 'saved', cells, runs)()
    const restored = reopen(cells)
    expect(outputWarnings(cells, restored).get('b')).toBe('order')
    expect(outputWarnings([{ ...cells[0], source: 'changed' }, cells[1]], restored).get('b')).toBe('above')
    // No successful write, so the saved run order must remain available.
    captureRuns(path, 'unwritten', cells, new Map())
    expect(outputWarnings(cells, reopen(cells)).get('b')).toBe('order')
    const partial = [{ ...cells[0], source: 'changed', execution_count: null }, cells[1]]
    captureRuns(path, 'partial', partial, restored)()
    expect(outputWarnings(partial, reopen(partial, 'partial')).get('b')).toBe('above')
    captureRuns(path, 'cleared', cells.map((cell) => ({ ...cell, outputs: [], execution_count: null })), restored)()
    expect(stored).toBeNull()
  })

  it('never claims an imported result ran locally and keeps histories separate by version and folder', () => {
    const cells = [code('a', 1)]
    const edited = [{ ...cells[0], source: 'after' }]
    captureRuns(path, 'saved', edited, savedRuns(cells))()
    const imported = reopen(edited)
    expect(imported.get('a')?.sequence).toBe(0)
    expect(outputWarnings(edited, imported).get('a')).toBe('edited')
    expect(outputWarnings(edited, reopen(edited, 'external')).size).toBe(0)
    const other = 'other\u0000science.ipynb'
    expect(outputWarnings(edited, reopen(edited, 'saved', other)).size).toBe(0)
    captureRuns(other, 'saved', edited, new Map([['a', { source: 'after', sequence: 1 }]]))()
    expect(reopen(edited, 'saved', other).get('a')?.sequence).toBe(1)
    expect(outputWarnings(edited, reopen(edited)).get('a')).toBe('edited')
  })

  it('falls back to execution counts with corrupt or unavailable storage', () => {
    const cells = [code('a', 7), code('b', 2)]
    stored = 'broken'
    expect(outputWarnings(cells, reopen(cells)).get('b')).toBe('count')
    vi.stubGlobal('localStorage', undefined)
    expect(outputWarnings(cells, reopen(cells)).get('b')).toBe('count')
    expect(() => captureRuns(path, 'saved', cells, savedRuns(cells))()).not.toThrow()
  })
})
