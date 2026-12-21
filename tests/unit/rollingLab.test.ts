import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { measureRolling, racers, rolling, rollingMotion, rollingRace, rollingRadius, validRolling } from '../../src/shared/lab/rolling'

describe('rolling and slipping on a uniform incline', () => {
  it('releases all bodies from rest and preserves their individual finish readings', () => {
    const { lanes, duration } = rollingRace(rolling)
    expect(duration).toBeCloseTo(1.27710171, 7)
    const [hoop, disk, sphere] = lanes
    expect(sphere.finish).toBeCloseTo(1.06849995, 7)
    expect(disk.finish).toBeCloseTo(1.10600253, 7)
    expect(hoop.at(disk.finish).arrived).toBe(false)
    expect(sphere.at(disk.finish).time).toBe(sphere.finish)
    for (const m of lanes) {
      expect(m.at(0)).toMatchObject({ x: 0, rim: 0, speed: 0, rotation: 0, arrived: false })
      const end = m.at(duration)
      expect(end).toMatchObject({ x: 2, arrived: true, heat: 0 })
      expect(end.speed).toBe(end.rim)
      expect(end.rotation * rollingRadius).toBeCloseTo(end.x, 10)
      expect(end.rotational).toBeCloseTo(m.k * end.translational, 10)
      expect(end.rotational + end.translational).toBeCloseTo(9.81, 10)
    }
  })

  it('only the hoop slips at μₛ = 0.20, including just after release', () => {
    const s = { ...rolling, muS: 0.2 }
    const { lanes, duration } = rollingRace(s)
    expect(lanes.map(m => m.slips)).toEqual([true, false, false])
    const hoop = lanes[0]
    expect(hoop.critical).toBeCloseTo(0.28867513, 7)
    expect(hoop.at(0.001).speed).toBeGreaterThan(hoop.at(0.001).rim)
    const end = hoop.at(duration)
    expect(end.time).toBeCloseTo(1.01462534, 7)
    expect(end.heat).toBeCloseTo(1.50398326, 7)
    const saved = measureRolling({ ...s, time: duration }, createTranslator('en'))
    expect(saved.headers).toEqual(['Body', 'θ (°)', 'μₛ', 'μₖ', 't (s)', 'v (m/s)', 'ωR (m/s)', 'Kₜ (J)', 'Kᵣ (J)', 'Q (J)'])
    expect(saved.values).toEqual(['Hoop', '30', '0.2', '0.12', '1.0146', '3.942', '1.034', '7.771', '0.535', '1.504'])
  })

  it.each(racers)('accepts limiting static friction and conserves energy for the %s', shape => {
    const { critical } = rollingMotion(rolling, shape)
    expect(rollingMotion({ ...rolling, muS: critical }, shape).slips).toBe(false)
    expect(rollingMotion({ ...rolling, muS: critical - 1e-6 }, shape).slips).toBe(true)
    const m = rollingMotion({ ...rolling, angle: 45, mass: 5, muS: 0.2, muK: 0.2 }, shape)
    for (const t of [0.1, 0.5, m.finish]) {
      const row = m.at(t)
      expect(row.translational + row.rotational + row.heat).toBeCloseTo(5 * 9.81 * Math.SQRT1_2 * row.x, 10)
    }
  })

  it('gives equal arrival times with zero friction and no rotation or heat', () => {
    const { lanes, duration } = rollingRace({ ...rolling, muS: 0, muK: 0 })
    for (const m of lanes) {
      expect(m.finish).toBe(duration)
      expect(m.at(duration)).toMatchObject({ rotational: 0, rim: 0, rotation: 0, heat: 0 })
    }
  })

  it('validates all settings and rejects times after the final crossing', () => {
    expect(validRolling({ ...rolling, time: rollingRace(rolling).duration })).toBe(true)
    expect(validRolling({ ...rolling, angle: 5, distance: 1, mass: 0.1, marker: 360, muK: 0, muS: 0 })).toBe(true)
    for (const patch of [{ angle: 0 }, { angle: 46 }, { mass: 0 }, { distance: 4 }, { marker: -1 }, { marker: 361 },
      { muK: -1 }, { muS: 0.1 }, { muS: 1.1 }, { time: -1 }, { time: 2 }]) {
      expect(validRolling({ ...rolling, ...patch })).toBe(false)
    }
    expect(validRolling({ ...rolling, selected: 'cylinder' as typeof rolling.selected })).toBe(false)
  })
})
