import { describe, expect, test } from 'vitest'
import { evaluateMath, quantitiesIn, splitUncertainty } from '../../src/shared/formulas/calculate'
import { formatSignificant, formatUncertain, writtenSignificance } from '../../src/shared/formulas/significance'
import { countsSignificantFigures, sigfigsChange } from '../../src/shared/chemistry/sigfigs'
import { readIce, readAmount, reactionTerms } from '../../src/shared/chemistry/ice'
import { readCell, readReagents } from '../../src/shared/chemistry/reagents'
import { calibrationScene, readCalibration } from '../../src/shared/chemistry/calibration'
import { chemBlockHtml, chemBlockKind } from '../../src/renderer/src/chemistry/chemBlocks'
import { createTranslator } from '../../src/shared/i18n'

const sig = (source: string, math: string[] = []): string => {
  const result = evaluateMath(source, quantitiesIn(math), { significant: true })
  return 'text' in result ? result.text.trim().replace(/^=\s*/, '') : JSON.stringify(result)
}

describe('significant figures', () => {
  test('counts the figures of a number as written', () => {
    expect(writtenSignificance('2.50')).toEqual({ figures: 3, place: -2 })
    expect(writtenSignificance('0.0040')).toEqual({ figures: 2, place: -4 })
    expect(writtenSignificance('2500')).toEqual({ figures: 2, place: 2 })
    expect(writtenSignificance('2500.')).toEqual({ figures: 4, place: 0 })
  })

  test('writes a number to so many figures, keeping zeros at its end', () => {
    expect(formatSignificant(0.5, 3)).toBe('0.500')
    expect(formatSignificant(1500, 2)).toBe('1.5 \\times 10^{3}')
    expect(formatSignificant(1.8e-5, 2)).toBe('1.8 \\times 10^{-5}')
    expect(formatUncertain(2.4812, 0.0523).text).toBe('2.48 \\pm 0.05')
    expect(formatUncertain(2.4812, 0.0153).text).toBe('2.481 \\pm 0.015')
    expect(formatUncertain(24812, 523).text).toBe('24800 \\pm 500')
  })

  test('keeps as many figures as chemistry courses count', () => {
    const given = ['m = 12.0\\,\\mathrm{g}', 'M = 24.0\\,\\mathrm{g/mol}', 'V = 0.250\\,\\mathrm{L}']
    expect(sig('\\frac{m}{M} =', given)).toBe('0.500\\,\\mathrm{mol}')
    expect(sig('12.11 + 18.0 + 1.013 =')).toBe('31.1')
    expect(sig('m = 100.0 + 0.01')).toBe('100.0')
    expect(sig('-\\log(1.8 \\times 10^{-5}) =')).toBe('4.74')
    expect(sig('\\mathrm{pH} = -\\log(1.8 \\times 10^{-5}) =')).toBe('4.74')
    expect(sig('10^{-4.74} =')).toBe('1.8 \\times 10^{-5}')
  })

  test('gives results in the units the note wrote, not kilograms', () => {
    expect(sig('m \\cdot 2 =', ['m = 1500\\,\\mathrm{g}'])).toBe('3.0 \\times 10^{3}\\,\\mathrm{g}')
  })

  test('keeps a compound unit together under a power', () => {
    expect(sig('2 (\\mathrm{g}/\\mathrm{mol})^{2} =')).toBe('2\\,\\left(\\mathrm{g}/\\mathrm{mol}\\right)^{2}')
  })

  test('reads back an uncertainty written with a shared power of ten', () => {
    expect(splitUncertainty('x = \\left(1.23 \\pm 0.04\\right) \\times 10^{-3}\\,\\mathrm{g}')).toEqual({
      value: 'x = 1.23 \\times 10^{-3}\\,\\mathrm{g}',
      uncertainty: '0.04 \\times 10^{-3}\\,\\mathrm{g}'
    })
    const known = quantitiesIn(['x = \\left(1.23 \\pm 0.04\\right) \\times 10^{-3}\\,\\mathrm{g}'])
    expect(known.values.get('x')).toBeCloseTo(1.23e-6, 12)
    expect(known.uncertainty?.get('x')).toBeCloseTo(4e-8, 12)
  })

  test('scales an uncertainty by a unit given alone', () => {
    const known = quantitiesIn(['[x] = \\mathrm{g}', 'x = 2.50 \\pm 0.02'])
    expect(known.values.get('x')).toBeCloseTo(0.0025, 9)
    expect(known.uncertainty?.get('x')).toBeCloseTo(2e-5, 9)
    expect(known.significance?.get('x')?.figures).toBe(3)
  })

  test('carries an uncertainty written with \\pm through', () => {
    const result = sig('\\frac{w}{v} =', ['w = 2.50 \\pm 0.02\\,\\mathrm{g}', 'v = 0.02500\\,\\mathrm{L}'])
    expect(result).toContain('\\pm 0.8')
    expect(result).toContain('100.0')
  })

  test('is turned on and off in the front matter', () => {
    expect(countsSignificantFigures('---\nsigfigs: true\n---\ntext')).toBe(true)
    expect(countsSignificantFigures('text')).toBe(false)
    const on = sigfigsChange('# Lab\n', true)
    const note = '# Lab\n'.slice(0, on.from) + on.insert + '# Lab\n'.slice(on.to)
    expect(countsSignificantFigures(note)).toBe(true)
    const off = sigfigsChange(note, false)
    expect(note.slice(0, off.from) + off.insert + note.slice(off.to)).toBe('# Lab\n')
  })
})

describe('ICE tables', () => {
  test('reads amounts and reactions as notes write them', () => {
    expect(readAmount('1.8 \\times 10^{-5}')).toBeCloseTo(1.8e-5)
    expect(readAmount('1.8e-5')).toBeCloseTo(1.8e-5)
    expect(reactionTerms('2HI(g) <=> H2(g) + I2(g)')).toEqual({
      left: [{ formula: 'HI(g)', count: 2 }],
      right: [
        { formula: 'H2(g)', count: 1 },
        { formula: 'I2(g)', count: 1 }
      ]
    })
  })

  test('solves a weak acid for its pH', () => {
    const result = readIce('HA(aq) <=> H+(aq) + A-(aq)\nI: 0.10, 0, 0\nKa = 1.8e-5')
    if (result.kind !== 'table') throw new Error(JSON.stringify(result))
    expect(result.table.x).toBeCloseTo(1.333e-3, 5)
    expect(result.table.pH).toBeCloseTo(2.875, 2)
    expect(result.table.figures).toBe(2)
    expect(result.table.fraction).toBeLessThan(0.05)
  })

  test('leaves water and solids out of the constant', () => {
    const base = readIce('NH3(aq) + H2O(l) <=> NH4+(aq) + OH-(aq)\nI: 0.15, 0, 0\nKb = 1.8e-5')
    if (base.kind !== 'table') throw new Error(JSON.stringify(base))
    expect(base.table.species[1].initial).toBeNull()
    expect(base.table.pH).toBeCloseTo(11.21, 1)
    const salt = readIce('CaF2(s) <=> Ca^2+(aq) + 2F-(aq)\nI: 0, 0\nKsp = 3.9e-11')
    if (salt.kind !== 'table') throw new Error(JSON.stringify(salt))
    expect(salt.table.x).toBeCloseTo(2.14e-4, 6)
  })

  test('goes backwards when only products are put in', () => {
    const result = readIce('H2(g) + I2(g) <=> 2HI(g)\nI: 0, 0, 1.0\nKc = 50')
    if (result.kind !== 'table') throw new Error(JSON.stringify(result))
    expect(result.table.x).toBeLessThan(0)
    const [h2, , hi] = result.table.equilibrium as number[]
    expect(hi ** 2 / h2 ** 2).toBeCloseTo(50, 3)
  })

  test('says what is missing', () => {
    expect(readIce('HA <=> H+ + A-\nKa = 1e-5')).toMatchObject({ kind: 'problem', problem: { kind: 'no-initial' } })
    expect(readIce('HA <=> H+ + A-\nI: 0.1, 0\nKa = 1e-5')).toMatchObject({ kind: 'problem', problem: { kind: 'initial-count' } })
    expect(readIce('HA <=> H+ + A-\nI: 0.1, 0, 0')).toMatchObject({ kind: 'problem', problem: { kind: 'no-constant' } })
  })
})

describe('reagent tables', () => {
  test('tells what each cell is', () => {
    expect(readCell('C7H6O2')).toMatchObject({ kind: 'formula' })
    expect(readCell('1.22 g')).toEqual({ kind: 'mass', value: 1220 })
    expect(readCell('250 µL')).toEqual({ kind: 'volume', value: 0.25 })
    expect(readCell('1.5 eq')).toEqual({ kind: 'equiv', value: 1.5 })
    expect(readCell('d 0.792')).toEqual({ kind: 'density', value: 0.792 })
    expect(readCell('MW 122.12')).toEqual({ kind: 'molarMass', value: 122.12 })
    expect(readCell('2.0 M')).toEqual({ kind: 'molarity', value: 2 })
    expect(readCell('98%')).toEqual({ kind: 'purity', value: 0.98 })
    expect(readCell('cat.')).toEqual({ kind: 'note', text: 'cat.' })
  })

  test('works out amounts from equivalents, and the yield', () => {
    const table = readReagents(
      [
        'Reagent | Formula | Amount | Equiv',
        'benzoic acid | C7H6O2 | 1.22 g | 1 equiv',
        'methanol | CH3OH | 3 equiv | d 0.792',
        'NaOH | 2.0 M | 1.5 eq',
        'product: methyl benzoate | C8H8O2 | 1.05 g'
      ].join('\n')
    )
    expect(table.reference).toBe(0)
    const [acid, methanol, base, ester] = table.rows
    expect(acid.mmol).toBeCloseTo(9.99, 2)
    expect(methanol.mass).toBeCloseTo(960.3, 0)
    expect(methanol.volume).toBeCloseTo(1.21, 2)
    expect(base.molarMass).toBeCloseTo(40.0, 1)
    expect(base.volume).toBeCloseTo(7.49, 2)
    expect(ester.product).toBe(true)
    expect(ester.theoretical?.mass).toBeCloseTo(1360, -1)
    expect(ester.yield).toBeCloseTo(0.772, 3)
  })
})

describe('calibration curves', () => {
  const source = 'x: c (mg/L)\ny: A\n0, 0.002\n1.0, 0.101\n2.0, 0.198\n4.0, 0.405\nunknown: 0.150, 0.153, 0.149'

  test('fits a line and reads an unknown off it, with its uncertainty', () => {
    const result = readCalibration(source)
    if (result.kind !== 'fit') throw new Error(JSON.stringify(result))
    const { fit } = result
    expect(fit.slope).toBeCloseTo(0.10074, 5)
    expect(fit.intercept).toBeCloseTo(0.0002, 4)
    expect(fit.rSquared).toBeGreaterThan(0.999)
    expect(fit.unknowns[0].x).toBeCloseTo(1.4936, 3)
    expect(fit.unknowns[0].sx).toBeCloseTo(0.0242, 3)
    expect(calibrationScene(fit).shapes.filter((shape) => shape.kind === 'point')).toHaveLength(5)
  })

  test('needs three standards', () => {
    expect(readCalibration('0, 0\n1, 1')).toMatchObject({ kind: 'problem', problem: 'too-few' })
    expect(readCalibration('0, 0\n1, 1\nabc')).toMatchObject({ kind: 'problem', problem: 'bad-line' })
  })
})

describe('chemistry blocks as HTML', () => {
  const t = createTranslator('en')

  test('knows its fences', () => {
    expect(chemBlockKind('ice')).toBe('ice')
    expect(chemBlockKind('Reagents')).toBe('reagents')
    expect(chemBlockKind('python')).toBeNull()
  })

  test('draws each block', () => {
    const ice = chemBlockHtml('ice', 'HA(aq) <=> H+(aq) + A-(aq)\nI: 0.10, 0, 0\nKa = 1.8e-5', t)
    expect(ice).toContain('chem-ice-table')
    expect(ice).toContain('pH')
    const reagents = chemBlockHtml('reagents', 'benzoic acid | C7H6O2 | 1.22 g | 1 equiv\nproduct: ester | C8H8O2 | 1.05 g', t)
    expect(reagents).toContain('Theoretical yield of ester: 1.36 g')
    expect(reagents).toContain('77.2 %')
    const curve = chemBlockHtml('calibration', '0, 0\n1, 1.1\n2, 1.9\nunknown: 1', t)
    expect(curve).toContain('<svg')
    expect(chemBlockHtml('calibration', '0, 0', t)).toContain('At least three standards')
  })
})
