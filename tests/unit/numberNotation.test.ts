import { describe, expect, it } from 'vitest'
import { evaluateMath } from '../../src/shared/formulas/calculate'
import { evaluate } from '../../src/shared/formulas/evaluate'
import { findMixedNumber, parseFormula, symbolName } from '../../src/shared/formulas/expression'
import { splitMath } from '../../src/shared/check/structure'
import { readSymbolic } from '../../src/shared/symbolic'

function value(latex: string, values: Record<string, number> = {}): number {
  return evaluate(parseFormula(latex)[0], new Map(Object.entries(values).map(([k, v]) => [symbolName(k), v])))
}

describe('mixed numbers and products', () => {
  it.each(['2\\frac{1}{3}', '2 \\tfrac13', '-2\\,\\dfrac{1}3', '2 1/3', '|2 1/3|', '\\lvert 2\\frac13\\rvert', '\\sin 2 1/3', '2 0/3', '2 3/2', '2 1/2^2', '3\\frac{10}{11}\\,\\mathrm{ft}'])('asks about %s before doing arithmetic', (source) => {
    expect(evaluateMath(source + '=', new Map())).toMatchObject({ kind: 'failure', near: 'ambiguousMixedNumber' })
    expect(() => readSymbolic(source)).toThrow('ambiguous mixed number')
  })
  it('points to the original spelling, including spaces and implicit braces', () => {
    const source = 'a=-23\\,\\frac14+2'
    const mixed = findMixedNumber(source)!
    expect(mixed).toMatchObject({ whole: '23', top: '1', bottom: '4' })
    expect(source.slice(mixed.from, mixed.to)).toBe('23\\,\\frac14')
    expect(findMixedNumber('-(2 1/3)')).toEqual({ from: 2, to: 7, whole: '2', top: '1', bottom: '3' })
    expect(findMixedNumber('x_{2 1/3}+5\\frac14')).toMatchObject({ whole: '5', bottom: '4' })
    expect(findMixedNumber('2.2\\frac12')).toBeNull()
  })
  it('leaves coefficients, powers, signed numbers and explicit operations intact', () => {
    expect(value('2\\frac{x}{3}', { x: 6 })).toBe(4)
    expect(value('x^2\\frac12', { x: 6 })).toBe(18)
    expect(value('2\\frac12 mv^2', { m: 3, v: 2 })).toBe(12)
    expect(value('2\\pi')).toBe(2 * Math.PI)
    expect(value('2(\\frac13)')).toBe(2 / 3)
    expect(value('2\\cdot\\frac13')).toBe(2 / 3)
    expect(value('-(2+\\frac13)')).toBe(-7 / 3)
    expect(value('1 000 000/10')).toBe(100000)
    expect(value('1\\,234/567')).toBe(1234 / 567)
    expect(value('1\\,234+56')).toBe(1290)
    expect(value('−6×4÷3')).toBe(-8)
  })
})

describe('recurring decimal literals', () => {
  it.each([
    ['0.\\overline{3}', 1, 3], ['0.\\dot3', 1, 3], ['0.1\\bar6', 1, 6],
    ['0.\\overline{12}', 4, 33], ['2.\\dot{3}', 7, 3], ['0.\\dot12\\dot3', 41, 333],
    ['.\\overline{09}', 1, 11], ['0.00\\dot1', 1, 900]
  ] as const)('reads %s as an exact reduced fraction', (source, n, d) => {
    expect(value(source)).toBe(n / d)
    expect(evaluateMath(source + '=', new Map())).toMatchObject({ kind: 'value', text: ' \\frac{' + n + '}{' + d + '}' })
    expect(readSymbolic(source).sides[0]).toEqual({ kind: 'divide', left: { kind: 'number', value: n }, right: { kind: 'number', value: d } })
  })
  it('normalizes nines, handles leading signs, and keeps symbolic accents', () => {
    expect(value('0.\\overline{9}')).toBe(1)
    expect(value('-2.\\dot9')).toBe(-3)
    expect(value('0.\\dot0')).toBe(0)
    expect(value('0.\\dot3^2')).toBe(1 / 9)
    expect(value('2.0\\dot{x}', { '\\dot x': 3 })).toBe(6)
    expect(value('2.\\overline z', { '\\overline{z}': 4 })).toBe(8)
    expect(() => parseFormula('0.\\overline{3}4')).toThrow()
    expect(() => parseFormula('0.\\dot12')).toThrow()
    expect(() => parseFormula('0.\\overline{1234567891234567890}')).toThrow()
  })
})

it('keeps the denominator quantity together only when dividing quantities', () => {
  expect(value('18\\,\\mathrm{km}/3\\,\\mathrm{h}')).toBeCloseTo(5 / 3)
  expect(value('18\\,\\mathrm{km}/-3\\,\\mathrm{h}')).toBeCloseTo(-5 / 3)
  expect(value('18\\,\\mathrm{km}/3\\cdot\\mathrm{h}')).toBe(21600000)
  expect(value('18\\,\\mathrm{km}/(3)\\,\\mathrm{h}')).toBe(21600000)
  expect(value('1/2\\,\\mathrm{km}')).toBe(500)
  expect(evaluateMath('1\\mathrm{J}/2\\mathrm{kg}\\,\\mathrm{m}=0.5\\mathrm{m/s^2}', new Map())).toMatchObject({ kind: 'check', equal: true })
  expect(value('4\\,\\mathrm{kg}/2\\,\\mathrm{cm}^2')).toBe(20000)
})

it('keeps the recurring bar when splitting statements across TeX spaces', () => {
  for (const latex of ['0.1\\,\\overline{6}', '0.1\\!\\overline{6}']) {
    const left = splitMath(latex + '=\\frac16').statements[0].sides[0]
    expect(value(left.text)).toBe(1 / 6)
  }
})
