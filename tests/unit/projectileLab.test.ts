import { describe, expect, it } from 'vitest'
import { createTranslator } from '../../src/shared/i18n'
import { measureProjectile, projectile, projectileFlight, validProjectile } from '../../src/shared/lab/projectile'

describe('projectile motion without air resistance', () => {
  it('matches the drop at every instant regardless of horizontal speed', () => {
    for (const speed of [1, 4, 8, 10]) {
      const flight = projectileFlight({ ...projectile, speed })
      expect(flight.duration).toBe(1)
      expect(flight.drop).toBe(1)
      expect(flight.range).toBe(speed)
      const p = flight.at(0.5)
      expect(p.y).toBe(p.dropY)
      expect(p.y).toBeCloseTo(3.67875, 10)
      expect(p.vx).toBe(speed)
      expect(p.vy).toBeCloseTo(-4.905, 10)
      expect(flight.at(3)).toMatchObject({ time: 1, x: speed, y: 0, dropY: 0 })
    }
  })

  it('gives complementary angles the same range only for level launches', () => {
    const low = projectileFlight({ ...projectile, height: 0, angle: 30 })
    const high = projectileFlight({ ...projectile, height: 0, angle: 60 })
    expect(low.duration).toBeCloseTo(0.81549439, 7)
    expect(high.duration).toBeCloseTo(1.41247772, 7)
    expect(high.range).toBeCloseTo(5.64991089, 7)
    expect(high.range).toBeCloseTo(low.range, 10)
    const near = { ...projectile, height: 0, angle: 60, target: 5.65 }
    expect(measureProjectile(near, createTranslator('en')).values.at(-1)).toBe('-8.91e-5')
    expect(high.at(high.duration / 2).vy).toBeCloseTo(0, 10)
    const raised = (angle: number) => projectileFlight({ ...projectile, angle })
    expect(raised(30).range).toBeGreaterThan(raised(60).range)
    const fall = raised(60).at(1.1)
    expect(fall.dropY).toBe(0)
    expect(fall.y).toBeGreaterThan(0)
  })

  it('handles zero flight time and vertical launches without horizontal drift', () => {
    const ground = projectileFlight({ ...projectile, height: 0 })
    expect(ground.duration).toBe(0)
    expect(ground.at(0).x).toBe(0)
    const up = projectileFlight({ ...projectile, angle: 90, target: 0 })
    expect(up.range).toBe(0)
    expect(up.at(-1).time).toBe(0)
    expect(up.at(up.duration).vy).toBeLessThan(0)
    expect(up.hit).toBe(true)
  })

  it('scores both basket edges and exports signed offsets', () => {
    for (const target of [7.5, 8.5]) expect(projectileFlight({ ...projectile, target }).hit).toBe(true)
    const miss = { ...projectile, target: 8.51, time: 1 }
    expect(projectileFlight(miss).hit).toBe(false)
    expect(measureProjectile(miss, createTranslator('en')).values)
      .toEqual(['4.905', '8', '0', '1.000', '1.000', '8.000', '8.51', '-0.510'])
    expect(measureProjectile({ ...miss, compare: false }, createTranslator('zh-CN')).values[4]).toBe('—')
  })

  it('rejects impossible parameters and times beyond the first landing', () => {
    expect(validProjectile(projectile)).toBe(true)
    expect(validProjectile({ ...projectile, height: 5, angle: 90, speed: 10, target: 15 })).toBe(true)
    for (const bad of [{ height: -0.1 }, { height: 5.1 }, { speed: 0 }, { speed: 11 }, { angle: -1 },
      { angle: 91 }, { target: -1 }, { target: 15.1 }, { time: -1 }, { time: 1.01 }, { height: 0, time: 0.1 }]) {
      expect(validProjectile({ ...projectile, ...bad })).toBe(false)
    }
  })
})
