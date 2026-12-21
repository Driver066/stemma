import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { electronPosition, measurePhotoelectric, photocell, photoelectric, sampleEnergies, validPhotoelectric } from '../../src/shared/lab/photoelectric'
import { readLab, writeLab } from '../../src/shared/lab/session'

describe('photoelectric cell', () => {
  it('doubles photon rate and saturation current with power at fixed frequency', () => {
    const a = photocell(photoelectric), b = photocell({ ...photoelectric, power: 20 })
    expect(a.photons / 1e13).toBeCloseTo(1.8864877, 6)
    expect(a.current).toBeCloseTo(30.2248655, 6)
    expect(a.stopping).toBeCloseTo(1.02853416, 7)
    expect(b.photons).toBe(2 * a.photons)
    expect(b.current).toBe(2 * a.current)
    expect(b.kinetic).toBe(a.kinetic)
    expect(b.stopping).toBe(a.stopping)
  })

  it('distinguishes no illumination, subthreshold light and the emission threshold', () => {
    const { threshold } = photocell(photoelectric)
    expect(threshold).toBeCloseTo(551.301547, 5)
    const dark = photocell({ ...photoelectric, power: 0 })
    expect(dark).toMatchObject({ photons: 0, current: 0, stopping: null, kinetic: null })
    const red = photocell({ ...photoelectric, frequency: 500, power: 100 })
    expect(red.photons).toBeGreaterThan(0)
    expect(red).toMatchObject({ current: 0, stopping: null, kinetic: null })
    expect(photocell({ ...photoelectric, frequency: threshold })).toMatchObject({ current: 0, kinetic: 0, stopping: 0 })
    expect(photocell({ ...photoelectric, metal: 'Zn' }).kinetic).toBeNull()
  })

  it('recovers the work function from the K-f intercept and the inverse frequency dependence of photon flux', () => {
    const a = photocell(photoelectric), b = photocell({ ...photoelectric, frequency: 1600 })
    expect(b.photons).toBe(a.photons / 2)
    const slope = (b.kinetic! - a.kinetic!) / 800
    expect(slope).toBeCloseTo(0.0041356677, 9)
    expect(a.kinetic! - slope * 800).toBeCloseTo(-2.28, 10)
  })

  it('retards emitted electrons without changing their initial energies', () => {
    const a = photocell(photoelectric)
    const half = photocell({ ...photoelectric, reverse: a.stopping! / 2 })
    expect(half.current).toBeCloseTo(a.current / 2)
    expect(half.kinetic).toBe(a.kinetic)
    expect(photocell({ ...photoelectric, reverse: a.stopping! }).current).toBe(0)
    expect(photocell({ ...photoelectric, reverse: 6 }).current).toBe(0)
    expect(electronPosition(1, 0, 0.25)).toBeCloseTo(0.5)
    expect(electronPosition(1, 0, 0.5)).toBeNull()
    expect(electronPosition(1, 2, 0.5)).toBeCloseTo(0.5)
    expect(electronPosition(1, 2, 0.75)).toBeCloseTo(0.375)
    expect(electronPosition(1, 2, 1)).toBeNull()
    expect(electronPosition(1, 0.5, 3)).toBeNull()
  })

  it('illustrates both collected and returning electrons when the current is partial', () => {
    const { kinetic } = photocell({ ...photoelectric, power: 1 })
    for (const bias of [0.01, 0.6, 1.02]) {
      const sample = sampleEnergies(kinetic, bias, 1)
      expect(sample.some(e => e > bias)).toBe(true)
      expect(sample.some(e => e < bias)).toBe(true)
    }
    expect(sampleEnergies(kinetic, 1.03, 10).every(e => e < 1.03)).toBe(true)
    expect(sampleEnergies(null, 0, 10)).toHaveLength(0)
  })

  it('restores the chosen graph and motion and rejects invalid controls', () => {
    const setup = { ...photoelectric, plot: 'current' as const, time: 4.2 }
    const data = { setup, records: [setup] }
    expect(readLab('photoelectric', writeLab(data))).toEqual(data)
    for (const patch of [{ power: -1 }, { power: 101 }, { reverse: -1 }, { reverse: 6.01 }, { frequency: 299 },
      { frequency: 1801 }, { time: -1 }, { time: 11 }]) expect(validPhotoelectric({ ...setup, ...patch })).toBe(false)
    for (const patch of [{ metal: 'constructor' }, { plot: 'bad' }]) {
      expect(readLab('photoelectric', JSON.stringify({ version: 1, setup: { ...setup, ...patch }, records: [] }))).toBeNull()
    }
    const t = createTranslator('en')
    expect(measurePhotoelectric(setup, t).values).toEqual(['Na', '800', '10', '0', '1.8865e+13', '30.225', '1.029', '1.029'])
    expect(measurePhotoelectric({ ...setup, power: 0 }, t).values.slice(-2)).toEqual(['—', '—'])
  })
})
