import { describe, expect, it } from 'vitest'
import { INK_HEIGHT, INK_WIDTH, isInkStroke } from '../../src/shared/ipad'
import type { InkPoint } from '../../src/shared/ipad'
import { canStraighten, shapePoints } from '../../src/renderer/src/ipad/geometry'

const p = (x: number, y: number): InkPoint => [x, y, 0.5]

describe('tablet shapes', () => {
  it('keeps exact endpoints, ignores pressure and handles zero-width or zero-height boxes', () => {
    const start: InkPoint = [194.23, 37, 0.1]
    const end: InkPoint = [80, 37, 0.95]
    for (const shape of ['line', 'rectangle', 'ellipse'] as const) {
      expect(shapePoints(shape, start, end)).toEqual([p(194.23, 37), p(80, 37)])
    }
    expect(shapePoints('arrow', start, start)).toEqual([p(194.23, 37)])
    expect([start[2], end[2]]).toEqual([0.1, 0.95])
  })

  it('keeps each shape a compact, valid stroke even at the four paper edges', () => {
    for (const end of [p(0, 0), p(0, INK_HEIGHT), p(INK_WIDTH, 0), p(INK_WIDTH, INK_HEIGHT)]) {
      for (const shape of ['line', 'arrow', 'rectangle', 'ellipse'] as const) {
        const points = shapePoints(shape, [INK_WIDTH - end[0], end[1] ? INK_HEIGHT - 1 : 1, 0.8], end)
        expect(isInkStroke({ id: 'test', color: '#112233', width: 3, points })).toBe(true)
        expect(points.every(sample => sample[2] === 0.5)).toBe(true)
        expect(points.length).toBeLessThanOrEqual(101)
      }
    }
  })

  it('draws an arrowhead behind the tip, proportional on short arrows and capped on long ones', () => {
    for (const length of [20, 400]) {
      const end = p(100 + length, 100)
      const points = shapePoints('arrow', p(100, 100), end)
      const depth = Math.min(24, length * 0.3)
      expect(points).toContainEqual(end)
      expect(points).toContainEqual(p(end[0] - depth, 100 + 0.45 * depth))
      expect(points).toContainEqual(p(end[0] - depth, 100 - 0.45 * depth))
    }
  })

  it('closes a reverse-dragged rectangle with support samples close to each turn', () => {
    const a = p(1190, 830)
    const b = p(10, 20)
    const points = shapePoints('rectangle', a, b)
    expect(points.at(-1)).toEqual(a)
    expect(points.length).toBeLessThan(30)
    for (const [x, y] of [p(10, 830), b, p(1190, 20)]) {
      const index = points.findIndex(([px, py]) => px === x && py === y)
      const [u, v] = points[index - 1]
      expect(Math.hypot(x - u, y - v)).toBeLessThan(0.05)
    }
  })

  it('inscribes a closed ellipse touching the four sides of the drag box', () => {
    const points = shapePoints('ellipse', p(140, 10), p(20, 70))
    expect(points.at(-1)).toEqual(points[0])
    for (const side of [p(20, 40), p(140, 40), p(80, 10), p(80, 70)]) expect(points).toContainEqual(side)
    for (const [x, y] of points) expect(Math.hypot((x - 80) / 60, (y - 40) / 30)).toBeCloseTo(1, 3)
  })
})

describe('straightening a held stroke', () => {
  it('allows small hand tremors at any angle and zoom, even when the filtered tip trails the pen', () => {
    for (const scale of [0.25, 1, 8]) {
      const stroke = [p(90, 70), p(62, 51), p(63, 50), p(31, 28), p(14, 11)]
      const scaled = stroke.map(([x, y]) => p(x / scale, y / scale))
      expect(canStraighten(scaled, p(10 / scale, 10 / scale), scale)).toBe(true)
    }
  })

  it('leaves taps, short marks, arcs, roots and retraced strokes alone', () => {
    const a = p(0, 30)
    const b = p(100, 30)
    expect(canStraighten([], b, 1)).toBe(false)
    expect(canStraighten([a, a], a, 1)).toBe(false)
    expect(canStraighten([a, b], b, 0.4)).toBe(false)
    expect(canStraighten([a, p(50, 18), b], b, 1)).toBe(false)
    expect(canStraighten([a, p(8, 48), p(15, 30), b], b, 1)).toBe(false)
    expect(canStraighten([a, p(70, 30), p(50, 30), b], b, 1)).toBe(false)
    expect(canStraighten([a, p(110, 30)], b, 1)).toBe(false)
  })
})
