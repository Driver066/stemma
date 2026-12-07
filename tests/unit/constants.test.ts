import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { PHYSICAL_CONSTANTS, constantByName } from '../../src/shared/constants/table'
import {
  CONSTANT_GROUPS,
  definitionLatex,
  plainDigits,
  plainNumber,
  roundedDigits,
  valueLatex
} from '../../src/shared/constants/model'
import type { ConstantValue } from '../../src/shared/constants/model'
import { indexConstants, searchConstants } from '../../src/shared/constants/search'
import { parseUnitValue } from '../../src/shared/formulas/unitTable'
import { evaluateMath, quantitiesIn } from '../../src/shared/formulas/calculate'
import { unitText } from '../../src/shared/formulas/expression'

const byId = (id: string) => {
  const constant = PHYSICAL_CONSTANTS.find((candidate) => candidate.id === id)
  if (!constant) throw new Error(`no constant ${id}`)
  return constant
}
const value = (id: string): number => byId(id).value

function allValues(): { id: string; value: ConstantValue }[] {
  return PHYSICAL_CONSTANTS.flatMap((constant) => [
    { id: constant.id, value: constant as ConstantValue },
    ...(constant.alternatives ?? []).map((alternative) => ({
      id: `${constant.id} (${alternative.unit})`,
      value: alternative
    }))
  ])
}

const close = (a: number, b: number, relative = 1e-12): void => {
  expect(Math.abs(a - b) / Math.abs(b)).toBeLessThan(relative)
}

describe('the table of constants', () => {
  it('has ids, names and aliases that are not used twice', () => {
    const ids = PHYSICAL_CONSTANTS.map((constant) => constant.id)
    expect(new Set(ids).size).toBe(ids.length)
    const names = PHYSICAL_CONSTANTS.flatMap((constant) => [constant.name, ...constant.aliases])
    expect(new Set(names).size).toBe(names.length)
  })

  it('puts every constant in a known group, with names in both languages', () => {
    for (const constant of PHYSICAL_CONSTANTS) {
      expect(CONSTANT_GROUPS).toContain(constant.group)
      expect(constant.title.en.length, constant.id).toBeGreaterThan(0)
      expect(constant.title.zh, constant.id).toMatch(/\p{Script=Han}/u)
    }
  })

  it('gives each value digits that agree with its number, and an uncertainty unless exact', () => {
    for (const { id, value: entry } of allValues()) {
      const shown = Number(plainDigits(entry)) * 10 ** entry.exponent
      // Digits that go on (…) are cut, not rounded.
      close(shown, entry.value, entry.digits.endsWith('…') ? 1e-8 : 1e-11)
      if (entry.exact) expect(entry.uncertainty, id).toBeNull()
      if (!entry.exact && (byId(id.split(' ')[0]).source === 'codata' || byId(id.split(' ')[0]).source === 'derived')) {
        expect(entry.uncertainty, id).toMatch(/^\d+$/)
      }
    }
  })

  it('writes units that the unit reader knows, the same in plain text and in LaTeX', () => {
    for (const { id, value: entry } of allValues()) {
      const plain = parseUnitValue(entry.unit)
      if (entry.unit === '1') {
        expect(entry.unitLatex, id).toBe('')
        continue
      }
      const written = parseUnitValue(unitText(entry.unitLatex.replace(/^\\mathrm\{(.*)\}$/, '$1')))
      expect(
        written.dimension.map((power) => power || 0),
        id
      ).toEqual(plain.dimension.map((power) => power || 0))
      close(written.factor, plain.factor)
    }
  })

  it('typesets every symbol and value', () => {
    for (const { id, value: entry } of allValues()) {
      expect(
        () => katex.renderToString(definitionLatex(entry), { throwOnError: true, strict: 'ignore' }),
        id
      ).not.toThrow()
    }
  })

  it('agrees with the relations between the exact constants', () => {
    close(value('reduced-planck'), value('planck') / (2 * Math.PI))
    close(value('gas-constant'), value('avogadro') * value('boltzmann'))
    close(value('faraday'), value('avogadro') * value('elementary-charge'))
    close(value('magnetic-flux-quantum'), value('planck') / (2 * value('elementary-charge')))
    close(value('von-klitzing'), value('planck') / value('elementary-charge') ** 2)
    close(value('coulomb'), 1 / (4 * Math.PI * value('vacuum-permittivity')), 1e-10)
    const k = value('boltzmann')
    const h = value('planck')
    const c = value('speed-of-light')
    close(value('stefan-boltzmann'), (2 * Math.PI ** 5 * k ** 4) / (15 * h ** 3 * c ** 2))
    close(value('molar-volume'), (value('gas-constant') * 273.15) / 101325)
  })

  it('agrees with the relations between the measured constants, within their uncertainty', () => {
    // μ₀ ε₀ c² = 1, and α = e²/(4π ε₀ ħ c).
    close(value('vacuum-permeability') * value('vacuum-permittivity') * value('speed-of-light') ** 2, 1, 1e-9)
    const alpha =
      value('elementary-charge') ** 2 /
      (4 * Math.PI * value('vacuum-permittivity') * value('reduced-planck') * value('speed-of-light'))
    close(alpha, value('fine-structure'), 1e-9)
    close(
      value('bohr-radius'),
      value('reduced-planck') / (value('electron-mass') * value('speed-of-light') * alpha),
      1e-9
    )
  })

  it('keeps the values of the CODATA 2022 table', () => {
    expect(byId('gravitation').digits).toBe('6.674 30')
    expect(byId('gravitation').uncertainty).toBe('15')
    expect(byId('electron-mass').digits).toBe('9.109 383 7139')
    expect(byId('fine-structure').alternatives?.[0].digits).toBe('137.035 999 177')
    expect(byId('vacuum-permittivity').digits).toBe('8.854 187 8188')
  })
})

describe('writing a constant', () => {
  it('writes the symbol, the value and the unit, which Work Out Result reads back', () => {
    for (const { id, value: entry } of allValues()) {
      // Not one symbol, as m_e c^2 or 1 eV; and e, which math reads as Euler's number.
      if (/\s|\\,|c\^2|\^\{-1\}|^hc|^e$/.test(entry.latex)) continue
      const known = quantitiesIn([definitionLatex(entry)])
      const symbol = [...known.values.keys()]
      expect(symbol.length, `${id}: ${definitionLatex(entry)}`).toBe(1)
      const unit = parseUnitValue(entry.unit)
      close(known.values.get(symbol[0])!, entry.value * unit.factor, 1e-9)
      if (entry.unit !== '1') {
        expect(
          known.units.get(symbol[0])?.map((power) => power || 0),
          id
        ).toEqual(unit.dimension.map((power) => power || 0))
      }
    }
  })

  it('lets a note work out with the inserted values', () => {
    const notes = [definitionLatex(byId('planck')), definitionLatex(byId('speed-of-light'))]
    const result = evaluateMath('\\frac{h c}{500\\,\\mathrm{nm}} =', quantitiesIn(notes))
    expect(result.kind).toBe('value')
    if (result.kind === 'value') close(result.value, (6.62607015e-34 * 299792458) / 500e-9, 1e-9)
  })

  it('rounds to a number of significant figures', () => {
    expect(valueLatex(byId('planck'), 3)).toBe('6.63 \\times 10^{-34}\\,\\mathrm{J\\,s}')
    expect(valueLatex(byId('planck'))).toBe('6.62607015 \\times 10^{-34}\\,\\mathrm{J\\,s}')
    expect(roundedDigits(byId('speed-of-light'), 3)).toEqual({ mantissa: '3.00', exponent: 8 })
    expect(roundedDigits(byId('gas-constant'), 4)).toEqual({ mantissa: '8.314', exponent: 0 })
    expect(roundedDigits(byId('gravitation'), 10)).toEqual({ mantissa: '6.67430', exponent: -11 })
    expect(plainNumber(byId('boltzmann'))).toBe('1.380649e-23')
    expect(valueLatex(byId('vacuum-impedance'), 4)).toBe('376.7\\,\\mathrm{\\Omega}')
  })
})

describe('finding a constant', () => {
  const index = indexConstants(PHYSICAL_CONSTANTS)
  const first = (query: string): string | undefined => searchConstants(index, query)[0]?.id

  it('finds a constant by its name in either language', () => {
    expect(first('Planck')).toBe('planck')
    expect(first('普朗克')).toBe('planck')
    expect(first('玻尔兹曼')).toBe('boltzmann')
    expect(first('gas constant')).toBe('gas-constant')
    expect(first('电子质量')).toBe('electron-mass')
  })

  it('finds a constant by the first letters of its pinyin', () => {
    expect(first('plkcs')).toBe('planck')
    expect(first('afjdlcs')).toBe('avogadro')
    expect(first('wyylcs')).toBe('gravitation')
  })

  it('finds a constant by its symbol, telling letter case apart', () => {
    expect(first('hbar')).toBe('reduced-planck')
    expect(first('k_B')).toBe('boltzmann')
    expect(first('m_e')).toBe('electron-mass')
    expect(first('G')).toBe('gravitation')
    expect(first('g')).toBe('standard-gravity')
    expect(first('epsilon_0')).toBe('vacuum-permittivity')
    expect(first('ε0')).toBe('vacuum-permittivity')
  })

  it('finds a constant by another word for it', () => {
    expect(first('光速')).toBe('speed-of-light')
    expect(first('电子伏')).toBe('electron-volt')
    expect(first('1/137')).toBe('fine-structure')
  })

  it('lists them all for an empty query, in the order of the table', () => {
    expect(searchConstants(index, '  ').length).toBe(PHYSICAL_CONSTANTS.length)
  })

  it('finds the constants the calculator takes by name', () => {
    for (const name of [
      'c',
      'g',
      'G',
      'h',
      'ħ',
      'hbar',
      'q_e',
      'm_e',
      'm_p',
      'm_n',
      'm_u',
      'k_B',
      'N_A',
      'R',
      'F',
      'ε_0',
      'eps0',
      'μ_0',
      'mu0',
      'k_e',
      'a_0',
      'σ_SB',
      'sigma_SB'
    ]) {
      expect(constantByName(name), name).toBeDefined()
    }
  })
})
