import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { exampleCycle, gamma, limits, maxStages, measurePiston, piston, pistonPath, processes, stage, validPiston } from '../../src/shared/lab/piston'
import type { Piston } from '../../src/shared/lab/piston'

describe('quasistatic paths of a monatomic ideal gas', () => {
  it('uses positive work on the gas and positive heat into the gas', () => {
    const expanded = pistonPath({ ...piston, end: 3 })
    expect(expanded.total).toEqual({ w: -200, q: 500, du: 300 })
    expect(expanded.temperature).toBe(900)
    expect(expanded.closed).toBe(false)
    const compressed = pistonPath({ ...piston, end: .5 })
    expect(compressed.total).toEqual({ w: 50, q: -125, du: -75 })
  })
  it('locks the appropriate parameter for each process', () => {
    const a = { p: 100, v: 1 }
    const fixedVolume = stage(a, 'isochoric', 250)
    expect(fixedVolume.b.v).toBe(1)
    expect(fixedVolume.w).toBeCloseTo(0)
    expect(fixedVolume.q).toBe(225)
    const fixedTemperature = stage(a, 'isothermal', 2)
    expect(fixedTemperature.b.p).toBe(50)
    expect(fixedTemperature.q).toBeCloseTo(100 * Math.log(2))
    expect(fixedTemperature.du).toBe(0)
    const insulated = stage(a, 'adiabatic', 2)
    expect(insulated.b.p).toBeCloseTo(100 / 2 ** gamma)
    expect(insulated.q).toBe(0)
    expect(insulated.w).toBeCloseTo(150 * (2 ** (-2/3) - 1))
  })
  it('gives the signed rectangular area over a closed path and reverses sign in reverse order', () => {
    const r = pistonPath(exampleCycle)
    expect(r.steps).toHaveLength(4)
    expect(r.closed).toBe(true)
    expect(r.total).toEqual({ w: -100, q: 100, du: 0 })
    expect(r.temperature).toBe(piston.temperature)
    const backwards = pistonPath({ ...piston, path: 'isochoric:50,isobaric:3,isochoric:100', end: 1 })
    expect(backwards.closed).toBe(true)
    expect(backwards.total).toEqual({ w: 100, q: -100, du: 0 })
    const table = measurePiston(exampleCycle, createTranslator('en'))
    expect(table.headers).toHaveLength(8)
    expect(table.values).toEqual(['4', 'Isochoric', '1', '100', '300', '100', '-100', '0'])
  })
  it('respects pressure limits even at extreme starting volumes and pressures', () => {
    for (const process of processes) for (const pressure of [20, 100, 500]) for (const volume of [.5, 1, 4]) {
      const [lo, hi] = limits({ p: pressure, v: volume }, process)
      expect(lo).toBeLessThanOrEqual(hi)
      for (const end of [lo, hi]) expect(validPiston({ ...piston, pressure, volume, process, end })).toBe(true)
    }
  })
  it('bounds each stage and rejects malformed and oversized histories', () => {
    expect(validPiston(exampleCycle)).toBe(true)
    for (const path of ['bad:2', 'isobaric:NaN', ',isochoric:100', 'isobaric:0.1', 'isochoric:1',
      'isothermal:2.3extra', 'adiabatic:4', Array(maxStages).fill('isobaric:2').join(',')]) {
      expect(validPiston({ ...piston, path })).toBe(false)
    }
    for (const patch of [{ process: 'bad' }, { temperature: 0 }, { end: Infinity }, { volume: 5 }, { pressure: -1 }]) {
      expect(validPiston({ ...piston, ...patch } as Piston)).toBe(false)
    }
  })
})
