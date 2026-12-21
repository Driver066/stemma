import { describe, expect, it } from 'vitest'
import { newCell } from '../../src/shared/notebook'
import type { NotebookCell } from '../../src/shared/notebook'
import { outputWarnings, savedRuns } from '../../src/renderer/src/notebook/outputStatus'

function code(id: string, count: number | null, output = true): NotebookCell {
  return {
    ...newCell('code', id),
    id,
    execution_count: count,
    outputs: output ? [{ output_type: 'stream', name: 'stdout', text: '42' }] : []
  }
}

describe('notebook output warnings', () => {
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
