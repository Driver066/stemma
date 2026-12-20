import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { incline, inclineMotion, measureIncline, validIncline } from '../../src/shared/lab/incline'

describe('inclined plane with dry friction', () => {
  it('uses only the static friction required for balance, up to and including the critical angle', () => {
    const m = inclineMotion(incline)
    expect(m.critical).toBeCloseTo(26.565051, 6)
    expect(m.normal).toBeCloseTo(9.21838461, 7)
    expect(m.friction).toBeCloseTo(3.35521761, 7)
    expect(m.friction).toBeLessThan(m.limit)
    expect(m.at(10)).toEqual({ time: 2, distance: 0, speed: 0 })
    const edge = inclineMotion({ ...incline, angle: m.critical })
    expect(edge.sliding).toBe(false)
    expect(edge.friction).toBeCloseTo(edge.limit, 12)
    expect(edge.acceleration).toBe(0)
    expect(inclineMotion({ ...incline, angle: m.critical + 0.00001 }).sliding).toBe(true)
  })

  it('times a slide from rest and stops at the finish without changing the approach speed', () => {
    const setup = { ...incline, angle: 30 }
    const m = inclineMotion(setup)
    expect(m.friction).toBeCloseTo(2.54871276, 7)
    expect(m.acceleration).toBeCloseTo(2.35628724, 7)
    expect(m.duration).toBeCloseTo(1.30291439, 7)
    expect(m.at(m.duration / 2).distance).toBeCloseTo(0.5, 12)
    expect(m.at(m.duration + 1).distance).toBe(2)
    expect(m.at(m.duration).speed).toBeCloseTo(3.07004054, 7)
    expect(validIncline({ ...setup, time: m.duration })).toBe(true)
    expect(validIncline({ ...setup, time: m.duration + 0.001 })).toBe(false)
    expect(measureIncline(setup, createTranslator('en')).values)
      .toEqual(['30', '0.5', '0.3', '1', '26.565', '8.496', '2.549', '2.356', '0.000', '0.000'])
    expect(measureIncline({ ...setup, time: 1 }, createTranslator('en')).values.slice(-2)).toEqual(['1.000', '1.178'])
  })

  it('retains a small nonzero acceleration just above the critical angle', () => {
    const setup = { ...incline, angle: 26.566, muK: 0.5 }
    expect(measureIncline(setup, createTranslator('en')).values[7]).toBe('1.82e-4')
  })

  it('separates the effects of mass, static friction and kinetic friction', () => {
    const s = { ...incline, angle: 30 }
    const m = inclineMotion(s)
    const heavier = inclineMotion({ ...s, mass: 3 })
    expect(heavier.normal).toBeCloseTo(3 * m.normal, 12)
    expect(heavier.acceleration).toBeCloseTo(m.acceleration, 12)
    const smooth = inclineMotion({ ...s, muK: 0 })
    expect(smooth.critical).toBe(m.critical)
    expect(smooth.acceleration).toBeCloseTo(4.905, 12)
    expect(inclineMotion({ ...s, muS: 0.6 }).acceleration).toBe(0)
    expect(inclineMotion({ ...s, angle: 0, muS: 0, muK: 0 }).friction).toBe(0)
  })

  it('enforces the apparatus limits and the friction inequality', () => {
    expect(validIncline(incline)).toBe(true)
    expect(validIncline({ ...incline, muK: 1, muS: 1, angle: 60, mass: 10, distance: 3 })).toBe(true)
    for (const bad of [{ angle: -1 }, { angle: 61 }, { mass: 0 }, { mass: 11 }, { muK: -0.1 }, { muK: 0.6 },
      { muS: 1.1 }, { distance: 0.24 }, { distance: 3.1 }, { time: -0.1 }, { time: 2.1 }]) {
      expect(validIncline({ ...incline, ...bad })).toBe(false)
    }
  })
})
