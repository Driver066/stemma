import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { labMarkdown } from '../../src/shared/lab/report'
import { readLab, writeLab } from '../../src/shared/lab/session'
import { families, familyValue, transform, transformModel, type Family, type Transform } from '../../src/shared/lab/transform'

describe('function transformations', () => {
  it('maps points by the reciprocal horizontal scale and both translations', () => {
    expect(transformModel(transform)).toMatchObject({
      original: 'x²', formula: '(x − 2)² − 1', zeros: '{1, 3}', p: { x: 1, y: 1 }, q: { x: 3, y: 0 }
    })
    for (const family of families) {
      const { p, q, g } = transformModel({ ...transform, family, a: -3, b: -2, c: -1, d: 4, u: 2 })
      expect(p.y).toBe(familyValue(family, 2))
      expect(q).toEqual({ x: -2, y: 4 - 3 * p.y })
      expect(g(q.x)).toBeCloseTo(q.y, 10)
    }
  })

  it('reflects domains, endpoints, ranges, zeros and asymptotes independently', () => {
    const settings = { ...transform, a: -2, b: -1, d: 4 }
    const root = transformModel({ ...settings, family: 'sqrt' })
    expect(root).toMatchObject({ domain: '(−∞, 2]', range: '(−∞, 4]', zeros: '{−2}' })
    expect(root.g(-2)).toBe(0)
    expect(root.g(3)).toBeNaN()
    expect(transformModel({ ...settings, family: 'log' })).toMatchObject({ domain: '(−∞, 2)', vertical: [2] })
    expect(transformModel({ ...settings, family: 'exp' })).toMatchObject({
      range: '(−∞, 4)', horizontal: [4], zeros: '{2 − (ln(2))}'
    })
    const pole = transformModel({ ...settings, family: 'reciprocal' })
    expect(pole).toMatchObject({ domain: 'ℝ ∖ {2}', range: 'ℝ ∖ {4}', vertical: [2], horizontal: [4], zeros: '{1.5}' })
    expect(pole.g(2)).toBeNaN()
    expect(transformModel({ ...settings, family: 'sin' })).toMatchObject({ range: '[2, 6]', zeros: '∅' })
  })

  it('keeps both real roots, exact radicals and periodic solution families', () => {
    expect(transformModel({ ...transform, d: 0 }).zeros).toBe('{2}')
    expect(transformModel({ ...transform, d: -2 }).zeros).toBe('{2 ± √(2)}')
    expect(transformModel({ ...transform, d: 1 }).zeros).toBe('∅')
    expect(transformModel({ ...transform, family: 'sin', d: 1 }).zeros).toBe('2 − π/2 + 2kπ, k ∈ ℤ')
    expect(transformModel({ ...transform, family: 'sin', d: 0.5, b: -2 }).zeros).toBe('2 − ((−1)ᵏ arcsin(−0.5) + kπ)/2, k ∈ ℤ')
    expect(transformModel({ ...transform, family: 'log', d: -1e-15 }).zeros).toContain('exp(')
  })

  it('rejects degenerate scales, unknown families and foreign modes in saved notes', () => {
    for (const invalid of [{ a: 0 }, { b: 0 }, { b: -6 }, { family: 'constructor' }, { inner: 'pow' },
      { mode: 'test' }, { u: 12 }, { branch: 'both' }]) {
      const setup = { ...transform, ...invalid } as Transform
      expect(readLab('transform', writeLab({ setup, records: [] }))).toBeNull()
    }
  })
})

describe('composition and inverse functions', () => {
  const compose = (family: Family, inner: Family, u = 1) => transformModel({ ...transform, mode: 'compose', family, inner, u })

  it('applies the inner function first and preserves its domain even after cancellation', () => {
    const left = compose('square', 'sqrt', -2), right = compose('sqrt', 'square', -2)
    expect(left.domain).toBe('[0, ∞)')
    expect(left.q.y).toBeNaN()
    expect(right).toMatchObject({ domain: 'ℝ', range: '[0, ∞)', p: { x: -2, y: 4 }, q: { x: -2, y: 2 } })
    const hole = compose('reciprocal', 'reciprocal', 0)
    expect(hole).toMatchObject({
      domain: 'ℝ ∖ {0}', range: 'ℝ ∖ {0}', zeros: '∅', vertical: [], holes: [{ x: 0, y: 0 }], breaks: [0]
    })
    expect(hole.g(0)).toBeNaN()
    expect(hole.g(1e-15)).toBeCloseTo(1e-15, 25)
    expect(compose('exp', 'log')).toMatchObject({ domain: '(0, ∞)', range: '(0, ∞)', holes: [{ x: 0, y: 0 }] })
    expect(compose('log', 'exp')).toMatchObject({ domain: 'ℝ', range: 'ℝ', zeros: '{0}', holes: [] })
  })

  it('distinguishes poles, missing endpoints and bounded oscillations', () => {
    const log = compose('reciprocal', 'log')
    expect(log).toMatchObject({ domain: '(0, ∞) ∖ {1}', vertical: [1], horizontal: [0], holes: [{ x: 0, y: 0 }] })
    const wave = compose('sin', 'reciprocal')
    expect(wave).toMatchObject({ breaks: [0], vertical: [], holes: [], horizontal: [0] })
    expect(wave.g(1e-15)).toBe(Math.sin(1 / 1e-15))
    const csc = compose('reciprocal', 'sin')
    expect(csc.vertical).toContain(11 * Math.PI)
    expect(csc.g(11 * Math.PI)).toBeNaN()
    expect(csc.g(1e-15)).toBe(1 / Math.sin(1e-15))
    expect(compose('log', 'sin')).toMatchObject({ range: '(−∞, 0]', zeros: 'π/2 + 2kπ, k ∈ ℤ' })
    expect(compose('exp', 'reciprocal')).toMatchObject({ range: '(0, ∞) ∖ {1}', vertical: [0], horizontal: [1] })
  })

  it('restricts non-injective families before reflecting and swaps domain with range', () => {
    for (const family of families) {
      const branch = family === 'abs' || family === 'square' ? 'negative' : 'positive'
      const { f, g, p, q } = transformModel({ ...transform, family, mode: 'inverse', branch, u: branch === 'negative' ? -1 : 1 })
      expect(q).toEqual({ x: p.y, y: p.x })
      expect(g(q.x)).toBeCloseTo(q.y, 10)
      if (branch === 'negative') expect(f(1)).toBeNaN()
    }
    const principal = transformModel({ ...transform, mode: 'inverse', family: 'sin' })
    expect(principal).toMatchObject({ domain: '[−1, 1]', range: '[−π/2, π/2]' })
    expect(principal.f(Math.PI)).toBeNaN()
    expect(principal.g(1)).toBe(Math.PI / 2)
    expect(transformModel({ ...transform, mode: 'inverse', family: 'sqrt' }).g(-1)).toBeNaN()
  })

  it('records all compositions in one rectangular Markdown table, including absolute values and gaps', () => {
    const records = families.flatMap(family => families.map(inner =>
      ({ ...transform, family, inner, mode: 'compose' as const, u: 0 })))
    const data = { setup: transform, records }
    expect(readLab('transform', writeLab(data))).toEqual(data)
    const table = labMarkdown(records, createTranslator('zh-CN'))
    expect(table).not.toMatch(/undefined|Infinity|NaN/)
    expect(table).toContain('∣x∣')
    const rows = table.split('\n').slice(2)
    expect(rows.every(row => row.split('|').length === rows[0].split('|').length)).toBe(true)
  })
})
