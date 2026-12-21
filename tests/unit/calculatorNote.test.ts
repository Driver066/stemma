import { describe, expect, it } from 'vitest'
import { calculate, equationLatex } from '../../src/shared/calculator'
import { splitMath } from '../../src/shared/check/structure'
import { checkMath } from '../../src/shared/check/steps'
import { evaluateMath } from '../../src/shared/formulas/calculate'
import { parseUnitValue } from '../../src/shared/formulas/unitTable'

describe('calculator equations in notes', () => {
  it.each([
    '25%', '200×15%', '200×(1−15%)', '200−15%', '1 m + 25 cm', '5 kg to g',
    '1 gal to qt', '12 in to ft', '5 ft 11 in to cm', '1 cup to fl oz', '1 lb to oz',
    '1 acre to ft^2', '65 mph to m/s', '1 gal to L', '1 lb to kg', '1 qt to pt',
    '65 in to ft in', '-65 in to ft in', '-3661 s to h min s'
  ])('checks the equation inserted for %s including dimensions', (input) => {
    const equation = equationLatex(calculate(input, { angle: 'deg', ans: null, variables: new Map() }))
    expect(evaluateMath(equation, new Map())).toMatchObject({ kind: 'check', equal: true, units: 'agree' })
  })

  it.each(['1 tsp to mL', '1 fl oz to mL', '1 kg to lb', '100 km/h to mph', '1 hp to W', '1 psi to Pa', '2 m to ft in', '-100 cm to ft in'])(
    'rechecks rounded conversions such as %s',
    (input) => {
      const equation = equationLatex(calculate(input, { angle: 'deg', ans: null, variables: new Map() }))
      expect(evaluateMath(equation, new Map())).toMatchObject({ kind: 'comparison', holds: true })
    }
  )

  it('treats the TeX percent sign as division by exactly 100', () => {
    expect(evaluateMath('25\\% =', new Map())).toMatchObject({ kind: 'value', value: 0.25, text: ' \\frac{1}{4}' })
    expect(evaluateMath('200 - 15\\% =', new Map())).toMatchObject({ kind: 'value', value: 199.85 })
    expect(evaluateMath('50\\% ^ 2 =', new Map())).toMatchObject({ kind: 'value', value: 0.25 })
    expect(evaluateMath('x\\% =', new Map([['x', 75]]))).toMatchObject({ kind: 'value', value: 0.75 })
    expect(evaluateMath('25% =', new Map())).toMatchObject({ kind: 'failure' })
  })

  it('keeps inch, fluid ounce, ounce and SI field units distinct', () => {
    const result = (source: string) => evaluateMath(source, new Map())
    expect(result('1\\,\\mathrm{in} = 2.54\\,\\mathrm{cm}')).toMatchObject({ kind: 'check', equal: true, units: 'agree' })
    expect(result('1\\,\\mathrm{fl\\,oz} = 1\\,\\mathrm{oz}')).toMatchObject({ kind: 'check', equal: false, units: 'disagree' })
    for (const name of ['pH', 'dV', 'degF', 'inches']) expect(() => parseUnitValue(name)).toThrow()
  })

  it('keeps the preposition in prose distinct from inches', () => {
    const { statements } = splitMath('x = 1 \\text{ in } A')
    expect(statements.map(({ sides }) => sides.map((side) => side.text.trim()))).toEqual([['x', '1'], ['A']])
    expect(evaluateMath('12\\text{ in} = 1\\mathrm{ft}', new Map())).toMatchObject({ kind: 'check', equal: true, units: 'agree' })
  })

  it('also flags wrong steps with percent and customary units', () => {
    const findings = (latex: string) => checkMath([{ latex, from: 0, section: 1, given: false, ignored: false, display: true }])
    expect(findings('y = 200\\cdot 15\\% = 30')).toEqual([])
    expect(findings('y = 200\\cdot 15\\% = 29')).toMatchObject([{ kind: 'unequal' }])
    expect(findings('x = 1\\,\\mathrm{gal} = 4\\,\\mathrm{qt}')).toEqual([])
    expect(findings('x = 1\\,\\mathrm{gal} = 5\\,\\mathrm{qt}')).toMatchObject([{ kind: 'unequal' }])
  })
})
