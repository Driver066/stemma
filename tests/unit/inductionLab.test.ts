import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { induced, induction, measureInduction, validInduction } from '../../src/shared/lab/induction'
import type { Induction } from '../../src/shared/lab/induction'

const frame: Induction = { ...induction, scene: 'frame', x: 0 }

describe('magnetic flux and induction', () => {
  it('uses the signed rate of change of all linked flux', () => {
    for (const s of [induction, frame]) {
      const m = induced(s)
      const dt = 1e-5
      const dx = m.velocity * dt * 100
      const rate = (induced(s, s.x + dx).linkage - induced(s, s.x - dx).linkage) / (2 * dt)
      expect(m.emf).toBeCloseTo(-rate, 9)
      expect(induced({ ...s, speed: 0 }).emf).toBeCloseTo(0)
    }
  })

  it('reverses the emf on leaving the coil and scales it with speed and turns', () => {
    const m = induced(induction)
    expect(m.emf).toBeCloseTo(-.020826, 6)
    expect(induced(induction, 0).emf).toBeCloseTo(0)
    expect(induced(induction, 5).emf).toBeCloseTo(-m.emf)
    expect(induced({ ...induction, turns: 10 }).emf).toBeCloseTo(2 * m.emf)
    expect(induced({ ...induction, speed: 20 }).power).toBeCloseTo(4 * m.power, 9)
  })

  it('generates motional emf only while the frame crosses the field boundary', () => {
    const m = induced(frame)
    expect(m.flux).toBeCloseTo(.0025, 9)
    expect(m.emf).toBeCloseTo(.005, 9)
    expect(m.current).toBeCloseTo(.005, 9)
    expect(m.force).toBeCloseTo(-.00025, 9)
    expect(m.power).toBeCloseTo(.000025, 9)
    for (const x of [-20, -5, 5, 20]) {
      expect(induced(frame, x).emf).toBeCloseTo(0)
      expect(induced(frame, x).flux).toBeCloseTo(x < 0 ? .005 : 0, 9)
    }
  })

  it('gets the drag direction and power balance right for either polarity and velocity', () => {
    for (const s of [induction, frame, { ...frame, slotted: true }]) {
      const m = induced(s)
      for (const flipped of [true, false]) for (const reverse of [true, false]) {
        const sample = induced({ ...s, flipped, reverse })
        expect(sample.current).toBeCloseTo(flipped === reverse ? m.current : -m.current, 9)
        expect(sample.force).toBeCloseTo(reverse ? -m.force : m.force, 9)
        expect(sample.power).toBeCloseTo(-sample.force * sample.velocity, 9)
      }
    }
  })

  it('keeps emf on open circuits and reduces braking in the slotted model', () => {
    for (const s of [induction, frame]) {
      const open = induced({ ...s, open: true })
      expect(open.emf).toBe(induced(s).emf)
      expect(open.current).toBe(0)
      expect(open.force).toBeCloseTo(0)
      expect(open.power).toBe(0)
    }
    const plate = induced({ ...frame, slotted: true })
    expect(plate.force).toBeCloseTo(induced(frame).force / 4, 9)
    expect(plate.power).toBeCloseTo(induced(frame).power / 4, 9)
  })

  it('validates ranges and exports signed readings in the displayed units', () => {
    expect(validInduction(induction)).toBe(true)
    expect(validInduction({ ...frame, slotted: true, speed: 0, x: 20 })).toBe(true)
    for (const patch of [{ scene: 'bad' }, { x: -21 }, { turns: 2.5 }, { field: -1 },
      { slotted: true }, { speed: 41 }, { resistance: 0 }]) {
      expect(validInduction({ ...induction, ...patch } as Induction)).toBe(false)
    }
    const table = measureInduction(frame, createTranslator('en'))
    expect(table.headers).toHaveLength(8)
    expect(table.values.slice(1)).toEqual(['0', '10', '2.5', '5', '5', '-0.25', '0.025'])
  })
})
