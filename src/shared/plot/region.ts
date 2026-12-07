import { compile, compileCondition, holds } from './compile'
import type { Compiled, Env } from './compile'
import type { Condition, PlotFunction, Relation } from './read'

/**
 * Regions of the plane, as `y > x^2` or `x^2 \le y \le 4`: the part where
 * every condition holds, shaded, and its edges, dashed where the edge is
 * not part of it (a strict `<`). The shading is made of thin rows whose
 * ends are found exactly, so that it is a plain path for SVG and TikZ.
 */

export interface PlaneView {
  x0: number
  x1: number
  y0: number
  y1: number
}

interface Frame {
  width: number
  height: number
}

/** One comparison of a chain, `a < b`, whose edge is where a − b is 0. */
export interface Edge {
  difference: Compiled
  strict: boolean
  /** Whether the other comparisons of the region hold, loosely: where this edge belongs to it. */
  others: (env: Env) => boolean
  /** Whether the edge at a point of it is not part of the region: a strict comparison's, or a jump's, as of a function by cases, where the two sides are never equal. */
  excluded: (env: Env) => boolean
}

export interface CompiledRegion {
  inside: (env: Env) => boolean
  edges: Edge[]
}

const LOOSE: Record<Relation, Relation> = { '<': '<=', '>': '>=', '<=': '<=', '>=': '>=', '=': '=', '!=': '!=' }

export function compileRegion(conditions: readonly Condition[], functions: ReadonlyMap<string, PlotFunction>): CompiledRegion {
  const tests = conditions.map((condition) => compileCondition(condition, functions))
  const pairs = conditions.flatMap((condition) =>
    condition.relations.map((relation, i) => ({
      a: compile(condition.sides[i], functions),
      b: compile(condition.sides[i + 1], functions),
      relation
    }))
  )
  // Its edge is not part of the region: `<`, `>`, and `\ne`, whose whole line is left out.
  const isStrict = (relation: Relation): boolean => relation === '<' || relation === '>' || relation === '!='
  const inside = (env: Env): boolean => tests.every((test) => test(env))
  /**
   * Whether the point is on the region's edge, by what is right beside it, in eight directions and at ever smaller steps,
   * so that a narrow region is seen too: the region must be beside it, as it is not for y > 0 with y < 0; and for an
   * edge that is part of the region, so must what is not, as it is not where (x - 1)^2 \ge 0 is 0, inside the region.
   */
  const onBoundary = (env: Env, strict: boolean): boolean => {
    const [x, y] = [env.x as number, env.y as number]
    const size = Math.max(1, Math.abs(x), Math.abs(y))
    let within = false
    let without = false
    for (const scale of [1e-6, 1e-8, 1e-10, 1e-12]) {
      for (let k = 0; k < 8; k++) {
        env.x = x + scale * size * Math.cos((k * Math.PI) / 4)
        env.y = y + scale * size * Math.sin((k * Math.PI) / 4)
        if (inside(env)) within = true
        else without = true
      }
      if (strict ? within : without) break
    }
    env.x = x
    env.y = y
    // A strict edge bounds the region if the region is beside it. An edge that is part of the region bounds it if what is
    // not the region is beside it; this keeps a region that is only a line, as y \ge 2x with y \le 2x.
    return strict ? within : without
  }
  /** Whether f takes both signs right beside the point, at ever smaller steps. */
  const crosses = (env: Env, f: (env: Env) => number): boolean => {
    const [x, y] = [env.x as number, env.y as number]
    const size = Math.max(1, Math.abs(x), Math.abs(y))
    let found = false
    for (const scale of [1e-6, 1e-8, 1e-10]) {
      let above = false
      let below = false
      for (let k = 0; k < 8; k++) {
        env.x = x + scale * size * Math.cos((k * Math.PI) / 4)
        env.y = y + scale * size * Math.sin((k * Math.PI) / 4)
        const value = f(env)
        if (value > 0) above = true
        else if (value < 0) below = true
      }
      if (above && below) {
        found = true
        break
      }
    }
    env.x = x
    env.y = y
    return found
  }
  const edges = pairs.map((pair, index): Edge => {
    const others = pairs.filter((_, other) => other !== index)
    const strict = isStrict(pair.relation)
    const difference = (env: Env): number => pair.a(env) - pair.b(env)
    const equal = (env: Env): boolean => nearZero(difference, env)
    return {
      difference,
      strict,
      excluded: (env) => {
        if (strict) return true
        const [x0, y0] = [env.x as number, env.y as number]
        const h = 1e-6 * Math.max(1, Math.abs(x0), Math.abs(y0))
        onEdge(difference, env, h, h)
        const jump = !equal(env)
        env.x = x0
        env.y = y0
        return jump
      },
      others: (env) => {
        // Asked on the edge itself, not on a chord of it or the middle of a cell, which can be off it: the drawing,
        // the pointer and the choice of view all ask here.
        const [x0, y0] = [env.x as number, env.y as number]
        const h = 1e-6 * Math.max(1, Math.abs(x0), Math.abs(y0))
        onEdge(difference, env, h, h)
        // Only where the projection reached the edge, by the numbers, or where the two sides cross right there,
        // as at the jump of a function by cases, where they are never equal.
        const reached = equal(env) || crosses(env, difference)
        const holdsHere =
          reached &&
          others.every((other) => {
            const [a, b] = [other.a(env), other.b(env)]
            // A little room, so that an edge reaching another one is drawn to it.
            const on = nearZero((at) => other.a(at) - other.b(at), env)
            // Where a strict comparison has its edge too, as y < 0 with y \le 0, the edge is left out: it is dashed, not solid.
            if (!strict && on && isStrict(other.relation)) return false
            return holds(a, LOOSE[other.relation], b) || on
          }) && onBoundary(env, strict)
        env.x = x0
        env.y = y0
        return holdsHere
      }
    }
  })
  return { inside, edges }
}

/** The shading, as rows two units high, each from where the region starts to where it ends, found by bisection. */
export function regionFill(inside: (env: Env) => boolean, env: Env, view: PlaneView, frame: Frame): string {
  const row = 2
  const step = 2
  const at = (px: number, py: number): boolean => {
    env.x = view.x0 + (px / frame.width) * (view.x1 - view.x0)
    env.y = view.y1 - (py / frame.height) * (view.y1 - view.y0)
    return inside(env)
  }
  const edge = (from: number, to: number, py: number, fromInside: boolean): number => {
    for (let k = 0; k < 14; k++) {
      const middle = (from + to) / 2
      if (at(middle, py) === fromInside) from = middle
      else to = middle
    }
    return (from + to) / 2
  }
  const parts: string[] = []
  const r = (value: number): number => Math.round(value * 100) / 100
  for (let top = 0; top < frame.height; top += row) {
    const bottom = Math.min(frame.height, top + row)
    const py = (top + bottom) / 2
    let start: number | null = at(0, py) ? 0 : null
    let last = 0
    let lastInside = start !== null
    for (let px = step; px <= frame.width + step; px += step) {
      const x = Math.min(px, frame.width)
      const now = at(x, py)
      if (now !== lastInside) {
        const cross = edge(last, x, py, lastInside)
        if (now) start = cross
        else if (start !== null) {
          parts.push(`M${r(start)} ${top}L${r(cross)} ${top}L${r(cross)} ${bottom}L${r(start)} ${bottom}Z`)
          start = null
        }
      }
      last = x
      lastInside = now
      if (x >= frame.width) break
    }
    if (start !== null) parts.push(`M${r(start)} ${top}L${frame.width} ${top}L${frame.width} ${bottom}L${r(start)} ${bottom}Z`)
  }
  return parts.join('')
}

/**
 * Whether env.x, env.y is on where f is 0, to 1e-9 of the size of the plane: measured as |f| over its slope, so that
 * scaling a comparison, as 10^{-12} y < 10^{-12} for y < 1, changes nothing. Across a jump the slope is the jump over
 * the step, so a jump is never on it.
 */
function nearZero(f: (env: Env) => number, env: Env): boolean {
  const value = f(env)
  if (value === 0) return true
  if (!Number.isFinite(value)) return false
  const [x, y] = [env.x as number, env.y as number]
  const h = 1e-6 * Math.max(1, Math.abs(x), Math.abs(y))
  const at = (dx: number, dy: number): number => {
    env.x = x + dx
    env.y = y + dy
    return f(env)
  }
  const slope = Math.hypot((at(h, 0) - at(-h, 0)) / (2 * h), (at(0, h) - at(0, -h)) / (2 * h))
  env.x = x
  env.y = y
  if (!Number.isFinite(slope)) return false
  return Math.abs(value) <= 1e-3 * h * slope
}

/** Moves env.x, env.y onto where f is 0, by a few steps of Newton's method along its slope; it stays put where that fails. */
function onEdge(f: (env: Env) => number, env: Env, hx: number, hy: number): void {
  const [x0, y0] = [env.x as number, env.y as number]
  for (let k = 0; k < 4; k++) {
    const [x, y] = [env.x as number, env.y as number]
    const value = f(env)
    if (value === 0) return
    env.x = x + hx
    const fx = (f(env) - value) / hx
    env.x = x
    env.y = y + hy
    const fy = (f(env) - value) / hy
    env.y = y
    const slope = fx * fx + fy * fy
    if (!Number.isFinite(slope) || slope === 0 || !Number.isFinite(value)) break
    env.x = x - (value * fx) / slope
    env.y = y - (value * fy) / slope
  }
  // Not far from the chord: a step that runs away is no projection.
  if (!Number.isFinite(env.x as number) || !Number.isFinite(env.y as number) || Math.abs((env.x as number) - x0) > hx * 1e4 || Math.abs((env.y as number) - y0) > hy * 1e4) {
    env.x = x0
    env.y = y0
  }
}

/**
 * The edge where `difference` is 0 and the rest of the region holds, by
 * marching squares, with its pieces joined into lines so that a dashed
 * edge is dashed evenly.
 */
export function regionEdge(edge: Edge, env: Env, view: PlaneView, frame: Frame): { solid: string; dashed: string } {
  const columns = 220
  const rows = Math.max(20, Math.round((columns * frame.height) / frame.width))
  const xAt = (i: number): number => view.x0 + ((view.x1 - view.x0) * i) / columns
  const yAt = (j: number): number => view.y0 + ((view.y1 - view.y0) * j) / rows
  const values = new Float64Array((columns + 1) * (rows + 1))
  for (let j = 0; j <= rows; j++) {
    env.y = yAt(j)
    for (let i = 0; i <= columns; i++) {
      env.x = xAt(i)
      values[j * (columns + 1) + i] = edge.difference(env)
    }
  }
  const value = (i: number, j: number): number => values[j * (columns + 1) + i]
  /** Each crossing by its grid edge, so that the two squares beside it name it alike. */
  const points = new Map<string, [number, number]>()
  const crossing = (i: number, j: number, horizontal: boolean): string => {
    const key = `${i},${j},${horizontal ? 'h' : 'v'}`
    if (!points.has(key)) {
      const a = value(i, j)
      const b = horizontal ? value(i + 1, j) : value(i, j + 1)
      // Found exactly along the side, so that a jump, as of a function by cases, is drawn where it is.
      const t = crossingAt((t) => {
        env.x = xAt(horizontal ? i + t : i)
        env.y = yAt(horizontal ? j : j + t)
        return edge.difference(env)
      }, a, b)
      points.set(key, horizontal ? [i + t, j] : [i, j + t])
    }
    return key
  }
  const segments: [string, string][] = []
  const dashedSegments: [string, string][] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const v = [value(i, j), value(i + 1, j), value(i + 1, j + 1), value(i, j + 1)]
      if (!v.every(Number.isFinite)) continue
      // Sides counterclockwise from the bottom: as grid edges.
      const sides: [number, number, boolean][] = [
        [i, j, true],
        [i + 1, j, false],
        [i, j + 1, true],
        [i, j, false]
      ]
      const crossed: string[] = []
      for (let side = 0; side < 4; side++) {
        const a = v[side]
        const b = v[(side + 1) % 4]
        if (a > 0 === b > 0) continue
        crossed.push(crossing(...sides[side]))
      }
      const pairs: [string, string][] =
        crossed.length === 2
          ? [[crossed[0], crossed[1]]]
          : crossed.length === 4
            ? [
                [crossed[0], crossed[1]],
                [crossed[2], crossed[3]]
              ]
            : []
      const largest = Math.max(...v.map(Math.abs))
      for (const [p, q] of pairs) {
        const [a, b] = [points.get(p)!, points.get(q)!]
        env.x = xAt((a[0] + b[0]) / 2)
        env.y = yAt((a[1] + b[1]) / 2)
        // Not where the sign jumps through infinity, as 1/x does; only where the rest of the region holds.
        const middle = edge.difference(env)
        if (!Number.isFinite(middle) || Math.abs(middle) > largest) continue
        // The rest of the region is asked on the edge itself, not on the chord across the cell, which misses a curved edge.
        onEdge(edge.difference, env, (xAt(1) - xAt(0)) * 1e-4, (yAt(1) - yAt(0)) * 1e-4)
        if (!edge.others(env)) continue
        if (edge.excluded(env)) dashedSegments.push([p, q])
        else segments.push([p, q])
      }
    }
  }
  const sx = frame.width / columns
  const sy = frame.height / rows
  const r = (value: number): number => Math.round(value * 10) / 10
  const pixel = (key: string): string => {
    const [i, j] = points.get(key)!
    return `${r(i * sx)} ${r(frame.height - j * sy)}`
  }
  // The parts of the edge in the region, solid, and those not, dashed: each joined into lines of its own.
  return { solid: joined(segments, pixel), dashed: joined(dashedSegments, pixel) }
}

/** Pieces joined end to end into lines, so that a dashed line is dashed evenly. */
function joined(segments: [string, string][], pixel: (key: string) => string): string {
  const ends = new Map<string, number[]>()
  segments.forEach(([p, q], index) => {
    for (const key of [p, q]) {
      const list = ends.get(key)
      if (list) list.push(index)
      else ends.set(key, [index])
    }
  })
  const used = new Uint8Array(segments.length)
  const walk = (from: string, index: number): string[] => {
    const keys: string[] = []
    let key = from
    let at = index
    for (;;) {
      used[at] = 1
      const [p, q] = segments[at]
      key = p === key ? q : p
      keys.push(key)
      const next = (ends.get(key) ?? []).find((other) => !used[other])
      if (next === undefined) return keys
      at = next
    }
  }
  const parts: string[] = []
  segments.forEach(([p], index) => {
    if (used[index]) return
    // Out both ways from this piece.
    const forward = walk(p, index)
    const back = (ends.get(p) ?? []).find((other) => !used[other])
    const before = back === undefined ? [] : walk(p, back).reverse()
    const line = [...before, p, ...forward]
    parts.push('M' + line.map(pixel).join('L'))
  })
  return parts.join('')
}

/**
 * Where g changes sign in [0, 1], given g(0) = a and g(1) = b of opposite signs: by bisection from where a straight
 * line between them would cross, so that a jump is found where it is and a smooth line where it is.
 */
export function crossingAt(g: (t: number) => number, a: number, b: number): number {
  let [lo, hi] = [0, 1]
  let [ga, gb] = [a, b]
  for (let k = 0; k < 40 && hi - lo > 1e-12; k++) {
    // Mostly where the straight line between the ends crosses, but halving when that does not close in.
    const guess = k % 3 === 2 ? (lo + hi) / 2 : lo + (hi - lo) * (ga / (ga - gb))
    const t = Math.min(hi - (hi - lo) * 1e-3, Math.max(lo + (hi - lo) * 1e-3, guess))
    const value = g(t)
    if (value === 0) return t
    if (!Number.isFinite(value)) return (lo + hi) / 2
    if (value > 0 === ga > 0) [lo, ga] = [t, value]
    else [hi, gb] = [t, value]
  }
  return (lo + hi) / 2
}
