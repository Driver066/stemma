import { describe, expect, it } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { slopeUnits } from '../../src/shared/tableAnalysis'
import { checkFit, fitCaption, fitLines, fitSource, tableFit } from '../../src/shared/tableFit'
import type { FitRange } from '../../src/shared/tableFit'
import type { Table } from '../../src/shared/tableFormat'

const all = { x: 0, y: 1, first: 1, last: null }
const trials = (rows = [['10', '1'], ['20', '2000 mV'], ['30', '3']], headers = ['Current (mA)', 'Voltage (V)']): Table =>
  ({ rows: [headers, ...rows], aligns: [null, null], hasDelimiter: true, prefix: '' })

function fit(table: Table, range: FitRange = all) {
  const result = tableFit(table, range)
  if ('problem' in result) throw new Error(result.problem)
  return result
}

describe('two-column table fits', () => {
  it('converts each axis independently, then reuses the plotted pairs and line', () => {
    const result = fit(trials())
    expect(result).toMatchObject({ slope: 0.1, intercept: 0, r2: 1, count: 3 })
    expect(slopeUnits(result.slope, result.source.units[0], result.source.units[1])).toBe('V/mA = 100 Ω')
    expect(slopeUnits(3, 's', 'm/s')).toBe('(m/s)/s')
    expect(fitCaption(result.source)).toBe('x · Current (mA) / y · Voltage (V)')
    const lines = fitLines(result)
    expect(fitSource(lines[0])).toEqual(result.source)
    const plot = readPlot(lines.join('\n'))
    expect(plot.problems).toEqual([])
    expect(plot.data.get('S')?.pairs).toEqual([[10, 1], [20, 2], [30, 3]])
    expect(buildScene(plot).legend[0].latex).toContain('R^2 = 1')
    const reversed = fit(trials(), { ...all, x: 1, y: 0 })
    expect(reversed.slope).toBe(10)
    expect(reversed.source.units).toEqual(['V', 'mA'])
  })

  it('keeps scientific literals and units inferred from readings', () => {
    const result = fit(trials([['-2e-7 s', '1.1e21 V'], ['4e-7 s', '3e21 V']], ['Time', 'Voltage']))
    const plot = readPlot(fitLines(result).join('\n'))
    expect(plot.data.get('S')?.pairs).toEqual([[-2e-7, 1.1e21], [4e-7, 3e21]])
    expect(fitCaption(result.source)).toBe('x · Time (s) / y · Voltage (V)')
    expect(fit(trials([['1e90', '2e90'], ['2e90', '4e90']])).r2).toBeCloseTo(1)
  })

  it('retains small changes near zero and flags readings too close to a large baseline', () => {
    const current = fit(trials([['0', '0'], ['1', '1e-14'], ['2', '2e-14']], ['Time (s)', 'Current (A)']))
    const plot = buildScene(readPlot(fitLines(current).join('\n')))
    expect(plot.view.y1 - plot.view.y0).toBeLessThan(3e-14)
    const dots = plot.shapes.filter(shape => shape.kind === 'point')
    expect(dots[0].y - dots[2].y).toBeGreaterThan(plot.height / 2)
    for (const exponent of [80, 81]) {
      const small = '1e-' + exponent, large = '2e-' + exponent
      expect(fit(trials([['0', '0'], [small, small], [large, large]])).r2).toBeCloseTo(1, 12)
    }
    expect(tableFit(trials([['1e16', '1'], ['10000000000000002', '2']]), all)).toEqual({ problem: 'numeric' })
  })

  it('reports the offending row instead of silently pairing across gaps', () => {
    for (const bad of ['', '—', '4 s', '15 apples']) {
      expect(tableFit(trials([['1', '1'], ['2', bad], ['3', '3']]), all)).toEqual({ problem: 'cell', column: 1, row: 2 })
    }
    expect(tableFit(trials(undefined, ['T (unknown)', 'Voltage']), all)).toEqual({ problem: 'cell', column: 0, row: 0 })
    expect(tableFit(trials([['1', '1'], ['1', '2']]), all)).toEqual({ problem: 'constant' })
    expect(tableFit(trials([['1', '2'], ['3', '2']]), all)).toEqual({ problem: 'constant' })
    expect(tableFit(trials([['1', '1']]), all)).toEqual({ problem: 'range' })
    expect(tableFit(trials([['1', '1e300'], ['2', '2e300']]), all)).toEqual({ problem: 'numeric' })
  })

  it('tracks edits and appended rows while honoring fixed subranges and manual plot edits', () => {
    const table = trials()
    const { source, points } = fit(table)
    const subset = fit(table, { ...all, last: 2 })
    expect(checkFit(source, points, table)).toBe('current')
    table.rows.push(['40', '4.5'])
    expect(checkFit(source, points, table)).toMatchObject({ count: 4, points: expect.stringContaining('(40, 4.5)') })
    expect(checkFit(subset.source, subset.points, table)).toBe('current')
    expect(checkFit(source, points.replace('30', '35'), table)).toBe('edited')
    table.rows[3][1] = ''
    expect(checkFit(source, points, table)).toBe('invalid')
    table.rows[0].reverse()
    expect(checkFit(source, points, table)).toBe('detached')
    expect(checkFit(source, points, null)).toBe('detached')
    expect(fitSource('% table-fit {')).toBeNull()
    expect(fitSource('% table-fit ' + JSON.stringify({ ...source, last: -1 }))).toBeNull()
  })
})
