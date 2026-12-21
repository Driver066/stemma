import { describe, expect, it } from 'vitest'
import { calculate, CalcError, equationLatex } from '../../src/shared/calculator'
import type { Context } from '../../src/shared/calculator'

const context = (): Context => ({ angle: 'rad', ans: null, variables: new Map() })
const value = (input: string): number => calculate(input, context()).value

function failure(input: string): string {
  try {
    calculate(input, context())
  } catch (error) {
    if (error instanceof CalcError) return error.code
    throw error
  }
  return 'none'
}

describe('calculator statistics', () => {
  it('marks probabilities rounded to fewer digits in the copied equation', () => {
    expect(equationLatex(calculate('binomcdf(10,0.3,3)', context()))).toContain(' = 0.6496107184')
    expect(equationLatex(calculate('binomcdf(17,0.23,4)', context()))).toContain('\\approx 0.650008568')
  })

  it('takes a distribution as the first argument', () => {
    expect(value('cdf(N(0,1), 1.96)')).toBeCloseTo(0.975002, 5)
    expect(value('cdf(N(0,1), -1.96, 1.96)')).toBeCloseTo(0.950004, 5)
    expect(value('sf(N(0,1), 1.645)')).toBeCloseTo(0.05, 3)
    expect(value('quantile(N(0,1), 0.975)')).toBeCloseTo(1.959964, 5)
    expect(value('quantile(t(5), 0.975)')).toBeCloseTo(2.570582, 5)
    expect(value('pdf(Bin(10, 0.3), 3)')).toBeCloseTo(0.266828, 5)
    expect(value('cdf(Binom(10, 0.3), 3)')).toBeCloseTo(0.649611, 5)
    expect(value('pmf(Pois(4), 2)')).toBeCloseTo(0.146525, 5)
    expect(value('cdf(Exp(2), 1)')).toBeCloseTo(1 - Math.exp(-2), 9)
    expect(value('mean(Gamma(3, 2))')).toBeCloseTo(1.5, 9)
    expect(value('var(Bin(10, 0.3))')).toBeCloseTo(2.1, 9)
    expect(value('sd(N(5, 4))')).toBeCloseTo(2, 9)
  })

  it('has the TI-84 style functions', () => {
    expect(value('normalcdf(-1.96, 1.96)')).toBeCloseTo(0.950004, 5)
    expect(value('normalcdf(90, 110, 100, 10)')).toBeCloseTo(0.682689, 5)
    expect(value('invNorm(0.975)')).toBeCloseTo(1.959964, 5)
    expect(value('invT(0.975, 5)')).toBeCloseTo(2.570582, 5)
    expect(value('tcdf(-2, 2, 10)')).toBeCloseTo(0.926612, 5)
    expect(value('chi2cdf(0, 9.4877, 4)')).toBeCloseTo(0.95, 4)
    expect(value('binompdf(10, 0.3, 3)')).toBeCloseTo(0.266828, 5)
    expect(value('binomcdf(10, 0.3, 3)')).toBeCloseTo(0.649611, 5)
    expect(value('poissoncdf(4, 2)')).toBeCloseTo(0.238103, 5)
  })

  it('gives upper-tail critical values', () => {
    expect(value('zcrit(0.025)')).toBeCloseTo(1.959964, 5)
    // From α itself, however small.
    expect(value('zcrit(1e-20)')).toBeCloseTo(9.262340, 5)
    expect(value('chi2crit(1e-20, 4)')).toBeGreaterThan(90)
    expect(value('tcrit(1e-20, 5)')).toBeGreaterThan(1000)
    expect(value('Fcrit(1e-20, 3, 10)')).toBeGreaterThan(1000)
    // σ, not σ²: a negative one is no distribution.
    expect(failure('normalpdf(0, 0, -1)')).toBe('domain')
    expect(failure('normalcdf(-1, 1, 0, -1)')).toBe('domain')
    expect(failure('invNorm(0.975, 0, -1)')).toBe('domain')
    expect(value('tcrit(0.025, 5)')).toBeCloseTo(2.570582, 5)
    expect(value('chi2crit(0.05, 4)')).toBeCloseTo(9.487729, 5)
    expect(value('Fcrit(0.05, 3, 10)')).toBeCloseTo(3.708265, 5)
  })

  it('summarises a list of numbers', () => {
    expect(value('mean(2, 4, 4, 4, 5, 5, 7, 9)')).toBe(5)
    expect(value('median(1, 3, 2, 4)')).toBe(2.5)
    // exp and gamma are the calculator's functions here; Exp and Gamma the distributions.
    expect(value('mean(exp(1))')).toBeCloseTo(Math.E, 12)
    expect(value('mean(exp(1), exp(2))')).toBeCloseTo((Math.E + Math.E ** 2) / 2, 12)
    expect(value('mean(gamma(3))')).toBeCloseTo(2, 12)
    expect(value('mean(Exp(2))')).toBeCloseTo(0.5, 12)
    expect(value('pvar(2, 4, 4, 4, 5, 5, 7, 9)')).toBe(4)
    expect(value('var(2, 4, 4, 4, 5, 5, 7, 9)')).toBeCloseTo(32 / 7, 12)
    expect(value('psd(2, 4, 4, 4, 5, 5, 7, 9)')).toBe(2)
    expect(value('sum(1, 2, 3)')).toBe(6)
  })

  it('refuses a distribution where a number belongs', () => {
    expect(failure('N(0,1) + 1')).not.toBe('none')
    expect(failure('cdf(N(0,-1), 1)')).not.toBe('none')
    expect(failure('quantile(N(0,1), 1.5)')).not.toBe('none')
  })

  it('writes the input as LaTeX', () => {
    expect(calculate('cdf(N(0,1), 1.96)', context()).latex).toBe('\\operatorname{cdf}\\left(\\mathcal{N}\\left(0, 1\\right), 1.96\\right)')
    expect(calculate('quantile(chi2(4), 0.95)', context()).latex).toContain('\\chi^2_{4}')
    // The discrete uniform keeps its own name, which plots read back as discrete.
    expect(calculate('pdf(DU(1,6), 3)', context()).latex).toContain('\\operatorname{DU}')
  })
})
