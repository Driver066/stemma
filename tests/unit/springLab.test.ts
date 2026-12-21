import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { measureSpring, oscillator, spring, validSpring } from '../../src/shared/lab/spring'

describe('ideal spring oscillator', () => {
  it('moves the equilibrium without changing the period or relative motion', () => {
    const vertical = oscillator(spring)
    const horizontal = oscillator({ ...spring, vertical: false })
    expect(vertical.stretch).toBeCloseTo(0.24525, 10)
    expect(horizontal.stretch).toBe(0)
    expect(oscillator({ ...spring, gravity: 0 }).stretch).toBe(0)
    expect(vertical.period).toBeCloseTo(0.99345882658, 10)
    expect(horizontal.period).toBe(vertical.period)
    expect(horizontal.at(0.7)).toEqual(vertical.at(0.7))
    expect(oscillator({ ...spring, mass: 2 }).period).toBeCloseTo(2 * vertical.period)
  })
  it('matches phase, peak velocity and energy over the entire run', () => {
    const { at, period, vmax } = oscillator(spring)
    expect(at(period / 4).x).toBeCloseTo(0, 12)
    expect(at(period / 4).v).toBeCloseTo(-vmax, 12)
    expect(at(period / 4).kinetic).toBeCloseTo(0.1, 12)
    expect(at(period / 2).x).toBeCloseTo(-0.1, 12)
    const launched = oscillator({ ...spring, velocity: -1.5, displacement: -0.3 })
    expect(launched.at(launched.duration).x).toBeCloseTo(-0.3, 12)
    expect(launched.at(launched.duration).v).toBeCloseTo(-1.5, 12)
    for (let i = 0; i <= 64; i++) {
      const point = launched.at(launched.duration * i / 64)
      expect(point.potential + point.kinetic).toBeCloseTo(launched.energy, 12)
    }
  })
  it('handles equilibrium, zero displacement launches and input limits', () => {
    const still = oscillator({ ...spring, displacement: 0 })
    expect(still.energy).toBe(0)
    expect(still.at(1).x).toBeCloseTo(0)
    const moving = oscillator({ ...spring, displacement: 0, velocity: 1.5 })
    expect(moving.at(moving.period / 4).x).toBeCloseTo(moving.amplitude)
    expect(validSpring({ ...spring, time: still.duration })).toBe(true)
    for (const update of [{ mass: 0 }, { stiffness: 81 }, { gravity: -0.1 }, { velocity: 1.51 },
      { displacement: -0.31 }, { time: -1 }, { time: still.duration + 0.01 }]) {
      expect(validSpring({ ...spring, ...update })).toBe(false)
    }
  })
  it('exports readings at the recorded instant in both languages', () => {
    const sample = { ...spring, time: oscillator(spring).period / 4 }
    for (const lang of ['en', 'zh-CN'] as const) {
      const t = createTranslator(lang)
      const { headers, values } = measureSpring(sample, t)
      expect(headers).toHaveLength(8)
      expect(values).toEqual([t('lab.springVertical'), '0.5', '20', '24.53', '0.9935', '0.2484', '0', '-0.63246'])
    }
  })
})
