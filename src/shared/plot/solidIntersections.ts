import type { SolidScene } from './solid'

type Vec3 = [number, number, number]
type Segment = [Vec3, Vec3]

/** Intersections of the plotted meshes, in the same box coordinates as their vertices. */
export interface SolidIntersections {
  segments: Segment[]
  /** Isolated contacts, branch points and crossings with a third surface. */
  points: Vec3[]
  /** A large family or tangled mesh exhausted the work allowed for a frame. */
  limited?: boolean
}

interface Bounds {
  low: Vec3
  high: Vec3
}

interface Face extends Bounds {
  corners: [Vec3, Vec3, Vec3]
  normal: Vec3
}

type Tree = Bounds & ({ faces: Face[] } | { children: [Tree, Tree] })

// Coordinates in the box lie between -1 and 1. Allow for roundoff at common edges.
const EPS = 1e-9
const subtract = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const mix = (p: Vec3, q: Vec3, t: number): Vec3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]
const key = (p: Vec3): string => p.map((x) => Math.round(x / EPS)).join(',')
const longest = ([x, y, z]: Vec3): number => (Math.abs(x) >= Math.max(Math.abs(y), Math.abs(z)) ? 0 : Math.abs(y) >= Math.abs(z) ? 1 : 2)

function bounds(a: Vec3, b: Vec3, c: Vec3 = b): Bounds {
  return {
    low: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.min(a[2], b[2], c[2])],
    high: [Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1]), Math.max(a[2], b[2], c[2])]
  }
}

function overlaps(a: Bounds, b: Bounds): boolean {
  for (let i = 0; i < 3; i++) if (a.high[i] < b.low[i] - EPS || b.high[i] < a.low[i] - EPS) return false
  return true
}

/** A box tree per surface, so a triangle need only meet nearby triangles of the other surfaces. */
function tree(faces: Face[], depth = 0): Tree {
  const low: Vec3 = [Infinity, Infinity, Infinity]
  const high: Vec3 = [-Infinity, -Infinity, -Infinity]
  for (const face of faces) {
    for (let k = 0; k < 3; k++) {
      low[k] = Math.min(low[k], face.low[k])
      high[k] = Math.max(high[k], face.high[k])
    }
  }
  if (faces.length <= 12 || depth >= 24) return { low, high, faces }
  const k = longest(subtract(high, low))
  const middle = low[k] + high[k]
  const left: Face[] = []
  const right: Face[] = []
  for (const face of faces) (face.low[k] + face.high[k] < middle ? left : right).push(face)
  if (!left.length || !right.length) return { low, high, faces }
  return { low, high, children: [tree(left, depth + 1), tree(right, depth + 1)] }
}

function signed(face: Face, p: Vec3): number {
  const n = face.normal
  const a = face.corners[0]
  const d = n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1]) + n[2] * (p[2] - a[2])
  return Math.abs(d) <= EPS ? 0 : d
}

/** The interval a triangle cuts out of the line common to the two planes. */
function slice(face: Face, plane: Face, axis: number): Segment | null {
  const p = face.corners
  const d = [signed(plane, p[0]), signed(plane, p[1]), signed(plane, p[2])]
  if (Math.min(...d) > 0 || Math.max(...d) < 0 || (d[0] === 0 && d[1] === 0 && d[2] === 0)) return null
  const ends: Vec3[] = []
  for (let i = 0; i < 3; i++) {
    const j = (i + 1) % 3
    if (d[i] === 0) ends.push(p[i])
    else if (d[i] * d[j] < 0) ends.push(mix(p[i], p[j], d[i] / (d[i] - d[j])))
  }
  const [a, b = a] = ends
  return a[axis] < b[axis] ? [a, b] : [b, a]
}

/** A coplanar overlap covers an area, not a distinguished line. */
function cut(a: Face, b: Face): Segment | null {
  const direction = cross(a.normal, b.normal)
  const k = longest(direction)
  if (Math.abs(direction[k]) < EPS) return null
  const u = slice(a, b, k)
  if (!u) return null
  const v = slice(b, a, k)
  if (!v) return null
  const start = u[0][k] > v[0][k] ? u[0] : v[0]
  const end = u[1][k] < v[1][k] ? u[1] : v[1]
  if (start[k] > end[k] + EPS) return null
  return [start, end[k] - start[k] <= EPS ? start : end]
}

/** Where a third triangle crosses an intersection segment, including at either end. */
function crossing(face: Face, a: Vec3, b: Vec3): Vec3 | null {
  const d = signed(face, a)
  const e = signed(face, b)
  if (d === e || d * e > 0) return null
  const p = mix(a, b, d / (d - e))
  for (let i = 0; i < 3; i++) {
    const start = face.corners[i]
    const edge = subtract(face.corners[(i + 1) % 3], start)
    if (dot(cross(edge, subtract(p, start)), face.normal) < -EPS * Math.hypot(...edge)) return null
  }
  return p
}

export function solidIntersections(scene: SolidScene): SolidIntersections {
  const { triangles, triangleItem } = scene
  const segments: Segment[] = []
  const points = new Map<string, Vec3>()
  const drawn = new Set<string>()
  const group = (item: number): number => scene.surfaceGroup[item] ?? item
  if (triangleItem.every((item) => group(item) === group(triangleItem[0]))) return { segments, points: [] }
  // Bound both memory for the spatial index and the number of surface pairs.
  if (triangleItem.length > 100_000 || new Set(triangleItem).size > 128) return { segments, points: [], limited: true }

  const meshes = new Map<number, Face[]>()
  const vertex = (i: number): Vec3 => [triangles[i], triangles[i + 1], triangles[i + 2]]
  for (let i = 0; i < triangleItem.length; i++) {
    const item = triangleItem[i]
    if (!meshes.has(item)) meshes.set(item, [])
    const [a, b, c] = [vertex(i * 9), vertex(i * 9 + 3), vertex(i * 9 + 6)]
    // The scene's normals are smoothed for lighting. Here each plane needs its own.
    const vector = cross(subtract(b, a), subtract(c, a))
    const size = Math.hypot(...vector)
    if (!size) continue
    const normal: Vec3 = [vector[0] / size, vector[1] / size, vector[2] / size]
    meshes.get(item)!.push({ corners: [a, b, c], normal, ...bounds(a, b, c) })
  }

  // Duplicating a curved surface must not turn every shared triangle edge into a curve.
  const distinct: Face[][] = []
  const groups: number[] = []
  for (const [item, mesh] of meshes) {
    const same = (other: Face[]): boolean =>
      mesh.length === other.length && mesh.every((face, i) => face.corners.every((p, j) => p.every((value, k) => Math.abs(value - other[i].corners[j][k]) < EPS)))
    if (!distinct.some(same)) {
      distinct.push(mesh)
      groups.push(group(item))
    }
  }
  if (distinct.length < 2) return { segments, points: [] }
  const trees = distinct.map((mesh) => tree(mesh))
  // Also bound work on overlapping folded patches, where even tiny boxes can contain many triangles.
  let budget = 3_000_000
  const visit = (node: Tree, area: Bounds, test: (face: Face) => void): void => {
    if (--budget <= 0 || !overlaps(node, area)) return
    if ('children' in node) {
      visit(node.children[0], area, test)
      visit(node.children[1], area, test)
    } else {
      for (const face of node.faces) {
        if (--budget <= 0) return
        if (overlaps(face, area)) test(face)
      }
    }
  }
  for (let i = 0; i < trees.length; i++) {
    for (let j = i + 1; j < trees.length; j++) {
      // A clipped copy can still meet other surfaces outside the original's
      // domain. Keep it for those pairs, but do not cut a copy with itself.
      if (groups[i] === groups[j] || !overlaps(trees[i], trees[j])) continue
      // Count branches for this pair only. Another plane may trace the same
      // line with differently spaced vertices.
      const seen = new Set<string>()
      const touches = new Map<string, Vec3>()
      const degree = new Map<string, number>()
      // More than two distinct segments at the same vertex indicates a branch,
      // as where the zero contours of a saddle meet.
      const record = (id: string, p: Vec3): void => {
        const n = (degree.get(id) ?? 0) + 1
        degree.set(id, n)
        if (n === 3) points.set(id, p)
      }
      for (const face of distinct[i]) {
        visit(trees[j], face, (other) => {
          const found = cut(face, other)
          if (!found) return
          const [a, b] = found
          const ka = key(a)
          if (a === b) {
            touches.set(ka, a)
            return
          }
          const kb = key(b)
          const id = ka < kb ? ka + '/' + kb : kb + '/' + ka
          if (seen.has(id)) return
          seen.add(id)
          record(ka, a)
          record(kb, b)
          if (!drawn.has(id)) segments.push(found)
          drawn.add(id)
          // A triple crossing can lie strictly inside a segment, away from any vertex.
          for (let k = j + 1; k < trees.length; k++) {
            if (groups[k] === groups[i] || groups[k] === groups[j]) continue
            visit(trees[k], bounds(a, b), (third) => {
              const point = crossing(third, a, b)
              if (point) points.set(key(point), point)
            })
          }
        })
        if (budget <= 0 || segments.length + points.size + touches.size > 12_000) {
          return { segments, points: [...points.values()], limited: true }
        }
      }
      // A shared vertex along a curve is not an isolated contact.
      for (const [id, p] of touches) if (!degree.has(id)) points.set(id, p)
    }
  }
  return { segments, points: [...points.values()] }
}
