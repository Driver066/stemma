import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { field, measureField, sampleField, validField } from '../../src/shared/lab/field'

const t = createTranslator('en')

describe('point charges and electric field', () => {
  it('distinguishes a zero of potential from a zero of field at the midpoint', () => {
    expect(sampleField(field)).toMatchObject({ ex: 17.98, ey: 0, e: 17.98, angle: 0, v: 0 })
    expect(sampleField({ ...field, qb: 1 })).toMatchObject({
      e: 0, v: 17.98, f: 0, angle: null, forceAngle: null
    })
    expect(sampleField({ ...field, ax: .1, bx: .3, px: .2, qb: 1 }).e).toBe(0)
    expect(sampleField(field, 0, 1).ex).toBeCloseTo(8.99 / Math.SQRT2, 10)
  })

  it('applies inverse square and inverse distance scaling, including the sign of potential', () => {
    const single = { ...field, qa: -1, qb: 0 }
    const near = sampleField(single)
    expect(near).toMatchObject({ e: 8.99, angle: 180, v: -8.99, f: 8.99 })
    // An inactive source coincident with the probe has no effect.
    expect(sampleField(single, 1, 0)).toMatchObject({ e: 2.2475, v: -4.495, f: 2.2475 })
  })

  it('adds components in the plane and reverses only the force for a negative probe', () => {
    const s = { ...field, bx: 0, by: 1 }
    const pos = sampleField(s), neg = sampleField({ ...s, q: -2 })
    expect(pos).toMatchObject({ ex: 8.99, ey: 8.99, angle: 45, forceAngle: 45 })
    expect(neg).toMatchObject({ e: pos.e, angle: 45, v: pos.v, forceAngle: -135 })
    expect(neg.f).toBeCloseTo(17.98 * Math.SQRT2, 10)
    expect(sampleField({ ...s, q: 0 })).toMatchObject({ e: pos.e, f: 0, forceAngle: null })
  })

  it('represents undefined measurements at a source without infinities or invented directions', () => {
    const onA = { ...field, px: field.ax }
    expect(validField(onA)).toBe(true)
    expect(sampleField(onA)).toMatchObject({ e: null, v: null, f: null, angle: null, forceAngle: null })
    expect(measureField(onA, t).values).toEqual(['0', '2', '—', '—', '—', '1', '—', '—'])
    expect(sampleField({ ...onA, py: .00001 }).e).toBeCloseTo(8.99e10, 2)
    expect(sampleField({ ...onA, qa: 0, qb: 0 })).toMatchObject({ e: 0, v: 0, angle: null })
  })

  it('exports concise SI readings with signed angles and restores from flat JSON', () => {
    const saved = { ...field, q: -1, contours: true }
    const row = measureField(JSON.parse(JSON.stringify(saved)), t)
    expect(row.values).toEqual(['1', '1', '17.98', '0', '0', '-1', '17.98', '180'])
    expect(row.headers).toHaveLength(row.values.length)
    expect(row.headers.join('')).not.toContain('|')
  })

  it('limits the coordinates to the board and bounds all three charges', () => {
    expect(validField({ ...field, ax: -3, by: 1.5, px: 3, py: -1.5, qa: 10, qb: -10, q: 0 })).toBe(true)
    for (const patch of [{ ax: 3.1 }, { ay: -1.51 }, { bx: -4 }, { by: 2 }, { px: -3.01 }, { py: 1.51 },
      { qa: -10.1 }, { qb: 11 }, { q: 10.1 }]) expect(validField({ ...field, ...patch })).toBe(false)
  })
})
