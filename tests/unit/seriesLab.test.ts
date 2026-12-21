import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { labMarkdown } from '../../src/shared/lab/report'
import { maxIndex, measureSeries, series, seriesLimits, seriesPoints, validSeries } from '../../src/shared/lab/series'
import type { Series } from '../../src/shared/lab/series'
import { readLab, writeLab } from '../../src/shared/lab/session'

const power: Series = { ...series, model: 'power' }
const alternating: Series = { ...series, model: 'alternating' }
const affine: Series = { ...series, model: 'affine' }

describe('sequence terms and series', () => {
  it('starts at n = 0 and includes the selected term in S(n)', () => {
    const values = seriesPoints(series)
    expect(values.map(p => p.term.value)).toEqual([1, 0.5, 0.25, 0.125, 0.0625])
    expect(values.map(p => p.sum.value)).toEqual([1, 1.5, 1.75, 1.875, 1.9375])
    expect(seriesLimits(series)).toMatchObject({ term: 0, sum: 2, error: { text: '0.0625' } })
    expect(seriesPoints({ ...series, r: 0, n: 1 }).map(p => p.term.value)).toEqual([1, 0])
    expect(seriesPoints({ ...series, r: -1, n: 3 }).map(p => p.sum.value)).toEqual([1, 0, 1, 0])
    expect(seriesLimits({ ...series, r: -0.5, a: -3 })).toMatchObject({ sum: -2, error: { text: '0.0625' } })
  })

  it('treats constant, oscillating and zero sequences separately at the ratio boundary', () => {
    for (const r of [-2, -1, 1, 2]) {
      expect(seriesLimits({ ...series, r })).toMatchObject({ term: r === 1 ? 1 : null, convergence: 'divergent' })
      expect(seriesLimits({ ...series, a: 0, r })).toMatchObject({ term: 0, convergence: 'absolute', sum: 0 })
    }
    expect(seriesLimits({ ...series, r: 0.99999 })).toMatchObject({ term: 0, sum: 100000 })
    expect(seriesLimits({ ...series, r: -1.00001 }).convergence).toBe('divergent')
  })

  it('separates harmonic divergence, conditional convergence, and absolute convergence', () => {
    expect(seriesLimits(power)).toMatchObject({ term: 0, convergence: 'divergent' })
    expect(seriesLimits(alternating)).toMatchObject({ term: 0, sum: Math.LN2, convergence: 'conditional' })
    for (const p of [0.00001, 0.5, 1]) {
      expect(seriesLimits({ ...power, p }).convergence).toBe('divergent')
      expect(seriesLimits({ ...alternating, p }).convergence).toBe('conditional')
    }
    for (const p of [1.00001, 2, 5]) {
      expect(seriesLimits({ ...power, p }).convergence).toBe('absolute')
      expect(seriesLimits({ ...alternating, p }).convergence).toBe('absolute')
    }
    expect(seriesLimits({ ...power, p: 0 })).toMatchObject({ term: 1, convergence: 'divergent' })
    expect(seriesLimits({ ...power, p: -2 })).toMatchObject({ term: null, convergence: 'divergent' })
    expect(seriesLimits({ ...alternating, p: 0 })).toMatchObject({ term: null, convergence: 'divergent' })
  })

  it('uses the first omitted term and integral tail starting after the last included index', () => {
    const s = { ...alternating, n: 19 }
    expect(Number(seriesLimits(s).error?.text)).toBeCloseTo(1 / 21, 8)
    for (const sample of [s, { ...s, p: 2 }, { ...power, n: 19, p: 2 }]) {
      const sum = seriesPoints(sample).at(-1)!.sum.value
      const limits = seriesLimits(sample)
      expect(Math.abs(limits.sum! - sum)).toBeLessThan(Number(limits.error!.text))
    }
    expect(seriesLimits({ ...power, n: 19, p: 2 }).error?.text).toBe('0.05')
  })

  it('distinguishes a nonzero attracting fixed point from convergence of the sum', () => {
    expect(seriesPoints(affine).map(p => p.term.value)).toEqual([1, 1.5, 1.75, 1.875, 1.9375])
    expect(seriesLimits(affine)).toMatchObject({ term: 2, convergence: 'divergent' })
    expect(seriesLimits({ ...affine, b: 0 })).toEqual(seriesLimits(series))
    expect(seriesLimits({ ...affine, r: 1, b: 0.01 })).toMatchObject({ term: null, convergence: 'divergent' })
  })

  it('keeps decimal fixed points exact even under an unstable recurrence', () => {
    const fixed = { ...affine, a: 0.1, r: -2, b: 0.3, n: maxIndex, end: maxIndex }
    expect(seriesLimits(fixed)).toMatchObject({ term: 0.1, convergence: 'divergent', reason: 'stationary' })
    expect(seriesPoints(fixed).at(-1)).toMatchObject({ term: { value: 0.1 }, sum: { value: 20.1 } })
    const moving = { ...fixed, b: 0.30001 }
    expect(seriesLimits(moving).term).toBeNull()
    expect(Math.abs(seriesPoints(moving).at(-1)!.term.value)).toBeGreaterThan(1e54)
  })

  it('does not report underflow as an exactly zero term or remainder', () => {
    const s = { ...series, a: -1, r: 0.001, n: 200, end: 200 }
    expect(seriesPoints(s).at(-1)!.term.text).toBe('-1e-600')
    expect(seriesLimits(s).error?.text).toBe('1.001001e-603')
  })

  it('rejects invalid indices, parameters, and view ranges without replacing the note', () => {
    for (const patch of [{ n: 0.5 }, { n: -1 }, { n: 21 }, { end: 201 }, { p: 5.1 }, { model: 'other' },
      { r: -2.1 }, { a: 100.1 }, { b: -100.01 }, { r: 0.999999 }]) {
      const s = { ...series, ...patch } as Series
      expect(validSeries(s)).toBe(false)
      expect(readLab('series', writeLab({ setup: series, records: [s] }))).toBeNull()
    }
  })

  it.each(['en', 'zh-CN'] as const)('records comparable rows and preserves the circuit series option in %s', locale => {
    const t = createTranslator(locale)
    expect(t('lab.circuit.series')).toBe(locale === 'en' ? 'Series' : '串联')
    expect(t('lab.series')).not.toBe(t('lab.circuit.series'))
    const data = { setup: affine, records: [series, power, alternating, affine] }
    expect(readLab('series', writeLab(data))).toEqual(data)
    const table = labMarkdown(data.records, t)
    expect(table).toContain('| 0.0625 | 1.9375 |')
    expect(table).not.toMatch(/undefined|NaN|Infinity/)
    for (const setup of data.records) {
      const row = measureSeries(setup, t)
      expect(row.headers).toEqual(measureSeries(series, t).headers)
      expect(row.values).toHaveLength(row.headers.length)
    }
  })
})
