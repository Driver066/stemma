import { describe, expect, it } from 'vitest'
import { distribution, familyNamed, probabilityOf } from '../../src/shared/stats/distributions'
import type { Family } from '../../src/shared/stats/distributions'
import { normalQuantile } from '../../src/shared/stats/special'

const law = (family: Family, ...params: number[]) => distribution(family, params)!

describe('distributions', () => {
  it('match the tables', () => {
    expect(law('normal', 0, 1).quantile(0.975)).toBeCloseTo(1.959964, 6)
    expect(law('normal', 0, 1).cdf(1.645)).toBeCloseTo(0.950015, 6)
    expect(law('t', 5).quantile(0.975)).toBeCloseTo(2.570582, 5)
    expect(law('t', 30).quantile(0.95)).toBeCloseTo(1.697261, 5)
    expect(law('chisq', 4).quantile(0.95)).toBeCloseTo(9.487729, 5)
    expect(law('chisq', 10).quantile(0.025)).toBeCloseTo(3.246973, 5)
    expect(law('f', 3, 10).quantile(0.95)).toBeCloseTo(3.708265, 5)
    expect(law('binomial', 10, 0.3).cdf(3)).toBeCloseTo(0.649611, 6)
    expect(law('binomial', 10, 0.3).density(3)).toBeCloseTo(0.266828, 6)
    expect(law('poisson', 4).cdf(2)).toBeCloseTo(0.238103, 6)
    expect(law('poisson', 4).quantile(0.9)).toBe(7)
    expect(law('hypergeometric', 20, 7, 5).density(2)).toBeCloseTo(6006 / 15504, 12)
    expect(law('exponential', 2).cdf(1)).toBeCloseTo(1 - Math.exp(-2), 12)
    expect(law('gamma', 3, 2).cdf(1)).toBeCloseTo(0.323324, 6)
    expect(law('beta', 2, 3).cdf(0.5)).toBeCloseTo(0.6875, 9)
  })

  it('count trials up to a success, as the course does', () => {
    // Geo(p): the trial of the first success, from 1.
    expect(law('geometric', 0.2).density(1)).toBeCloseTo(0.2, 12)
    expect(law('geometric', 0.2).mean).toBeCloseTo(5, 12)
    // NegBin(k, p): the trial of the k-th success.
    expect(law('negbinomial', 3, 0.5).density(3)).toBeCloseTo(0.125, 12)
    expect(law('negbinomial', 3, 0.5).mean).toBeCloseTo(6, 12)
  })

  it('keep a far tail exact', () => {
    expect(law('normal', 0, 1).sf(8)).toBeCloseTo(6.22096e-16, 20)
    expect(law('normal', 0, 1).cdf(-8) / 6.22096e-16).toBeCloseTo(1, 4)
    expect(normalQuantile(1e-10)).toBeCloseTo(-6.361341, 5)
  })

  it('have the means and variances of their parameters', () => {
    const normal = law('normal', 5, 4)
    expect([normal.mean, normal.variance]).toEqual([5, 4])
    expect(law('gamma', 3, 2).variance).toBeCloseTo(0.75, 12)
    expect(law('binomial', 10, 0.3).variance).toBeCloseTo(2.1, 12)
    expect(law('uniform', 0, 2).variance).toBeCloseTo(1 / 3, 12)
    expect(law('duniform', 1, 6).mean).toBeCloseTo(3.5, 12)
  })

  it('refuse parameters that make none', () => {
    expect(distribution('normal', [0, -1])).toBeNull()
    expect(distribution('binomial', [10.5, 0.3])).toBeNull()
    expect(distribution('binomial', [10, 1.3])).toBeNull()
    expect(distribution('exponential', [0])).toBeNull()
  })

  it('add up the probability of intervals', () => {
    const z = law('normal', 0, 1)
    const outside = probabilityOf(z, [
      { from: -Infinity, fromIncluded: false, to: -1.96, toIncluded: true },
      { from: 1.96, fromIncluded: true, to: Infinity, toIncluded: false }
    ])
    expect(outside).toBeCloseTo(0.049996, 6)
    // Whole numbers: 2 ≤ X < 4 is X = 2 or 3.
    const b = law('binomial', 10, 0.3)
    expect(probabilityOf(b, [{ from: 2, fromIncluded: true, to: 4, toIncluded: false }])).toBeCloseTo(b.density(2) + b.density(3), 12)
  })

  it('know their names', () => {
    expect(familyNamed('Binom')).toBe('binomial')
    expect(familyNamed('Unif')).toBe('uniform')
    expect(familyNamed('chi2')).toBe('chisq')
    expect(familyNamed('P')).toBeUndefined()
    expect(familyNamed('P', true)).toBe('poisson')
  })
})

describe('distributions, at their edges', () => {
  it('count overlapping pieces of an event once', () => {
    const z = law('normal', 0, 1)
    const union = probabilityOf(z, [
      { from: -Infinity, fromIncluded: false, to: 0, toIncluded: false },
      { from: -Infinity, fromIncluded: false, to: 1, toIncluded: false }
    ])
    expect(union).toBeCloseTo(z.cdf(1), 12)
    const b = law('binomial', 10, 0.3)
    const pieces = probabilityOf(b, [
      { from: 1, fromIncluded: true, to: 3, toIncluded: true },
      { from: 2, fromIncluded: true, to: 4, toIncluded: true }
    ])
    expect(pieces).toBeCloseTo(b.cdf(4) - b.cdf(0), 12)
  })

  it('give certain success its one value', () => {
    const certain = law('negbinomial', 3, 1)
    expect(certain.density(3)).toBe(1)
    expect(certain.density(4)).toBe(0)
  })

  it('stay right, or give no value, for very large parameters', () => {
    const poisson = law('poisson', 1e8)
    expect(poisson.cdf(1e8)).toBeCloseTo(0.50003, 4)
    const binomial = law('binomial', 1e7, 0.5)
    expect(binomial.cdf(5e6)).toBeCloseTo(0.50013, 4)
  })

  it('find quantiles right at the edge of the support', () => {
    expect(law('beta', 0.001, 1).quantile(0.5) / 0.5 ** 1000).toBeCloseTo(1, 6)
    const near = law('beta', 0.1, 1)
    expect(near.cdf(near.quantile(1e-8)) / 1e-8).toBeCloseTo(1, 6)
  })

  it('give nothing outside the support, and no distribution past what can be counted', () => {
    expect(law('binomial', 10, 0.3).density(-100)).toBe(0)
    expect(law('binomial', 10, 0.99).density(100)).toBe(0)
    expect(law('bernoulli', 0.4).density(2)).toBe(0)
    expect(distribution('binomial', [1e16, 1])).toBeNull()
    expect(distribution('duniform', [1e16, 1e16])).toBeNull()
    expect(distribution('geometric', [1e-20])).toBeNull()
    // Ends, and within a hundredth of a standard deviation (5 × 10^5).
    expect(Math.abs(law('binomial', 1e12, 0.5).quantile(0.5) - 5e11)).toBeLessThan(5000)
  })

  it('keep a small chance of success over very many trials', () => {
    const rare = law('binomial', 1e15, 1e-17)
    expect(rare.sf(0)).toBeCloseTo(0.00995017, 7)
    expect(rare.cdf(0)).toBeCloseTo(0.99004983, 7)
  })

  it('take infinite arguments as past the ends', () => {
    expect(law('poisson', 4).cdf(Infinity)).toBe(1)
    expect(law('poisson', 4).sf(Infinity)).toBe(0)
    expect(law('negbinomial', 3, 0.4).cdf(Infinity)).toBe(1)
    expect(law('binomial', 10, 0.3).cdf(-Infinity)).toBe(0)
    expect(law('poisson', 4).cdf(1e300)).toBe(1)
  })

  it('keep the far tails of Cauchy', () => {
    const c = law('cauchy', 0, 1)
    expect(c.quantile(1e-20) / -3.1831e19).toBeCloseTo(1, 4)
    expect(c.quantile(0)).toBe(-Infinity)
    expect(c.quantile(1)).toBe(Infinity)
    expect(c.quantile(0.75)).toBeCloseTo(1, 12)
    expect(c.sf(1e16) / 3.1831e-17).toBeCloseTo(1, 4)
    expect(c.cdf(-1e16) / 3.1831e-17).toBeCloseTo(1, 4)
    expect(c.cdf(1)).toBeCloseTo(0.75, 14)
    expect(c.sf(-1)).toBeCloseTo(0.75, 14)
    expect(c.cdf(0)).toBe(0.5)
  })

  it('keep the far upper tail of F', () => {
    const f = law('f', 1, 0.1)
    expect(f.sf(2e15) / 0.143387).toBeCloseTo(1, 4)
    expect(f.cdf(2e15) + f.sf(2e15)).toBeCloseTo(1, 12)
    expect(law('f', 5, 10).sf(3.326)).toBeCloseTo(0.05, 4)
  })

  it('sum hypergeometric tails quickly, however large the population', () => {
    const small = law('hypergeometric', 20, 7, 12)
    let total = 0
    for (let k = 0; k <= 4; k++) total += small.density(k)
    expect(small.cdf(4)).toBeCloseTo(total, 12)
    expect(small.sf(4)).toBeCloseTo(1 - total, 12)
    const huge = law('hypergeometric', 2e9, 1e9, 1e8)
    const started = Date.now()
    expect(huge.cdf(5e7)).toBeCloseTo(0.5, 3)
    expect(huge.sf(5e7 + 40000)).toBeLessThan(1e-6)
    expect(Date.now() - started).toBeLessThan(1000)
  })
})
