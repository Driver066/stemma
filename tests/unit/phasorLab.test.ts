import { describe, expect, it } from 'vitest'
import { measurePhasor, parseRadians, phaseForDirection, phasor, phasorAt, radiansLabel, turn,
  validPhasor } from '../../src/shared/lab/phasor'
import { readLab, writeLab } from '../../src/shared/lab/session'
import { noteToTex } from '../../src/shared/texExport'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'

describe('unit circle and phasors', () => {
  it('keeps radians and degrees equivalent and counts full clockwise turns', () => {
    const a = phasorAt(phasor)
    expect(a.cosine).toBeCloseTo(Math.sqrt(3) / 2, 12)
    expect(a.sine).toBeCloseTo(0.5, 12)
    expect(phasorAt({ ...phasor, degrees: false })).toEqual(a)
    const s = { ...phasor, phase: 0, amplitude: 2, omega: -turn, time: 1.25 }
    expect(phasorAt(s)).toMatchObject({ theta: -5 * Math.PI / 2, x: 0, y: -2 })
    expect(phasorAt({ ...s, omega: 0 })).toMatchObject({ theta: 0, x: 2, y: 0 })
    expect(phasorAt({ ...s, phase: 1e-13, time: 0 }).sine).toBeGreaterThan(0)
  })

  it('rotates by i and matches Cartesian multiplication for arbitrary factors, including zero', () => {
    const base = { ...phasor, phase: 0, multiply: true, amplitude: 2 }
    expect(phasorAt(base)).toMatchObject({ productX: 0, productY: 2 })
    expect(phasorAt(base, 0.5)).toMatchObject({ x: 0, y: 2, productX: -2, productY: 0 })
    for (const rotation of [-turn, -1.2, 0, Math.PI / 4, Math.PI]) {
      for (const scale of [0, 0.5, Math.SQRT2, 3]) {
        const m = phasorAt({ ...base, rotation, scale, time: 3.614 })
        expect(m.productX).toBeCloseTo(m.x * m.real - m.y * m.imag, 12)
        expect(m.productY).toBeCloseTo(m.x * m.imag + m.y * m.real, 12)
        expect(Math.hypot(m.productX, m.productY)).toBeCloseTo(2 * scale, 12)
      }
    }
  })

  it('handles signed π fractions and rejects malformed or nonfinite input', () => {
    for (const [input, label] of [['pi', 'π'], ['−π/2', '-π/2'], ['3 * pi / 4', '3π/4'],
      ['-2π', '-2π'], ['.5', '0.5'], ['0', '0'], ['1e-8', '1e-8']]) {
      const value = parseRadians(input)!
      expect(radiansLabel(value)).toBe(label)
      expect(parseRadians(label)).toBeCloseTo(value, 12)
    }
    for (const input of ['', '1/2', 'π/0', '3π+', '*π', '1e999', '0x10', 'Infinity', 'NaN', '2 3']) {
      expect(parseRadians(input)).toBeNull()
    }
  })

  it('drags across the cut without losing a turn and adjusts phase at the current time', () => {
    const angle = phaseForDirection({ ...phasor, phase: Math.PI - 0.1 }, -Math.PI + 0.1)
    expect(angle).toBeCloseTo(Math.PI + 0.1, 12)
    for (const phase of [-2 * turn, 0, 2 * turn]) {
      const s = { ...phasor, omega: -9, time: 3.8, phase }
      const next = { ...s, phase: phaseForDirection(s, Math.PI / 3 + 0.01) }
      expect(validPhasor(next)).toBe(true)
      expect(phasorAt(next).cosine).toBeCloseTo(0.5, 12)
      expect(phasorAt(next).sine).toBeCloseTo(Math.sqrt(3) / 2, 12)
    }
  })

  it('rejects invalid saved values and exports both readings with consistent units', () => {
    const setup = { ...phasor, amplitude: 2, phase: 0 }
    const active = { ...setup, multiply: true, time: 0.5, degrees: false }
    const records = [setup, active]
    const data = writeLab({ setup, records })
    expect(readLab('phasor', data)).toEqual({ setup, records })
    for (const patch of [{ amplitude: -1 }, { amplitude: 5.1 }, { phase: 13 }, { time: -1 }, { time: 4.1 },
      { scale: -1 }, { scale: 3.1 }, { rotation: -7 }, { omega: 10.1 }, { omega: -11 }]) {
      expect(readLab('phasor', writeLab({ setup, records: [{ ...active, ...patch }] }))).toBeNull()
    }
    expect(measurePhasor(setup).values.slice(-3)).toEqual(['2 + 0i', '—', '—'])
    expect(measurePhasor(active).values.slice(-3)).toEqual(['0 + 2i', '0 + 1i', '-2 + 0i'])
    const table = noteToTex('```lab phasor\n' + data + '\n```', DEFAULT_TEX_PROFILES[0],
      { notePath: 'lab.md', files: [], calloutTitle: kind => kind })
    expect(table).toContain('$\\varphi$ (rad)')
    expect(table).toContain('-2 + 0i')
  })
})
