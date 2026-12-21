import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { labMarkdown } from '../../src/shared/lab/report'
import { readLab, writeLab } from '../../src/shared/lab/session'
import { minStep, probeSecant, sampleFormula, secant, selectCurve, validSecant } from '../../src/shared/lab/secant'

describe('two-sided samples, difference quotients and derivatives', () => {
  it('keeps the probe spacing positive and independent of the derivative', () => {
    const wide = probeSecant(secant)
    expect(wide).toEqual({
      value: 1, left: { x: 0, y: 0, slope: 1 }, right: { x: 2, y: 4, slope: 3 },
      limits: { left: 1, right: 1, derivative: 2 }
    })
    const near = probeSecant({ ...secant, h: minStep })
    expect(near.left.slope).toBeCloseTo(1.99999, 9)
    expect(near.right.slope).toBeCloseTo(2.00001, 9)
    expect(near.limits).toEqual(wide.limits)
    const periodic = probeSecant({ ...secant, curve: 'sine', a: 0 })
    expect(periodic.left.slope).toBeCloseTo(Math.sin(1))
    expect(periodic.limits?.derivative).toBe(1)
  })

  it('distinguishes a removable hole, a jump and a corner', () => {
    const examine = (curve: 'hole' | 'jump' | 'corner') => probeSecant(selectCurve(curve, secant.formula))
    const hole = examine('hole')
    expect(hole.value).toBeNull()
    expect(hole.left.slope).toBeNull()
    expect(hole.right.slope).toBeNull()
    expect(hole.limits).toEqual({ left: 2, right: 2, derivative: null })
    const jump = examine('jump')
    expect(jump.value).toBe(1)
    expect(jump.limits).toEqual({ left: 0, right: 1, derivative: null })
    const corner = examine('corner')
    expect(corner.limits).toEqual({ left: 0, right: 0, derivative: null })
    expect([corner.left.slope, corner.right.slope]).toEqual([-1, 1])
  })

  it('keeps singularities out of secants even if just a probe lands there', () => {
    const shifted = probeSecant({ ...secant, curve: 'hole', a: 0.7, h: 0.3 })
    expect(shifted.left.slope).toBe(1)
    expect(shifted.right).toEqual({ x: 1, y: null, slope: null })
    expect(shifted.limits?.derivative).toBe(1)
    const jump = probeSecant({ ...secant, curve: 'jump', a: -0.1, h: 0.1 })
    expect(jump.right.slope).toBe(10)
    expect(jump.limits?.derivative).toBe(0)
  })

  it('relates average velocities to instantaneous velocity at the turning point', () => {
    const motion = probeSecant({ ...secant, curve: 'motion', a: 3, h: minStep })
    expect(motion.value).toBe(18)
    expect(motion.left.slope).toBe(2 * minStep)
    expect(motion.right.slope).toBe(-2 * minStep)
    expect(motion.limits?.derivative).toBe(0)
    expect(probeSecant({ ...secant, curve: 'motion', a: 3.1, h: 0.2 }).left.slope).toBe(0)
  })

  it('samples user expressions without inferring a limit or a derivative', () => {
    const s = { ...secant, curve: 'custom' as const, formula: '|x|', a: 0 }
    const result = probeSecant(s)
    expect([result.left.slope, result.right.slope]).toEqual([-1, 1])
    expect(result.limits).toBeNull()
    expect(sampleFormula('1/(1/x)')!(0)).toBeNaN()
    expect(sampleFormula('\\sin(x)/x')!(0)).toBeNaN()
    expect(sampleFormula('\\sqrt{x}')!(-1)).toBeNaN()
    expect(sampleFormula('x(x+1)')!(2)).toBe(6)
    for (const formula of ['', 'y+1', 'x=1', 'x^', 'x!+1', 'x<2', 'x\nx', 'x'.repeat(121)]) {
      expect(sampleFormula(formula)).toBeNull()
    }
    const rows = labMarkdown([s, { ...s, curve: 'jump' }], createTranslator('en')).split('\n').slice(-4)
    expect(rows[2]).toContain('¦x¦')
    expect(rows.every(r => r.split('|').length === rows[0].split('|').length)).toBe(true)
  })

  it('restores valid samples and rejects invalid steps in saved rows', () => {
    const setup = { ...secant, h: minStep }
    const data = { setup, records: [setup, secant] }
    expect(readLab('secant', writeLab(data))).toEqual(data)
    for (const h of [0, -1, 5, 0.000001, 0.123456]) {
      expect(validSecant({ ...setup, h })).toBe(false)
      expect(readLab('secant', writeLab({ setup, records: [{ ...setup, h }] }))).toBeNull()
    }
  })
})
