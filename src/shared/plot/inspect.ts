import type { Expr } from '../formulas/expression'
import { compile } from './compile'
import type { Env } from './compile'
import type { Item, PlotSpec } from './read'
import { compileRegion, crossingAt } from './region'
import { distributionOf } from './stats'
import { environment, itemColors, rangeFromExprs, rangeOf } from './scene'
import type { PlotView, Scene } from './scene'

/**
 * What can be found on the lines of a plot, for the pointer: the point of a
 * line nearest to it, and the points worth knowing, as Desmos shows them:
 * where a line crosses the axes, its highest and lowest points, and where
 * two lines meet. All are found in the part of the plane shown, by
 * sampling and then refining, so they are as exact as doubles allow.
 */

export type MarkKind = 'intersection' | 'zero' | 'max' | 'min' | 'intercept'

/**
 * What SymPy is asked to find the exact value of a mark: a zero of `f`, a
 * zero of its derivative, where `f = g`, or the value of `f` at `near`;
 * the one nearest `near`. Only for graphs `y = f(x)`.
 */
export interface ExactQuery {
  kind: 'zero' | 'extremum' | 'intersection' | 'at'
  f: Expr
  g?: Expr
  variable: string
  near: number
}

export interface Mark {
  kind: MarkKind
  x: number
  y: number
  /** The items of the plot the mark is on. */
  items: number[]
  exact?: ExactQuery
}

export interface Hit {
  item: number
  color: string
  /** The point, in the plane. */
  x: number
  y: number
  /** The value of the parameter of a curve there, as t or θ. */
  param?: { name: string; value: number }
  /** A mark the pointer is on. */
  mark?: Mark
}

export interface Inspector {
  /** The nearest point in picture units. Pass a mark radius of zero to follow the curve freely. */
  near(px: number, py: number, within?: number, markRadius?: number): Hit | null
  /** The marks on an item, and where it meets the others. */
  marksOf(item: number): Mark[]
  /** All the marks. */
  marks(): Mark[]
}

const finite = Number.isFinite

/** A line of the plot as a function of one parameter, or an equation F(x, y) = 0, or a point. */
type Trace =
  | {
      kind: 'line'
      item: number
      color: string
      at: (s: number) => [number, number]
      a: number
      b: number
      /** `y = f(x)` (axis x) and `x = g(y)` (axis y): their function, with the parameter as variable. */
      graph?: { axis: 'x' | 'y'; f: (s: number) => number; expr: Expr; variable: string }
      /** The parameter of a curve, to show. */
      param?: string
    }
  /** `where`: the part of the line that counts, as of the edge of a region, where the rest of it holds. */
  | { kind: 'level'; item: number; color: string; F: (x: number, y: number) => number; where?: (x: number, y: number) => boolean }
  | { kind: 'dot'; item: number; color: string; x: number; y: number }

const PRIORITY: Record<MarkKind, number> = { intersection: 0, zero: 1, max: 2, min: 2, intercept: 3 }

export function inspect(spec: PlotSpec, scene: Scene, values: Readonly<Record<string, number>> = {}): Inspector {
  const base = environment(spec, values)
  const { view, width, height } = scene
  const sx = width / (view.x1 - view.x0)
  const sy = height / (view.y1 - view.y0)
  const px = (x: number): number => (x - view.x0) * sx
  const py = (y: number): number => height - (y - view.y0) * sy
  const traces = tracesOf(spec, base, view)
  const holes = scene.shapes.filter((shape) => shape.kind === 'point' && shape.open)

  let found: Mark[] | null = null
  const marks = (): Mark[] => (found ??= findMarks(traces, view, sx, sy))

  const samples = new Map<Trace, { s: number[]; p: [number, number][] }>()
  const sampled = (trace: Extract<Trace, { kind: 'line' }>): { s: number[]; p: [number, number][] } => {
    let got = samples.get(trace)
    if (!got) {
      got = { s: [], p: [] }
      const count = 1500
      for (let i = 0; i <= count; i++) {
        const s = trace.a + ((trace.b - trace.a) * i) / count
        const [x, y] = trace.at(s)
        got.s.push(s)
        got.p.push([px(x), py(y)])
      }
      samples.set(trace, got)
    }
    return got
  }
  const levels = new Map<Trace, [number, number][][]>()
  const levelOf = (trace: Extract<Trace, { kind: 'level' }>): [number, number][][] => {
    let got = levels.get(trace)
    if (!got) levels.set(trace, (got = levelSegments(trace.F, view, 160, Math.max(20, Math.round((160 * height) / width)))))
    return got
  }

  /** The pieces of a line that are part of its region: asked on the line itself, as the chord of a curve leaves it. */
  const usable = new Map<Trace, [number, number][][]>()
  const usableOf = (trace: Extract<Trace, { kind: 'level' }>): [number, number][][] => {
    let got = usable.get(trace)
    if (!got) {
      const where = trace.where
      got = where
        ? levelOf(trace).filter(([a, b]) => {
            const [x, y] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
            const [ox, oy] = project(trace.F, x, y, sx, sy) ?? [x, y]
            return where(ox, oy)
          })
        : levelOf(trace)
      usable.set(trace, got)
    }
    return got
  }

  const near = (qx: number, qy: number, within = 12, markRadius = 9): Hit | null => {
    let best: { trace: Trace; x: number; y: number; d: number; s?: number } | null = null
    const consider = (trace: Trace, x: number, y: number, s?: number): void => {
      if (!finite(x) || !finite(y)) return
      // Numerical minimization can land infinitesimally inside an excluded endpoint.
      // The hollow marker itself is not a selectable point of this trace.
      if (holes.some((hole) => hole.kind === 'point' && hole.item === trace.item && Math.hypot(hole.x - px(x), hole.y - py(y)) <= 4)) return
      const d = Math.hypot(px(x) - qx, py(y) - qy)
      if (d <= within && (!best || d < best.d)) best = { trace, x, y, d, s }
    }
    const mx = view.x0 + qx / sx
    const my = view.y0 + (height - qy) / sy
    for (const trace of traces) {
      if (trace.kind === 'dot') consider(trace, trace.x, trace.y)
      else if (trace.kind === 'level') {
        let closest: { x: number; y: number; d: number } | null = null
        for (const [a, b] of usableOf(trace)) {
          const [x, y] = closestOnSegment(a, b, mx, my, sx, sy)
          const d = Math.hypot((x - mx) * sx, (y - my) * sy)
          if (!closest || d < closest.d) closest = { x, y, d }
        }
        if (closest && closest.d <= within * 2) {
          const onto = project(trace.F, closest.x, closest.y, sx, sy)
          if (onto && (!trace.where || trace.where(onto[0], onto[1]))) consider(trace, onto[0], onto[1])
        }
      } else if (trace.graph) {
        // Near the pointer along the axis of the graph: steep parts are close in the other direction.
        const along = trace.graph.axis === 'x' ? mx : my
        const scale = trace.graph.axis === 'x' ? sx : sy
        const a = Math.max(trace.a, along - (within * 2) / scale)
        const b = Math.min(trace.b, along + (within * 2) / scale)
        if (b < a) continue
        const distance = (s: number): number => {
          const [x, y] = trace.at(s)
          const d = Math.hypot(px(x) - qx, py(y) - qy)
          return finite(d) ? d : Infinity
        }
        let at = a
        let least = Infinity
        for (let i = 0; i <= 40; i++) {
          const s = a + ((b - a) * i) / 40
          const d = distance(s)
          if (d < least) [least, at] = [d, s]
        }
        if (least === Infinity) continue
        const step = (b - a) / 40
        const s = golden(distance, Math.max(a, at - step), Math.min(b, at + step), false)
        const [x, y] = trace.at(s)
        consider(trace, x, y, s)
      } else {
        const { s, p } = sampled(trace)
        // The nearest piece between samples, not the nearest sample: far apart, as when zoomed in, they leave the line between them.
        let index = -1
        let least = Infinity
        for (let i = 0; i < p.length; i++) {
          const d = i + 1 < p.length ? pieceDistance(p[i], p[i + 1], qx, qy) : Math.hypot(p[i][0] - qx, p[i][1] - qy)
          if (d < least) [least, index] = [d, i]
        }
        if (index < 0 || least > within * 2) continue
        const distance = (t: number): number => {
          const [x, y] = trace.at(t)
          const d = Math.hypot(px(x) - qx, py(y) - qy)
          return finite(d) ? d : Infinity
        }
        const t = golden(distance, s[Math.max(0, index - 1)], s[Math.min(s.length - 1, index + 2)], false)
        const [x, y] = trace.at(t)
        consider(trace, x, y, t)
      }
    }
    if (!best) return null
    const hit: { trace: Trace; x: number; y: number; d: number; s?: number } = best
    const { trace } = hit
    // A mark of the line near the pointer: the pointer is on it.
    let mark: Mark | undefined
    let markDistance = markRadius
    for (const each of markRadius > 0 ? marks() : []) {
      if (!each.items.includes(trace.item)) continue
      const d = Math.hypot(px(each.x) - qx, py(each.y) - qy)
      if (d < markDistance) [markDistance, mark] = [d, each]
    }
    const out: Hit = { item: trace.item, color: trace.color, x: mark?.x ?? hit.x, y: mark?.y ?? hit.y }
    if (mark) out.mark = mark
    else if (trace.kind === 'line' && trace.param && hit.s !== undefined) out.param = { name: trace.param, value: hit.s }
    return out
  }

  return {
    near,
    marks,
    marksOf: (item) => marks().filter((mark) => mark.items.includes(item))
  }
}

/** The lines of a plot that the pointer can follow. */
function tracesOf(spec: PlotSpec, base: Env, view: PlotView): Trace[] {
  const traces: Trace[] = []
  const colors = itemColors(spec.items)
  spec.items.forEach((item: Item, index) => {
    const color = colors[index]
    try {
      const range = 'restrict' in item ? item.restrict : undefined
      const restrict = range && rangeFromExprs(spec, range, base)
      if (restrict === null) return
      const excluded = (s: number): boolean => !!restrict &&
        ((range?.openFrom ? s <= restrict[0] : s < restrict[0]) || (range?.openTo ? s >= restrict[1] : s > restrict[1]))
      if (item.kind === 'graph') {
        const env: Env = { ...base }
        const fn = compile(item.expr, spec.functions)
        const [v0, v1] = item.axis === 'x' ? [view.x0, view.x1] : [view.y0, view.y1]
        const a = Math.max(v0, restrict?.[0] ?? -Infinity)
        const b = Math.min(v1, restrict?.[1] ?? Infinity)
        if (!(b > a)) return
        const variable = item.axis === 'x' ? item.variable : 'y'
        const f = (s: number): number => {
          if (excluded(s)) return NaN
          env[variable] = s
          return fn(env)
        }
        const at = item.axis === 'x' ? (s: number): [number, number] => [s, f(s)] : (s: number): [number, number] => [f(s), s]
        traces.push({ kind: 'line', item: index, color, at, a, b, graph: { axis: item.axis, f, expr: item.expr, variable } })
      } else if (item.kind === 'curve') {
        const env: Env = { ...base }
        const [fx, fy] = [compile(item.x, spec.functions), compile(item.y, spec.functions)]
        const [a, b] = restrict ?? rangeOf(spec, item.variable, env) ?? [0, 2 * Math.PI]
        const at = (s: number): [number, number] => {
          if (excluded(s)) return [NaN, NaN]
          env[item.variable] = s
          return [fx(env), fy(env)]
        }
        traces.push({ kind: 'line', item: index, color, at, a, b, param: item.variable })
      } else if (item.kind === 'implicit') {
        const env: Env = { ...base }
        const fn = compile(item.expr, spec.functions)
        const F = (x: number, y: number): number => {
          env.x = x
          env.y = y
          return fn(env)
        }
        traces.push({ kind: 'level', item: index, color, F })
      } else if (item.kind === 'region') {
        // Each edge of a region, where it bounds it.
        const env: Env = { ...base }
        const at = (x: number, y: number): Env => {
          env.x = x
          env.y = y
          return env
        }
        for (const edge of compileRegion(item.conditions, spec.functions).edges) {
          traces.push({ kind: 'level', item: index, color, F: (x, y) => edge.difference(at(x, y)), where: (x, y) => edge.others(at(x, y)) })
        }
      } else if (item.kind === 'distribution') {
        // A density to follow; a discrete distribution's probabilities as dots.
        const d = distributionOf(item, spec.functions, base)
        if (!d) return
        if (d.discrete) {
          const [a, b] = [Math.max(Math.ceil(view.x0), d.lower), Math.min(Math.floor(view.x1), d.upper)]
          for (let k = a; k <= b && k - a < 400; k++) if (d.density(k) > 0) traces.push({ kind: 'dot', item: index, color, x: k, y: d.density(k) })
        } else {
          const [a, b] = [Math.max(view.x0, d.lower), Math.min(view.x1, d.upper)]
          if (b > a) traces.push({ kind: 'line', item: index, color, at: (s) => [s, d.density(s)], a, b })
        }
      } else if (item.kind === 'data' && item.chart === 'scatter') {
        for (const [x, y] of item.pairs) traces.push({ kind: 'dot', item: index, color, x, y })
      } else if (item.kind === 'point') {
        const x = compile(item.x, spec.functions)(base)
        const y = compile(item.y, spec.functions)(base)
        if (finite(x) && finite(y)) traces.push({ kind: 'dot', item: index, color, x, y })
      }
    } catch {
      // What cannot be worked out is not drawn either.
    }
  })
  return traces
}

// ------------------------------------------------------------ Marks

function findMarks(traces: Trace[], view: PlotView, sx: number, sy: number): Mark[] {
  const out: Mark[] = []
  const add = (mark: Mark): void => {
    if (finite(mark.x) && finite(mark.y)) out.push(mark)
  }
  /** Within half a pixel, up and down. */
  const onAxisY = (value: number): boolean => Math.abs(value) * sy < 0.5
  const onAxisX = (value: number): boolean => Math.abs(value) * sx < 0.5
  /** A highest or lowest point that is on the axis, not only near it: by the numbers, not by the picture. */
  const touching = (value: number): boolean => Math.abs(value) <= 1e-9 * Math.max(1, view.y1 - view.y0)
  const xs: [number, number] = [view.x0, view.x1]
  const ys: [number, number] = [view.y0, view.y1]

  for (const trace of traces) {
    const item = trace.item
    if (trace.kind === 'line' && trace.graph?.axis === 'x') {
      const { f, expr, variable } = trace.graph
      const found = scan(f, trace.a, trace.b, 1000)
      for (const r of found.roots) if (onAxisY(f(r))) add({ kind: 'zero', x: r, y: 0, items: [item], exact: { kind: 'zero', f: expr, variable, near: r } })
      for (const [list, kind] of [
        [found.maxima, 'max'],
        [found.minima, 'min']
      ] as const) {
        for (const s of list) {
          const y = f(s)
          add({ kind, x: s, y, items: [item], exact: { kind: 'extremum', f: expr, variable, near: s } })
          // Touching the axis, as x² does at 0, is a zero too.
          if (touching(y)) add({ kind: 'zero', x: s, y: 0, items: [item], exact: { kind: 'zero', f: expr, variable, near: s } })
        }
      }
      if (trace.a <= 0 && trace.b >= 0) add({ kind: 'intercept', x: 0, y: f(0), items: [item], exact: { kind: 'at', f: expr, variable, near: 0 } })
    } else if (trace.kind === 'line' && trace.graph?.axis === 'y') {
      const { f } = trace.graph
      const found = scan(f, trace.a, trace.b, 1000)
      for (const r of found.roots) if (onAxisX(f(r))) add({ kind: 'intercept', x: 0, y: r, items: [item] })
      for (const s of found.maxima) add({ kind: 'max', x: f(s), y: s, items: [item] })
      for (const s of found.minima) add({ kind: 'min', x: f(s), y: s, items: [item] })
      if (trace.a <= 0 && trace.b >= 0) add({ kind: 'intercept', x: f(0), y: 0, items: [item] })
    } else if (trace.kind === 'line') {
      const x = (s: number): number => trace.at(s)[0]
      const y = (s: number): number => trace.at(s)[1]
      const byX = scan(x, trace.a, trace.b, 1500)
      for (const r of byX.roots) if (onAxisX(x(r))) add({ kind: 'intercept', x: 0, y: y(r), items: [item] })
      const byY = scan(y, trace.a, trace.b, 1500)
      for (const r of byY.roots) if (onAxisY(y(r))) add({ kind: 'intercept', x: x(r), y: 0, items: [item] })
      // The highest and lowest points, as of a thrown ball's path.
      for (const s of byY.maxima) add({ kind: 'max', x: x(s), y: y(s), items: [item] })
      for (const s of byY.minima) add({ kind: 'min', x: x(s), y: y(s), items: [item] })
    } else if (trace.kind === 'level') {
      const { F } = trace
      const close = (x: number, y: number): boolean => levelDistance(F, x, y, sx, sy) < 0.5 && (!trace.where || trace.where(x, y))
      for (const r of scan((x) => F(x, 0), xs[0], xs[1], 800).roots) if (close(r, 0)) add({ kind: 'intercept', x: r, y: 0, items: [item] })
      for (const r of scan((y) => F(0, y), ys[0], ys[1], 800).roots) if (close(0, r)) add({ kind: 'intercept', x: 0, y: r, items: [item] })
    }
  }

  // Where two lines meet.
  const levels = new Map<Trace, [number, number][][]>()
  const segmentsOf = (trace: Extract<Trace, { kind: 'level' }>): [number, number][][] => {
    let found = levels.get(trace)
    if (!found) {
      const columns = 160
      const rows = Math.max(20, Math.round((columns * (view.y1 - view.y0) * sy) / ((view.x1 - view.x0) * sx)))
      levels.set(trace, (found = levelSegments(trace.F, view, columns, rows)))
    }
    return found
  }
  const lines = traces.filter((trace) => trace.kind !== 'dot').slice(0, 16)
  for (let i = 0; i < lines.length; i++) {
    for (let j = i + 1; j < lines.length; j++) {
      for (const [x, y, exact] of meet(lines[i], lines[j], view, sx, sy, segmentsOf)) {
        if ([lines[i], lines[j]].some((trace) => trace.kind === 'level' && trace.where && !trace.where(x, y))) continue
        add({ kind: 'intersection', x, y, items: [lines[i].item, lines[j].item], exact })
      }
    }
  }

  // Only what is in sight, and one mark for each place.
  const inside = out.filter((mark) => mark.x >= view.x0 && mark.x <= view.x1 && mark.y >= view.y0 && mark.y <= view.y1)
  inside.sort((a, b) => PRIORITY[a.kind] - PRIORITY[b.kind])
  const kept: Mark[] = []
  for (const mark of inside) {
    const same = kept.find((other) => Math.abs(other.x - mark.x) * sx < 3 && Math.abs(other.y - mark.y) * sy < 3)
    if (same) {
      // The same point of more lines, as a zero that is a meeting too; a point only close by gives way.
      const size = Math.max(1, Math.abs(mark.x), Math.abs(mark.y))
      if (Math.abs(same.x - mark.x) <= 1e-9 * size && Math.abs(same.y - mark.y) <= 1e-9 * size) {
        for (const item of mark.items) if (!same.items.includes(item)) same.items.push(item)
      }
      continue
    }
    kept.push({ ...mark, items: [...mark.items] })
  }
  return kept
}

/** Where two lines meet: points, and for two graphs y = f(x), what SymPy can be asked. */
function meet(
  one: Trace,
  other: Trace,
  view: PlotView,
  sx: number,
  sy: number,
  segmentsOf: (trace: Extract<Trace, { kind: 'level' }>) => [number, number][][]
): [number, number, ExactQuery?][] {
  if (one.kind === 'dot' || other.kind === 'dot') return []
  const out: [number, number, ExactQuery?][] = []
  // Two graphs of x: where their difference is 0.
  if (one.kind === 'line' && other.kind === 'line' && one.graph?.axis === 'x' && other.graph?.axis === 'x') {
    const [f, g] = [one.graph.f, other.graph.f]
    const a = Math.max(one.a, other.a)
    const b = Math.min(one.b, other.b)
    if (a === b && finite(f(a)) && f(a) === g(a)) out.push([a, f(a)])
    if (!(b > a)) return out
    const h = (s: number): number => f(s) - g(s)
    const found = scan(h, a, b, 1000)
    const query = (s: number): ExactQuery | undefined =>
      one.graph!.variable === other.graph!.variable ? { kind: 'intersection', f: one.graph!.expr, g: other.graph!.expr, variable: one.graph!.variable, near: s } : undefined
    for (const r of found.roots) if (Math.abs(h(r)) * sy < 0.5) out.push([r, f(r), query(r)])
    // Touching, as y = x² and y = 0 do.
    for (const s of [...found.maxima, ...found.minima]) {
      if (Math.abs(h(s)) <= 1e-9 * Math.max(1, Math.abs(f(s)), Math.abs(g(s)))) out.push([s, f(s), query(s)])
    }
    return out
  }
  // A line and an equation: where F is 0 along the line.
  if (one.kind === 'level' || other.kind === 'level') {
    const level = (one.kind === 'level' ? one : other) as Extract<Trace, { kind: 'level' }>
    const rest = one.kind === 'level' ? other : one
    if (rest.kind === 'line') {
      const h = (s: number): number => {
        const [x, y] = rest.at(s)
        return level.F(x, y)
      }
      const found = scan(h, rest.a, rest.b, 1500)
      for (const r of found.roots) {
        const [x, y] = rest.at(r)
        if (levelDistance(level.F, x, y, sx, sy) < 0.5) out.push([x, y])
      }
      // Touching, as y = 2 does the circle x² + y² = 4: where F is 0 by the numbers at its least along the line.
      for (const m of touchingPoints(h, found, rest.a, rest.b)) out.push(rest.at(m))
      return out
    }
    if (rest.kind === 'level') {
      // Two equations: where their lines cross, then by Newton's method on both.
      const first = segmentsOf(level)
      const second = segmentsOf(rest)
      for (const [i, , u] of crossings(first, second, view, sx, sy)) {
        const [[ax, ay], [bx, by]] = first[i]
        const [x0, y0] = [ax + (bx - ax) * u, ay + (by - ay) * u]
        const p = newton2((x, y) => [level.F(x, y), rest.F(x, y)], x0, y0, sx, sy)
        // On both lines by the numbers, where Newton's method settled, not only within a pixel of them.
        if (p && levelDistance(level.F, p[0], p[1], sx, sy) < 1e-6 && levelDistance(rest.F, p[0], p[1], sx, sy) < 1e-6) out.push(p)
      }
      return out
    }
    return out
  }
  if (one.kind !== 'line' || other.kind !== 'line') return out
  // A graph and a curve: along the curve, where it is on the graph.
  const graphed = [one, other].find((trace) => trace.graph)
  const curve = graphed === one ? other : one
  if (graphed?.graph) {
    const { f, axis } = graphed.graph
    const h = (s: number): number => {
      const [x, y] = curve.at(s)
      const along = axis === 'x' ? x : y
      if (along < graphed.a || along > graphed.b) return NaN
      return axis === 'x' ? y - f(x) : x - f(y)
    }
    const found = scan(h, curve.a, curve.b, 1500)
    for (const r of found.roots) {
      const [x, y] = curve.at(r)
      if (Math.abs(h(r)) * (axis === 'x' ? sy : sx) < 0.5) out.push([x, y])
    }
    // Where the curve only touches the graph, as a parabola its tangent.
    for (const m of touchingPoints(h, found, curve.a, curve.b)) out.push(curve.at(m))
    return out
  }
  // Two curves: where their pieces cross, then by Newton's method on both parameters.
  const pieces = (trace: Extract<Trace, { kind: 'line' }>): { segments: [number, number][][]; s: number[] } => {
    const count = 800
    const segments: [number, number][][] = []
    const s: number[] = []
    let last: [number, number] | null = null
    for (let i = 0; i <= count; i++) {
      const at = trace.a + ((trace.b - trace.a) * i) / count
      const p = trace.at(at)
      if (last && finite(p[0]) && finite(p[1]) && finite(last[0]) && finite(last[1])) {
        segments.push([last, p])
        s.push(at - (trace.b - trace.a) / count)
      }
      last = p
    }
    return { segments, s }
  }
  const [p, q] = [pieces(one), pieces(other)]
  const stepP = (one.b - one.a) / 800
  const stepQ = (other.b - other.a) / 800
  for (const [i, j, u, v] of crossings(p.segments, q.segments, view, sx, sy)) {
    let t = p.s[i] + u * stepP
    let s = q.s[j] + v * stepQ
    // Newton on c₁(t) − c₂(s) = 0.
    let settled = true
    for (let k = 0; k < 12; k++) {
      const [x1, y1] = one.at(t)
      const [x2, y2] = other.at(s)
      const ht = stepP * 1e-3
      const hs = stepQ * 1e-3
      const [x1t, y1t] = one.at(t + ht)
      const [x2s, y2s] = other.at(s + hs)
      const [a, b, c, d] = [(x1t - x1) / ht, -(x2s - x2) / hs, (y1t - y1) / ht, -(y2s - y2) / hs]
      const det = a * d - b * c
      if (!finite(det) || det === 0) {
        settled = false
        break
      }
      const [ex, ey] = [x1 - x2, y1 - y2]
      t -= (d * ex - b * ey) / det
      s -= (-c * ex + a * ey) / det
    }
    const [x1, y1] = one.at(t)
    const [x2, y2] = other.at(s)
    // The same point by the numbers, not only on the screen.
    const size = Math.max(1, Math.abs(x1), Math.abs(y1))
    const close = Math.abs(x1 - x2) <= 1e-9 * size && Math.abs(y1 - y2) <= 1e-9 * size
    const nearStart = Math.abs(t - (p.s[i] + u * stepP)) < stepP * 4 && Math.abs(s - (q.s[j] + v * stepQ)) < stepQ * 4
    // On both curves as drawn: Newton's method may step past where one of them ends.
    const within = (value: number, trace: Extract<Trace, { kind: 'line' }>): boolean => {
      const slack = 1e-12 * Math.max(1, Math.abs(trace.a), Math.abs(trace.b))
      return value >= trace.a - slack && value <= trace.b + slack
    }
    // Where Newton's method does not settle, as where curves only touch, no mark rather than a wrong one.
    if (settled && close && nearStart && within(t, one) && within(s, other)) out.push([x1, y1])
  }
  return out
}

// ------------------------------------------------------------ One variable

/** Zeros (by sign changes) and the highest and lowest points of f over [a, b], refined. */
export function scan(f: (s: number) => number, a: number, b: number, count: number): { roots: number[]; maxima: number[]; minima: number[] } {
  const s: number[] = []
  const v: number[] = []
  for (let i = 0; i <= count; i++) {
    const at = i === count ? b : a + ((b - a) * i) / count
    s.push(at)
    v.push(f(at))
  }
  const roots: number[] = []
  const maxima: number[] = []
  const minima: number[] = []
  // Not along a stretch that is 0 throughout, as y = 0 is.
  const flat = (i: number): boolean => (i > 0 && v[i - 1] === 0) || (i < count && v[i + 1] === 0)
  for (let i = 0; i < count; i++) {
    if (v[i] === 0) {
      if (!flat(i)) roots.push(s[i])
    }
    else if (finite(v[i]) && finite(v[i + 1]) && v[i] * v[i + 1] < 0) {
      const r = bisect(f, s[i], s[i + 1], v[i])
      // Where f jumps across 0, as a step does, it changes sign without being 0.
      if (goesThroughZero(f, r, s[i + 1] - s[i], Math.max(Math.abs(v[i]), Math.abs(v[i + 1])))) roots.push(r)
    }
  }
  if (v[count] === 0 && !flat(count)) roots.push(s[count])
  for (let i = 1; i < count; i++) {
    if (!finite(v[i - 1]) || !finite(v[i]) || !finite(v[i + 1])) continue
    // A flat stretch counts once, at its far end, where the change of direction shows.
    let k = i + 1
    while (k < count && v[k] === v[i] && finite(v[k + 1])) k++
    const before = v[i] - v[i - 1]
    const after = v[k] - v[i]
    if (before > 0 && after < 0) maxima.push(golden(f, s[i - 1], s[Math.min(count, i + 1)], true))
    else if (before < 0 && after > 0) minima.push(golden(f, s[i - 1], s[Math.min(count, i + 1)], false))
  }
  return { roots, maxima, minima }
}

/** Whether f is 0 at r, where it changes sign: it nears 0 as it nears r, which a jump does not. */
function goesThroughZero(f: (s: number) => number, r: number, width: number, size: number): boolean {
  const at = f(r)
  if (at === 0) return true
  const within = (delta: number): number => Math.max(Math.abs(f(r - delta)), Math.abs(f(r + delta)), Math.abs(at))
  const wide = within(1e-6 * width)
  const narrow = within(1e-9 * width)
  if (!finite(wide) || !finite(narrow)) return false
  // Down to rounding, or closer to 0 the closer to r.
  return wide <= 1e-12 * size || narrow <= 0.5 * wide
}

/**
 * The highest and lowest points of h that are on 0, by the numbers: where it touches 0 without crossing.
 * h at the point must be nothing beside how much it changes a step away, so a low point just above 0 is not taken.
 */
function touchingPoints(h: (s: number) => number, found: { maxima: number[]; minima: number[] }, a: number, b: number): number[] {
  const step = (b - a) / 1500
  return [...found.minima, ...found.maxima].filter((m) => {
    const at = Math.abs(h(m))
    if (at === 0) return true
    const around = Math.max(Math.abs(h(m - step)), Math.abs(h(m + step)))
    return finite(around) && at <= 1e-6 * around
  })
}

/** How far a point is from the piece between two points, in pixels. */
function pieceDistance(a: [number, number], b: [number, number], qx: number, qy: number): number {
  if (!finite(a[0]) || !finite(a[1]) || !finite(b[0]) || !finite(b[1])) return Infinity
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const length = dx * dx + dy * dy
  const u = length === 0 ? 0 : Math.max(0, Math.min(1, ((qx - a[0]) * dx + (qy - a[1]) * dy) / length))
  return Math.hypot(a[0] + dx * u - qx, a[1] + dy * u - qy)
}

function bisect(f: (s: number) => number, a: number, b: number, fa: number): number {
  for (let k = 0; k < 80; k++) {
    const m = (a + b) / 2
    if (m === a || m === b) break
    const fm = f(m)
    if (fm === 0) return m
    if (!finite(fm)) break
    if (fm > 0 === fa > 0) [a, fa] = [m, fm]
    else b = m
  }
  return (a + b) / 2
}

/** The highest (or lowest) point of f in [a, b], by golden section. */
function golden(f: (s: number) => number, a: number, b: number, highest: boolean): number {
  const g = (s: number): number => {
    const value = f(s)
    return finite(value) ? (highest ? -value : value) : Infinity
  }
  const r = (Math.sqrt(5) - 1) / 2
  let c = b - r * (b - a)
  let d = a + r * (b - a)
  let gc = g(c)
  let gd = g(d)
  for (let k = 0; k < 80 && Math.abs(b - a) > 1e-14 * Math.max(1, Math.abs(a)); k++) {
    if (gc < gd) {
      b = d
      d = c
      gd = gc
      c = b - r * (b - a)
      gc = g(c)
    } else {
      a = c
      c = d
      gc = gd
      d = a + r * (b - a)
      gd = g(d)
    }
  }
  return (a + b) / 2
}

// ------------------------------------------------------------ Equations

/** How far (x, y) is from the line F = 0, in pixels, by the slope of F there. */
function levelDistance(F: (x: number, y: number) => number, x: number, y: number, sx: number, sy: number): number {
  const value = F(x, y)
  if (!finite(value)) return Infinity
  if (value === 0) return 0
  const [gx, gy] = gradient(F, x, y, sx, sy)
  const slope = Math.hypot(gx / sx, gy / sy)
  return slope > 0 ? Math.abs(value) / slope : Infinity
}

function gradient(F: (x: number, y: number) => number, x: number, y: number, sx: number, sy: number): [number, number] {
  const hx = 1e-3 / sx
  const hy = 1e-3 / sy
  return [(F(x + hx, y) - F(x - hx, y)) / (2 * hx), (F(x, y + hy) - F(x, y - hy)) / (2 * hy)]
}

/** (x, y) moved onto the line F = 0, along the slope of F; null if it does not get there. */
function project(F: (x: number, y: number) => number, x: number, y: number, sx: number, sy: number): [number, number] | null {
  for (let k = 0; k < 6; k++) {
    const value = F(x, y)
    const [gx, gy] = gradient(F, x, y, sx, sy)
    const size = gx * gx + gy * gy
    if (!finite(value) || !finite(size) || size === 0) break
    const [nx, ny] = [x - (value * gx) / size, y - (value * gy) / size]
    // Not more than a few pixels: far off is another part of the line.
    if (Math.hypot((nx - x) * sx, (ny - y) * sy) > 6) break
    ;[x, y] = [nx, ny]
  }
  return levelDistance(F, x, y, sx, sy) < 0.5 ? [x, y] : null
}

/** Newton's method for two equations in x and y, from (x, y); null if it wanders off. */
function newton2(F: (x: number, y: number) => [number, number], x: number, y: number, sx: number, sy: number): [number, number] | null {
  const [x0, y0] = [x, y]
  for (let k = 0; k < 12; k++) {
    const [f, g] = F(x, y)
    const hx = 1e-3 / sx
    const hy = 1e-3 / sy
    const [fx, gx] = F(x + hx, y).map((value, i) => (value - [f, g][i]) / hx)
    const [fy, gy] = F(x, y + hy).map((value, i) => (value - [f, g][i]) / hy)
    const det = fx * gy - fy * gx
    if (!finite(det) || det === 0) return null
    x -= (gy * f - fy * g) / det
    y -= (-gx * f + fx * g) / det
  }
  return Math.hypot((x - x0) * sx, (y - y0) * sy) < 8 ? [x, y] : null
}

/** The line F = 0 in [view], as segments, by marching squares. */
export function levelSegments(F: (x: number, y: number) => number, view: PlotView, columns: number, rows: number): [number, number][][] {
  const xAt = (i: number): number => view.x0 + ((view.x1 - view.x0) * i) / columns
  const yAt = (j: number): number => view.y0 + ((view.y1 - view.y0) * j) / rows
  const values = new Float64Array((columns + 1) * (rows + 1))
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= columns; i++) values[j * (columns + 1) + i] = F(xAt(i), yAt(j))
  const out: [number, number][][] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const v = [values[j * (columns + 1) + i], values[j * (columns + 1) + i + 1], values[(j + 1) * (columns + 1) + i + 1], values[(j + 1) * (columns + 1) + i]]
      if (!v.every(finite)) continue
      const corner = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1]
      ]
      const crossed: [number, number][] = []
      for (let edge = 0; edge < 4; edge++) {
        const a = v[edge]
        const b = v[(edge + 1) % 4]
        if (a > 0 === b > 0) continue
        const [ci, cj] = corner[edge]
        const [di, dj] = corner[(edge + 1) % 4]
        // Where along the side the sign changes, found exactly: a jump, as of a function by cases, is no straight line.
        const at = (t: number): [number, number] => [xAt(ci + (di - ci) * t), yAt(cj + (dj - cj) * t)]
        const t = crossingAt((t) => F(...at(t)), a, b)
        crossed.push(at(t))
      }
      const pairs: [number, number][][] = crossed.length === 2 ? [[crossed[0], crossed[1]]] : crossed.length === 4 ? [[crossed[0], crossed[1]], [crossed[2], crossed[3]]] : []
      // Not where the sign jumps through infinity, as across the pole of 1/x: there the middle is far from 0.
      const largest = Math.max(...v.map(Math.abs))
      for (const [p, q] of pairs) {
        const middle = F((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)
        if (finite(middle) && Math.abs(middle) <= largest) out.push([p, q])
      }
    }
  }
  return out
}

/**
 * Where segments of one set cross those of another: the index of each and
 * the share of the way along each. Each segment is filed under the cells of
 * a grid its box covers, so that only those near each other are compared.
 */
function crossings(one: [number, number][][], other: [number, number][][], view: PlotView, sx: number, sy: number): [number, number, number, number][] {
  const cell = 12
  const columns = Math.ceil(((view.x1 - view.x0) * sx) / cell) + 1
  const rows = Math.ceil(((view.y1 - view.y0) * sy) / cell) + 1
  /** The cells a segment's box covers, or none for one off the picture or across much of it, as a jump at an asymptote. */
  const cells = ([[ax, ay], [bx, by]]: [number, number][]): number[] => {
    const i0 = Math.max(0, Math.floor(((Math.min(ax, bx) - view.x0) * sx) / cell))
    const i1 = Math.min(columns - 1, Math.floor(((Math.max(ax, bx) - view.x0) * sx) / cell))
    const j0 = Math.max(0, Math.floor(((Math.min(ay, by) - view.y0) * sy) / cell))
    const j1 = Math.min(rows - 1, Math.floor(((Math.max(ay, by) - view.y0) * sy) / cell))
    if (!(i1 >= i0 && j1 >= j0) || (i1 - i0 + 1) * (j1 - j0 + 1) > 64) return []
    const out: number[] = []
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) out.push(j * columns + i)
    return out
  }
  const grid = new Map<number, number[]>()
  other.forEach((segment, index) => {
    for (const key of cells(segment)) {
      const list = grid.get(key)
      if (list) list.push(index)
      else grid.set(key, [index])
    }
  })
  const out: [number, number, number, number][] = []
  one.forEach((segment, index) => {
    const seen = new Set<number>()
    for (const key of cells(segment)) {
      for (const candidate of grid.get(key) ?? []) {
        if (seen.has(candidate)) continue
        seen.add(candidate)
        const cross = segmentCross(segment, other[candidate])
        if (cross) out.push([index, candidate, cross[0], cross[1]])
      }
    }
  })
  return out
}

/** Where two segments cross, as the share of the way along each; null if they do not. */
function segmentCross([[ax, ay], [bx, by]]: [number, number][], [[cx, cy], [dx, dy]]: [number, number][]): [number, number] | null {
  const rx = bx - ax
  const ry = by - ay
  const qx = dx - cx
  const qy = dy - cy
  const det = rx * qy - ry * qx
  if (det === 0) return null
  const u = ((cx - ax) * qy - (cy - ay) * qx) / det
  const v = ((cx - ax) * ry - (cy - ay) * rx) / det
  // A little past the ends, so that a crossing where pieces join is not lost; what is found twice is merged later.
  const e = 1e-9
  return u >= -e && u <= 1 + e && v >= -e && v <= 1 + e ? [u, v] : null
}

/** The point of segment [a, b] nearest (x, y), measured in pixels. */
function closestOnSegment(a: [number, number], b: [number, number], x: number, y: number, sx: number, sy: number): [number, number] {
  const [ax, ay, bx, by] = [a[0] * sx, a[1] * sy, b[0] * sx, b[1] * sy]
  const [qx, qy] = [x * sx, y * sy]
  const dx = bx - ax
  const dy = by - ay
  const length = dx * dx + dy * dy
  const t = length === 0 ? 0 : Math.max(0, Math.min(1, ((qx - ax) * dx + (qy - ay) * dy) / length))
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
}
