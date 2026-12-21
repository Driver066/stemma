import { compile, compileCondition } from './compile'
import type { Compiled, Env } from './compile'
import type { LineProblem, PlotSpec, Solid } from './read'
import { environment, PLOT_COLORS, rangeOf } from './scene'
import { ticks } from './svg'
import type { Tick } from './svg'

/**
 * What a block in three dimensions shows, worked out once for its values
 * and then turned and drawn as often as the picture is (solidDraw.ts):
 * triangles of its surfaces, its curves, points and arrows, in a box. The
 * box is shown as a cube when the block draws graphs z = f(x, y), whose
 * heights may be of any size; otherwise as its sides really are, so that a
 * sphere stays round.
 *
 * Coordinates are kept as the box puts them: each axis from −s to s, where s
 * is 1 for the longest side of the box (solidDraw.ts turns these).
 */

export interface Box3 {
  x0: number
  x1: number
  y0: number
  y1: number
  z0: number
  z1: number
}

export interface SolidLine {
  /** Points in the box's coordinates, three numbers each; NaN between pieces. */
  points: number[]
  color: string
  item: number
  /** A line drawn over a surface, faintly, to show its shape. */
  mesh?: boolean
  dash?: 'dashed' | 'dotted'
  width?: 'thick' | 'thin'
}

export interface SolidScene {
  box: Box3
  /** Half of each side of the box as drawn: 1 for the longest. */
  scale: [number, number, number]
  /** Three points of three coordinates each, in the box's coordinates. */
  triangles: Float64Array
  /** Of each triangle: the solid it is of, as an index of `colors`. */
  triangleItem: Uint16Array
  /** Copies of one surface share a number even when clipped. Other items have -1. */
  surfaceGroup: number[]
  /** Of each triangle, its normal, of length 1, in the box's coordinates. */
  normals: Float64Array
  lines: SolidLine[]
  points: { at: [number, number, number]; color: string; label: string | null; item: number }[]
  arrows: { from: [number, number, number]; to: [number, number, number]; color: string; item: number }[]
  /** The color of each solid of the spec. */
  colors: string[]
  /** Of each solid of the spec, whether it is seen through: a region's sides, and what is written `\text{transparent}`. */
  clear: boolean[]
  ticks: { x: Tick[]; y: Tick[]; z: Tick[] }
  legend: { latex: string; color: string; line: number }[]
  problems: LineProblem[]
}

export type SolidPeak = { at: Vec3; kind: 'max' | 'min'; item: number }

/** Group copies by their equation before clipping. Reversing an equation changes
 * winding and clipping may change the triangulation at the edge of a region. */
function surfaceGroups(solids: Solid[]): number[] {
  const groups = new Map<string, number>()
  return solids.map((s, index) => {
    let key: string
    if (s.kind === 'level' && s.expr.kind === 'subtract') {
      key = 'level:' + [JSON.stringify(s.expr.left), JSON.stringify(s.expr.right)].sort().join('=')
    } else if (s.kind === 'surface' || s.kind === 'level') key = s.kind + ':' + JSON.stringify(s.expr)
    else if (s.kind === 'patch') key = 'patch:' + JSON.stringify([s.variables, s.x, s.y, s.z])
    else return -1
    if (!groups.has(key)) groups.set(key, index)
    return groups.get(key)!
  })
}

export interface SolidOptions {
  /** If given, collect the isolated peaks and troughs for snapping in the editor. */
  peaks?: SolidPeak[]
  values?: Readonly<Record<string, number>>
  /** Fewer triangles, for a picture drawn while a slider moves. */
  draft?: boolean
}

type Vec3 = [number, number, number]

/** The span of x and y where nothing says otherwise, and of what nothing else gives a size. */
const DEFAULT_SPAN: [number, number] = [-5, 5]
/** Where a surface given by an equation is looked for, when the block gives no box. */
const SEARCH_SPAN: [number, number] = [-10, 10]
const finite = Number.isFinite

/** The color of each solid: as its line says, or the next of the palette for each line, so that a family shares one. */
export function solidColors(solids: readonly Solid[]): string[] {
  const lines: number[] = []
  return solids.map((solid) => {
    if (!lines.includes(solid.line)) lines.push(solid.line)
    return solid.look?.color ?? PLOT_COLORS[lines.indexOf(solid.line) % PLOT_COLORS.length]
  })
}

/** A box grown point by point. */
class Bounds {
  min: Vec3 = [Infinity, Infinity, Infinity]
  max: Vec3 = [-Infinity, -Infinity, -Infinity]
  add(x: number, y: number, z: number): void {
    if (!finite(x) || !finite(y) || !finite(z)) return
    const p = [x, y, z]
    for (let i = 0; i < 3; i++) {
      this.min[i] = Math.min(this.min[i], p[i])
      this.max[i] = Math.max(this.max[i], p[i])
    }
  }
  /** Along x and y only. */
  addPlane(x: number, y: number): void {
    if (!finite(x) || !finite(y)) return
    ;[this.min[0], this.max[0]] = [Math.min(this.min[0], x), Math.max(this.max[0], x)]
    ;[this.min[1], this.max[1]] = [Math.min(this.min[1], y), Math.max(this.max[1], y)]
  }
  has(axis: number): boolean {
    return this.min[axis] <= this.max[axis]
  }
}

function padded([a, b]: [number, number], share = 0.05): [number, number] {
  if (b - a < 1e-12 * Math.max(1, Math.abs(a))) {
    const size = Math.abs(a) > 0 ? Math.abs(a) * 0.5 : 1
    return [a - size, b + size]
  }
  const pad = (b - a) * share
  return [a - pad, b + pad]
}

/**
 * The range of heights to show: all of them, unless some shoot off, as
 * 1/(x² + y²) does; the highest and lowest few are then left out.
 */
function heightRange(values: number[], around: (index: number) => number[] = () => []): [number, number] | null {
  const kept = values.filter(finite).sort((a, b) => a - b)
  if (kept.length === 0) return null
  const at = (q: number): number => kept[Math.min(kept.length - 1, Math.max(0, Math.round(q * (kept.length - 1))))]
  const [low, high] = [at(0.02), at(0.98)]
  const spread = Math.max(high - low, 1e-9)
  // A spike: a value far past where nearly all are that grows yet further looked at closer, as 1/(x² + y²) does
  // near 0; a narrow peak that does not, as e^{-4(x² + y²)}'s, is kept whole.
  const grows = (extreme: number, sign: 1 | -1, edge: number): boolean => {
    const index = values.indexOf(extreme)
    const near = around(index).filter(finite)
    if (near.length === 0) return true
    const closer = sign > 0 ? Math.max(...near) : Math.min(...near)
    return sign * (closer - extreme) > Math.abs(extreme - edge)
  }
  const [lowest, highest] = [kept[0], kept[kept.length - 1]]
  const top = highest > high + 3 * spread && grows(highest, 1, high) ? high + 0.15 * spread : highest
  const bottom = lowest < low - 3 * spread && grows(lowest, -1, low) ? low - 0.15 * spread : lowest
  return [bottom, top]
}

interface Compiled3 {
  solid: Solid
  index: number
  color: string
  /** The point at the parameters' values, in space, or null where there is none. */
  at?: (u: number, v: number) => Vec3 | null
}

/** The range of a parameter of a patch: as its line or the block says, or the box's for x and y, or one turn. */
export function parameterRange(spec: PlotSpec, solid: Extract<Solid, { kind: 'patch' }>, name: string, env: Env, box: Box3 | null): [number, number] {
  const own = solid.ranges[name]
  if (own) {
    try {
      const [a, b] = [compile(own.from, spec.functions)(env), compile(own.to, spec.functions)(env)]
      if (finite(a) && finite(b) && b > a) return [a, b]
    } catch {
      // As if not written.
    }
  }
  const written = rangeOf(spec, name, env)
  if (written) return written
  if (name === 'r') {
    if (!box) return [0, DEFAULT_SPAN[1]]
    // Out to the corners of the box: what is outside is cut off.
    return [0, Math.max(Math.hypot(box.x0, box.y0), Math.hypot(box.x1, box.y1), Math.hypot(box.x0, box.y1), Math.hypot(box.x1, box.y0))]
  }
  // Upright, as r = f(θ): over the box's heights.
  if (name === 'z') return box ? [box.z0, box.z1] : DEFAULT_SPAN
  if (name === 'x' && box) return [box.x0, box.x1]
  if (name === 'y' && box) return [box.y0, box.y1]
  if (name === 'x' || name === 'y') return DEFAULT_SPAN
  return [0, 2 * Math.PI]
}

export function buildSolidScene(spec: PlotSpec, options: SolidOptions = {}): SolidScene {
  const env = environment(spec, options.values)
  const problems = [...spec.problems]
  const colors = solidColors(spec.solids)
  const draft = options.draft === true

  // Each solid as functions of its variables.
  const compiled: Compiled3[] = []
  for (const [index, solid] of spec.solids.entries()) {
    try {
      const entry: Compiled3 = { solid, index, color: colors[index] }
      if (solid.kind === 'surface') {
        const f = compile(solid.expr, spec.functions)
        const own: Env = { ...env }
        entry.at = (x, y) => {
          own.x = x
          own.y = y
          const z = f(own)
          return finite(z) ? [x, y, z] : null
        }
      } else if (solid.kind === 'patch' || solid.kind === 'curve') {
        const [fx, fy, fz] = [solid.x, solid.y, solid.z].map((expr) => compile(expr, spec.functions))
        const [u, v] = solid.kind === 'patch' ? solid.variables : [solid.variable, '']
        const own: Env = { ...env }
        entry.at = (a, b) => {
          own[u] = a
          if (v) own[v] = b
          const p: Vec3 = [fx(own), fy(own), fz(own)]
          return p.every(finite) ? p : null
        }
      }
      compiled.push(entry)
    } catch {
      problems.push({ line: solid.line, problem: { kind: 'unreadable' } })
    }
  }

  // The box: as the block says, else around what is drawn.
  const given = [rangeOf(spec, 'x', env), rangeOf(spec, 'y', env), rangeOf(spec, 'z', env)] as const
  const graphs = compiled.some((entry) => entry.solid.kind === 'surface' || (entry.solid.kind === 'patch' && entry.solid.cylindrical))
  const bounds = new Bounds()
  const graphReach: [[number, number] | null, [number, number] | null] = [null, null]
  for (const entry of compiled) {
    const { solid } = entry
    if (solid.kind === 'point') {
      const p = [solid.x, solid.y, solid.z].map((expr) => compile(expr, spec.functions)(env))
      bounds.add(p[0], p[1], p[2])
    } else if (solid.kind === 'curve' && entry.at) {
      const [a, b] = curveRange(spec, solid, env)
      for (let i = 0; i <= 400; i++) {
        const p = entry.at(a + ((b - a) * i) / 400, 0)
        if (p) bounds.add(...p)
      }
    } else if (solid.kind === 'patch' && entry.at && !solid.cylindrical) {
      const [ua, ub] = parameterRange(spec, solid, solid.variables[0], env, null)
      const [va, vb] = parameterRange(spec, solid, solid.variables[1], env, null)
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 40; j++) {
          const p = entry.at(ua + ((ub - ua) * i) / 40, va + ((vb - va) * j) / 40)
          // Upright, as a cylinder: how wide, not how high, which the box gives it.
          if (p && solid.upright) bounds.addPlane(p[0], p[1])
          else if (p) bounds.add(...p)
        }
    } else if (solid.kind === 'level') {
      levelBounds(spec, solid, env, given, bounds)
    }
  }
  // Over the plane, graphs reach as far as they have values, as a hemisphere's or one over a disc, or the usual span.
  if (graphs && !(given[0] && given[1])) {
    const reach = new Bounds()
    for (const entry of compiled) {
      const { solid } = entry
      // Out to the radius written, on the line or a line of its own.
      if (solid.kind === 'patch' && solid.cylindrical && (solid.ranges.r || spec.ranges.has('r'))) {
        const [, r] = parameterRange(spec, solid, 'r', env, null)
        reach.add(-r, -r, 0)
        reach.add(r, r, 0)
        continue
      }
      if (solid.kind === 'patch' && solid.cylindrical) {
        reach.add(DEFAULT_SPAN[0], DEFAULT_SPAN[0], 0)
        reach.add(DEFAULT_SPAN[1], DEFAULT_SPAN[1], 0)
        continue
      }
      if (solid.kind !== 'surface' || !entry.at) continue
      const where = solid.conditions.map((condition) => compileCondition(condition, spec.functions))
      const own: Env = { ...env }
      const [a, b] = DEFAULT_SPAN
      const n = 50
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          const x = given[0] ? given[0][0] + ((given[0][1] - given[0][0]) * i) / n : a + ((b - a) * i) / n
          const y = given[1] ? given[1][0] + ((given[1][1] - given[1][0]) * j) / n : a + ((b - a) * j) / n
          const p = entry.at(x, y)
          if (!p) continue
          own.x = x
          own.y = y
          own.z = p[2]
          if (where.every((test) => test(own))) reach.add(x, y, 0)
        }
    }
    for (const axis of [0, 1] as const) {
      if (given[axis] || !reach.has(axis)) continue
      // The usual square where the graphs fill it; else as far as they go, less (a disc) or more (r up to 10).
      const [low, high] = [reach.min[axis], reach.max[axis]]
      const whole = low === DEFAULT_SPAN[0] && high === DEFAULT_SPAN[1]
      graphReach[axis] = whole ? DEFAULT_SPAN : padded([low, high], 0.04)
    }
  }
  const span = (axis: 0 | 1): [number, number] => {
    const written = given[axis]
    if (written) return written
    if (graphs) {
      // Over the graphs, and out to what else the block draws, as a point past them.
      const reach = graphReach[axis] ?? DEFAULT_SPAN
      if (!bounds.has(axis) || (bounds.min[axis] >= reach[0] && bounds.max[axis] <= reach[1])) return reach
      return padded([Math.min(reach[0], bounds.min[axis]), Math.max(reach[1], bounds.max[axis])], 0.04)
    }
    if (!bounds.has(axis)) return DEFAULT_SPAN
    return padded([bounds.min[axis], bounds.max[axis]])
  }
  let [x0, x1] = span(0)
  let [y0, y1] = span(1)
  // A side the surfaces go on along without end, as a cylinder's, as long as the others.
  if (!graphs && !given[0] && !bounds.has(0) && bounds.has(1)) [x0, x1] = centred(y1 - y0)
  if (!graphs && !given[1] && !bounds.has(1) && bounds.has(0)) [y0, y1] = centred(x1 - x0)
  // The heights of the graphs over that, and what else is drawn.
  const heights: number[] = []
  /** Of each height, the heights a little way round where it is, to tell a spike from a peak. */
  const probes: (() => number[])[] = []
  const height = (value: number, around: () => number[]): void => {
    heights.push(value)
    probes.push(around)
  }
  /** f over a fine grid round (a, b), out to `size` each way. */
  const round = (f: (a: number, b: number) => Vec3 | null, a: number, b: number, size: [number, number]): number[] => {
    const found: number[] = []
    for (let i = -8; i <= 8; i++)
      for (let j = -8; j <= 8; j++) {
        const p = f(a + (size[0] * i) / 8, b + (size[1] * j) / 8)
        if (p) found.push(p[2])
      }
    return found
  }
  for (const entry of compiled) {
    const { solid } = entry
    if (!entry.at) continue
    if (solid.kind === 'surface') {
      const where = solid.conditions.map((condition) => compileCondition(condition, spec.functions))
      const own: Env = { ...env }
      const at = (x: number, y: number): Vec3 | null => {
        const p = entry.at!(x, y)
        if (!p) return null
        own.x = p[0]
        own.y = p[1]
        own.z = p[2]
        return where.every((test) => test(own)) ? p : null
      }
      const inside = (x: number, y: number): boolean => at(x, y) !== null
      const n = 40
      const grid = (i: number, j: number): [number, number] => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * j) / n]
      for (let i = 0; i <= n; i++)
        for (let j = 0; j <= n; j++) {
          const here = grid(i, j)
          const p = at(...here)
          if (p) height(p[2], () => round(at, here[0], here[1], [(x1 - x0) / n, (y1 - y0) / n]))
          // And where it ends, between this point and the next, as at the rim of a hemisphere.
          for (const next of [grid(i + 1, j), grid(i, j + 1)]) {
            if (i === n && next[0] > x1) continue
            if (j === n && next[1] > y1) continue
            const q = at(...next)
            if ((p === null) === (q === null)) continue
            const edge = p ? edgeOf(inside, here, next) : edgeOf(inside, next, here)
            const found = at(...edge)
            if (found) height(found[2], () => [])
          }
        }
    } else if (solid.kind === 'patch' && solid.cylindrical) {
      const box = { x0, x1, y0, y1, z0: 0, z1: 0 }
      const [ra, rb] = parameterRange(spec, solid, 'r', env, box)
      const [ta, tb] = parameterRange(spec, solid, '\\theta', env, box)
      for (let i = 0; i <= 40; i++)
        for (let j = 0; j <= 40; j++) {
          const p = entry.at(ra + ((rb - ra) * i) / 40, ta + ((tb - ta) * j) / 40)
          const [r, t] = [ra + ((rb - ra) * i) / 40, ta + ((tb - ta) * j) / 40]
          if (p && p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1) height(p[2], () => round(entry.at!, r, t, [(rb - ra) / 40, (tb - ta) / 40]))
        }
    }
  }
  let z: [number, number]
  if (given[2]) z = given[2]
  else {
    const range = heightRange(heights, (index) => probes[index]?.() ?? [])
    let [low, high] = range ?? [Infinity, -Infinity]
    if (bounds.has(2)) [low, high] = [Math.min(low, bounds.min[2]), Math.max(high, bounds.max[2])]
    // Flat, as the plane z = 1: as tall as the box is wide, so that what stands on it, as a cylinder, is not stretched.
    if (low <= high && high - low < 1e-9 * Math.max(1, Math.abs(low))) z = [low - Math.max(x1 - x0, y1 - y0) / 2, low + Math.max(x1 - x0, y1 - y0) / 2]
    else if (low <= high) z = padded([low, high])
    else if (!graphs && (bounds.has(0) || bounds.has(1))) z = centred(Math.max(x1 - x0, y1 - y0))
    else z = DEFAULT_SPAN
  }
  const box: Box3 = { x0, x1, y0, y1, z0: z[0], z1: z[1] }
  // A cube for graphs; else the sides as they are.
  const sides: Vec3 = [x1 - x0, y1 - y0, z[1] - z[0]]
  const longest = Math.max(...sides)
  const scale: Vec3 = graphs ? [1, 1, 1] : [sides[0] / longest, sides[1] / longest, sides[2] / longest]
  const centre: Vec3 = [(x0 + x1) / 2, (y0 + y1) / 2, (z[0] + z[1]) / 2]
  const half: Vec3 = [sides[0] / 2, sides[1] / 2, sides[2] / 2]
  const normal = (p: Vec3): Vec3 => [((p[0] - centre[0]) / half[0]) * scale[0], ((p[1] - centre[1]) / half[1]) * scale[1], ((p[2] - centre[2]) / half[2]) * scale[2]]
  const margin = 1e-9
  const inBox = (p: Vec3): boolean =>
    p[0] >= x0 - margin * sides[0] &&
    p[0] <= x1 + margin * sides[0] &&
    p[1] >= y0 - margin * sides[1] &&
    p[1] <= y1 + margin * sides[1] &&
    p[2] >= z[0] - margin * sides[2] &&
    p[2] <= z[1] + margin * sides[2]

  const mesh = new Mesh()
  const lines: SolidLine[] = []
  const points: SolidScene['points'] = []
  const arrows: SolidScene['arrows'] = []
  for (const entry of compiled) {
    const { solid, index, color } = entry
    const own: Env = { ...env }
    if (solid.kind === 'surface' || solid.kind === 'patch') {
      const at = entry.at!
      const where = solid.kind === 'surface' ? solid.conditions.map((condition) => compileCondition(condition, spec.functions)) : []
      const holds = (p: Vec3): boolean => {
        if (!inBox(p)) return false
        if (where.length === 0) return true
        own.x = p[0]
        own.y = p[1]
        own.z = p[2]
        return where.every((test) => test(own))
      }
      const [ua, ub] = solid.kind === 'surface' ? [x0, x1] : parameterRange(spec, solid, solid.variables[0], env, box)
      const [va, vb] = solid.kind === 'surface' ? [y0, y1] : parameterRange(spec, solid, solid.variables[1], env, box)
      const count = draft ? 28 : solid.kind === 'patch' && solid.cylindrical ? 40 : 48
      const [nu, nv] = solid.kind === 'patch' && solid.cylindrical ? [Math.round(count * 0.75), count + 16] : [count, count]
      const point = (u: number, v: number): Vec3 | null => {
        const p = at(u, v)
        return p && holds(p) ? p : null
      }
      surfaceMesh(mesh, point, at, [ua, ub], [va, vb], nu, nv, index, normal, options.peaks)
      // Lines of the mesh, every few rows: ten or so each way.
      const every = (n: number): number => Math.max(1, Math.round(n / 10))
      const lineSteps = 2 * Math.max(nu, nv)
      for (let i = 0; i <= nu; i += every(nu)) {
        const u = ua + ((ub - ua) * i) / nu
        lines.push({ points: tracePoints((s) => point(u, va + (vb - va) * s), lineSteps, normal, (s) => at(u, va + (vb - va) * s)), color, item: index, mesh: true })
      }
      for (let j = 0; j <= nv; j += every(nv)) {
        const v = va + ((vb - va) * j) / nv
        lines.push({ points: tracePoints((s) => point(ua + (ub - ua) * s, v), lineSteps, normal, (s) => at(ua + (ub - ua) * s, v)), color, item: index, mesh: true })
      }
    } else if (solid.kind === 'level') {
      const f = compile(solid.expr, spec.functions)
      const where = solid.conditions.map((condition) => compileCondition(condition, spec.functions))
      const value = (x: number, y: number, zz: number): number => {
        own.x = x
        own.y = y
        own.z = zz
        return f(own)
      }
      const holds = (p: Vec3): boolean => {
        if (!inBox(p) || where.length === 0) return inBox(p)
        own.x = p[0]
        own.y = p[1]
        own.z = p[2]
        return where.every((test) => test(own))
      }
      const cells = draft ? 14 : 20
      const counts = scale.map((s) => Math.max(6, Math.round(cells * s))) as Vec3
      const start = mesh.triangles.length
      levelMesh(mesh, value, holds, box, counts, index, normal)
      // The highest and lowest vertices of a closed level surface, excluding cuts by the box and flat edges.
      if (options.peaks) {
        for (const kind of ['max', 'min'] as const) {
          let best: Vec3 | null = null
          let tied = false
          const dir = kind === 'max' ? 1 : -1
          for (let i = start; i < mesh.triangles.length; i += 3) {
            const z = mesh.triangles[i + 2]
            if (!best || dir * (z - best[2]) > 1e-9) {
              best = [mesh.triangles[i], mesh.triangles[i + 1], z]
              tied = false
            } else if (Math.abs(z - best[2]) <= 1e-9 && Math.hypot(mesh.triangles[i] - best[0], mesh.triangles[i + 1] - best[1]) > 1e-6) tied = true
          }
          if (best && !tied && best.every((v, k) => Math.abs(v) < scale[k] - 1e-6)) options.peaks.push({ kind, at: best, item: index })
        }
      }
    } else if (solid.kind === 'curve') {
      const [a, b] = curveRange(spec, solid, env)
      const at = entry.at!
      lines.push({
        points: tracePoints((s) => {
          const p = at(a + (b - a) * s, 0)
          return p && inBox(p) ? p : null
        }, draft ? 300 : 800, normal, (s) => at(a + (b - a) * s, 0)),
        color,
        item: index,
        dash: solid.look?.dash,
        width: solid.look?.width
      })
    } else if (solid.kind === 'point') {
      const p = [solid.x, solid.y, solid.z].map((expr) => compile(expr, spec.functions)(env)) as Vec3
      if (p.every(finite) && inBox(p)) points.push({ at: normal(p), color, label: solid.label, item: index })
    } else if (solid.kind === 'field') {
      const [fx, fy, fz] = [solid.x, solid.y, solid.z].map((expr) => compile(expr, spec.functions))
      const n = 5
      const found: { from: Vec3; d: Vec3 }[] = []
      let longestArrow = 0
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          for (let k = 0; k < n; k++) {
            const p: Vec3 = [x0 + ((i + 0.5) * sides[0]) / n, y0 + ((j + 0.5) * sides[1]) / n, z[0] + ((k + 0.5) * sides[2]) / n]
            own.x = p[0]
            own.y = p[1]
            own.z = p[2]
            const v: Vec3 = [fx(own), fy(own), fz(own)]
            if (!v.every(finite)) continue
            // In the box's coordinates, where the axes may be scaled apart.
            const d: Vec3 = [(v[0] / half[0]) * scale[0], (v[1] / half[1]) * scale[1], (v[2] / half[2]) * scale[2]]
            const size = Math.hypot(...d)
            if (size === 0) continue
            longestArrow = Math.max(longestArrow, size)
            found.push({ from: normal(p), d })
          }
      // The longest arrow is most of the way to the next.
      const cell = (2 * Math.min(...scale)) / n
      for (const { from, d } of found) {
        const k = (0.85 * cell) / longestArrow
        arrows.push({ from, to: [from[0] + d[0] * k, from[1] + d[1] * k, from[2] + d[2] * k], color, item: index })
      }
    }
  }

  const piOf = (name: string): boolean => spec.ranges.get(name)?.pi === true
  const tickCount = (axis: number): number => Math.max(3, Math.round(4 + 2 * scale[axis]))
  return {
    box,
    scale,
    triangles: Float64Array.from(mesh.triangles),
    triangleItem: Uint16Array.from(mesh.items),
    surfaceGroup: surfaceGroups(spec.solids),
    normals: mesh.normals(),
    lines,
    points,
    arrows,
    colors,
    clear: spec.solids.map((solid) => solid.look?.clear === true || (solid.kind === 'level' && solid.region === true)),
    ticks: { x: ticks(x0, x1, tickCount(0), piOf('x')), y: ticks(y0, y1, tickCount(1), piOf('y')), z: ticks(z[0], z[1], tickCount(2), piOf('z')) },
    legend: compiled
      .map((entry) => ({ latex: entry.solid.latex, color: entry.color, line: entry.solid.line }))
      .sort((a, b) => a.line - b.line)
      // A family is one line of the block: one entry.
      .filter((entry, i, all) => i === 0 || all[i - 1].line !== entry.line),
    problems
  }
}

/** A span centred on 0. */
function centred(size: number): [number, number] {
  return [-size / 2, size / 2]
}

export function curveRange(spec: PlotSpec, solid: Extract<Solid, { kind: 'curve' }>, env: Env): [number, number] {
  const written = solid.restrict ?? spec.ranges.get(solid.variable)
  if (written) {
    try {
      const [a, b] = [compile(written.from, spec.functions)(env), compile(written.to, spec.functions)(env)]
      if (finite(a) && finite(b) && b > a) return [a, b]
    } catch {
      // As if not written.
    }
  }
  return [0, 2 * Math.PI]
}

/** The triangles of the surfaces, with their solids and normals. */
class Mesh {
  triangles: number[] = []
  items: number[] = []
  /** Of each triangle, across it, as long as twice its area: turned the same way for the triangles of one surface. */
  private crosses: number[] = []
  /** Of each corner of each triangle, a number it shares with the same corner of the triangles beside it, or -1. */
  private corners: number[] = []
  /**
   * `toward`: a point on the side the normal is to point to, where the order of the corners does not say; `ids`:
   * the corners' numbers among the item's, which those of the triangles beside it share.
   */
  add(a: Vec3, b: Vec3, c: Vec3, item: number, toward?: Vec3 | null, ids?: [number, number, number]): void {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
    let n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
    if (!(Math.hypot(n[0], n[1], n[2]) > 1e-14)) return
    if (toward && n[0] * (toward[0] - a[0]) + n[1] * (toward[1] - a[1]) + n[2] * (toward[2] - a[2]) < 0) n = [-n[0], -n[1], -n[2]]
    this.triangles.push(...a, ...b, ...c)
    this.items.push(item)
    this.crosses.push(...n)
    this.corners.push(...(ids ? ids.map((id) => id * 65536 + item) : [-1, -1, -1]))
  }

  /**
   * The normal to light each triangle by: those of the triangles round its
   * corners, by their areas, so that a surface looks smooth and a thin
   * triangle, as at the rim of a hemisphere, looks like those beside it.
   */
  normals(): Float64Array {
    const sums = new Map<number, number[]>()
    const count = this.items.length
    for (let t = 0; t < count; t++)
      for (let corner = 0; corner < 3; corner++) {
        const id = this.corners[t * 3 + corner]
        if (id < 0) continue
        const sum = sums.get(id) ?? [0, 0, 0]
        for (let i = 0; i < 3; i++) sum[i] += this.crosses[t * 3 + i]
        sums.set(id, sum)
      }
    const out = new Float64Array(count * 3)
    for (let t = 0; t < count; t++) {
      const n = [0, 0, 0]
      for (let corner = 0; corner < 3; corner++) {
        const id = this.corners[t * 3 + corner]
        const sum = id < 0 ? this.crosses.slice(t * 3, t * 3 + 3) : sums.get(id)!
        const size = Math.hypot(sum[0], sum[1], sum[2]) || 1
        for (let i = 0; i < 3; i++) n[i] += sum[i] / size
      }
      // Where the corners' normals cancel, as at a fold, the triangle's own.
      let size = Math.hypot(n[0], n[1], n[2])
      if (size < 1e-6) {
        for (let i = 0; i < 3; i++) n[i] = this.crosses[t * 3 + i]
        size = Math.hypot(n[0], n[1], n[2])
      }
      for (let i = 0; i < 3; i++) out[t * 3 + i] = n[i] / size
    }
    return out
  }
}

/** Points along a line, by s from 0 to 1, in the box's coordinates; NaN where it has none. */
function tracePoints(at: (s: number) => Vec3 | null, count: number, normal: (p: Vec3) => Vec3, free: (s: number) => Vec3 | null = at): number[] {
  const out: number[] = []
  let last: Vec3 | null = null
  for (let i = 0; i <= count; i++) {
    const p = at(i / count)
    // Broken where it leaves the box or where it jumps, as 1/x does across x = 0.
    if (p && last && !joined(free, (i - 1) / count, i / count, normal(last), normal(p), normal)) out.push(NaN, NaN, NaN)
    if (p) out.push(...normal(p))
    else if (out.length > 0 && !Number.isNaN(out[out.length - 1])) out.push(NaN, NaN, NaN)
    last = p
  }
  return out
}

/**
 * Whether a path goes from P at a to Q at b without a break: halving the part
 * with the bigger step until the steps shrink, as they do where the path is
 * continuous. Across a pole they grow (or leave the box), and across a jump
 * they stay as they are. P and Q are in the box's own measure; `at` is the
 * path wherever it has a value, also outside the box, so that a hump between
 * two points of the grid that rises over the box's top is no break.
 */
function joined(at: (s: number) => Vec3 | null, a: number, b: number, P: Vec3, Q: Vec3, normal: (p: Vec3) => Vec3): boolean {
  let jump = distance(P, Q)
  if (jump < 1e-3) return true
  for (let k = 0; k < 20; k++) {
    const m = (a + b) / 2
    const found = at(m)
    if (!found) return false
    const M = normal(found)
    const [left, right] = [distance(P, M), distance(M, Q)]
    if (Math.max(left, right) <= 0.75 * jump) return true
    if (left >= right) [b, Q, jump] = [m, M, left]
    else [a, P, jump] = [m, M, right]
  }
  return false
}

function distance(p: Vec3, q: Vec3): number {
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])
}

/** The last point of a segment where `inside` holds, from a point where it does to one where it does not. */
function edgeOf(inside: (u: number, v: number) => boolean, from: [number, number], to: [number, number]): [number, number] {
  let [a, b] = [0, 1]
  for (let i = 0; i < 12; i++) {
    const m = (a + b) / 2
    if (inside(from[0] + (to[0] - from[0]) * m, from[1] + (to[1] - from[1]) * m)) a = m
    else b = m
  }
  return [from[0] + (to[0] - from[0]) * a, from[1] + (to[1] - from[1]) * a]
}

/**
 * A surface by two parameters as triangles: two to a cell of a grid, and a
 * cell partly outside where it is drawn cut along where it ends, so that a
 * hemisphere or a surface over a disc has a smooth edge.
 */
function surfaceMesh(
  mesh: Mesh,
  point: (u: number, v: number) => Vec3 | null,
  free: (u: number, v: number) => Vec3 | null,
  [ua, ub]: [number, number],
  [va, vb]: [number, number],
  nu: number,
  nv: number,
  item: number,
  normal: (p: Vec3) => Vec3,
  peaks?: SolidPeak[]
): void {
  const grid: (Vec3 | null)[] = []
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) grid.push(point(ua + ((ub - ua) * i) / nu, va + ((vb - va) * j) / nv))
  const at = (i: number, j: number): Vec3 | null => grid[i * (nv + 1) + j]
  const param = (i: number, j: number): [number, number] => [ua + ((ub - ua) * i) / nu, va + ((vb - va) * j) / nv]
  // Refine a peak of the grid over successively smaller neighbourhoods. A flat ridge,
  // an edge of the domain, and a saddle are not isolated extrema.
  if (peaks) {
    const directions = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
    for (let i = 1; i < nu && peaks.length < 128; i++)
      for (let j = 1; j < nv && peaks.length < 128; j++) {
        const here = at(i, j)
        if (!here) continue
        const sign = Math.sign(here[2] - (at(i + 1, j)?.[2] ?? NaN))
        if (!sign || !directions.every(([a, b]) => sign * (here[2] - (at(i + a, j + b)?.[2] ?? NaN)) > 0)) continue
        let [u, v] = param(i, j)
        let best = here
        for (let step = 0.5; step > 1e-9; step /= 2) {
          const [cx, cy] = [u, v]
          for (const [a, b] of directions) {
            const x = cx + a * step * (ub - ua) / nu
            const y = cy + b * step * (vb - va) / nv
            const p = point(x, y)
            if (p && sign * (p[2] - best[2]) > 0) {
              best = p
              u = x
              v = y
            }
          }
        }
        // A tilted ridge or saddle can look strict in all eight grid directions.
        // Check the local quadratic form and probe along its shallow direction.
        const du = (ub - ua) / (64 * nu), dv = (vb - va) / (64 * nv)
        const drop = (a: number, b: number): number => sign * (best[2] - (point(u + a * du, v + b * dv)?.[2] ?? NaN))
        const samples = directions.map(([a, b]) => drop(a, b))
        if (!samples.every(d => d > 0)) continue
        const [xp, xm, yp, ym, pp, pm, mp, mm] = samples
        const xx = xp + xm, yy = yp + ym, xy = (pp - pm - mp + mm) / 4
        if (xx * yy - xy * xy <= 1e-9 * (xx + yy) ** 2) continue
        const [a, b] = xx > yy ? [-xy / xx, 1] : [1, -xy / yy]
        if (!(Math.min(drop(a, b), drop(-a, -b)) > 1e-9 * (xx + yy))) continue
        peaks.push({ at: normal(best), kind: sign > 0 ? 'max' : 'min', item })
      }
  }
  const inside = (u: number, v: number): boolean => point(u, v) !== null
  // Whether the surface runs on from one corner of the grid to the next, and not across a pole or a jump: by side, once each.
  const sides = new Map<string, boolean>()
  const side = ([i, j]: [number, number], [k, l]: [number, number]): boolean => {
    const key = i < k || (i === k && j < l) ? `${i},${j},${k},${l}` : `${k},${l},${i},${j}`
    let ok = sides.get(key)
    if (ok === undefined) {
      const [from, to] = [param(i, j), param(k, l)]
      const along = (s: number): Vec3 | null => free(from[0] + (to[0] - from[0]) * s, from[1] + (to[1] - from[1]) * s)
      ok = joined(along, 0, 1, normal(at(i, j)!), normal(at(k, l)!), normal)
      sides.set(key, ok)
    }
    return ok
  }
  const triangle = (corners: [number, number][]): void => {
    const known = corners.map(([i, j]) => at(i, j))
    for (let k = 0; k < 3; k++) {
      const [here, next] = [k, (k + 1) % 3]
      if (known[here] && known[next] && !side(corners[here], corners[next])) return
    }
    if (known.every((p) => p !== null)) {
      const [a, b, c] = known as Vec3[]
      const ids = corners.map(([i, j]) => i * (nv + 1) + j) as [number, number, number]
      mesh.add(normal(a), normal(b), normal(c), item, null, ids)
      return
    }
    if (known.every((p) => p === null)) return
    // Cut along the edge: walk round the triangle, keeping the corners inside and where each side leaves or enters.
    const uv = corners.map(([i, j]) => param(i, j))
    const polygon: Vec3[] = []
    for (let k = 0; k < 3; k++) {
      const [here, next] = [k, (k + 1) % 3]
      const [p, q] = [known[here], known[next]]
      if (p) polygon.push(p)
      if ((p === null) !== (q === null)) {
        const cut = p ? edgeOf(inside, uv[here], uv[next]) : edgeOf(inside, uv[next], uv[here])
        const found = point(cut[0], cut[1])
        if (found) polygon.push(found)
      }
    }
    for (let k = 1; k + 1 < polygon.length; k++) mesh.add(normal(polygon[0]), normal(polygon[k]), normal(polygon[k + 1]), item)
  }
  for (let i = 0; i < nu; i++)
    for (let j = 0; j < nv; j++) {
      // If three corners are level, split through the fourth one. A flat
      // half-cell would add a spurious diagonal where z=xy meets z=0.
      const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1)
      if (a && b && c && d && a[2] === c[2] && (b[2] === a[2]) !== (d[2] === a[2])) {
        triangle([[i, j], [i + 1, j], [i, j + 1]])
        triangle([[i + 1, j], [i + 1, j + 1], [i, j + 1]])
        continue
      }
      triangle([
        [i, j],
        [i + 1, j],
        [i + 1, j + 1]
      ])
      triangle([
        [i, j],
        [i + 1, j + 1],
        [i, j + 1]
      ])
    }
}

/** The six tetrahedra of a cube, by its corners numbered as bits of (x, y, z). */
const TETRAHEDRA = [
  [0, 1, 3, 7],
  [0, 3, 2, 7],
  [0, 2, 6, 7],
  [0, 6, 4, 7],
  [0, 4, 5, 7],
  [0, 5, 1, 7]
]

/** Use the same root for the box and the mesh. Even a small offset can put a plane such as x = 0 outside its own box. */
function levelCrossing(value: (x: number, y: number, z: number) => number, p: Vec3, fp: number, q: Vec3, fq: number): Vec3 | null {
  if (fp === 0) return p
  if (fq === 0) return q
  // Narrowed down by halves: where F is 0 its values shrink toward it; across a jump, as of 1/x, they grow.
  let [a, b, fa, fb] = [0, 1, fp, fq]
  const at = (s: number): Vec3 => [p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s, p[2] + (q[2] - p[2]) * s]
  for (let step = 0; step < 12; step++) {
    const m = (a + b) / 2
    const fm = value(...at(m))
    if (!finite(fm)) return null
    if (fm > 0 === fa > 0) [a, fa] = [m, fm]
    else [b, fb] = [m, fm]
  }
  if (Math.min(Math.abs(fa), Math.abs(fb)) > Math.min(Math.abs(fp), Math.abs(fq))) return null
  return at(a + ((b - a) * fa) / (fa - fb))
}

/**
 * Where F(x, y, z) = 0, as triangles: by marching tetrahedra over a grid of
 * the box, where F changes sign along an edge, and not where it jumps, as
 * 1/x does across x = 0.
 */
function levelMesh(
  mesh: Mesh,
  value: (x: number, y: number, z: number) => number,
  holds: (p: Vec3) => boolean,
  box: Box3,
  [nx, ny, nz]: Vec3,
  item: number,
  normal: (p: Vec3) => Vec3
): void {
  const xs = Array.from({ length: nx + 1 }, (_, i) => box.x0 + ((box.x1 - box.x0) * i) / nx)
  const ys = Array.from({ length: ny + 1 }, (_, j) => box.y0 + ((box.y1 - box.y0) * j) / ny)
  const zs = Array.from({ length: nz + 1 }, (_, k) => box.z0 + ((box.z1 - box.z0) * k) / nz)
  const values = new Float64Array((nx + 1) * (ny + 1) * (nz + 1))
  const index = (i: number, j: number, k: number): number => (i * (ny + 1) + j) * (nz + 1) + k
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) for (let k = 0; k <= nz; k++) values[index(i, j, k)] = value(xs[i], ys[j], zs[k])
  /** A corner of the grid: where it is, F there, and its number. */
  type Corner = [Vec3, number, number]
  const corner = (i: number, j: number, k: number, bit: number): Corner => {
    const [a, b, c] = [i + (bit & 1), j + ((bit >> 1) & 1), k + ((bit >> 2) & 1)]
    return [[xs[a], ys[b], zs[c]], values[index(a, b, c)], index(a, b, c)]
  }
  // Each edge is cut by the tetrahedra on all sides of it: once, the same for each, so that they meet.
  /** Where an edge is cut, and the edge's number. */
  type Cut = { at: Vec3; id: number }
  const cuts = new Map<number, Cut | null>()
  const size = values.length
  /** A triangle, its normal toward where F is above 0. */
  const emit = (a: Cut | null, b: Cut | null, c: Cut | null, above: Vec3): void => {
    if (!a || !b || !c) return
    const corners = [a, b, c]
    const inside = corners.map((corner) => holds(corner.at))
    if (inside.every(Boolean)) {
      mesh.add(normal(a.at), normal(b.at), normal(c.at), item, normal(above), [a.id, b.id, c.id])
      return
    }
    if (!inside.some(Boolean)) return
    // Cut along where the conditions stop holding, as the rim of a half sphere, rather than in steps.
    const polygon: Vec3[] = []
    for (let k = 0; k < 3; k++) {
      const [here, next] = [k, (k + 1) % 3]
      if (inside[here]) polygon.push(corners[here].at)
      if (inside[here] !== inside[next]) {
        const [from, to] = inside[here] ? [corners[here].at, corners[next].at] : [corners[next].at, corners[here].at]
        let [lo, hi] = [0, 1]
        for (let step = 0; step < 10; step++) {
          const m = (lo + hi) / 2
          if (holds([from[0] + (to[0] - from[0]) * m, from[1] + (to[1] - from[1]) * m, from[2] + (to[2] - from[2]) * m])) lo = m
          else hi = m
        }
        polygon.push([from[0] + (to[0] - from[0]) * lo, from[1] + (to[1] - from[1]) * lo, from[2] + (to[2] - from[2]) * lo])
      }
    }
    for (let k = 1; k + 1 < polygon.length; k++) mesh.add(normal(polygon[0]), normal(polygon[k]), normal(polygon[k + 1]), item, normal(above))
  }
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < ny; j++)
      for (let k = 0; k < nz; k++) {
        const corners = Array.from({ length: 8 }, (_, bit) => corner(i, j, k, bit))
        if (corners.some(([, f]) => !finite(f))) continue
        const positive = corners.filter(([, f]) => f > 0).length
        if (positive === 0 || positive === 8) continue
        for (const tetrahedron of TETRAHEDRA) {
          const t = tetrahedron.map((bit) => corners[bit])
          const above = t.filter(([, f]) => f > 0)
          const below = t.filter(([, f]) => f <= 0)
          if (above.length === 0 || below.length === 0) continue
          const cut = (p: Corner, q: Corner): Cut | null => {
            const key = Math.min(p[2], q[2]) * size + Math.max(p[2], q[2])
            let found = cuts.get(key)
            if (found === undefined) {
              const at = p[2] < q[2] ? levelCrossing(value, p[0], p[1], q[0], q[1]) : levelCrossing(value, q[0], q[1], p[0], p[1])
              found = at && { at, id: key }
              cuts.set(key, found)
            }
            return found
          }
          if (above.length === 1 || below.length === 1) {
            const [lone, others] = above.length === 1 ? [above[0], below] : [below[0], above]
            emit(cut(lone, others[0]), cut(lone, others[1]), cut(lone, others[2]), above[0][0])
          } else {
            const [a, b] = above
            const [c, d] = below
            const [p, q, r, s] = [cut(a, c), cut(a, d), cut(b, d), cut(b, c)]
            emit(p, q, r, a[0])
            emit(p, r, s, a[0])
          }
        }
      }
}

/**
 * Where a surface given by an equation is, roughly: over the box the block
 * gives, or a large one. An axis along which it reaches the edges of where
 * it was looked for, as a cylinder's, gives none.
 */
function levelBounds(
  spec: PlotSpec,
  solid: Extract<Solid, { kind: 'level' }>,
  env: Env,
  given: readonly ([number, number] | null)[],
  bounds: Bounds
): void {
  const f: Compiled = compile(solid.expr, spec.functions)
  const own: Env = { ...env }
  // Only where its conditions hold, as the sides of a region do.
  const where = solid.conditions.map((condition) => compileCondition(condition, spec.functions))
  const holds = (x: number, y: number, z: number): boolean => {
    if (where.length === 0) return true
    own.x = x
    own.y = y
    own.z = z
    return where.every((test) => test(own))
  }
  const F = (x: number, y: number, z: number): number => {
    own.x = x
    own.y = y
    own.z = z
    return f(own)
  }
  const n = 24
  let spans = given.map((range) => range ?? SEARCH_SPAN)
  // Looked for again over less, when what is found is only a few cells across, as a small sphere is.
  for (let depth = 0; ; depth++) {
    const at = (axis: number, i: number): number => spans[axis][0] + ((spans[axis][1] - spans[axis][0]) * i) / n
    const values = new Float64Array((n + 1) ** 3)
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) for (let k = 0; k <= n; k++) values[(i * (n + 1) + j) * (n + 1) + k] = F(at(0, i), at(1, j), at(2, k))
    const value = (i: number, j: number, k: number): number => values[(i * (n + 1) + j) * (n + 1) + k]
    const found = new Bounds()
    // The cells it crosses, by their numbers.
    const cells = new Bounds()
    const reached = [false, false, false]
    // Of each edge crossed, whether the conditions hold where.
    const seen = new Map<number, boolean>()
    for (let i = 0; i < n; i++)
      for (let j = 0; j < n; j++)
        for (let k = 0; k < n; k++) {
          let positive = 0
          let known = 0
          for (let bit = 0; bit < 8; bit++) {
            const v = value(i + (bit & 1), j + ((bit >> 1) & 1), k + ((bit >> 2) & 1))
            if (!finite(v)) continue
            known++
            if (v > 0) positive++
          }
          if (known < 8 || positive === 0 || positive === 8) continue
          let held = false
          // Where it crosses the cell's edges, found by halving each edge.
          for (let bit = 0; bit < 8; bit++) {
            const [a, b, c] = [i + (bit & 1), j + ((bit >> 1) & 1), k + ((bit >> 2) & 1)]
            const here = value(a, b, c)
            for (const step of [1, 2, 4]) {
              if (bit & step) continue
              const [d, e, g] = [a + (step === 1 ? 1 : 0), b + (step === 2 ? 1 : 0), c + (step === 4 ? 1 : 0)]
              const there = value(d, e, g)
              if (here > 0 === there > 0) continue
              const key = ((a * (n + 1) + b) * (n + 1) + c) * 3 + (step >> 1)
              const before = seen.get(key)
              if (before !== undefined) {
                held ||= before
                continue
              }
              const p: Vec3 = [at(0, a), at(1, b), at(2, c)]
              const q: Vec3 = [at(0, d), at(1, e), at(2, g)]
              const point = levelCrossing(F, p, here, q, there)
              if (!point || !holds(...point)) {
                seen.set(key, false)
                continue
              }
              seen.set(key, true)
              found.add(...point)
              held = true
            }
          }
          if (!held) continue
          cells.add(i, j, k)
          if (i === 0 || i === n - 1) reached[0] = true
          if (j === 0 || j === n - 1) reached[1] = true
          if (k === 0 || k === n - 1) reached[2] = true
        }
    const small = [0, 1, 2].every((axis) => cells.max[axis] - cells.min[axis] < 4 && !reached[axis])
    if (small && depth < 4) {
      // Over the cells it crosses and one more each way.
      spans = [0, 1, 2].map((axis) => [at(axis, cells.min[axis] - 1), at(axis, cells.max[axis] + 2)] as [number, number])
      continue
    }
    for (let axis = 0; axis < 3; axis++) {
      if (!(found.min[axis] <= found.max[axis])) continue
      // Along a side the block does not give, a surface that runs out of where it was looked for, as a cylinder
      // does, gives no size: the others do.
      if (reached[axis] && !given[axis]) continue
      bounds.min[axis] = Math.min(bounds.min[axis], found.min[axis])
      bounds.max[axis] = Math.max(bounds.max[axis], found.max[axis])
    }
    return
  }
}
