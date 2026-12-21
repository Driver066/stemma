import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { collision, collisionRun, measureCollision, validCollision } from '../../src/shared/lab/collision'

describe('air track collisions', () => {
  it('transfers motion to the stationary cart at first contact, then stops at the edge', () => {
    const { impact, duration, at } = collisionRun(collision)
    expect(impact).toBeCloseTo(2)
    expect(duration).toBeCloseTo(3.8)
    expect(at(1.999)).toMatchObject({ velocityA: 1, velocityB: 0, struck: false })
    expect(at(2)).toMatchObject({ xA: 2.6, xB: 3, velocityA: 0, velocityB: 1, momentum: 1, kinetic: 0.5 })
    expect(at(100).xB).toBeCloseTo(4.8)
    expect(at(3).gate(collision.gate2)).toEqual({ cart: 'B', time: 3, velocity: 1 })
    expect(at(1).gate(collision.gate2)).toBeNull()
    expect(at(1).gate(collision.gate1)).toEqual({ cart: 'A', time: 1, velocity: 1 })
  })

  it('keeps the incident reading when a cart stops exactly at a gate', () => {
    const setup = { ...collision, massA: 0.9, massB: 1.2, velocityA: 0.4, xB: 2, restitution: 0.75 }
    const { at, duration } = collisionRun(setup)
    expect(at(duration).gate(setup.gate1)).toEqual({ cart: 'A', time: 2.5, velocity: 0.4 })
  })

  it('sticks and reports the saved time, momentum and kinetic energy', () => {
    const setup = { ...collision, restitution: 0, time: 4 }
    const { at } = collisionRun(setup)
    expect(at(4).xB - at(4).xA).toBeCloseTo(0.4)
    expect(at(4).gate(setup.gate2)).toEqual({ cart: 'B', time: 4, velocity: 0.5 })
    expect(measureCollision(setup, createTranslator('en')).values).toEqual(['4', '0', '1', '1', '0.5', '0.5', '1', '0.25'])
  })

  it.each([0, 0.4, 1])('conserves momentum and uses the relative rebound speed for e=%s', restitution => {
    const { at, cmVelocity } = collisionRun({ ...collision, restitution, massB: 3, velocityB: -1 })
    const first = at(0), last = at(1.25)
    expect(cmVelocity).toBe(-0.5)
    expect(last.center).toBeCloseTo(first.center + 1.25 * cmVelocity)
    expect(last.momentum).toBeCloseTo(first.momentum)
    expect(last.velocityB - last.velocityA).toBeCloseTo(2 * restitution)
    expect(first.kinetic - last.kinetic).toBeCloseTo(1.5 * (1 - restitution ** 2))
  })

  it('shows the latest signed gate crossing even after reversing or seeking', () => {
    const { at } = collisionRun({ ...collision, massB: 3, velocityB: -1 })
    expect(at(1.4).gate(1.2)).toMatchObject({ cart: 'A', time: expect.closeTo(1.2), velocity: -2 })
    expect(at(0.8).gate(1.2)).toMatchObject({ cart: 'A', time: 0.6, velocity: 1 })
    expect(at(1).gate(1.6)).toMatchObject({ cart: 'A', time: 1, velocity: 1 })
  })

  it('handles rest, separation, slow motion and an edge reached before impact', () => {
    expect(collisionRun({ ...collision, velocityA: 0 }).duration).toBe(0)
    expect(collisionRun({ ...collision, velocityB: -1, restitution: 0 }).duration).toBe(1)
    expect(collisionRun({ ...collision, velocityA: -1 }).impact).toBeNull()
    expect(collisionRun({ ...collision, velocityA: 0.01 })).toMatchObject({ duration: 30, impact: null })
    expect(collisionRun({ ...collision, velocityB: 0.9 })).toMatchObject({ impact: null })
  })

  it('rejects overlaps, out-of-track starts, invalid parameters and impossible times', () => {
    expect(validCollision(collision)).toBe(true)
    expect(validCollision({ ...collision, xA: 0.25, xB: 0.7, gate1: 4.4, gate2: 4.8 })).toBe(true)
    for (const invalid of [{ xA: 2.6 }, { xB: 5 }, { gate1: 3.7 }, { gate2: 5 }, { velocityA: -4 },
      { massB: 0 }, { restitution: -1 }, { restitution: 1.1 }, { time: -1 }, { time: 4 }]) {
      expect(validCollision({ ...collision, ...invalid })).toBe(false)
    }
  })
})
