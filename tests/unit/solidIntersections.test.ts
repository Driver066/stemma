import { describe, expect, it } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import { worldOf } from '../../src/shared/plot/solidDraw'
import { solidIntersections } from '../../src/shared/plot/solidIntersections'

function intersections(source: string) {
  const spec = readPlot(source, new Map(), { dimension: 3, local: false })
  expect(spec.problems).toEqual([])
  const scene = buildSolidScene(spec)
  const found = solidIntersections(scene)
  expect(found.limited).toBeFalsy()
  return {
    points: found.points.map((p) => worldOf(scene, p)),
    segments: found.segments.map(([a, b]) => [worldOf(scene, a), worldOf(scene, b)])
  }
}

describe('intersections in three dimensions', () => {
  it('finds a single line where two planes meet along edges of the mesh', () => {
    const { points, segments } = intersections('z = x\nz = -x')
    expect(points).toEqual([])
    const ends = segments.flat()
    expect(ends.length).toBeGreaterThan(0)
    expect(ends.every(([x, , z]) => Math.abs(x) + Math.abs(z) < 1e-8)).toBe(true)
    const length = segments.reduce((sum, [a, b]) => sum + Math.abs(a[1] - b[1]), 0)
    expect(length).toBeCloseTo(10)
  })

  it('separates an isolated contact from a line', () => {
    const { points, segments } = intersections('z = x^2 + y^2\nz = 0')
    expect(segments).toEqual([])
    expect(points).toHaveLength(1)
    expect(Math.hypot(...points[0])).toBeLessThan(1e-8)
  })

  it('detects a triple crossing away from a grid vertex', () => {
    const { points, segments } = intersections('z = x\nz = y\nz = 0.37')
    expect(segments.length).toBeGreaterThan(1)
    expect(points).toHaveLength(1)
    for (const coordinate of points[0]) expect(coordinate).toBeCloseTo(0.37)
  })

  it('works on an implicit surface cut by a horizontal plane', () => {
    const { points, segments } = intersections('x^2 + y^2 + z^2 = 4\nz = 1')
    expect(points).toEqual([])
    expect(segments.length).toBeGreaterThan(30)
    for (const [x, y, z] of segments.flat()) {
      expect(Math.hypot(x, y, z)).toBeCloseTo(2, 1)
      expect(z).toBeCloseTo(1, 6)
    }
  })

  it('respects a surface restriction', () => {
    const { segments } = intersections('z = x^2 + y^2, x \\ge 0\nz = 1')
    expect(segments.length).toBeGreaterThan(1)
    expect(segments.flat().every(([x]) => x >= -1e-8)).toBe(true)
  })

  it('ignores disjoint surfaces and coincident copies', () => {
    expect(intersections('z = x + 1\nz = x')).toEqual({ segments: [], points: [] })
    expect(intersections('z = x y\nz = x y')).toEqual({ segments: [], points: [] })
    expect(intersections('z = x y\nz = x y, x > 0')).toEqual({ segments: [], points: [] })
    expect(intersections('x^2+y^2+z^2 = 4\n4 = x^2+y^2+z^2')).toEqual({ segments: [], points: [] })
  })

  it('keeps the cuts with a third plane on both clipped copies, without spurious triple points', () => {
    const { points, segments } = intersections('z = 1\nz = x y, x < 1\nz = x y, x > -1')
    expect(points).toEqual([])
    expect(segments.flat().every(([, , z]) => Math.abs(z - 1) < 1e-8)).toBe(true)
    expect(segments.flat().some(([x]) => x > 1)).toBe(true)
    expect(segments.flat().some(([x]) => x < -1)).toBe(true)
  })

  it('does not mark an entire shared line as triple points', () => {
    const { points, segments } = intersections('z = x\nz = -x\nx = 0')
    expect(segments.length).toBeGreaterThan(0)
    expect(points).toEqual([])
  })

  it('finds an isolated tangent of an implicit sphere', () => {
    const { points, segments } = intersections('x^2 + y^2 + z^2 = 4\nz = 2')
    expect(segments).toEqual([])
    expect(points).toHaveLength(1)
    const [[x, y, z]] = points
    expect(Math.hypot(x, y, z - 2)).toBeLessThan(1e-8)
  })

  it('marks where two branches meet on a saddle', () => {
    const { points, segments } = intersections('z = x^2 - y^2\nz = 0')
    expect(segments.length).toBeGreaterThan(1)
    expect(points).toHaveLength(1)
    expect(Math.hypot(...points[0])).toBeLessThan(1e-8)
  })

  it('does not add a diagonal between the axes of an aligned saddle', () => {
    const { points, segments } = intersections('z = x y\nz = 0')
    expect(points).toHaveLength(1)
    expect(Math.hypot(...points[0])).toBeLessThan(1e-8)
    expect(segments.every(([a, b]) => a[0] === b[0] || a[1] === b[1])).toBe(true)
  })

  it('cuts a parametric patch', () => {
    const { segments } = intersections('(u, v, u + v)\nz = 1')
    expect(segments.length).toBeGreaterThan(0)
    for (const [x, y, z] of segments.flat()) {
      expect(x + y).toBeCloseTo(1, 8)
      expect(z).toBeCloseTo(1, 8)
    }
  })

  it('reports when a family would require too many pairwise cuts', () => {
    const scene = buildSolidScene(readPlot('z = x'))
    scene.triangleItem = Uint16Array.from({ length: 256 }, (_, i) => i)
    expect(solidIntersections(scene).limited).toBe(true)
  })
})
