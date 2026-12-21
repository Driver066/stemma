import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { evaluate, evaluateValue, EvalError, solveFor } from '../../src/shared/formulas/evaluate'
import { parseFormula, ParseError, symbolName } from '../../src/shared/formulas/expression'
import {
  assignmentsIn,
  equationsOf,
  evaluateMath,
  formatNumber,
  formatValue,
  isVectorSymbol,
  plainText,
  quantitiesIn,
  prepareValues,
  readInput,
  readValue,
  readVector,
  solveEquation,
  substitute
} from '../../src/shared/formulas/calculate'
import { parsePack } from '../../src/shared/formulas/pack'
import { checkDimensions, formatDimension, parseUnit, sameDimension } from '../../src/shared/formulas/units'

function value(latex: string, values: Record<string, number> = {}, symbols: string[] = []): number {
  const [side] = parseFormula(latex, symbols)
  return evaluate(side, new Map(Object.entries(values).map(([k, v]) => [symbolName(k), v])))
}

describe('evaluate', () => {
  it('does arithmetic as written in LaTeX', () => {
    expect(value('2 + 3 \\cdot 4')).toBe(14)
    expect(value('\\frac{1}{2} \\cdot 2 \\cdot 3^{2}')).toBe(9)
    expect(value('2(3 + 4)')).toBe(14)
    expect(value('\\left( 1 + 1 \\right)^{10}')).toBe(1024)
    expect(value('-2^2')).toBe(-4)
    expect(value('\\sqrt{16} + \\sqrt[3]{-8}')).toBe(2)
    expect(value('1.5 \\times 10^{3}')).toBe(1500)
    expect(value('|3 - 5| + \\lvert -1\\rvert')).toBe(3)
    expect(value('5!')).toBe(120)
    expect(value('\\sin\\frac{\\pi}{2} + \\cos 0 + \\ln e')).toBeCloseTo(3)
    expect(value('\\sin^{2} x + \\cos^{2} x', { x: 0.7 })).toBeCloseTo(1)
    expect(value('2\\sin(x) \\cos x', { x: 0.3 })).toBeCloseTo(Math.sin(0.6))
    expect(value('\\sin 2\\theta', { '\\theta': 0.3 })).toBeCloseTo(Math.sin(0.6))
    expect(value('\\cos 2\\pi t', { t: 0.1 })).toBeCloseTo(Math.cos(0.2 * Math.PI))
    expect(value('\\frac{v_0^2 \\sin 2\\theta}{g}', { 'v_{0}': 10, '\\theta': Math.PI / 4, g: 9.81 })).toBeCloseTo(100 / 9.81)
  })

  it('reads degree signs on angles and leaves temperatures alone', () => {
    for (const sign of ['^\\circ', '^{\\circ}', '\\degree']) {
      expect(value('\\sin 30' + sign)).toBeCloseTo(0.5)
      expect(() => parseFormula('25' + sign + ' C')).toThrow(ParseError)
      expect(() => parseFormula('77' + sign + '\\mathrm{F}')).toThrow(ParseError)
    }
  })

  it('reads \\sin^{-1} as arcsin, as courses write it', () => {
    expect(value('\\sin^{-1}(0.5)')).toBeCloseTo(Math.PI / 6)
    expect(value('\\cos^{-1} 0')).toBeCloseTo(Math.PI / 2)
    expect(value('\\tan^{-1}\\left(\\frac{y}{x}\\right)', { x: 1, y: 1 })).toBeCloseTo(Math.PI / 4)
    expect(value('\\sin^{2} x', { x: 0.5 })).toBeCloseTo(Math.sin(0.5) ** 2)
    // Whether the argument of `\\tan^{-1}\\gamma b` is γ or γb is not clear.
    expect(() => value('\\tan^{-1}\\gamma b', { '\\gamma': 1, b: 2 })).toThrow()
  })

  it('does not hang on a huge factorial', () => {
    expect(value('171!')).toBe(Infinity)
    expect(value('(10^{20})!')).toBe(Infinity)
  })

  it('uses the values of symbols, declared ones read whole', () => {
    expect(value('\\frac{1}{2} m v^{2}', { m: 2, v: 3 })).toBe(9)
    expect(value('v_0 + a t', { 'v_{0}': 1, a: 2, t: 3 })).toBe(7)
    expect(value('\\Delta x / \\Delta t', { '\\Delta x': 6, '\\Delta t': 2 }, ['\\Delta x', '\\Delta t'])).toBe(3)
    expect(value('\\vec F \\cdot \\vec d', { '\\vec{F}': 2, '\\vec{d}': 5 })).toBe(10)
  })

  it('names the symbols without a value', () => {
    expect(() => value('m g h', { m: 1 })).toThrow(EvalError)
    try {
      value('m g h', { m: 1 })
    } catch (error) {
      expect((error as EvalError).missing).toEqual(['g', 'h'])
    }
  })

  it('reads integrals, sums and derivatives but does not work them out', () => {
    for (const latex of ['\\int x\\, dx', '\\int_0^{\\infty} x\\, dx', '\\sum_{n=1}^{\\infty} a_n', '\\frac{dy}{dx}', '\\nabla V']) {
      expect(() => value(latex, { x: 1, a_n: 1, y: 1, V: 1 }), latex).toThrow(EvalError)
    }
  })

  it('works out integrals with limits, whose variable needs no value', () => {
    expect(value('\\int_0^1 (1-2x)^2 \\, dx', {})).toBeCloseTo(1 / 3, 12)
    expect(value('\\int_0^{\\pi} \\sin t \\, dt', {})).toBeCloseTo(2, 12)
    expect(value('\\int_a^b x\\, dx', { a: 1, b: 3 })).toBeCloseTo(4, 12)
  })

  it('reads fractions written without braces', () => {
    expect(value('\\frac12 m', { m: 4 })).toBe(2)
    expect(value('\\frac{1}2 + \\tfrac1{4}', {})).toBe(0.75)
  })

  it('gives up on what it does not understand', () => {
    expect(() => parseFormula('v \\pm u')).toThrow(ParseError)
    expect(() => parseFormula('(a, b)')).toThrow(ParseError)
    expect(() => parseFormula('\\det A')).toThrow(ParseError)
  })
})

describe('solveFor', () => {
  const solve = (latex: string, unknown: string, values: Record<string, number>, symbols: string[] = []): number =>
    <number>solveFor(
      parseFormula(latex, symbols),
      symbolName(unknown),
      new Map(Object.entries(values).map(([k, v]) => [symbolName(k), v]))
    )

  it('works out a side that is the unknown alone', () => {
    expect(solve('K = \\frac{1}{2} m v^{2}', 'K', { m: 2, v: 3 })).toBe(9)
    expect(solve('\\frac{1}{2} m v^{2} = K', 'K', { m: 2, v: 3 })).toBe(9)
  })

  it('finds an unknown inside the formula, positive first', () => {
    expect(solve('K = \\frac{1}{2} m v^{2}', 'v', { K: 9, m: 2 })).toBeCloseTo(3, 9)
    expect(solve('T = 2\\pi \\sqrt{\\frac{L}{g}}', 'L', { T: 2, g: 9.81 })).toBeCloseTo(9.81 / Math.PI ** 2, 9)
    expect(solve('F = \\frac{G m_1 m_2}{r^2}', 'r', { F: 1e-9, G: 6.674e-11, m_1: 10, m_2: 20 })).toBeCloseTo(
      Math.sqrt((6.674e-11 * 200) / 1e-9),
      9
    )
    expect(solve('y = e^{x}', 'x', { y: 1e-5 })).toBeCloseTo(Math.log(1e-5), 6)
    // Small quantities: r = 1 leaves a difference of only 7e-11, which is not zero here.
    expect(solve('F = \\frac{G m_1 m_2}{r^2}', 'r', { F: 6.6743e-13, G: 6.6743e-11, m_1: 1, m_2: 1 })).toBeCloseTo(10, 9)
  })

  it('says when there is nothing to find', () => {
    expect(() => solve('x^2 = -1', 'x', {})).toThrow(EvalError)
    expect(() => solve('a = b', 'c', { a: 1, b: 1 })).toThrow(EvalError)
  })
})

describe('units', () => {
  it('reads units', () => {
    expect(sameDimension(parseUnit('N'), parseUnit('kg*m/s^2'))).toBe(true)
    expect(sameDimension(parseUnit('J/s'), parseUnit('W'))).toBe(true)
    expect(sameDimension(parseUnit('C^2/(N*m^2)'), parseUnit('A^2*s^4/(kg*m^3)'))).toBe(true)
    expect(sameDimension(parseUnit('Ohm*F'), parseUnit('s'))).toBe(true)
    expect(sameDimension(parseUnit('rad/s'), parseUnit('Hz'))).toBe(true)
    expect(formatDimension(parseUnit('J'))).toBe('kg·m²/s²')
    expect(formatDimension(parseUnit('1'))).toBe('1')
    expect(() => parseUnit('furlong')).toThrow()
  })

  it('checks that the sides of a formula agree', () => {
    const units = new Map([
      [symbolName('F'), parseUnit('N')],
      [symbolName('m'), parseUnit('kg')],
      [symbolName('a'), parseUnit('m/s^2')],
      [symbolName('v'), parseUnit('m/s')],
      [symbolName('t'), parseUnit('s')]
    ])
    expect(checkDimensions(parseFormula('F = m a'), units).kind).toBe('agree')
    expect(checkDimensions(parseFormula('F = m \\frac{dv}{dt}'), units).kind).toBe('agree')
    expect(checkDimensions(parseFormula('F = m v'), units)).toMatchObject({ kind: 'disagree' })
    expect(checkDimensions(parseFormula('v = a t + m'), units)).toMatchObject({ kind: 'disagree' })
    expect(checkDimensions(parseFormula('F = m x'), units).kind).toBe('unknown')
    expect(checkDimensions(parseFormula('v = a t e^{-t}'), units)).toMatchObject({ kind: 'disagree' })
    expect(checkDimensions(parseFormula('v = \\int a\\, dt'), units).kind).toBe('agree')
    expect(checkDimensions(parseFormula('\\sum F = m a'), units).kind).toBe('agree')
    expect(checkDimensions(parseFormula('m \\ddot{x} = F', ['\\ddot{x}']), new Map([...units, [symbolName('x'), parseUnit('m')]])).kind).toBe('agree')
  })
})

/**
 * Every formula of the packs that can be read, whose symbols all have
 * units, must have sides with the same unit: this finds mistakes in the
 * packs as much as in the checking.
 */
describe('formula packs', () => {
  const folder = path.join(__dirname, '../../formulas')
  const packs = readdirSync(folder)
    .filter((name) => name.endsWith('.yaml'))
    .map((name) => parsePack(readFileSync(path.join(folder, name), 'utf8'), name))

  it('have formulas whose units agree', () => {
    const problems: string[] = []
    let checked = 0
    for (const formula of packs.flatMap((pack) => pack.formulas)) {
      const units = new Map(
        formula.symbols.flatMap((symbol) => (symbol.unit ? [[symbolName(symbol.latex), parseUnit(symbol.unit)] as const] : []))
      )
      if (units.size === 0) continue
      for (const form of formula.forms) {
        for (const part of form.latex.split(/,\s*\\quad|\\quad/)) {
          let sides
          try {
            sides = parseFormula(part, formula.symbols.map((symbol) => symbol.latex))
          } catch {
            continue
          }
          if (sides.length < 2) continue
          const result = checkDimensions(sides, units)
          if (result.kind === 'disagree') {
            problems.push(`${formula.id}: ${part}: ${result.message} (${formatDimension(result.left)} vs ${formatDimension(result.right)})`)
          }
          if (result.kind === 'agree') checked++
        }
      }
    }
    expect(problems).toEqual([])
    expect(checked).toBeGreaterThan(100)
  })
})

describe('calculate', () => {
  it('reads values as typed', () => {
    expect(readValue('9.81')).toBe(9.81)
    expect(readValue('3e8')).toBe(3e8)
    expect(readValue('6.67 \\times 10^{-11}')).toBeCloseTo(6.67e-11, 20)
    expect(readValue('\\frac{1}{2}')).toBe(0.5)
    expect(readValue('2\\pi')).toBeCloseTo(2 * Math.PI)
    expect(readValue('1.5e-3')).toBe(0.0015)
    expect(readValue('x')).toBeNull()
    expect(readValue('')).toBeNull()
  })

  it('writes numbers as LaTeX', () => {
    expect(formatNumber(7.66811)).toBe('7.668')
    expect(formatNumber(-0.5)).toBe('-0.5')
    expect(formatNumber(299792458)).toBe('2.998 \\times 10^{8}')
    expect(formatNumber(6.6743e-11)).toBe('6.674 \\times 10^{-11}')
    expect(formatNumber(9.99999e7)).toBe('1 \\times 10^{8}')
    expect(formatNumber(0)).toBe('0')
  })

  it('substitutes values for symbols', () => {
    const values = new Map([
      ['m', 2],
      ['v', 3]
    ])
    expect(substitute('K = \\frac{1}{2} m v^{2}', ['K', 'm', 'v'], values)).toBe('K = \\frac{1}{2} \\cdot 2 \\cdot 3^{2}')
    expect(substitute('F = m a', ['F', 'm', 'a'], new Map([['m', -2]]))).toBe('F = \\left(-2\\right) a')
    expect(substitute('E = m c^{2}', ['E', 'm', 'c'], new Map([['c', 3e8], ['m', 1]]))).toBe(
      'E = 1 \\cdot \\left(3 \\times 10^{8}\\right)^{2}'
    )
    // An exponent or argument without braces takes one character only.
    expect(substitute('y = x^n', ['y', 'x', 'n'], new Map([['x', 2], ['n', 12]]))).toBe('y = 2^{12}')
    expect(substitute('y = x_n + \\sqrt a', ['y', 'x', 'n', 'a'], new Map([['n', 2.5], ['a', -4]]))).toBe(
      'y = x_{2.5} + \\sqrt {\\left(-4\\right)}'
    )
    expect(substitute('y = x^n', ['y', 'x', 'n'], new Map([['n', 3]]))).toBe('y = x^3')
  })

  it('finds values given in the note', () => {
    const values = assignmentsIn(['m = 2', 'g = 9.81\\,\\mathrm{m/s^2}', 'h = 2 m', 'F = m a', 'v_0 = 3'])
    expect([...values]).toEqual([
      ['m', 2],
      ['g', 9.81],
      ['h', 4],
      [symbolName('v_0'), 3]
    ])
  })

  it('works out the math at the cursor', () => {
    const values = new Map([
      ['m', 2],
      ['g', 9.81],
      ['h', 3]
    ])
    expect(evaluateMath('m g h', values)).toEqual({ kind: 'value', value: 58.86, text: ' = 58.86' })
    expect(evaluateMath('U = m g h =', values)).toMatchObject({ kind: 'value', text: ' 58.86' })
    expect(evaluateMath('\\sqrt{2 g h} = ', values)).toMatchObject({ kind: 'value', text: '7.672' })
    expect(evaluateMath('m v^2', values)).toEqual({ kind: 'failure', reason: 'missing', missing: ['v'] })
    expect(evaluateMath('\\int x', values)).toMatchObject({ kind: 'failure', reason: 'unreadable' })
  })

  it('gives an exact answer from exact numbers, and the decimal after \\approx', () => {
    const none = new Map<string, number>()
    expect(evaluateMath('\\int_1^2 4x^3-7x^2+2x+2\\,dx', none)).toMatchObject({ kind: 'value', text: ' = \\frac{11}{3}' })
    expect(evaluateMath('\\int_1^2 4x^3-7x^2+2x+2\\,dx =', none)).toMatchObject({ text: ' \\frac{11}{3}' })
    expect(evaluateMath('\\int_1^2 4x^3-7x^2+2x+2\\,dx \\approx', none)).toMatchObject({ text: ' 3.667' })
    expect(evaluateMath('-\\frac{1}{3} - \\frac{1}{4}', none)).toMatchObject({ text: ' = -\\frac{7}{12}' })
    expect(evaluateMath('\\sin(\\pi/6)', none)).toMatchObject({ text: ' = \\frac{1}{2}' })
    expect(evaluateMath('2^{20}', none)).toMatchObject({ text: ' = 1048576' })
    expect(evaluateMath('3x + 1 = 12', none)).toMatchObject({ kind: 'solved', text: ' \\quad\\Rightarrow\\quad x = \\frac{11}{3}' })
    // No fraction for what is not one, nor from decimals, units or values of the note.
    expect(evaluateMath('\\sqrt{2}', none)).toMatchObject({ text: ' \\approx 1.414' })
    expect(evaluateMath('0.5 + \\frac{1}{3}', none)).toMatchObject({ text: ' \\approx 0.8333' })
    expect(evaluateMath('5\\,\\mathrm{m} / 3', none)).toMatchObject({ text: ' \\approx 1.667\\,\\mathrm{m}' })
    expect(evaluateMath('m / 3', new Map([['m', 2]]))).toMatchObject({ text: ' \\approx 0.6667' })
    // Only a fraction that is the value to its last digits: not 0 for 10^{-10}, nor 333333333 for 10^9/3.
    expect(evaluateMath('1/10000000000', none)).toMatchObject({ text: ' = 1 \\times 10^{-10}' })
    expect(evaluateMath('1000000000/3', none)).toMatchObject({ text: ' = \\frac{1000000000}{3}' })
    expect(evaluateMath('3 - 3', none)).toMatchObject({ text: ' = 0' })
  })

  it('works with units written in the math and given in the note', () => {
    const known = quantitiesIn(['m = 2\\,\\mathrm{kg}', 'g = 9.81\\,\\mathrm{m/s^{2}}', 'h = 3\\,\\mathrm{m}', 'E = 1\\,\\mathrm{eV}'])
    expect(known.values.get('E')).toBeCloseTo(1.602176634e-19, 25)
    expect(evaluateMath('m g h =', known)).toMatchObject({ kind: 'value', text: ' 58.86\\,\\mathrm{J}' })
    // A plain number says nothing about the unit, so none is given.
    expect(evaluateMath('m g h =', quantitiesIn(['m = 2', 'g = 9.81\\,\\mathrm{m/s^2}', 'h = 3']))).toMatchObject({ text: ' 58.86' })
    // A definition, `k := 2a`, is a value to work with like `k = 2a`.
    expect(evaluateMath('3k =', quantitiesIn(['a = 2', 'k := 2a']))).toMatchObject({ text: ' 12' })
    expect(evaluateMath('2\\,\\mathrm{kg} \\cdot 3\\,\\mathrm{m/s} =', new Map())).toMatchObject({
      kind: 'value',
      text: ' 6\\,\\mathrm{kg\\cdot m/s}'
    })
    expect(evaluateMath('2\\,\\mathrm{s} + 3\\,\\mathrm{m} =', new Map())).toEqual({
      kind: 'failure',
      reason: 'units',
      left: '\\mathrm{s}',
      right: '\\mathrm{m}'
    })
    expect(evaluateMath('2\\,\\mathrm{furlong} =', new Map())).toEqual({ kind: 'failure', reason: 'unreadable', near: 'furlong', unknownUnit: true })
    // Prefixes go on the units that take them.
    expect(evaluateMath('2\\,\\mathrm{km} =', new Map())).toMatchObject({ kind: 'value', value: 2000 })
    expect(evaluateMath('\\det A =', new Map())).toMatchObject({ kind: 'failure', reason: 'unreadable', near: '\\det' })
    expect(plainText('2.998 \\times 10^{8}\\,\\mathrm{kg\\cdot m^{2}/s}')).toBe('2.998×10⁸ kg·m²/s')
  })

  it('takes values written the ways the step check reads them', () => {
    // Chains count by the last side that can be worked out.
    expect(quantitiesIn(['m = 2\\,\\mathrm{kg} = 2000\\,\\mathrm{g}']).values.get('m')).toBe(2)
    expect(quantitiesIn(['a = 2', 'v = a t = 2 \\cdot 3 = 6']).values.get('v')).toBe(6)
    expect(quantitiesIn(['x = \\sqrt{2} \\approx 1.414']).values.get('x')).toBe(Math.SQRT2)
    expect(quantitiesIn(['x = t \\approx 1.414']).values.get('x')).toBe(1.414)
    // Definitions however they are written, and values given as approximately so.
    for (const latex of ['k := 2', 'k \\coloneqq 2', 'k \\equiv 2', 'k \\approx 2']) expect(quantitiesIn([latex]).values.get('k')).toBe(2)
    // Several in one formula.
    const both = quantitiesIn(['m = 2\\,\\mathrm{kg}, \\quad g = 9.8\\,\\mathrm{m/s^2}'])
    expect(evaluateMath('m g =', both)).toMatchObject({ kind: 'value', text: ' 19.6\\,\\mathrm{N}' })
    // A unit given alone, as the unit check reads it, goes with a plain number.
    const declared = quantitiesIn(['[m] = \\mathrm{kg}', 'm = 2', 'g = 9.8\\,\\mathrm{m/s^2}'])
    expect(evaluateMath('m g =', declared)).toMatchObject({ kind: 'value', text: ' 19.6\\,\\mathrm{N}' })
    // Of a unit given alone, its size counts too: 2 eV is 3.2e-19 J.
    expect(quantitiesIn(['[E] = \\mathrm{eV}', 'E = 2']).values.get('E')).toBeCloseTo(3.204e-19, 22)
    // Only what an = joins to the symbol is its value.
    expect(quantitiesIn(['x = 2 < 3']).values.get('x')).toBe(2)
    expect(quantitiesIn(['x = 2 \\ne 3']).values.get('x')).toBe(2)
    // Units written in \\text still count.
    expect(quantitiesIn(['v = 3 \\text{ m/s}']).units.has('v')).toBe(true)
  })

  it('checks an equation with nothing left to work out', () => {
    expect(evaluateMath('2\\,\\mathrm{s} = 2\\,\\mathrm{s}', new Map())).toEqual({
      kind: 'check',
      equal: true,
      sides: ['2\\,\\mathrm{s}', '2\\,\\mathrm{s}'],
      units: 'agree'
    })
    expect(evaluateMath('2\\,\\mathrm{s} = 3\\,\\mathrm{m}', new Map())).toMatchObject({ kind: 'check', equal: false, units: 'disagree' })
    expect(evaluateMath('1\\,\\mathrm{s} = 1\\,\\mathrm{m}', new Map())).toMatchObject({ kind: 'check', equal: false, units: 'disagree' })
    expect(evaluateMath('1000000000000000=1000000000000001', new Map())).toMatchObject({ kind: 'check', equal: false })
    const known = quantitiesIn(['m = 2\\,\\mathrm{kg}', 'g = 9.81\\,\\mathrm{m/s^2}', 'h = 3\\,\\mathrm{m}', 'U = 58.86\\,\\mathrm{J}'])
    expect(evaluateMath('U = m g h', known)).toMatchObject({ kind: 'check', equal: true, units: 'agree' })
  })

  it('shows enough digits to explain an equality that only appears to hold after rounding', () => {
    expect(evaluateMath('\\sqrt{2}=1.414', new Map())).toMatchObject({
      kind: 'check', equal: false, sides: ['1.414213562373', '1.414']
    })
    expect(evaluateMath('1.0/7=0.1429', new Map())).toMatchObject({
      kind: 'check', equal: false, sides: ['0.1428571428571', '0.1429']
    })
  })

  it('solves an equation for its one symbol without a value', () => {
    const known = quantitiesIn(['m = 2\\,\\mathrm{kg}', 'g = 9.81\\,\\mathrm{m/s^2}', 'h = 3\\,\\mathrm{m}'])
    // The unknown alone on the left: the equation goes on.
    expect(evaluateMath('U = m g h', known)).toMatchObject({ kind: 'solved', unknown: 'U', text: ' = 58.86\\,\\mathrm{J}' })
    // Elsewhere it is named.
    const period = quantitiesIn(['T = 2\\,\\mathrm{s}', 'g = 9.81\\,\\mathrm{m/s^2}'])
    const solved = evaluateMath('T = 2\\pi\\sqrt{\\frac{L}{g}}', period)
    expect(solved).toMatchObject({ kind: 'solved', unknown: 'L', text: ' \\quad\\Rightarrow\\quad L \\approx 0.994\\,\\mathrm{m}' })
    expect(evaluateMath('T = 2\\pi\\sqrt{\\frac{L}{g}}', quantitiesIn(['T = 2']))).toEqual({
      kind: 'failure',
      reason: 'too-many-unknowns',
      missing: ['L', 'g']
    })
    expect(evaluateMath('x^2 = -1', new Map())).toEqual({ kind: 'failure', reason: 'no-solution' })
  })

  it('finds the unit of a solved symbol from sums, and says when no unit would do', () => {
    const none = new Map<string, number>()
    expect(evaluateMath('x + 1\\,\\mathrm{s} = 3\\,\\mathrm{s}', quantitiesIn([]))).toMatchObject({
      kind: 'solved',
      text: ' \\quad\\Rightarrow\\quad x = 2\\,\\mathrm{s}'
    })
    const known = quantitiesIn(['v = 2\\,\\mathrm{m/s}', 't = 3\\,\\mathrm{s}'])
    expect(evaluateMath('5\\,\\mathrm{m} = x + v t', known)).toMatchObject({ kind: 'solved', text: expect.stringContaining('x = -1\\,\\mathrm{m}') })
    expect(evaluateMath('x = 2\\,\\mathrm{s} + 3\\,\\mathrm{m}', none)).toMatchObject({ kind: 'failure', reason: 'units' })
    expect(evaluateMath('x = \\sin(2\\,\\mathrm{s})', none)).toMatchObject({ kind: 'failure', reason: 'units' })
    // A unit fixed one way and contradicted another.
    expect(evaluateMath('x + 1\\,\\mathrm{s} = 3\\,\\mathrm{m}', none)).toMatchObject({ kind: 'failure', reason: 'units' })
  })

  it('keeps the unit of a symbol given again from itself', () => {
    const known = quantitiesIn(['t = 2\\,\\mathrm{s}', 't = 2t'])
    expect(known.values.get('t')).toBe(4)
    expect(evaluateMath('\\frac{1}{t} =', known)).toMatchObject({ kind: 'value', text: ' 0.25\\,\\mathrm{1/s}' })
    expect(quantitiesIn(['t = 2\\,\\mathrm{s}', 't = 5']).units.has('t')).toBe(false)
  })

  it('solves an equation of a form for the symbol left out', () => {
    const [equation] = equationsOf('K = \\frac{1}{2} m v^{2}', ['K', 'm', 'v'])
    expect(equation.symbols).toEqual(['K', 'm', 'v'])
    expect(solveEquation(equation, new Map([['m', 2], ['v', 3]]))).toEqual({ ok: true, unknown: 'K', value: 9 })
    const v = solveEquation(equation, new Map([['m', 2], ['K', 9]]))
    expect(v.ok && v.value).toBeCloseTo(3, 9)
    expect(solveEquation(equation, new Map([['m', 2]]))).toEqual({ ok: false, reason: 'one-unknown' })
    expect(equationsOf('x = r \\cos\\theta, \\quad y = r \\sin\\theta', ['x', 'y', 'r', '\\theta']).map((e) => e.latex)).toEqual([
      'x = r \\cos\\theta',
      'y = r \\sin\\theta'
    ])
  })
})

describe('vectors', () => {
  const L = ['\\vec{L}', '\\vec{r}', '\\vec{p}']
  const at = (latex: string, values: Record<string, number | number[]>, symbols: string[] = []) =>
    evaluateValue(parseFormula(latex, symbols)[0], new Map(Object.entries(values).map(([k, v]) => [symbolName(k), v])))

  it('reads vectors as typed', () => {
    expect(readVector('1, 2, 0')).toEqual([1, 2, 0])
    expect(readVector('(3, -4)')).toEqual([3, -4])
    expect(readVector('<1, \\frac{1}{2}>')).toEqual([1, 0.5])
    expect(readVector('5')).toBeNull()
    expect(readInput('5', true)).toBe(5)
    expect(readInput('1, 2', false)).toBeNull()
    expect(isVectorSymbol(symbolName('\\vec{v}_{1}'))).toBe(true)
    expect(isVectorSymbol(symbolName('v_{1}'))).toBe(false)
    expect(formatValue([0, 0, 2.5])).toBe('\\left(0, 0, 2.5\\right)')
  })

  it('works out dot and cross products, sums, multiples and lengths', () => {
    expect(at('\\vec{r} \\times \\vec{p}', { '\\vec{r}': [1, 0, 0], '\\vec{p}': [0, 2, 0] })).toEqual([0, 0, 2])
    // Vectors in the plane are crossed as vectors in the xy-plane.
    expect(at('\\vec{r} \\times \\vec{p}', { '\\vec{r}': [1, 0], '\\vec{p}': [0, 3] })).toEqual([0, 0, 3])
    expect(at('\\vec{F} \\cdot \\vec{d}', { '\\vec{F}': [1, 2, 3], '\\vec{d}': [4, 5, 6] })).toBe(32)
    expect(at('m \\vec{a}', { m: 2, '\\vec{a}': [1, -1] })).toEqual([2, -2])
    expect(at('\\vec{u} + \\vec{v}', { '\\vec{u}': [1, 2], '\\vec{v}': [3, 4] })).toEqual([4, 6])
    expect(at('|\\vec{v}|', { '\\vec{v}': [3, 4] })).toBe(5)
    expect(at('\\vec{v}^{2}', { '\\vec{v}': [3, 4] })).toBe(25)
    // One number is a component on a line, sign and all.
    expect(at('m \\vec{v}', { m: 2, '\\vec{v}': -3 })).toBe(-6)
    expect(() => at('\\vec{u} + m', { '\\vec{u}': [1, 2], m: 1 })).toThrow(EvalError)
    expect(() => at('\\sin \\vec{u}', { '\\vec{u}': [1, 2] })).toThrow(EvalError)
  })

  it('solves for a vector or a number in a vector equation', () => {
    const [equation] = equationsOf('\\vec{L} = \\vec{r} \\times \\vec{p}', L)
    expect(solveEquation(equation, new Map([[symbolName('\\vec{r}'), [1, 0, 0]], [symbolName('\\vec{p}'), [0, 2, 0]]]))).toEqual({
      ok: true,
      unknown: symbolName('\\vec{L}'),
      value: [0, 0, 2]
    })
    // r × p = L does not fix r: more than one answer.
    expect(solveEquation(equation, new Map([[symbolName('\\vec{L}'), [0, 0, 2]], [symbolName('\\vec{p}'), [0, 2, 0]]])).ok).toBe(false)

    const [newton] = equationsOf('\\vec{F} = m \\vec{a}', ['\\vec{F}', 'm', '\\vec{a}'])
    const a = solveEquation(newton, new Map<string, number | number[]>([[symbolName('\\vec{F}'), [6, -3]], ['m', 3]]), 2)
    expect(a.ok && a.value).toEqual([2, -1])
    const m = solveEquation(newton, new Map([[symbolName('\\vec{F}'), [6, -3]], [symbolName('\\vec{a}'), [2, -1]]]), 2)
    expect(m.ok && m.value).toBeCloseTo(3, 9)
    // Not parallel: no mass makes them equal.
    expect(solveEquation(newton, new Map([[symbolName('\\vec{F}'), [6, -3]], [symbolName('\\vec{a}'), [2, 1]]]), 2).ok).toBe(false)

    const [momentum] = equationsOf('m_1 \\vec{v}_1 + m_2 \\vec{v}_2 = (m_1 + m_2) \\vec{v}', ['m_1', '\\vec{v}_1', 'm_2', '\\vec{v}_2', '\\vec{v}'])
    const v = solveEquation(
      momentum,
      new Map<string, number | number[]>([
        [symbolName('m_1'), 1],
        [symbolName('\\vec{v}_1'), [4, 0]],
        [symbolName('m_2'), 1],
        [symbolName('\\vec{v}_2'), [0, 2]]
      ]),
      2
    )
    expect(v.ok && v.value).toEqual([2, 1])
  })

  it('finds a vector far larger than 1', () => {
    const [newton] = equationsOf('\\vec{F} = m \\vec{a}', ['\\vec{F}', 'm', '\\vec{a}'])
    const a = solveEquation(newton, new Map<string, number | number[]>([[symbolName('\\vec{F}'), [1, 2, 0]], ['m', 1e-8]]))
    expect(a.ok).toBe(true)
    const [x, y, z] = (a.ok ? a.value : []) as number[]
    expect(x / 1e8).toBeCloseTo(1, 9)
    expect(y / 2e8).toBeCloseTo(1, 9)
    expect(z).toBeCloseTo(0, 0)
  })

  it('holds up on vectors typed wrong instead of leaving them out', () => {
    const L = symbolName('\\vec{L}')
    const r = symbolName('\\vec{r}')
    const p = symbolName('\\vec{p}')
    // Too many components for 2D.
    const tooMany = prepareValues(new Map<string, number | number[]>([[L, [1, 2, 3]], [r, [1, 0]], [p, [0, 1]]]), 2)
    expect([...tooMany.problems]).toEqual([[L, 'too-many']])
    // One number next to vectors with components.
    const mixed = prepareValues(new Map<string, number | number[]>([[r, [1, 0]], [p, -2], ['m', 3]]), 'auto')
    expect([...mixed.problems]).toEqual([[p, 'needs-components']])
    expect(mixed.values.get('m')).toBe(3)
    // Numbers only: components on a line, crossed to zero.
    const line = prepareValues(new Map<string, number | number[]>([[r, 1.5], [p, -2], ['m', 2]]), 'auto')
    expect(line.problems.size).toBe(0)
    expect(line.size).toBe(1)
    expect([...line.values]).toEqual([[r, [1.5]], [p, [-2]], ['m', 2]])
    const [cross] = equationsOf('\\vec{L} = \\vec{r} \\times \\vec{p}', ['\\vec{L}', '\\vec{r}', '\\vec{p}'])
    expect(solveEquation(cross, line.values, line.size)).toMatchObject({ ok: true, value: [0] })
    const [newton] = equationsOf('\\vec{F} = m \\vec{a}', ['\\vec{F}', 'm', '\\vec{a}'])
    expect(solveEquation(newton, new Map<string, number | number[]>([[symbolName('\\vec{a}'), [-3]], ['m', 2]]), 1)).toMatchObject({
      ok: true,
      value: [-6]
    })
    expect(formatValue([-6])).toBe('-6')
    // Forced into the plane, one number is not enough.
    expect([...prepareValues(new Map<string, number | number[]>([[r, 1]]), 2).problems]).toEqual([[r, 'needs-components']])
    // Shorter vectors get zeros.
    const auto = prepareValues(new Map<string, number | number[]>([[r, [1, 0, 0]], [p, [0, 3]]]), 'auto')
    expect(auto.size).toBe(3)
    expect(auto.values.get(p)).toEqual([0, 3, 0])
  })

  it('substitutes vectors into the working', () => {
    expect(substitute('\\vec{L} = \\vec{r} \\times \\vec{p}', L, new Map([['\\vec{r}', [1, 0, 0]], ['\\vec{p}', [0, 2, 0]]]))).toBe(
      '\\vec{L} = \\left(1, 0, 0\\right) \\times \\left(0, 2, 0\\right)'
    )
  })
})
