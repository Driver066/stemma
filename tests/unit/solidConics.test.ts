import { describe, expect, it } from 'vitest'
import { askSolid } from './solidExamples'

describe('exact conic sections of plotted surfaces', () => {
  it('distinguishes an off-grid line of contact from two nearby parallel lines or no real section', async () => {
    const section = (height: string) => askSolid('z = (x - 1/3)^2\nz = ' + height, [-1, 1, -2, 2, -1, 1])
    const [tangent] = await section('0')
    expect(tangent.points).toEqual([])
    expect(tangent.curves).toHaveLength(1)
    expect(tangent.curves[0].latex).toContain('\\frac{1}{3}')
    expect(tangent.curves[0].paths[0].map(p => p[1])).toEqual([-2, 2])
    const [pair] = await section('0.000001')
    expect(pair.curves).toHaveLength(2)
    const roots = pair.curves.map(curve => curve.paths[0][0][0]).sort((a, b) => a - b)
    expect(roots[0]).toBeCloseTo(1 / 3 - 0.001, 10)
    expect(roots[1]).toBeCloseTo(1 / 3 + 0.001, 10)
    const [empty] = await section('-0.000001')
    expect(empty).toMatchObject({ points: [], curves: [] })
  }, 60_000)

  it('clips the two branches of a hyperbola separately on either side of the pole', async () => {
    const [cut] = await askSolid('z = x y\nz = 1', [-3, 3, -2, 2, 0, 2])
    const paths = cut.curves.flatMap(c => c.paths)
    expect(paths).toHaveLength(2)
    for (const path of paths) {
      expect(path.every(([x, y, z]) => x * path[0][0] > 0 && Math.abs(x * y - 1) < 1e-10 && z === 1)).toBe(true)
      expect(path.every(([x, y]) => Math.abs(x) <= 3 && Math.abs(y) <= 2)).toBe(true)
    }
  }, 60_000)

  it('finds a small visible arc of an ellipse between ordinary angle samples', async () => {
    const [cut] = await askSolid('x^2 + 4y^2 + z^2 = 1\nz = 0', [0.333, 0.334, 0, 1, -1, 1])
    const [curve] = cut.curves
    expect(curve.latex).toContain('\\cos')
    const samples = curve.paths.flat()
    expect(samples.length).toBeGreaterThan(1)
    expect(samples.every(([x, y, z]) => x >= 0.333 && x <= 0.334 && y > 0 && z === 0 && Math.abs(x * x + 4 * y * y - 1) < 1e-10)).toBe(true)
  }, 60_000)

  it('retains single points where a curve grazes a face or only touches a corner of the box', async () => {
    const [edge] = await askSolid('z=x^2+y^2\nz=1', [1, 2, -1, 1, 0, 2])
    expect(edge.points.map(p => p.at)).toEqual([[1, 0, 1]])
    const section = (expr: string) => askSolid('z = 0\nz = ' + expr, [-1, 1, -1, 1, -1, 1])
    for (const [expr, at] of [
      ['(x-2)^2 + y^2 - 1', [1, 0, 0]],
      ['x + y - 2', [1, 1, 0]],
      ['x^2 + (y-2)^2 - 1', [0, 1, 0]],
      ['(x-1/3)^2 + y + 1', [1 / 3, -1, 0]]
    ] as const) {
      const [cut] = await section(expr)
      expect(cut.curves).toEqual([])
      expect(cut.points.map(p => p.at)).toEqual([at])
    }
  }, 60_000)

  it('does not mark the endpoints of a visible semicircle as isolated contacts', async () => {
    const [cut] = await askSolid('z = 0\nz = x^2 + y^2 - 1', [0, 1, -1, 1, -1, 1])
    expect(cut.curves).toHaveLength(1)
    expect(cut.points).toEqual([])
  }, 60_000)

  it('keeps disjoint visible pieces of a parabola when its vertex is outside the box', async () => {
    const [cut] = await askSolid('z = x^2\nz = y', [-3, 3, 1, 4, 0, 3])
    const paths = cut.curves.flatMap(c => c.paths)
    expect(paths).toHaveLength(2)
    for (const path of paths) {
      expect(path.every(([x, y, z]) => Math.abs(x * x - y) < 1e-10 && y === z && z >= 1 && z <= 3)).toBe(true)
    }
  }, 60_000)

  it('samples an explicit quartic from the exact graph and clips it against the lifted coordinate', async () => {
    const [cut] = await askSolid('z = (x^2 - 1)^2\nz = y', [-2, 2, -1, 1, 0.1, 0.5])
    expect(cut.curves).toHaveLength(1)
    const [curve] = cut.curves
    expect(curve.latex).toContain('t^{4}')
    expect(curve.paths).toHaveLength(4)
    for (const path of curve.paths) {
      expect(path.every(([x, y, z]) => Math.abs((x * x - 1) ** 2 - y) < 1e-10 && Math.abs(y - z) < 1e-10 && z >= 0.1 && z <= 0.5)).toBe(true)
    }
  }, 60_000)

  it('preserves the crossing of a pair of curves lifted from intersecting lines', async () => {
    const [cut] = await askSolid('z = x^2 + y^2\nz = 2x^2 - y^2', [-2, 2, -2, 2, 0, 4])
    expect(cut.points.map(p => p.at)).toEqual([[0, 0, 0]])
    expect(cut.curves).toHaveLength(2)
    for (const curve of cut.curves) {
      expect(curve.paths.flat().every(([x, y, z]) => Math.abs(x * x + y * y - z) < 1e-10 && Math.abs(2 * x * x - y * y - z) < 1e-10)).toBe(true)
    }
  }, 60_000)
})
