import { describe, expect, it } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import type { SolidPeak } from '../../src/shared/plot/solid'
import { DEFAULT_CAMERA, solidMarks, worldOf } from '../../src/shared/plot/solidDraw'
import { solidFeatures, solidInspector } from '../../src/shared/plot/solidInspect'
import { solidIntersections } from '../../src/shared/plot/solidIntersections'

const cube = '\nx \\in [-2,2]\ny \\in [-2,2]\nz \\in [-2,2]'

function inspect(source: string, options: { overhead?: boolean; clear?: boolean; intersections?: boolean } = {}) {
  const spec = readPlot(source, new Map(), { dimension: 3, local: false })
  expect(spec.problems).toEqual([])
  const peaks: SolidPeak[] = []
  const scene = buildSolidScene(spec, { peaks })
  const camera = { ...DEFAULT_CAMERA, clear: options.clear }
  if (options.overhead) camera.elevation = Math.PI / 2
  const { marks, view } = solidMarks(scene, camera)
  const features = solidFeatures(scene, peaks)
  const cuts = options.intersections ? solidIntersections(scene) : undefined
  const { near, spots } = solidInspector(scene, view, marks, features, cuts)
  const points = features.points.map(point => ({ kind: point.kind, at: worldOf(scene, point.at) }))
  return { near, spots, points, view }
}

describe('inspecting a 3D plot', () => {
  it('refines a peak away from mesh vertices, without treating a saddle as an extremum', () => {
    const { points } = inspect('z = 1 - (x - 0.72)^2 - (y + 0.4)^2')
    const max = points.find(p => p.kind === 'max')
    expect(max?.at[0]).toBeCloseTo(0.72, 6)
    expect(max?.at[1]).toBeCloseTo(-0.4, 6)
    expect(max?.at[2]).toBeCloseTo(1, 6)
    expect(inspect('z = x^2 - y^2').points.every(p => p.kind === 'intercept')).toBe(true)
  })

  it('rejects tilted ridges and saddles while keeping a tilted bowl’s isolated minimum', () => {
    const extrema = (source: string) => inspect(source).points.filter(p => p.kind === 'min' || p.kind === 'max')
    expect(extrema('z = (x + 2y)^2')).toEqual([])
    expect(extrema('z = (x + 2y)^2 - 0.05(x - y)^2')).toEqual([])
    const bowl = extrema('z = (x + 2y)^2 + 0.05(x - y)^2')
    expect(bowl.map(p => p.kind)).toEqual(['min'])
    expect(Math.hypot(...bowl[0].at)).toBeCloseTo(0, 8)
  })

  it('finds the closest axis intercept, or the actual surface position with snapping off', () => {
    const { near } = inspect('z = 0' + cube)
    const snap = near(326, 240, true)
    expect(snap?.kind).toBe('intercept')
    expect(snap?.item).toBe(0)
    expect(snap?.at).toEqual([0, 0, 0])
    const free = near(326, 240, false)
    expect(free?.kind).toBeNull()
    expect(Math.abs(free!.at[0])).toBeGreaterThan(0.01)
  })

  it('snaps along a zero contour without a dense pile of points', () => {
    const { points, view, near } = inspect('z = y' + cube, { overhead: true })
    expect(points).toHaveLength(1)
    const [x, y] = view.project([0.6, 0, 0])
    const hit = near(x, y + 3, true)
    expect(hit?.kind).toBe('zero')
    expect(hit?.item).toBe(0)
    expect(hit?.at[2]).toBeCloseTo(0, 9)
  })

  it('does not mark each vertex along an axis that lies on a saddle', () => {
    const { points } = inspect('z = x y' + cube)
    expect(points).toEqual([{ kind: 'intercept', at: [0, 0, 0] }])
  })

  it('picks extrema and zeros on a space curve', () => {
    const { points } = inspect('(t, 1, \\sin t)')
    expect(points.find(p => p.kind === 'max')?.at[2]).toBeCloseTo(1, 4)
    expect(points.find(p => p.kind === 'min')?.at[2]).toBeCloseTo(-1, 4)
    expect(points.some(p => p.kind === 'zero' && Math.abs(p.at[0] - Math.PI) < 1e-6)).toBe(true)
  })

  it('skips hidden points, revealing them when surfaces turn transparent', () => {
    const source = 'z = 1\nA = (0.7, 0.5, -0.5)' + cube
    expect(inspect(source, { overhead: true }).spots.some(p => p.kind === 'point')).toBe(false)
    expect(inspect(source, { overhead: true, clear: true }).spots.some(p => p.kind === 'point')).toBe(true)
  })

  it('returns the original coordinates of a symbolic contact after projection', () => {
    const spec = readPlot('z = (x-1/3)^2+(y-1/5)^2\nz = 0' + cube, new Map(), { dimension: 3, local: false })
    const scene = buildSolidScene(spec)
    const { marks, view } = solidMarks(scene, DEFAULT_CAMERA)
    const at: [number, number, number] = [1/3, 1/5, 0]
    const cuts = solidIntersections(scene, [{
      items: [0, 1], points: [{ at, latex: ['1/3', '1/5', '0'] }], curves: []
    }])
    const { near } = solidInspector(scene, view, marks, solidFeatures(scene, []), cuts)
    const [x, y] = view.project(cuts.points[0])
    expect(near(x, y, true)).toMatchObject({ kind: 'intersection', at, exact: ['1/3', '1/5', '0'] })
  })

  it('snaps to an intersection curve and an isolated contact in the dedicated view', () => {
    const options = { intersections: true }
    expect(inspect('z = x\nz = -x' + cube, options).near(321, 242, true)?.kind).toBe('crossing')
    const tangent = inspect('z = x^2 + y^2\nz = 0' + cube, options)
    expect(tangent.near(325, 241, true)?.kind).toBe('intersection')
    expect(tangent.near(323, 240, false)?.kind).toBe('intersection')
    expect(tangent.near(325, 241, false)?.kind).toBeNull()
  })
})
