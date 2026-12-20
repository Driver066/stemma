import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { labMarkdown } from '../../src/shared/lab/report'
import { readLab, writeLab } from '../../src/shared/lab/session'
import { acids, bases, equivalent, indicators, pH, titration, transition } from '../../src/shared/lab/titration'
import type { Titration } from '../../src/shared/lab/titration'

const reverse: Titration = { ...titration, acidInBurette: true }
const ammonia: Titration = { ...reverse, baseType: 'NH3', indicator: 'methylRed' }

describe('titration in both directions', () => {
  it('keeps concentrations attached to the correct reagent when switching vessels', () => {
    const s: Titration = { ...reverse, acid: 'HNO3', baseType: 'KOH', molarity: 0.2 }
    expect(equivalent(s)).toBe(12.5)
    expect(equivalent({ ...s, acidInBurette: false })).toBe(50)
    expect(pH(s)).toBeCloseTo(13, 9)
    expect(pH(s, 12.5)).toBeCloseTo(7, 8)
    expect(pH(s, 25)).toBeCloseTo(-Math.log10(.05), 9)
  })

  it('models half-neutralization and hydrolysis of ammonium', () => {
    expect(pH(ammonia)).toBeCloseTo(11.125, 2)
    expect(pH(ammonia, 12.5)).toBeCloseTo(14 + Math.log10(1.8e-5), 2)
    expect(pH(ammonia, 25)).toBeCloseTo(5.28, 2)
    expect(transition(ammonia)).toBe(1)
    expect(transition({ ...ammonia, added: 25.05 })).toBe(0)
    expect(pH({ ...ammonia, baseType: 'CH3NH2' })).toBeGreaterThan(pH(ammonia))
  })

  it('counts two protons but includes partial bisulfate dissociation', () => {
    const s: Titration = { ...titration, acid: 'H2SO4' }
    expect(equivalent(s)).toBe(50)
    expect(equivalent({ ...s, acidInBurette: true })).toBe(12.5)
    // [H+] = 0.1 + x, where (0.1 + x)x / (0.1 - x) = 0.012.
    const x = (Math.sqrt(0.112 ** 2 + 4 * 0.0012) - 0.112) / 2
    expect(pH(s)).toBeCloseTo(-Math.log10(0.1 + x), 9)
    expect(pH(s, 25)).toBeLessThan(2)
    expect(pH(s, 50)).toBeCloseTo(7.289, 2)
  })

  it('balances both weak equilibria and gives the same pH for identical mixtures', () => {
    expect(pH({ ...ammonia, acid: 'CH3COOH' }, 25)).toBeCloseTo(7, 8)
    expect(pH({ ...ammonia, acid: 'HCOOH' }, 25)).toBeCloseTo(6.5, 2)
    for (const acid of Object.keys(acids) as Titration['acid'][]) {
      for (const baseType of Object.keys(bases) as Titration['baseType'][]) {
        const s = { ...titration, acid, baseType, molarity: 0.14, base: 0.09 }
        const swapped = { ...s, acidInBurette: true, volume: 12 }
        expect(pH(s, 12)).toBeCloseTo(pH(swapped, 25), 10)
        expect(pH(s, 12)).toBeGreaterThan(pH(s, 11))
        expect(pH(swapped, 25)).toBeLessThan(pH(swapped, 24))
      }
    }
  })

  it('restores old NaOH trials and exports mixed directions with one unambiguous header', () => {
    const old = { kind: 'titration', acid: 'HCl', molarity: 0.1, volume: 25, base: 0.1,
      indicator: 'phenolphthalein', added: 0, flask: 145, burette: 145, blind: false }
    const data = readLab('titration', JSON.stringify({ version: 1, setup: old, records: [old, ammonia] }))
    expect(data).toEqual({ setup: titration, records: [titration, ammonia] })
    expect(readLab('titration', writeLab(data!))).toEqual(data)
    const report = labMarkdown(data!.records, createTranslator('en'))
    expect(report).toContain('| Sample | Sample (M) | V (mL) | Titrant | Titrant (M) |')
    expect(report).toContain('| HCl | 0.1 | 25 | NaOH | 0.1 |')
    expect(report).toContain('| NH3 | 0.1 | 25 | HCl | 0.1 | Methyl red |')
  })

  it('checks reagent selectors and restores all indicators', () => {
    for (const change of [{ baseType: 'constructor' }, { acid: '__proto__' }, { acidInBurette: 'false' }]) {
      expect(readLab('titration', JSON.stringify({ version: 1, setup: { ...ammonia, ...change }, records: [] }))).toBeNull()
    }
    for (const indicator of Object.keys(indicators) as Titration['indicator'][]) {
      const setup = { ...reverse, indicator }
      expect(transition(setup)).toBe(1)
      expect(transition({ ...setup, added: 50 })).toBe(0)
      expect(readLab('titration', writeLab({ setup, records: [setup] }))?.setup).toEqual(setup)
    }
  })
})
