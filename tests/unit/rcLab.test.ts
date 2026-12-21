import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { flipSwitch, measureRc, rc, timeConstant, transient, validRc } from '../../src/shared/lab/rc'

describe('RC charging and discharging', () => {
  it('converts kΩ and μF to seconds and evaluates the one-time-constant readings', () => {
    expect(timeConstant(rc)).toBe(1)
    expect(transient(rc)).toEqual({ voltage: 0, current: 0.6 })
    const full = { ...rc, charging: false, initial: 6 }
    expect(transient(full)).toEqual({ voltage: 6, current: -0.6 })
    expect(transient(rc, 1).voltage).toBeCloseTo(3.792723353, 8)
    expect(transient(full, 1).voltage).toBeCloseTo(2.207276647, 8)
    expect(transient(rc, 1).current).toBeCloseTo(0.220727665, 8)
    expect(transient(full, 1).current).toBeCloseTo(-0.220727665, 8)
  })
  it('preserves capacitor voltage across live switching while current jumps by E/R', () => {
    let s = rc
    for (const time of [1.5, 0.25, 4, 0.05, 0, 5]) {
      const before = transient(s, time)
      const next = flipSwitch({ ...s, time })
      expect(next.time).toBe(0)
      expect(validRc(next)).toBe(true)
      const after = transient(next)
      expect(after.voltage).toBe(before.voltage)
      expect(after.current - before.current).toBeCloseTo((next.charging ? 1 : -1) * s.source / s.resistance, 12)
      s = next
    }
  })
  it('changes the time scale with R or C but only R alters the initial current', () => {
    const doubleR = { ...rc, resistance: 20 }
    const doubleC = { ...rc, capacitance: 200 }
    expect(transient(doubleR, 2).voltage).toBe(transient(rc, 1).voltage)
    expect(transient(doubleC, 2)).toEqual(transient(rc, 1))
    expect(transient(doubleR).current).toBe(0.3)
    expect(transient({ ...rc, charging: false }).current).toBe(0)
  })
  it('rejects unsafe values and out-of-range times, including after shortening τ', () => {
    expect(validRc({ ...rc, resistance: 1, capacitance: 10, time: 0.05 })).toBe(true)
    expect(validRc({ ...rc, resistance: 100, capacitance: 1000, time: 500 })).toBe(true)
    for (const patch of [{ source: 0 }, { source: 25 }, { resistance: 0 }, { capacitance: -10 },
      { initial: -1 }, { initial: 6.1 }, { time: -1 }, { time: 5.001 }, { time: 1, capacitance: 10 }]) {
      expect(validRc({ ...rc, ...patch })).toBe(false)
    }
  })
  it('records comparable signed measurements in both languages', () => {
    for (const locale of ['en', 'zh-CN'] as const) {
      const t = createTranslator(locale)
      const row = measureRc({ ...rc, charging: false, initial: 6, time: 1 }, t)
      expect(row.values).toEqual([t('lab.rcDischarge'), '6', '10', '100', '6', '1', '2.2073', '-0.22073'])
      expect(row.headers).toHaveLength(row.values.length)
    }
  })
})
