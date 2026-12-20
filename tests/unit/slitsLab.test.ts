import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { detections, maxDetections, measureSlits, slitPattern, slits, validSlits } from '../../src/shared/lab/slits'
import { readLab, writeLab } from '../../src/shared/lab/session'

describe('Fraunhofer diffraction and interference', () => {
  it('resolves a 4 mm interference period inside a 20 mm diffraction envelope', () => {
    const two = slitPattern(slits)
    const one = slitPattern({ ...slits, mode: 'single' })
    expect(two.period).toBeCloseTo(4)
    expect(one.period).toBeNull()
    expect(one.width).toBeCloseTo(20)
    expect(two.width).toBe(one.width)
    expect(one.intensity(0)).toBe(1)
    expect(two.intensity(0)).toBe(1)
    for (const sign of [-1, 1]) {
      expect(two.intensity(sign * 2)).toBeCloseTo(0, 12)
      expect(two.intensity(sign * 4)).toBeCloseTo(one.intensity(4), 12)
      expect(one.intensity(sign * 10)).toBeCloseTo(0, 12)
      expect(one.intensity(sign * 5)).toBeCloseTo(4 / Math.PI ** 2, 12)
    }
  })

  it('scales with distance and wavelength, and suppresses missing orders', () => {
    expect(slitPattern({ ...slits, distance: 4 })).toMatchObject({ width: 40, period: 8 })
    expect(slitPattern({ ...slits, wavelength: 600 }).period).toBeCloseTo(4.8)
    expect(slitPattern({ ...slits, width: 0.05 })).toMatchObject({ width: 40, period: 4 })
    const p = slitPattern({ ...slits, spacing: 0.5 })
    expect(p.period).toBeCloseTo(2)
    expect(p.intensity(10)).toBeCloseTo(0, 12)
  })

  it('samples photons reproducibly and favors bright fringes over dark ones', () => {
    const p = slitPattern(slits)
    const hits = detections(p, maxDetections)
    expect(hits.every(h => h.x >= 0 && h.x < 1 && h.y >= 0 && h.y < 1)).toBe(true)
    expect(detections(p, 100)).toEqual(hits.slice(0, 100))
    const near = (x: number) => hits.filter(h => Math.abs((2 * h.x - 1) * p.span - x) < 0.25).length
    expect(near(0)).toBeGreaterThan(500)
    expect(near(2)).toBeLessThan(40)
  })

  it('expands the ruler and rejects invalid settings or exposure counts', () => {
    const wide = { ...slits, wavelength: 700, width: 0.02, spacing: 0.16, distance: 4, probe: 140 }
    expect(validSlits(wide)).toBe(true)
    expect(slitPattern(wide).intensity(140)).toBeCloseTo(0, 12)
    expect(validSlits({ ...slits, wavelength: 400, width: 0.15, spacing: 0.5, distance: 0.5, probe: -25 })).toBe(true)
    for (const patch of [{ wavelength: 399 }, { width: 0 }, { spacing: 0.1 }, { distance: 4.01 }, { probe: 26 },
      { count: 1 }, { points: true, count: 1.5 }, { points: true, count: maxDetections + 1 }]) {
      expect(validSlits({ ...slits, ...patch })).toBe(false)
    }
    expect(readLab('slits', JSON.stringify({ version: 1, setup: { ...slits, mode: 'triple' }, records: [] }))).toBeNull()
  })

  it('round-trips exposures and records the position and relative intensity in either mode', () => {
    const setup = { ...slits, probe: 2, points: true, count: 100 }
    const data = { setup, records: [setup] }
    expect(readLab('slits', writeLab(data))).toEqual(data)
    const t = createTranslator('en')
    expect(measureSlits(setup, t).values).toEqual(['500', '0.1', '0.25', '2', '4.00', '20.00', '2', '0.0000', '100'])
    expect(measureSlits({ ...slits, mode: 'single' }, t).values).toEqual(['500', '0.1', 'Single slit', '2', '—', '20.00', '0', '1.0000', '—'])
  })
})
