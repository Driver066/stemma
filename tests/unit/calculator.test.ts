import { describe, expect, it } from 'vitest'
import { calculate, CalcError, CONSTANTS, equationLatex, exactForm, formatNumber, hintsFor } from '../../src/shared/calculator'
import type { AngleUnit, Context, Variable } from '../../src/shared/calculator'
import { evaluateMath } from '../../src/shared/formulas/calculate'

function context(angle: AngleUnit = 'deg', variables: Record<string, number> = {}, ans: number | null = null): Context {
  const exact = (value: number): Variable => ({ value, exact: Number.isInteger(value) })
  return {
    angle,
    ans: ans === null ? null : exact(ans),
    variables: new Map(Object.entries(variables).map(([name, value]) => [name, exact(value)]))
  }
}

const value = (input: string, given = context()): number => calculate(input, given).value

function failure(input: string, given = context()): string {
  try {
    calculate(input, given)
  } catch (error) {
    if (error instanceof CalcError) return `${error.code}${error.detail ? ` ${error.detail}` : ''}`
    throw error
  }
  return 'none'
}

describe('the calculator', () => {
  it('works out arithmetic with the usual order', () => {
    expect(value('1 + 2 * 3')).toBe(7)
    expect(value('(1 + 2) × 3')).toBe(9)
    expect(value('2^3^2')).toBe(512)
    expect(value('-2^2')).toBe(-4)
    expect(value('2^-1')).toBe(0.5)
    expect(value('2**10')).toBe(1024)
    expect(value('7 ÷ 2 − 1')).toBe(2.5)
    expect(value('10 mod 3')).toBe(1)
    expect(value('-7 mod 3')).toBe(2)
    expect(value('50%')).toBe(0.5)
    expect(value('3²')).toBe(9)
    expect(value('2³')).toBe(8)
  })

  it('reads products written together, and brackets left open at the end', () => {
    expect(value('2(3)(4)')).toBe(24)
    expect(value('2π')).toBeCloseTo(2 * Math.PI)
    expect(value('πr²', context('deg', { r: 2 }))).toBeCloseTo(4 * Math.PI)
    expect(value('2x', context('deg', { x: 3 }))).toBe(6)
    expect(value('1/2x', context('deg', { x: 3 }))).toBe(1.5)
    expect(value('(2+3')).toBe(5)
    expect(value('sqrt(2*8')).toBe(4)
    expect(value('|−3| + 2|x|', context('deg', { x: -1 }))).toBe(5)
  })

  it('treats each mixed number as one factor and shows the sum explicitly', () => {
    expect(equationLatex(calculate('-2 1/3', context()))).toBe('-\\left(2 + \\frac{1}{3}\\right) = -\\frac{7}{3}')
    expect(value('2 1/3+1 1/2')).toBeCloseTo(23 / 6, 12)
    expect(value('(27 1/2 - 9 3/4)/2')).toBe(8.875)
    expect(value('1 1/2^2')).toBe(2.25)
    expect(value('(-1 1/2)^2')).toBe(2.25)
    expect(value('2 1/3x', context('deg', { x: 3 }))).toBe(7)
    expect(value('2×1/3')).toBe(2 / 3)
    expect(value('2(1/3)')).toBe(2 / 3)
    expect(value('a = 2 1/3')).toBe(7 / 3)
    expect(failure('2 1/0')).toBe('divide-by-zero')
    expect(failure('1 234+56')).toBe('number-gap')
    expect(failure('1 234/567')).toBe('number-gap')
    expect(failure('2 3/2')).toBe('number-gap')
  })

  it('reads pasted fractions and full-width arithmetic without changing superscripts or function arguments', () => {
    expect(value('1½ + 2 ¼')).toBe(3.75)
    expect(value('½ + ¼')).toBe(0.75)
    expect(value('1⁄2+1⁄4')).toBe(0.75)
    expect(value('３６÷（２＋４）')).toBe(6)
    expect(value('２² × ２５％')).toBe(1)
    expect(value('mean(１，２，３)')).toBe(2)
  })

  it('keeps left-to-right division, ordinary percentages and the empty-product convention visible', () => {
    expect(value('2/3÷4/5')).toBe(1 / 30)
    expect(value('8/4/2')).toBe(1)
    expect(value('200-15%')).toBe(199.85)
    expect(value('0^0')).toBe(1)
    expect(hintsFor('2/3÷4/5', context())).toEqual([{ kind: 'divide-fraction' }])
    expect(hintsFor('2/3÷(4/5)', context())).toEqual([])
    expect(hintsFor('200-15%', context())).toEqual([{ kind: 'percent-base' }])
    expect(hintsFor('200*(1-15%)', context())).toEqual([])
    expect(hintsFor('0^0', context())).toEqual([{ kind: 'zero-power-zero' }])
  })

  it('distinguishes combinations from an electrical unit or a named variable', () => {
    expect(failure('5C2')).toBe('combination-or-unit 5C2')
    expect(failure('2+10C3')).toBe('combination-or-unit 10C3')
    expect(value('5C2', context('deg', { C2: 4 }))).toBe(20)
    expect(value('nCr(5,2)')).toBe(10)
    expect(value('5 C2')).toBe(value('5 C^2'))
    expect(value('5C²')).toBe(value('5 C^2'))
    expect(value('5C2 to C2')).toBe(5)
  })

  it('explains the constant reading while preserving variables and explicit units', () => {
    expect(hintsFor('5 g + 3 g', context())).toEqual([{ kind: 'gravity' }])
    expect(hintsFor('5 h + 2 h', context())).toEqual([{ kind: 'planck' }])
    expect(hintsFor('5 g + 3 g to g', context())).toEqual([])
    expect(hintsFor('5g', context('deg', { g: 1 }))).toEqual([])
    expect(hintsFor('h*c', context())).toEqual([])
    expect(value('5 g + 3 g to g')).toBe(8)
    expect(value('5 h + 2 h to h')).toBe(7)
    expect(value('5 gram')).toBe(0.005)
    expect(value('5 hr')).toBe(18000)
  })

  it('copies the physical constants it actually used into notes, keeping symbols in the preview', () => {
    const outcome = calculate('5 g + 3 g', context())
    expect(outcome.latex).toBe('5g + 3g')
    const note = equationLatex(outcome)
    expect(note).toContain('9.80665')
    expect(evaluateMath(note, new Map())).toMatchObject({ kind: 'check', equal: true })
    expect(equationLatex(calculate('h*c', context()))).toContain('6.62607015 \\times 10^{-34}')
    expect(equationLatex(calculate('g_n * 70 kg to lbf', context()))).toContain('9.80665\\,\\mathrm{m}/\\mathrm{s}^{2}')
    expect(equationLatex(calculate('5g', context('deg', { g: 3 })))).toBe('5g = 15')
    expect(equationLatex(calculate('5 g to g', context()))).toBe('5\\,\\mathrm{g} = 5\\,\\mathrm{g}')
  })

  it('reads numbers in powers of ten', () => {
    expect(value('1.5e3')).toBe(1500)
    expect(value('6.02E23 * 2')).toBeCloseTo(1.204e24, -18)
    expect(value('2e')).toBeCloseTo(2 * Math.E)
    expect(value('.5 + 1')).toBe(1.5)
  })

  it('takes angles in degrees or radians, and 30° in degrees either way', () => {
    expect(value('sin(30)')).toBe(0.5)
    expect(value('2sin 30 + 1')).toBe(2)
    expect(value('cos(90)')).toBe(0)
    expect(value('sin(180)')).toBe(0)
    expect(value('tan(45)')).toBe(1)
    expect(value('asin(1)')).toBe(90)
    expect(value('atan2(1, 1)')).toBe(45)
    expect(value('sin(π/6)', context('rad'))).toBe(0.5)
    expect(value('sin(π)', context('rad'))).toBe(0)
    expect(value('cos(60°)', context('rad'))).toBe(0.5)
    expect(value('asin(1)', context('rad'))).toBeCloseTo(Math.PI / 2)
    expect(failure('tan(90)')).toBe('domain tan')
  })

  it('knows the usual functions', () => {
    expect(value('√16')).toBe(4)
    expect(value('∛-8')).toBe(-2)
    expect(value('(-8)^(1/3)')).toBe(-2)
    expect(value('root(32, 5)')).toBe(2)
    expect(value('log(1000)')).toBe(3)
    expect(value('log(8, 2)')).toBe(3)
    expect(value('log2(1024)')).toBe(10)
    expect(value('ln(e^2)')).toBe(2)
    expect(value('5!')).toBe(120)
    expect(value('0.5!')).toBeCloseTo(Math.sqrt(Math.PI) / 2, 10)
    expect(value('nCr(5, 2)')).toBe(10)
    expect(value('nPr(5, 2)')).toBe(20)
    expect(value('gcd(12, 18)')).toBe(6)
    expect(value('lcm(4, 6)')).toBe(12)
    expect(value('round(3.14159, 2)')).toBe(3.14)
    expect(value('sinx', context('rad', { x: 0 }))).toBe(0)
  })

  it('goes on from the last result, and gives variables values', () => {
    expect(value('×2', context('deg', {}, 10))).toBe(20)
    expect(value('^2', context('deg', {}, 10))).toBe(100)
    expect(value('Ans + 1', context('deg', {}, 10))).toBe(11)
    expect(failure('Ans')).toBe('no-ans')
    const outcome = calculate('v0 = 2 * 3', context())
    expect(outcome.assigns).toBe('v0')
    expect(outcome.value).toBe(6)
    expect(outcome.latex).toBe('v_0 = 2 \\cdot 3')
    expect(failure('pi = 3')).toBe('reserved pi')
    expect(failure('sin = 3')).toBe('reserved sin')
  })

  it('knows physical constants, which variables hide', () => {
    const outcome = calculate('h * c', context())
    expect(outcome.value).toBeCloseTo(1.986445857e-25, 33)
    expect(outcome.constants.map((constant) => constant.name)).toEqual(['h', 'c'])
    expect(outcome.exact).toBe(false)
    expect(value('m g h', context('deg', { m: 2, g: 10, h: 3 }))).toBe(60)
    expect(value('k_B * 300')).toBeCloseTo(4.141947e-21, 27)
    expect(value('ε0')).toBe(8.8541878188e-12)
  })

  it('knows every inverse hyperbolic name, rather than splitting one into a function and a constant', () => {
    // arcsinh was once read as arcsin h, h the Planck constant.
    expect(value('arcsinh(1)')).toBeCloseTo(Math.asinh(1), 12)
    expect(value('arcsinh 1')).toBeCloseTo(Math.asinh(1), 12)
    expect(value('arsinh(1)')).toBeCloseTo(Math.asinh(1), 12)
    expect(value('arccosh(2)')).toBeCloseTo(Math.acosh(2), 12)
    expect(value('arctanh(0.5)')).toBeCloseTo(Math.atanh(0.5), 12)
    expect(calculate('arcsinh(1)', context()).constants).toEqual([])
    expect(calculate('arcsinh(1)', context()).latex).toBe('\\operatorname{arsinh}\\left(1\\right)')
    expect(value('arccoth(2)')).toBeCloseTo(Math.atanh(0.5), 12)
    expect(value('arsech(0.5)')).toBeCloseTo(Math.acosh(2), 12)
    expect(value('arccsch(2)')).toBeCloseTo(Math.asinh(0.5), 12)
    // 1/x would be ∞ on the way.
    expect(value('asech(1e-310)')).toBeCloseTo(714.494526, 5)
    expect(value('acsch(1e-310)')).toBeCloseTo(714.494526, 5)
    expect(value('acsch(-1e-310)')).toBeCloseTo(-714.494526, 5)
    expect(failure('arctanh(1)')).toBe('domain atanh')
    expect(failure('arcoth(0.5)')).toBe('domain acoth')
  })

  it('knows sech, csch, coth and arcsec, arccsc, arccot', () => {
    expect(value('sech(1)')).toBeCloseTo(1 / Math.cosh(1), 12)
    expect(value('csch(1)')).toBeCloseTo(1 / Math.sinh(1), 12)
    expect(value('coth(1)')).toBeCloseTo(1 / Math.tanh(1), 12)
    expect(failure('coth(0)')).toBe('domain coth')
    // cosh 720 is ∞, but sech 720 is not 0.
    expect(value('sech(720) * 1e308')).toBeCloseTo(4.0644616e-5, 12)
    expect(value('csch(-720) * 1e308')).toBeCloseTo(-4.0644616e-5, 12)
    expect(value('sech(3)')).toBeCloseTo(1 / Math.cosh(3), 15)
    expect(value('csch(3)')).toBeCloseTo(1 / Math.sinh(3), 15)
    expect(value('arcsec(2)')).toBeCloseTo(60, 10)
    expect(value('arccsc(2)')).toBeCloseTo(30, 10)
    expect(value('arccot(1)')).toBeCloseTo(45, 10)
    expect(value('arccot(-1)')).toBeCloseTo(-45, 10)
    expect(value('arccot(0)')).toBeCloseTo(90, 10)
    expect(value('arcsec(2)', context('rad'))).toBeCloseTo(Math.PI / 3, 12)
    expect(failure('arcsec(0.5)')).toBe('domain asec')
    expect(value('cosec 30')).toBeCloseTo(2, 12)
    expect(value('sgn(-3)')).toBe(-1)
    expect(calculate('arcsec(2)', context()).latex).toBe('\\operatorname{arcsec}\\left(2\\right)')
  })

  it('does not split a function off a measured constant', () => {
    // sin c, of the speed of light, is no reading anyone means.
    expect(failure('sinc')).toBe('unknown sinc')
    // A variable is another matter: sinx is sin x, and sinh with h given a value is still sinh.
    expect(value('sinx', context('deg', { x: 30 }))).toBeCloseTo(0.5, 12)
    expect(value('sinh(1)', context('deg', { h: 3 }))).toBeCloseTo(Math.sinh(1), 12)
    expect(value('sinc', context('deg', { c: 30 }))).toBeCloseTo(0.5, 12)
    // And a square root of a quantity is fine: √g.
    expect(value('sqrtg')).toBeCloseTo(Math.sqrt(9.80665), 12)
  })

  it('says what is wrong', () => {
    expect(failure('')).toBe('empty')
    expect(failure('3 +')).toBe('syntax')
    expect(failure('3 + )')).toBe('syntax )')
    expect(failure('1/0')).toBe('divide-by-zero')
    expect(failure('sqrt(-1)')).toBe('domain sqrt')
    expect(failure('ln(0)')).toBe('domain ln')
    expect(failure('asin(2)')).toBe('domain asin')
    expect(failure('171!')).toBe('overflow')
    expect(failure('nCr(5.5, 2)')).toBe('not-integer nCr')
    expect(failure('log(1, 2, 3)')).toBe('arguments log')
    expect(failure('foo + 1')).toBe('unknown foo')
    // Digits after a name are part of it, not a product that would quietly be 0.
    expect(failure('x0 * 2', context('deg', { x: 3 }))).toBe('unknown x0')
    expect(failure('3 $ 4')).toBe('syntax $')
  })

  it('writes the calculation out plainly and as LaTeX', () => {
    expect(calculate('2sin30+sqrt(2)', context()).shown).toBe('2 × sin(30) + √(2)')
    expect(calculate('2sin30+sqrt(2)', context()).latex).toBe('2\\sin\\left(30^\\circ\\right) + \\sqrt{2}')
    expect(calculate('sin(-30)', context()).latex).toBe('\\sin\\left(-30^\\circ\\right)')
    expect(calculate('sin(30)', context('rad')).latex).toBe('\\sin\\left(30\\right)')
    expect(calculate('1 - (2 - 3)', context()).shown).toBe('1 − (2 − 3)')
    expect(calculate('2πr', context('deg', { r: 1 })).latex).toBe('2\\pi r')
    expect(calculate('nCr(5,2) + log(8,2)', context()).latex).toBe('\\binom{5}{2} + \\log_{2}\\left(8\\right)')
    expect(calculate('Ans * 2', context('deg', {}, -3)).latex).toBe('\\left(-3\\right) \\cdot 2')
    expect(calculate('1.5e-3 * 2', context()).latex).toBe('1.5 \\times 10^{-3} \\cdot 2')
  })
})

describe('results', () => {
  it('are shown to ten digits, very large and small ones in powers of ten', () => {
    expect(formatNumber(0.1 + 0.2).shown).toBe('0.3')
    expect(formatNumber(1 / 3).shown).toBe('0.3333333333')
    expect(formatNumber(-2.5).shown).toBe('−2.5')
    expect(formatNumber(1.5e-7)).toMatchObject({ plain: '1.5e-7', shown: '1.5 × 10⁻⁷', latex: '1.5 \\times 10^{-7}' })
    expect(formatNumber(6.02e23).shown).toBe('6.02 × 10²³')
    expect(formatNumber(123456).shown).toBe('123456')
  })

  it('come as a fraction, or a fraction of π, when they are one', () => {
    expect(exactForm(0.5, true)?.shown).toBe('1/2')
    expect(exactForm(-2 / 3, true)?.latex).toBe('-\\frac{2}{3}')
    // From decimals, a fraction says no more.
    expect(exactForm(0.3, false)).toBeNull()
    expect(exactForm(3, true)).toBeNull()
    expect(exactForm(Math.PI / 2, false)?.shown).toBe('π/2')
    expect(exactForm((-3 * Math.PI) / 4, false)?.latex).toBe('-\\frac{3\\pi}{4}')
    expect(exactForm(Math.SQRT2, false)).toBeNull()
  })

  it('go into a note with = or ≈', () => {
    const latex = (input: string, given = context()): string => equationLatex(calculate(input, given))
    expect(latex('1/3 + 1/6')).toBe('\\frac{1}{3} + \\frac{1}{6} = \\frac{1}{2}')
    expect(latex('1/7')).toBe('\\frac{1}{7} \\approx 0.1428571429')
    expect(latex('sqrt(2)')).toBe('\\sqrt{2} \\approx 1.414213562')
    expect(latex('0.1 + 0.2')).toBe('0.1 + 0.2 = 0.3')
    expect(latex('asin(1)', context('rad'))).toBe('\\arcsin\\left(1\\right) = \\frac{\\pi}{2}')
    expect(latex('x = 3')).toBe('x = 3')
    expect(latex('x = 2*3')).toBe('x = 2 \\cdot 3 = 6')
    expect(latex('5')).toBe('5')
  })
})

describe('hints about the angle unit', () => {
  it('point out π in degrees and 30 in radians', () => {
    expect(hintsFor('sin(π/6)', context('deg'))).toEqual([{ kind: 'pi-in-degrees' }])
    expect(hintsFor('sin(30)', context('rad'))).toEqual([{ kind: 'degrees-in-radians', angle: '30' }])
    expect(hintsFor('sin(30)', context('deg'))).toEqual([])
    expect(hintsFor('sin(1.2)', context('rad'))).toEqual([])
    expect(hintsFor('sin(30°)', context('rad'))).toEqual([])
    expect(hintsFor('2π', context('deg'))).toEqual([])
  })
})

describe('the examples of the sandbox and the manual', () => {
  it('work out as they say', () => {
    expect(value('1/2 m v^2', context('deg', { m: 2, v: 3 }))).toBe(9)
    expect(value('×3', context('deg', {}, value('2sin(30) + √2')))).toBeCloseTo(3 * (1 + Math.SQRT2))
    expect(exactForm(value('1/3 + 1/6'), calculate('1/3 + 1/6', context()).exact)?.shown).toBe('1/2')
    expect(value('root(32, 5)')).toBe(2)
  })
})

describe('cases the review found', () => {
  it('reads superscript digits together as one power', () => {
    expect(value('10²⁴')).toBe(1e24)
    expect(value('2²³')).toBe(8388608)
    expect(value('x²', context('deg', { x: 3 }))).toBe(9)
    expect(value('-2²')).toBe(-4)
  })

  it('checks the arguments of a function written with empty brackets', () => {
    expect(failure('sin()')).toBe('arguments sin')
    expect(hintsFor('sin()', context('rad'))).toEqual([])
  })

  it('puts a number in powers of ten in brackets under a power', () => {
    expect(value('2e2^2')).toBe(40000)
    expect(calculate('2e2^2', context()).latex).toBe('\\left(2 \\times 10^{2}\\right)^{2}')
    expect(calculate('2e2^2', context()).shown).toBe('(2×10^2)^2')
  })

  it('writes ≈ for a result rounded away, however few digits are left', () => {
    expect(equationLatex(calculate('1 + 1/10000000000', context()))).toBe('1 + \\frac{1}{10000000000} \\approx 1')
    expect(formatNumber(1 + 1e-10).whole).toBe(false)
    expect(formatNumber(0.1 + 0.2).whole).toBe(true)
  })

  it('works out large gamma values and fractional factorials', () => {
    expect(value('gamma(150)') / value('149!')).toBeCloseTo(1, 10)
    expect(Number.isFinite(value('149.5!'))).toBe(true)
    expect(failure('gamma(200)')).toBe('overflow')
  })

  it('keeps small remainders of large divisors', () => {
    expect(value('1 mod 1e20')).toBe(1)
    expect(value('3 mod 1e16')).toBe(3)
    expect(value('-7 mod 3')).toBe(2)
    expect(value('7 mod -3')).toBe(-2)
  })

  it('stops counting arrangements once they are too many', () => {
    const start = Date.now()
    expect(failure('nPr(1e10, 1e10)')).toBe('overflow')
    expect(failure('nCr(1e10, 5e9)')).toBe('overflow')
    expect(Date.now() - start).toBeLessThan(500)
  })

  it('keeps the sine of a small angle', () => {
    expect(value('sin(1e-16)/1e-16', context('rad'))).toBeCloseTo(1, 12)
    expect(value('sin(π)', context('rad'))).toBe(0)
    expect(value('cos(π/2)', context('rad'))).toBe(0)
  })
})

describe('cases the second review found', () => {
  it('puts an angle in powers of ten in brackets before the degree sign', () => {
    expect(calculate('sin(1e2)', context()).latex).toBe('\\sin\\left(\\left(1 \\times 10^{2}\\right)^\\circ\\right)')
  })

  it('works out combinations whose product on the way would overflow', () => {
    expect(value('nCr(1024, 512)')).toBeCloseTo(4.481254552e306, -297)
    expect(value('nCr(10, 3)')).toBe(120)
    expect(failure('nCr(2000, 1000)')).toBe('overflow')
  })

  it('keeps the brackets of a remainder that is multiplied', () => {
    const outcome = calculate('2*(3 mod 2)', context())
    expect(outcome.value).toBe(2)
    expect(outcome.shown).toBe('2 × (3 mod 2)')
    expect(outcome.latex).toBe('2 \\cdot \\left(3 \\bmod 2\\right)')
  })

  it('writes Ans exactly where it can, and with ≈ where it is rounded', () => {
    const third = { value: 1 / 3, exact: true }
    expect(equationLatex(calculate('Ans * 3', { ...context(), ans: third }))).toBe('\\left(\\frac{1}{3}\\right) \\cdot 3 = 1')
    const root = { value: Math.SQRT2, exact: false }
    expect(equationLatex(calculate('Ans^2', { ...context(), ans: root }))).toBe('1.414213562^{2} \\approx 2')
  })
})

describe('cases the third review found', () => {
  it('knows only its own functions', () => {
    expect(failure('toString(1)')).toBe('unknown toString')
    expect(failure('constructor(1)')).toBe('unknown constructor')
  })

  it('gives up on a long name it cannot split, quickly', () => {
    const start = Date.now()
    expect(failure(`${'x'.repeat(60)}z`, context('deg', { x: 1, xx: 2 }))).toMatch(/^unknown/)
    expect(Date.now() - start).toBeLessThan(200)
    expect(value('xxx', context('deg', { x: 2, xx: 3 }))).toBe(6)
  })

  it('works out the lcm of large numbers', () => {
    expect(value('lcm(1e160, 1e160)')).toBe(1e160)
    expect(value('lcm(4, 6)')).toBe(12)
  })

  it('marks a whole angle in degrees, not only a number', () => {
    expect(calculate('sin(30+60)', context()).latex).toBe('\\sin\\left(\\left(30 + 60\\right)^\\circ\\right)')
    expect(calculate('sin(x)', context('deg', { x: 30 })).latex).toBe('\\sin\\left(x^\\circ\\right)')
    expect(calculate('sin(30°)', context()).latex).toBe('\\sin\\left(30^\\circ\\right)')
    expect(calculate('sin(x)', context('rad', { x: 1 })).latex).toBe('\\sin\\left(x\\right)')
  })

  it('keeps a sign before a fraction', () => {
    expect(calculate('2(3/4)', context()).latex).toBe('2 \\cdot \\frac{3}{4}')
  })
})

describe('cases the fourth review found', () => {
  it('rounds without overflowing on the way', () => {
    expect(value('round(1.005,2)')).toBe(1.01)
    expect(value('round(2.675,2)')).toBe(2.68)
    expect(value('round(-1.005,2)')).toBe(-1.01)
    expect(value('round(-2.5)')).toBe(-3)
    expect(value('round(1.004999999999,2)')).toBe(1)
    expect(value('round(1.005e4,-2)')).toBe(10100)
    expect(value('round(1e-310,310)')).toBe(1e-310)
    expect(value('round(0.05,1)')).toBe(0.1)
    expect(value('round(1e308, 2)')).toBe(1e308)
    expect(value('round(1, 309)')).toBe(1)
    expect(value('round(1234, -2)')).toBe(1200)
  })

  it('writes the result of an inverse function in degrees as an angle', () => {
    const latex = (input: string, given = context()): string => equationLatex(calculate(input, given))
    expect(latex('asin(1)')).toBe('\\arcsin\\left(1\\right) = 90^\\circ')
    expect(latex('2acos(0)')).toBe('2\\arccos\\left(0\\right) = 180^\\circ')
    expect(latex('atan2(1, 1)')).toBe('\\operatorname{atan2}\\left(1, 1\\right) = 45^\\circ')
    expect(latex('sin(asin(0.5))')).toBe('\\sin\\left(\\arcsin\\left(0.5\\right)\\right) = 0.5')
    expect(latex('30°')).toBe('30^\\circ')
    expect(latex('asin(1)', context('rad'))).toBe('\\arcsin\\left(1\\right) = \\frac{\\pi}{2}')
    expect(calculate('asin(1)/asin(1)', context()).degrees).toBe(false)
  })
})

describe('cases the fifth review found', () => {
  it('reflects gamma without overflowing on the way', () => {
    expect(value('gamma(-171.5)')).toBeCloseTo(1.9316265431712e-310, 320)
    expect(value('gamma(-171.5)') * 1e308).toBeCloseTo(0.019316265431712, 8)
    expect(value('gamma(-0.5)')).toBeCloseTo(-2 * Math.sqrt(Math.PI), 10)
    expect(value('gamma(0.5)')).toBeCloseTo(Math.sqrt(Math.PI), 12)
  })

  it('puts a result in powers of ten in brackets before its degree sign', () => {
    expect(equationLatex(calculate('asin(1)*1e20', context()))).toBe(
      '\\arcsin\\left(1\\right) \\cdot 1 \\times 10^{20} = \\left(9 \\times 10^{21}\\right)^\\circ'
    )
  })
})

describe('cases the sixth review found', () => {
  it('gives a fraction only when it is the value', () => {
    expect(exactForm(1 / 3 + 1e-12, true)).toBeNull()
    expect(exactForm(1 / 3, true)?.shown).toBe('1/3')
    expect(exactForm(Math.PI / 4 + 1e-12, false)).toBeNull()
    expect(exactForm((3 * Math.PI) / 4, false)?.shown).toBe('3π/4')
    expect(equationLatex(calculate('1/3 + 1/1000000000000', context()))).toMatch(/ \\approx 0\.3333333333$/)
  })

  it('puts an angle in degrees in brackets before a power', () => {
    expect(equationLatex(calculate('(30°)^2', context()))).toMatch(/^\\left\(30\^\\circ\\right\)\^\{2\}/)
    expect(calculate('(30°)^2', context()).shown).toBe('(30°)^2')
    expect(equationLatex(calculate('-30°', context()))).toMatch(/^-30\^\\circ/)
  })
})

describe('cases the seventh review found', () => {
  it('takes a large angle in degrees within a turn first', () => {
    expect(value('cos(1e20)')).toBeCloseTo(0.1736481777, 9)
    expect(value('sin(1e20)')).toBeCloseTo(-0.984807753, 9)
    expect(value('sin(1e308)')).toBeCloseTo(Math.sin(((1e308 % 360) * Math.PI) / 180), 12)
    expect(value('sin(-1e-20)')).toBeLessThan(0)
    expect(value('sin(370)')).toBeCloseTo(Math.sin(Math.PI / 18), 14)
    expect(value('cos(-90)')).toBe(0)
    expect(value('sin(-30)')).toBe(-0.5)
    expect(value('tan(-45)')).toBe(-1)
  })
})

describe('cases the eighth review found', () => {
  it('turns a large angle marked in degrees into radians without overflowing', () => {
    expect(value('1e308°', context('rad'))).toBeCloseTo(1e308 * (Math.PI / 180), -300)
    expect(Number.isFinite(value('sin(1e308°)', context('rad')))).toBe(true)
    expect(value('sin(30°)', context('rad'))).toBe(0.5)
    expect(value('cos(90°)', context('rad'))).toBe(0)
  })
})

describe('constants from the constants page', () => {
  it('knows them by the names the page gives', () => {
    expect(value('ħ')).toBeCloseTo(1.0545718176461565e-34, 45)
    expect(value('hbar')).toBe(value('ħ'))
    expect(value('kB')).toBe(1.380649e-23)
    expect(value('AU')).toBe(149597870700)
    expect(value('2eV')).toBeCloseTo(3.204353268e-19, 28)
  })

  it('writes them as a calculation writes them', () => {
    const constant = (name: string) => CONSTANTS.find((entry) => entry.name === name)
    expect(constant('q_e')?.latex).toBe('q_e')
    expect(constant('eV')?.latex).toBe('\\mathrm{eV}')
    expect(constant('G')?.unit).toBe('m³/(kg·s²)')
    expect(constant('Z_0')?.unit).toBe('Ω')
    expect(constant('α_fs')?.unit).toBe('')
    expect(equationLatex(calculate('q_e', context()))).toMatch(/^q_\{?e\}? = /)
  })

  it('reads letters together as variables given values rather than a constant', () => {
    expect(value('pc', context('deg', { p: 2 }))).toBe(2 * 299792458)
    expect(value('pc')).toBe(30856775814913670)
    expect(value('kB', context('deg', { k: 3 }))).toBe(1.380649e-23)
  })
})

describe('cases the ninth review found', () => {
  it('reads every constant of the table by its own name', () => {
    for (const constant of CONSTANTS) {
      expect(() => calculate(constant.name, context()), constant.name).not.toThrow()
      expect(value(constant.name)).toBe(constant.value)
    }
    expect(value('2m_μ')).toBeCloseTo(2 * 1.883531627e-28, 37)
  })
})
