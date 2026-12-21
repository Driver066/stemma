import { describe, expect, it } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import { worldOf } from '../../src/shared/plot/solidDraw'
import { solidIntersections } from '../../src/shared/plot/solidIntersections'
import type { SymbolicCut } from '../../src/shared/symbolic'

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

describe('combining exact and mesh intersections', () => {
  const solid = (source: string) => buildSolidScene(readPlot(source, new Map(), { dimension: 3, local: false }))
  const line: SymbolicCut = {
    items: [1, 0],
    points: [],
    curves: [{ latex: 'x = z = 0', paths: [[[0, -9, 0], [0, 9, 0]]] }]
  }

  it('keeps a tangent between mesh vertices even if neither mesh has visible faces', () => {
    const scene = solid('z = (x - 1/3)^2 + (y - 1/5)^2\nz = 0')
    expect(solidIntersections(scene).points).toHaveLength(0)
    scene.triangleItem = new Uint16Array()
    const answer: SymbolicCut = {
      items: [0, 1],
      points: [
        { at: [1 / 3, 1 / 5, 0], latex: ['1/3', '1/5', '0'] },
        { at: [10, 1, 0], latex: ['10', '1', '0'] }
      ],
      curves: []
    }
    const found = solidIntersections(scene, [answer])
    expect(found.segments).toEqual([])
    expect(found.points).toHaveLength(1)
    const [x, y, z] = worldOf(scene, found.points[0])
    expect(x).toBeCloseTo(1 / 3, 12)
    expect(y).toBeCloseTo(1 / 5, 12)
    expect(z).toBeCloseTo(0, 12)
    expect(found.exactPoints?.get(0)?.latex).toEqual(['1/3', '1/5', '0'])
    expect(found.numerical).toBeFalsy()
  })

  it('clips each exact branch to the current box and avoids the mesh budget for solved pairs', () => {
    const scene = solid('z = x\nz = -x\ny \\in [-1, 2]')
    scene.triangleItem = Uint16Array.from({ length: 100_001 }, (_, i) => i % 2)
    const answer: SymbolicCut = {
      ...line,
      curves: [
        { latex: 'y < 0', paths: [[[0, -10, 0], [0, -0.5, 0]]] },
        { latex: 'y > 0', paths: [[[0, 1, 0], [0, 3, 0]], [[0, 4, 0], [0, 5, 0]]] }
      ]
    }
    const found = solidIntersections(scene, [answer])
    expect(found.limited).toBeFalsy()
    expect(found.numerical).toBeFalsy()
    expect(found.segments).toHaveLength(2)
    const ys = found.segments.flat().map(p => worldOf(scene, p)[1])
    for (const [i, y] of [-1, -0.5, 1, 2].entries()) expect(ys[i]).toBeCloseTo(y, 10)
    expect(found.exactCurves).toEqual(new Map([[0, 'y < 0'], [1, 'y > 0']]))
  })

  it('treats a solved empty group as definitive and falls back for an omitted group', () => {
    const scene = solid('z = x\nz = -x')
    // Stand in for a false mesh intersection.
    expect(solidIntersections(scene, []).segments.length).toBeGreaterThan(1)
    expect(solidIntersections(scene, [{ ...line, curves: [] }])).toEqual({ segments: [], points: [] })
  })

  it('warns even when an unresolved surface has no triangles, but ignores extra points', () => {
    const source = 'z = x\nz = -x\nA = (1, 2, 0)'
    expect(solidIntersections(solid(source), [line]).numerical).toBeFalsy()
    const scene = solid(source + '\nz = 1, x > 100')
    expect(new Set(scene.triangleItem)).toEqual(new Set([0, 1]))
    expect(solidIntersections(scene, [line]).numerical).toBe(true)
  })

  it('keeps unsolved pairs and finds triple crossings along an exact line', () => {
    const scene = solid('z = x\nz = -x\nz = y')
    const found = solidIntersections(scene, [line])
    expect(found.numerical).toBe(true)
    expect(found.exactCurves).toEqual(new Map([[0, 'x = z = 0']]))
    expect(found.segments.length).toBeGreaterThan(1)
    expect(found.points).toHaveLength(1)
    expect(Math.hypot(...worldOf(scene, found.points[0]))).toBeLessThan(1e-8)
    // Neither original mesh found the exact line. Test it against the remaining mesh alone.
    scene.triangles = scene.triangles.slice(scene.triangleItem.indexOf(2) * 9)
    scene.triangleItem = scene.triangleItem.filter(i => i === 2)
    expect(solidIntersections(scene, [line]).points).toHaveLength(1)
  })

  it('uses exact triple points even if the pair curves need the mesh', () => {
    const scene = solid('z = x\nz = y\nz = 0.37')
    const answer: SymbolicCut = {
      items: [2, 0, 1],
      points: [{ at: [0.37, 0.37, 0.37], latex: ['37/100', '37/100', '37/100'] }],
      curves: []
    }
    const found = solidIntersections(scene, [answer])
    expect(found.points).toHaveLength(1)
    expect(found.exactPoints?.get(0)).toEqual(answer.points[0])
    expect(found.numerical).toBe(true)
    expect(solidIntersections(scene, [{ ...answer, points: [] }]).points).toHaveLength(0)
  })

  it('does not need the mesh for a triple ruled out by a disjoint pair', () => {
    const scene = solid('z = x\nz = -x\nz = -x + 1')
    const other: SymbolicCut = {
      items: [0, 2], points: [], curves: [{ latex: 'x = z = 1/2', paths: [[[0.5, -9, 0.5], [0.5, 9, 0.5]]] }]
    }
    const found = solidIntersections(scene, [line, other, { items: [1, 2], points: [], curves: [] }])
    expect(found.numerical).toBeFalsy()
    expect(found.points).toHaveLength(0)
    expect(found.segments).toHaveLength(2)
  })

  it('preserves exact roots and curves smaller than the mesh tolerance', () => {
    const scene = solid('z = x^2 + y^2 - 0.00000000001^2\nz = 0\nz = y')
    const r = 1e-11
    const section: SymbolicCut = {
      items: [0, 1], points: [],
      curves: [{ latex: 'circle', paths: [[[r, 0, 0], [0, r, 0], [-r, 0, 0]]] }]
    }
    const roots: SymbolicCut = {
      items: [0, 1, 2], curves: [],
      points: [{ at: [r, 0, 0], latex: ['r', '0', '0'] }, { at: [-r, 0, 0], latex: ['-r', '0', '0'] }]
    }
    const found = solidIntersections(scene, [section, roots])
    expect(found.exactCurves?.size).toBe(2)
    expect(found.exactPoints?.size).toBe(2)
  })

  it('recognizes an unrestricted exact pair even if the first copy was restricted', () => {
    const scene = solid('z = x, y > 1\nz = -x\nz = x')
    const found = solidIntersections(scene, [{ ...line, items: [1, 2] }])
    expect(found.segments).toHaveLength(1)
    expect(found.numerical).toBeFalsy()
  })
})
