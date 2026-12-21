import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { measureStanding, standing, standingWave, validStanding } from '../../src/shared/lab/standing'

describe('standing waves on a string', () => {
  it('fits two loops between fixed ends and measures the probe amplitude', () => {
    const m = standingWave(standing)
    expect(m.modes.slice(0, 3).map(mode => mode.frequency)).toEqual([5, 10, 15])
    expect(m.wavelength).toBe(2)
    expect(m.matched).toBe(true)
    expect(m.nodes).toEqual([0, 1, 2])
    expect(m.antinodes).toEqual([0.5, 1.5])
    expect(m.shape(0.5)).toBe(1)
    expect(m.shape(1.5)).toBe(-1)
    expect(m.phase(0.025)).toBeCloseTo(0, 12)
    expect(m.phase(0.05)).toBeCloseTo(-1, 12)
    expect(m.phase(0.4)).toBeCloseTo(1, 12)
  })
  it('allows only odd harmonics at the free boundary, with a final antinode', () => {
    const m = standingWave({ ...standing, free: true, frequency: 7.5 })
    expect(m.modes.slice(0, 3).map(mode => mode.frequency)).toEqual([2.5, 7.5, 12.5])
    expect(m.nearest).toEqual({ order: 2, harmonic: 3, frequency: 7.5 })
    expect(m.nodes).toEqual([0, 4 / 3])
    expect(m.antinodes).toEqual([2 / 3, 2])
    expect(m.shape(2)).toBe(-1)
    expect(m.shape(2.001)).toBeCloseTo(m.shape(1.999), 12)
  })
  it('marks a trial as off mode without inventing nodes or amplitudes', () => {
    for (const [free, frequency] of [[true, 10], [false, 7.5]] as const) {
      const s = { ...standing, free, frequency }
      expect(validStanding(s)).toBe(true)
      expect(validStanding({ ...s, time: 0.01 })).toBe(false)
      const m = standingWave(s)
      expect(m.matched).toBe(false)
      expect(m.residual).toBeCloseTo(1, 12)
      expect(m.nodes).toEqual([])
      expect(m.antinodes).toEqual([])
      expect(measureStanding(s, createTranslator('en')).values[7]).toBe('—')
    }
  })
  it('offers at least three valid modes and keeps every marker on the right phase', () => {
    for (const free of [false, true]) for (const length of [1, 1.8, 3]) for (const speed of [15, 24.2, 30]) {
      const s = { ...standing, free, length, speed }
      const m = standingWave(s)
      expect(m.modes.length).toBeGreaterThanOrEqual(3)
      for (const { frequency } of m.modes) {
        const tuned = { ...s, frequency, time: 4 / frequency }
        expect(validStanding(tuned)).toBe(true)
        const wave = standingWave(tuned)
        expect(wave.matched).toBe(true)
        for (const x of wave.nodes) expect(wave.shape(x)).toBeCloseTo(0, 12)
        for (const x of wave.antinodes) expect(Math.abs(wave.shape(x))).toBeCloseTo(1, 12)
      }
    }
  })
  it('rejects impossible settings and exports the selected sample in both languages', () => {
    for (const patch of [{ length: 0.99 }, { speed: 31 }, { frequency: 0 }, { frequency: 45.1 },
      { probe: 2.1 }, { probe: -0.1 }, { time: -1 }, { time: 0.401 }]) {
      expect(validStanding({ ...standing, ...patch })).toBe(false)
    }
    for (const lang of ['en', 'zh-CN'] as const) {
      const t = createTranslator(lang)
      const row = measureStanding(standing, t)
      expect(row.headers.length).toBe(8)
      expect(row.values).toEqual([t('lab.standingFixed'), '2', '20', '10', '2', '2', '0.5', '1.0000'])
    }
  })
})
