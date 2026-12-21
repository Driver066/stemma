import type { SolidPeak, SolidScene } from './solid'
import { solidAt, worldOf } from './solidDraw'
import type { Mark, View3 } from './solidDraw'
import type { SolidIntersections } from './solidIntersections'

type Vec3 = [number, number, number]
type Feature = { at: Vec3; kind: 'max' | 'min' | 'intercept' | 'zero' | 'point' | 'intersection' | 'crossing'; item?: number; exact?: string | [string, string, string] }
type Spot = Feature & { pixel: Vec3; world?: Vec3 }
const mix = (a: Vec3, b: Vec3, s: number): Vec3 => [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]

/** Inverse of worldOf: plot coordinates to the box's own. */
export function boxOf({ box: b, scale }: SolidScene, [x, y, z]: Vec3): Vec3 {
  return [
    scale[0] * (2 * (x - b.x0) / (b.x1 - b.x0) - 1),
    scale[1] * (2 * (y - b.y0) / (b.y1 - b.y0) - 1),
    scale[2] * (2 * (z - b.z0) / (b.z1 - b.z0) - 1)
  ]
}

/** The discrete points to mark and the curves at z=0, independent of the current camera. */
export function solidFeatures(scene: SolidScene, peaks: SolidPeak[]) {
  const points: Feature[] = []
  const zeros: [Vec3, Vec3, number][] = []
  const seen = new Set<string>()
  function add(at: Vec3, kind: Feature['kind'], item: number): void {
    const key = at.map((x) => Math.round(x * 1e7)).join(',')
    if (seen.has(key) || points.length >= 256) return
    seen.add(key)
    points.push({ at, kind, item })
  }
  for (const p of scene.points) add(p.at, 'point', p.item)
  for (const p of peaks) add(p.at, p.kind, p.item)
  const origin = boxOf(scene, [0, 0, 0])
  const z = origin[2]
  const vertex = (a: Float64Array | number[], i: number): Vec3 => [a[i], a[i + 1], a[i + 2]]
  for (const line of scene.lines) {
    if (line.mesh) continue
    const p = line.points
    for (let i = 0; i + 5 < p.length; i += 3) {
      const a = p[i + 2], b = p[i + 5]
      if (!Number.isFinite(a) || !Number.isFinite(b)) continue
      if (a !== b && (a - z) * (b - z) <= 0) add(mix(vertex(p, i), vertex(p, i + 3), (z - a) / (b - a)), 'zero', line.item)
      const before = p[i - 1]
      if ((a > before && a > b) || (a < before && a < b)) add(vertex(p, i), a > b ? 'max' : 'min', line.item)
    }
  }
  const t = scene.triangles
  // An axis can lie on a whole strip of mesh edges, e.g. x and y on z=xy.
  // Its ends can also touch a non-parallel face. Discard those contacts,
  // independently for each surface and axis, after seeing the entire mesh.
  const intercepts = new Map<string, { at: Vec3; item: number } | null>()
  const axisKey = (item: number, axis: number, along: number): string => item + ':' + axis + ':' + Math.round(along * 1e7)
  for (let i = 0; i < t.length; i += 9) {
    const item = scene.triangleItem[i / 9]
    // Project the face along each axis. If the axis falls inside it, recover
    // the third coordinate by barycentric interpolation on that same face.
    for (let axis = 0; axis < 3; axis++) {
      const u = (axis + 1) % 3, v = (axis + 2) % 3
      const x = origin[u] - t[i + u], y = origin[v] - t[i + v]
      const ax = t[i + 3 + u] - t[i + u], ay = t[i + 3 + v] - t[i + v]
      const bx = t[i + 6 + u] - t[i + u], by = t[i + 6 + v] - t[i + v]
      const det = ax * by - ay * bx
      if (Math.abs(det) < 1e-12) {
        const onAxis = [i, i + 3, i + 6].filter(j => Math.abs(t[j + u] - origin[u]) < 1e-9 && Math.abs(t[j + v] - origin[v]) < 1e-9)
        if (onAxis.length > 1) for (const j of onAxis) intercepts.set(axisKey(item, axis, t[j + axis]), null)
        continue
      }
      const s = (x * by - y * bx) / det, r = (y * ax - x * ay) / det
      if (s < -1e-9 || r < -1e-9 || s + r > 1 + 1e-9) continue
      const p: Vec3 = [...origin]
      p[axis] = t[i + axis] * (1 - s - r) + t[i + 3 + axis] * s + t[i + 6 + axis] * r
      const key = axisKey(item, axis, p[axis])
      if (!intercepts.has(key)) intercepts.set(key, { at: p, item })
    }
    // A surface's zeros usually form a whole line. Keep a segment to snap
    // to, rather than putting a marker on every vertex of that line.
    if (z < Math.min(t[i + 2], t[i + 5], t[i + 8]) || z > Math.max(t[i + 2], t[i + 5], t[i + 8])) continue
    const cuts: Vec3[] = []
    for (let j = 0; j < 9; j += 3) {
      const a = i + j, b = i + ((j + 3) % 9)
      const p = t[a + 2] - z, q = t[b + 2] - z
      if (Math.abs(p) < 1e-12) cuts.push(vertex(t, a))
      else if (Math.abs(q) >= 1e-12 && p * q < 0) cuts.push(mix(vertex(t, a), vertex(t, b), p / (p - q)))
    }
    if (cuts.length === 2) zeros.push([cuts[0], cuts[1], item])
  }
  for (const p of intercepts.values()) if (p) add(p.at, 'intercept', p.item)
  return { points, zeros }
}

/** Screen-space hit tests. The markers are projected once per view, on the first hover. */
export function solidInspector(
  scene: SolidScene, view: View3, marks: Mark[], features: ReturnType<typeof solidFeatures>, cuts?: SolidIntersections
) {
  const project = (p: Feature): Spot => ({ ...p, pixel: view.project(p.at) })
  const visible = ([x, y, depth]: Vec3): boolean => {
    if (x < 0 || x > view.width || y < 0 || y > view.height) return false
    const front = solidAt(scene, marks, x, y, true)
    return !front || view.project(boxOf(scene, front.at))[2] <= depth + 0.01
  }
  const spots = cuts
    ? cuts.points.map((at, i) => {
      // Preserve the solver's coordinates through normalization and projection.
      const point = cuts.exactPoints?.get(i)
      return { ...project({ at, kind: 'intersection', exact: point?.latex }), world: point?.at }
    })
    : features.points.map(project).filter((p) => visible(p.pixel))
  const segments: [Vec3, Vec3, number?][] = cuts?.segments ?? features.zeros
  const lines = segments.map(([a, b, item], i) => ({ a, b, item, exact: cuts?.exactCurves?.get(i), from: view.project(a), to: view.project(b) }))
  function near(x: number, y: number, snap: boolean) {
    let selected: Spot | null = null
    let limit = snap ? 11 : cuts ? 4.5 : 0
    for (const p of spots) {
      const distance = Math.hypot(p.pixel[0] - x, p.pixel[1] - y)
      if (distance < limit || (distance === limit && selected && p.pixel[2] > selected.pixel[2])) {
        selected = p
        limit = distance
      }
    }
    if (!selected && (snap || cuts)) {
      limit = snap ? 8 : 2
      for (const { a, b, item, exact, from, to } of lines) {
        const dx = to[0] - from[0], dy = to[1] - from[1]
        const s = Math.max(0, Math.min(1, ((x - from[0]) * dx + (y - from[1]) * dy) / (dx * dx + dy * dy || 1)))
        const pixel = mix(from, to, s)
        const distance = Math.hypot(x - pixel[0], y - pixel[1])
        if (distance >= limit || (!cuts && !visible(pixel))) continue
        selected = { at: mix(a, b, s), pixel, kind: cuts ? 'crossing' : 'zero', item, exact }
        limit = distance
      }
    }
    if (selected) return { ...selected, at: selected.world ?? worldOf(scene, selected.at) }
    const found = solidAt(scene, marks, x, y)
    if (!found) return null
    return { ...found, pixel: view.project(boxOf(scene, found.at)), kind: null }
  }
  return { spots, near }
}
