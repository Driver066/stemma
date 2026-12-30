import { complex } from '../check/complex'
import { compile, compileCondition, PlotError } from './compile'
import type { Compiled, Env } from './compile'
import { complexFunction, domainColoring, gridValues } from './domain'
import type { ComplexFunction } from './domain'
import { isStatItem, symbolsWith } from './read'
import type { Item, LineProblem, PlotFunction, PlotSpec } from './read'
import { compileRegion, regionEdge, regionFill } from './region'
import { prepareStats } from './stats'
import type { StatEntry } from './stats'
import { valueTex } from './svg'
import type { CompiledRegion } from './region'

/**
 * What a plot shows, worked out in the picture's own units: the curves as
 * SVG paths, the points and arrows, the part of the plane shown and the
 * size of the picture. svg.ts draws it.
 */

export interface PlotView {
  x0: number
  x1: number
  y0: number
  y1: number
}

export type Shape =
  /**
   * `thin` for the many lines of a grid; `dash` as the line's options say, or for the edge of a region
   * that is not part of it; `width` for a thick or thin line.
   */
  | { kind: 'path'; d: string; color: string; item: number; thin?: boolean; dash?: 'dashed' | 'dotted'; width?: 'thick' | 'thin' }
  /** The shading of a region, under the lines: `rows` when it is made of rows that meet edge to edge. */
  | { kind: 'fill'; d: string; color: string; item: number; rows?: boolean }
  /** A picture over the whole plot, as domain coloring is. */
  | { kind: 'image'; href: string; item: number }
  | { kind: 'arrows'; d: string; color: string; item: number; faint?: boolean }
  /** Open endpoints use a hollow marker and cannot be selected. */
  | { kind: 'point'; x: number; y: number; color: string; label: string | null; item: number; note?: string; open?: boolean }

export interface Scene {
  width: number
  height: number
  view: PlotView
  /** The names on the axes. */
  horizontal: string
  vertical: string
  /** Ticks in multiples of π. */
  piX: boolean
  piY: boolean
  shapes: Shape[]
  /** The lines drawn, in their colors, for a legend. */
  legend: { latex: string; color: string; line: number; dash?: 'dashed' | 'dotted' }[]
  problems: LineProblem[]
}

export interface SceneOptions {
  /** Values of the parameters, in place of those written. */
  values?: Readonly<Record<string, number>>
  /** The part of the plane to show, in place of the one worked out; with `height`. */
  view?: PlotView
  height?: number
  width?: number
  /** Significant figures for coordinates and computed values. */
  digits?: number
  /** A quick raster for editing. The renderer refines it off the UI thread. */
  domainPreview?: boolean
}

/** Colors that read on a light and a dark page alike. */
export const PLOT_COLORS = ['#2f7fe0', '#e5484d', '#2f9e5b', '#e8930c', '#8e4ec6', '#0fa3b1']

/**
 * A color of the plot palette as CSS that the color theme can change
 * (`--plot-1` … `--plot-6`), with the color itself where no theme does, as
 * in a picture on its own or a page printed. Other colors stay as they are,
 * and so does a hex color written in the note, which the reader keeps in
 * capitals: only the palette and the color names, in lowercase, follow the theme.
 */
export function themedPlotColor(color: string): string {
  const index = PLOT_COLORS.indexOf(color)
  return index < 0 ? color : `var(--plot-${index + 1}, ${color})`
}

/** The color of each item: as its line says, or the next of the palette for each line, so that a family shares one. */
export function itemColors(items: readonly Item[]): string[] {
  const lines: number[] = []
  return items.map((item) => {
    if (!lines.includes(item.line)) lines.push(item.line)
    return item.look?.color ?? PLOT_COLORS[lines.indexOf(item.line) % PLOT_COLORS.length]
  })
}

/** A coordinate as a label shows it. */
function coordinate(value: number, digits = 4): string {
  return Number(value.toPrecision(digits)).toString().replace('-', '−')
}

export const DEFAULT_WIDTH = 640
const GOLDEN = 0.618
const DEFAULT_SPAN: [number, number] = [-10, 10]
const MARGIN = 4

const finite = Number.isFinite

/** Values of the parameters and of what is worked out from them. */
export function environment(spec: PlotSpec, values: Readonly<Record<string, number>> = {}): Env {
  const env: Env = {}
  for (const param of spec.params) env[param.name] = values[param.name] ?? param.value
  const constants = [...spec.constants].map(([name, expr]) => {
    try {
      return [name, compile(expr, spec.functions)] as const
    } catch {
      return [name, () => NaN] as const
    }
  })
  // Each may use the others: as many rounds as there are of them settles it.
  for (let round = 0; round <= constants.length; round++) for (const [name, fn] of constants) env[name] = fn(env)
  return env
}

interface Compiled2 {
  item: Item
  index: number
  color: string
  fx: Compiled
  fy?: Compiled
  bounds?: [number, number]
}

/** A bounding box in the plane, grown point by point. */
class Box {
  x0 = Infinity
  x1 = -Infinity
  y0 = Infinity
  y1 = -Infinity
  add(x: number, y: number): void {
    if (!finite(x) || !finite(y)) return
    this.x0 = Math.min(this.x0, x)
    this.x1 = Math.max(this.x1, x)
    this.y0 = Math.min(this.y0, y)
    this.y1 = Math.max(this.y1, y)
  }
  get empty(): boolean {
    return this.x0 > this.x1
  }
}

export function rangeOf(spec: PlotSpec, name: string, env: Env): [number, number] | null {
  const range = spec.ranges.get(name)
  if (!range) return null
  try {
    const from = compile(range.from, spec.functions)(env)
    const to = compile(range.to, spec.functions)(env)
    return finite(from) && finite(to) && to > from ? [from, to] : null
  } catch {
    return null
  }
}

/** The values of a graph over [a, b], evenly: for the range of y to show. */
function samples(fn: Compiled, variable: string, env: Env, a: number, b: number, count: number): number[] {
  const out: number[] = []
  for (let i = 0; i <= count; i++) {
    env[variable] = a + ((b - a) * i) / count
    out.push(fn(env))
  }
  return out
}

/**
 * The range of values to show for graphs: all of them, unless a graph
 * shoots off to infinity, as 1/x or tan x do; the values near where it does
 * are then left out, as most of the rest.
 */
function valueRange(series: number[][]): [number, number] | null {
  const kept: number[] = []
  let spikes = false
  for (const values of series) {
    const magnitudes = values.filter(finite).map(Math.abs).sort((a, b) => a - b)
    const typical = magnitudes.length > 0 ? magnitudes[Math.floor(magnitudes.length / 2)] : 0
    for (let i = 0; i < values.length; i++) {
      const value = values[i]
      if (!finite(value)) continue
      const size = Math.abs(value)
      const near = [values[i - 1], values[i + 1]].filter((other) => other !== undefined)
      // A value that more than doubles from the one beside it, and is far from the usual size.
      const spike = size > 4 * typical + 1e-9 && near.some((other) => !finite(other) || size > 2 * Math.abs(other) + 1e-12)
      if (spike) {
        spikes = true
        continue
      }
      kept.push(value)
    }
  }
  if (kept.length === 0) return null
  kept.sort((a, b) => a - b)
  if (!spikes) return [kept[0], kept[kept.length - 1]]
  const at = (q: number): number => kept[Math.min(kept.length - 1, Math.max(0, Math.round(q * (kept.length - 1))))]
  return [at(0.02), at(0.98)]
}

function padded([a, b]: [number, number], share = 0.06, scatter = false): [number, number] {
  // An absolute tolerance helps with sampled functions near zero. Real
  // readings can be much smaller, e.g. currents measured in amperes.
  if (!Number.isFinite(DEFAULT_WIDTH / (b - a)) || b - a < 1e-12 * Math.max(scatter ? 0 : 1, Math.abs(a))) {
    const size = Math.abs(a) > 0 ? Math.abs(a) * 0.5 : 1
    return [a - size, b + size]
  }
  const pad = (b - a) * share
  return [a - pad, b + pad]
}

/**
 * Mark the ends of pieces with simple interval tests, e.g. x < a or 0 ≤ x < 1.
 * Resolve which branch wins on either side before evaluating its value at the
 * breakpoint. Never infer a limit or a closed point from a sampled jump.
 */
function caseEnds(
  item: Extract<Item, { kind: 'graph' }>,
  spec: PlotSpec,
  env: Env,
  a: number,
  b: number,
  mark: (s: number, value: number, open: boolean) => void
): void {
  const pieces = item.expr.kind === 'symbol' && spec.functions.get(item.expr.name)?.cases
  if (!pieces) return
  const cuts = new Set<number>()
  for (const piece of pieces) {
    if (!piece.when) continue
    for (const side of piece.when.sides) {
      if (side.kind === 'symbol' && side.name === item.variable) continue
      if (symbolsWith(side, spec.functions).includes(item.variable)) return
      const c = compile(side, spec.functions)(env)
      if (c > a && c < b) cuts.add(c)
    }
  }
  if (!cuts.size) return
  const branches = pieces.map(({ when, value }) => ({
    test: when ? compileCondition(when, spec.functions) : () => true,
    value: compile(value, spec.functions)
  }))
  const branchAt = (s: number) => {
    env[item.variable] = s
    return branches.find((branch) => branch.test(env))
  }
  const sorted = [a, ...Array.from(cuts).sort((x, y) => x - y), b]
  for (let i = 1; i < sorted.length - 1; i++) {
    const s = sorted[i]
    const before = branchAt((sorted[i - 1] + s) / 2)
    const after = branchAt((sorted[i + 1] + s) / 2)
    const included = branchAt(s)
    if (before === after && after === included) continue
    const left = before?.value(env)
    const right = after?.value(env)
    const value = included?.value(env)
    if (left === value && right === value) continue
    if (left !== undefined && left !== value) mark(s, left, true)
    if (right !== undefined && right !== value && right !== left) mark(s, right, true)
    if (value !== undefined) mark(s, value, false)
  }
}

export function buildScene(spec: PlotSpec, options: SceneOptions = {}): Scene {
  const env = environment(spec, options.values)
  const width = options.width ?? DEFAULT_WIDTH
  const problems = [...spec.problems]
  const compiled: Compiled2[] = []
  const complexItems: { item: Extract<Item, { kind: 'complex' }>; index: number; fn: ComplexFunction }[] = []
  const regions: { item: Item; index: number; color: string; region: CompiledRegion }[] = []
  const colors = itemColors(spec.items)
  const areas: { item: Extract<Item, { kind: 'area' }>; index: number; color: string; fx: Compiled; lower: Compiled; upper: Compiled; value: Compiled }[] = []
  const statEntries: StatEntry[] = []
  spec.items.forEach((item, index) => {
    const color = colors[index]
    if (isStatItem(item)) {
      statEntries.push({ item, index, color })
      return
    }
    if (item.kind === 'complex') {
      complexItems.push({ item, index, fn: complexFunction(item.expr, item.variable, spec.functions, env) })
      return
    }
    if (item.kind === 'area') {
      try {
        areas.push({
          item,
          index,
          color,
          fx: compile(item.integrand, spec.functions),
          lower: compile(item.lower, spec.functions),
          upper: compile(item.upper, spec.functions),
          value: compile({ kind: 'integral', integrand: item.integrand, over: [{ kind: 'symbol', name: item.variable }], lower: item.lower, upper: item.upper }, spec.functions)
        })
      } catch (error) {
        problems.push({ line: item.line, problem: { kind: 'unreadable', near: error instanceof PlotError ? error.near : undefined } })
      }
      return
    }
    if (item.kind === 'region') {
      try {
        regions.push({ item, index, color, region: compileRegion(item.conditions, spec.functions) })
      } catch (error) {
        problems.push({ line: item.line, problem: { kind: 'unreadable', near: error instanceof PlotError ? error.near : undefined } })
      }
      return
    }
    try {
      const bounds = 'restrict' in item && item.restrict ? rangeFromExprs(spec, item.restrict, env) : undefined
      if (bounds === null) {
        // An empty or unreadable domain must never turn into an unlimited graph.
        if (!problems.some((entry) => entry.line === item.line)) problems.push({ line: item.line, problem: { kind: 'range' } })
        return
      }
      if (item.kind === 'graph' || item.kind === 'implicit') compiled.push({ item, index, color, fx: compile(item.expr, spec.functions), bounds })
      else if (item.kind === 'flow') compiled.push({ item, index, color, fx: compile(item.rates[0], spec.functions), fy: compile(item.rates[1], spec.functions) })
      else compiled.push({ item, index, color, bounds, fx: compile(item.x, spec.functions), fy: compile(item.y, spec.functions) })
    } catch (error) {
      problems.push({ line: item.line, problem: { kind: 'unreadable', near: error instanceof PlotError ? error.near : undefined } })
    }
  })
  const stats = prepareStats(statEntries, spec.functions, env, options.digits)
  problems.push(...stats.problems)
  problems.sort((a, b) => a.line - b.line)

  const graphs = compiled.filter((entry) => entry.item.kind === 'graph' && entry.item.axis === 'x')
  const first = graphs[0]?.item as Extract<Item, { kind: 'graph' }> | undefined
  // A phase portrait is drawn in the plane of its two variables.
  const flowEntry = compiled.find((entry) => entry.item.kind === 'flow')
  const flow = flowEntry && { ...(flowEntry.item as Extract<Item, { kind: 'flow' }>), fx: flowEntry.fx, fy: flowEntry.fy! }
  let horizontal = flow?.variables[0] ?? first?.variable ?? 'x'
  let vertical = flow?.variables[1] ?? (first && graphs.every((entry) => (entry.item as typeof first).name === first.name) ? first.name : 'y')
  const time = rangeOf(spec, 't', env)
  const orbit = (entry: Compiled2, step: (x: number, y: number) => number): [number, number][][] =>
    flow ? orbitPoints(flow, entry.fx(env), entry.fy!(env), env, time, step) : []
  const xRange = rangeOf(spec, horizontal, env) ?? (horizontal !== 'x' ? rangeOf(spec, 'x', env) : null)
  const yRange = rangeOf(spec, vertical, env) ?? (vertical !== 'y' ? rangeOf(spec, 'y', env) : null)
  let piX = (spec.ranges.get(horizontal) ?? spec.ranges.get('x'))?.pi ?? false
  let piY = (spec.ranges.get(vertical) ?? spec.ranges.get('y'))?.pi ?? false

  const curveRange = (entry: Compiled2): [number, number] => {
    const item = entry.item as Extract<Item, { kind: 'curve' }>
    return entry.bounds ?? rangeOf(spec, item.variable, env) ?? [0, 2 * Math.PI]
  }

  // Complex functions: domain coloring shows the z-plane, a grid the w-plane it is taken to.
  const colored = complexItems.some((entry) => entry.item.style === 'color')
  /** The part of the z-plane whose grid is drawn: as written for x and y, or the square around 0. */
  const source = { re: xRange ?? ([-1, 1] as [number, number]), im: yRange ?? ([-1, 1] as [number, number]) }
  if (complexItems.length > 0) {
    const name = colored ? 'z' : complexItems[0].item.name
    horizontal = `Re ${name}`
    vertical = `Im ${name}`
    // The ranges written are of z; a grid is shown in the w-plane.
    if (!colored) piX = piY = false
  }

  let view: PlotView
  let height: number
  if (options.view && options.height) {
    view = options.view
    height = options.height
  } else if (complexItems.length > 0) {
    let xs: [number, number]
    let ys: [number, number]
    if (colored) {
      xs = xRange ?? (yRange ? [-(yRange[1] - yRange[0]) / 2, (yRange[1] - yRange[0]) / 2] : [-2, 2])
      ys = yRange ?? [-(xs[1] - xs[0]) / 2, (xs[1] - xs[0]) / 2]
    } else {
      // Where the grid is taken, leaving out what runs off to infinity.
      const re: number[] = []
      const im: number[] = []
      for (const entry of complexItems) {
        for (let i = 0; i <= 40; i++) {
          for (let j = 0; j <= 40; j++) {
            const z = complex(source.re[0] + ((source.re[1] - source.re[0]) * i) / 40, source.im[0] + ((source.im[1] - source.im[0]) * j) / 40)
            const w = entry.fn(z)
            if (finite(w.re) && finite(w.im)) {
              re.push(w.re)
              im.push(w.im)
            }
          }
        }
      }
      const spread = (values: number[]): [number, number] => {
        if (values.length === 0) return [-2, 2]
        values.sort((a, b) => a - b)
        const at = (q: number): number => values[Math.round(q * (values.length - 1))]
        return padded([at(0.02), at(0.98)], 0.08)
      }
      xs = spread(re)
      ys = spread(im)
      // Each axis to the same scale, so that right angles show as right angles.
      const [cx, cy] = [(xs[0] + xs[1]) / 2, (ys[0] + ys[1]) / 2]
      const span = Math.max(xs[1] - xs[0], (ys[1] - ys[0]) / 1.2)
      xs = [cx - span / 2, cx + span / 2]
      ys = [cy - Math.max(ys[1] - ys[0], span * 0.5) / 2, cy + Math.max(ys[1] - ys[0], span * 0.5) / 2]
    }
    view = { x0: xs[0], x1: xs[1], y0: ys[0], y1: ys[1] }
    const ratio = Math.min(1.2, Math.max(0.4, (ys[1] - ys[0]) / (xs[1] - xs[0])))
    height = Math.round(width * ratio)
  } else {
    // What there is to show, besides graphs.
    const box = new Box()
    const orbits: [number, number][][] = []
    for (const entry of compiled) {
      const { item } = entry
      if (item.kind === 'point') box.add(entry.fx(env), entry.fy!(env))
      else if (item.kind === 'orbit') {
        box.add(entry.fx(env), entry.fy!(env))
        // Forward only: going back, a damped path spirals out of all proportion.
        orbits.push(...orbit(entry, () => (time ? (time[1] - time[0]) / 2000 : ORBIT_TIME / 2000)).slice(0, 1))
      } else if (item.kind === 'curve') {
        const [a, b] = curveRange(entry)
        for (let i = 0; i <= 400; i++) {
          env[item.variable] = a + ((b - a) * i) / 400
          box.add(entry.fx(env), entry.fy!(env))
        }
      } else if (item.kind === 'graph' && item.axis === 'y') {
        const [a, b] = entry.bounds ?? yRange ?? DEFAULT_SPAN
        for (let i = 0; i <= 400; i++) {
          env.y = a + ((b - a) * i) / 400
          box.add(entry.fx(env), env.y)
        }
      } else if (item.kind === 'implicit') {
        implicitBox(entry.fx, env, xRange ?? DEFAULT_SPAN, yRange ?? DEFAULT_SPAN, box)
      }
    }
    // An area: its graph over its bounds, and the axis under it.
    for (const area of areas) {
      const [a, b] = [area.lower(env), area.upper(env)]
      if (!finite(a) || !finite(b)) continue
      box.add(a, 0)
      box.add(b, 0)
      // Its variable is its own: a slider of the same name keeps its value for the rest of the block.
      const own: Env = { ...env }
      // Only over what shows when the block says what x shows: the rest of it would set the height.
      const [from, to] = [Math.max(Math.min(a, b), xRange?.[0] ?? -Infinity), Math.min(Math.max(a, b), xRange?.[1] ?? Infinity)]
      for (let i = 0; from <= to && i <= 200; i++) {
        const x = from + ((to - from) * i) / 200
        own[area.item.variable] = x
        box.add(x, area.fx(own))
      }
    }
    // Distributions and data: as far as they go.
    for (const [x, y] of stats.points) box.add(x, y)
    // A region: where its edges are, as far as they bound it.
    for (const { region } of regions) {
      for (const edge of region.edges) implicitBox(edge.difference, env, xRange ?? DEFAULT_SPAN, yRange ?? DEFAULT_SPAN, box, edge.others)
    }
    if (flow && (!xRange || !yRange)) {
      // The paths, but for where one runs away, as a rotating pendulum does.
      const xs = xRange ?? valueRange([orbits.flat().map((p) => p[0])])
      const ys = yRange ?? valueRange([orbits.flat().map((p) => p[1])])
      const around = (found: [number, number] | null, at: number): [number, number] => padded(found ?? [at - 1, at + 1], 0.1)
      if (xs || ys || !box.empty) {
        const [x0, x1] = xRange ?? around(xs && [Math.min(xs[0], box.x0), Math.max(xs[1], box.x1)], 0)
        const [y0, y1] = yRange ?? around(ys && [Math.min(ys[0], box.y0), Math.max(ys[1], box.y1)], 0)
        box.add(x0, y0)
        box.add(x1, y1)
      }
      const [x0, x1] = box.empty ? DEFAULT_SPAN : [box.x0, box.x1]
      const [y0, y1] = box.empty ? DEFAULT_SPAN : [box.y0, box.y1]
      view = { x0, x1, y0, y1 }
      const ratio = (y1 - y0) / (x1 - x0)
      height = Math.round(width * Math.min(1, Math.max(0.5, ratio)))
    } else if (graphs.length > 0 || areas.length > 0 || stats.points.length > 0) {
      const scatter = graphs.length === 0 && statEntries.some(({ item }) => item.kind === 'data' && item.chart === 'scatter')
      // An area is a graph too: its height is fitted to it, not to the scale of x.
      let xs: [number, number] = xRange ?? DEFAULT_SPAN
      if (!xRange) {
        // Graphs drawn over part of the axis only: that part.
        const parts = graphs.map((entry) => entry.bounds ?? null)
        if (parts.length > 0 && parts.every((part) => part !== null)) {
          xs = padded([Math.min(...parts.map((part) => part![0])), Math.max(...parts.map((part) => part![1]))], 0.05)
        }
        if (!box.empty) xs = graphs.length === 0 ? padded([box.x0, box.x1], 0.1, scatter) : [Math.min(xs[0], box.x0), Math.max(xs[1], box.x1)]
      }
      let ys = yRange
      if (!ys) {
        const series = graphs.map((entry) => {
          const item = entry.item as Extract<Item, { kind: 'graph' }>
          const restrict = entry.bounds
          const a = Math.max(xs[0], restrict?.[0] ?? -Infinity)
          const b = Math.min(xs[1], restrict?.[1] ?? Infinity)
          return b > a ? samples(entry.fx, item.variable, env, a, b, 600) : []
        })
        let found = valueRange(series)
        if (!box.empty) found = found ? [Math.min(found[0], box.y0), Math.max(found[1], box.y1)] : [box.y0, box.y1]
        ys = padded(found ?? DEFAULT_SPAN, 0.06, scatter)
      }
      view = { x0: xs[0], x1: xs[1], y0: ys[0], y1: ys[1] }
      const ratio = (ys[1] - ys[0]) / (xs[1] - xs[0])
      if (!xRange && !yRange && graphs.length && compiled.some(({ item }) => item.kind === 'implicit' || item.kind === 'curve')) {
        // Adding a graph to a geometric curve should not stretch it. Expand only
        // the shorter span, retaining the graph's auto-fit and any steep extrema.
        const aspect = Math.min(1, Math.max(0.5, ratio))
        const dx = Math.max(xs[1] - xs[0], (ys[1] - ys[0]) / aspect)
        const dy = dx * aspect
        const cx = (xs[0] + xs[1]) / 2, cy = (ys[0] + ys[1]) / 2
        view = { x0: cx - dx / 2, x1: cx + dx / 2, y0: cy - dy / 2, y1: cy + dy / 2 }
        height = Math.round(width * aspect)
      } else height = Math.round(width * (yRange && ratio >= 0.4 && ratio <= 1 ? ratio : GOLDEN))
    } else if (xRange && yRange) {
      view = { x0: xRange[0], x1: xRange[1], y0: yRange[0], y1: yRange[1] }
      const ratio = (yRange[1] - yRange[0]) / (xRange[1] - xRange[0])
      height = Math.round(width * (ratio >= 0.4 && ratio <= 1 ? ratio : GOLDEN))
    } else {
      // Curves, points and equations: as they are, with x and y to the same scale.
      const content = box.empty ? null : box
      const center = content ? [(content.x0 + content.x1) / 2, (content.y0 + content.y1) / 2] : [0, 0]
      let xs = xRange
      let ys = yRange
      if (!xs && !ys) {
        // A point alone, or points on a line, still get room around them.
        const least = Math.max(2, Math.abs(center[0]) * 0.2, Math.abs(center[1]) * 0.2)
        const wide = content ? Math.max(content.x1 - content.x0, least) * 1.2 : 20
        const tall = content ? Math.max(content.y1 - content.y0, least * GOLDEN) * 1.2 : 20 * GOLDEN
        const ratio = Math.min(1, Math.max(0.5, tall / wide))
        const [spanX, spanY] = tall / wide > ratio ? [tall / ratio, tall] : [wide, wide * ratio]
        xs = [center[0] - spanX / 2, center[0] + spanX / 2]
        ys = [center[1] - spanY / 2, center[1] + spanY / 2]
      } else if (xs) {
        const span = (xs[1] - xs[0]) * GOLDEN
        ys = [center[1] - span / 2, center[1] + span / 2]
      } else {
        const span = (ys![1] - ys![0]) / GOLDEN
        xs = [center[0] - span / 2, center[0] + span / 2]
      }
      view = { x0: xs[0], x1: xs[1], y0: ys![0], y1: ys![1] }
      height = Math.round((width * (ys![1] - ys![0])) / (xs[1] - xs[0]))
    }
  }

  const sx = width / (view.x1 - view.x0)
  const sy = height / (view.y1 - view.y0)
  const px = (x: number): number => (x - view.x0) * sx
  const py = (y: number): number => height - (y - view.y0) * sy
  const frame = { width, height }

  const shapes: Shape[] = []
  for (const { item, index, fn } of complexItems) {
    if (item.style === 'color') {
      // Printing gets a self-contained high-resolution image. While dragging
      // we only need a preview until the final view is available.
      const columns = Math.min(1600, Math.max(60, Math.round(width * (options.domainPreview ? 0.4 : 1.5))))
      const rows = Math.max(20, Math.round((columns * height) / width))
      shapes.push({ kind: 'image', href: domainColoring(fn, view, columns, rows, !options.domainPreview), item: index })
      continue
    }
    // The lines Re z = c, then Im z = c, as f takes them.
    const lines = (along: 'im' | 're'): string => {
      const [a, b] = source[along]
      const across = along === 'im' ? source.re : source.im
      return gridValues(across[0], across[1])
        .map((c) =>
          trace(
            (s) => {
              const w = fn(along === 'im' ? complex(c, s) : complex(s, c))
              return [px(w.re), py(w.im)]
            },
            a,
            b,
            200,
            frame
          )
        )
        .join('')
    }
    shapes.push({ kind: 'path', d: lines('im'), color: PLOT_COLORS[0], item: index, thin: true })
    shapes.push({ kind: 'path', d: lines('re'), color: PLOT_COLORS[1], item: index, thin: true })
  }
  for (const { region, color, index } of regions) {
    shapes.push({ kind: 'fill', d: regionFill(region.inside, env, view, frame), color, item: index, rows: true })
    for (const edge of region.edges) {
      const { solid, dashed } = regionEdge(edge, env, view, frame)
      if (dashed || !solid) shapes.push({ kind: 'path', d: dashed, color, item: index, dash: 'dashed' })
      if (solid) shapes.push({ kind: 'path', d: solid, color, item: index })
    }
  }
  for (const area of areas) {
    const [a, b] = [area.lower(env), area.upper(env)]
    if (!finite(a) || !finite(b) || a === b) continue
    // Between the graph and the axis, as a polygon closed along the axis; broken where the graph has no value.
    const [from, to] = a < b ? [a, b] : [b, a]
    // Only what shows, about a sample to a pixel: an interval much wider than the picture would leave it between two.
    const [first, last] = [Math.max(from, view.x0), Math.min(to, view.x1)]
    const count = Math.max(2, Math.ceil(width))
    const parts: string[] = []
    let piece: string[] = []
    const close = (): void => {
      if (piece.length > 1) parts.push(`M${piece[0].split(' ')[0]} ${round(py(0))}L${piece.join('L')}L${piece[piece.length - 1].split(' ')[0]} ${round(py(0))}Z`)
      piece = []
    }
    const own: Env = { ...env }
    for (let i = 0; first < last && i <= count; i++) {
      const x = first + ((last - first) * i) / count
      own[area.item.variable] = x
      const y = area.fx(own)
      if (!finite(y)) {
        close()
        continue
      }
      // Cut to a little beyond the picture, so that the path stays small.
      const clamped = Math.max(-height, Math.min(2 * height, py(y)))
      piece.push(`${round(px(x))} ${round(clamped)}`)
    }
    close()
    shapes.push({ kind: 'fill', d: parts.join(''), color: area.color, item: area.index })
    // Its graph over the bounds, thin, for when the block does not draw it otherwise.
    const along = (x: number): [number, number] => {
      own[area.item.variable] = x
      return [px(x), py(area.fx(own))]
    }
    if (first < last) shapes.push({ kind: 'path', d: trace(along, first, last, Math.ceil(width / 1.5), frame), color: area.color, item: area.index, width: 'thin' })
  }
  shapes.push(...stats.shapes(view, width, height))
  // Draw endpoints above paths, with included points on top of any coinciding holes.
  const ends: Extract<Shape, { kind: 'point' }>[] = []
  for (const entry of compiled) {
    const { item, color, index, bounds } = entry
    if (item.kind === 'graph' || item.kind === 'curve') {
      const vertical = item.kind === 'graph' && item.axis === 'y'
      const [low, high] = vertical ? [view.y0, view.y1] : [view.x0, view.x1]
      const [a, b] = item.kind === 'curve' ? curveRange(entry) : [Math.max(low, bounds?.[0] ?? -Infinity), Math.min(high, bounds?.[1] ?? Infinity)]
      if (b <= a) continue
      const at = (s: number): [number, number] => {
        env[item.variable] = s
        if (item.kind === 'curve') return [px(entry.fx(env)), py(entry.fy!(env))]
        return vertical ? [px(entry.fx(env)), py(s)] : [px(s), py(entry.fx(env))]
      }
      const count = item.kind === 'curve' ? 800 : Math.ceil((vertical ? height : width) / 1.5)
      shapes.push({ kind: 'path', d: trace(at, a, b, count, frame), color, item: index })
      const endpoint = (x: number, y: number, open = false): void => {
        if (x >= 0 && x <= width && y >= 0 && y <= height) ends.push({ kind: 'point', x, y, open, label: null, color, item: index })
      }
      if (bounds && item.restrict) {
        const first = at(bounds[0]), last = at(bounds[1])
        // Completing a full turn can reach the same point at both ends.
        if (item.kind === 'curve' && Math.hypot(first[0] - last[0], first[1] - last[1]) < 1e-8) {
          if (item.restrict.openFrom && item.restrict.openTo) endpoint(...first, true)
        } else {
          endpoint(...first, item.restrict.openFrom)
          endpoint(...last, item.restrict.openTo)
        }
      }
      if (item.kind === 'graph') {
        caseEnds(item, spec, env, a, b, (s, value, open) => {
          if (vertical) endpoint(px(value), py(s), open)
          else endpoint(px(s), py(value), open)
        })
      }
    } else if (item.kind === 'implicit') {
      shapes.push({ kind: 'path', d: contour(entry.fx, env, view, frame), color, item: index })
    } else if (item.kind === 'field') {
      shapes.push({ kind: 'arrows', d: arrows(entry.fx, entry.fy!, env, view, frame), color, item: index })
    } else if (item.kind === 'flow') {
      // A system that changes with time has no one picture of arrows.
      if (!usesTime(item.rates, spec.functions)) shapes.push({ kind: 'arrows', d: arrows(entry.fx, entry.fy!, env, view, frame, item.variables), color, item: index, faint: true })
    } else if (item.kind === 'orbit') {
      // Steps of about a pixel and a half.
      const step = (x: number, y: number): number => {
        env[flow!.variables[0]] = x
        env[flow!.variables[1]] = y
        const speed = Math.hypot(flow!.fx(env) * sx, flow!.fy(env) * sy)
        const most = (time ? time[1] - time[0] : ORBIT_TIME) / 200
        return speed > 0 ? Math.min(most, 1.5 / speed) : most
      }
      const paths = orbit(entry, step)
      const d = paths.map((points) => polyline(points.map(([x, y]) => [px(x), py(y)]), frame)).join('')
      shapes.push({ kind: 'path', d, color, item: index })
      const forward = paths[0] ?? []
      const head = arrowAlong(forward.map(([x, y]) => [px(x), py(y)]))
      if (head) shapes.push({ kind: 'arrows', d: head, color, item: index })
    }
    if (item.kind === 'point' || item.kind === 'orbit') {
      const x = entry.fx(env)
      const y = entry.fy!(env)
      if (finite(x) && finite(y)) {
        // Format the actual values. Reversing the pixel transform here can
        // turn small coordinates into zero, or zero into rounding noise.
        const note = item.look?.coordinates ? `(${coordinate(x, options.digits)}, ${coordinate(y, options.digits)})` : undefined
        shapes.push({ kind: 'point', x: px(x), y: py(y), color, label: item.label, item: index, note })
      }
    }
  }

  if (ends.length) {
    // A separate named point can fill a hole. Keep it above the endpoint markers.
    const points = shapes.filter((shape) => shape.kind === 'point')
    const paths = shapes.filter((shape) => shape.kind !== 'point')
    shapes.length = 0
    shapes.push(...paths, ...ends.filter((point) => point.open), ...ends.filter((point) => !point.open), ...points)
  }

  // How each line is drawn, as its options say.
  for (const shape of shapes) {
    const look = spec.items[shape.item]?.look
    if (!look) continue
    if (shape.kind === 'path') {
      if (look.dash) shape.dash = look.dash
      if (look.width) shape.width = look.width
    } else if (shape.kind === 'point' && !shape.open && look.coordinates && !shape.note) {
      // Points produced by the statistics painters are already in pixels.
      const x = view.x0 + (shape.x / width) * (view.x1 - view.x0)
      const y = view.y0 + ((height - shape.y) / height) * (view.y1 - view.y0)
      shape.note = `(${coordinate(x, options.digits)}, ${coordinate(y, options.digits)})`
    }
  }

  return {
    width,
    height,
    view,
    horizontal,
    vertical,
    piX,
    piY,
    shapes,
    legend: [
      ...complexItems.map((entry) => ({ latex: entry.item.latex, color: PLOT_COLORS[entry.index % PLOT_COLORS.length], line: entry.item.line })),
      ...compiled.map((entry) => ({ latex: entry.item.latex, color: entry.color, line: entry.item.line, dash: entry.item.look?.dash })),
      ...regions.map((entry) => ({ latex: entry.item.latex, color: entry.color, line: entry.item.line })),
      ...stats.legend,
      // An area with its value.
      ...areas.map((entry) => {
        const value = entry.value(env)
        // What counts as nothing is against the size of what is summed: |f| over the interval, roughly.
        const [a, b] = [entry.lower(env), entry.upper(env)]
        const own: Env = { ...env }
        let size = 0
        for (let i = 0; finite(a) && finite(b) && i <= 64; i++) {
          own[entry.item.variable] = a + ((b - a) * i) / 64
          const y = entry.fx(own)
          if (finite(y)) size = Math.max(size, Math.abs(y))
        }
        const zero = Math.abs(value) <= 1e-12 * size * Math.abs(b - a)
        return { latex: finite(value) ? `${entry.item.latex} \\approx ${zero ? '0' : valueTex(value, Math.max(5, options.digits ?? 5))}` : entry.item.latex, color: entry.color, line: entry.item.line }
      })
    ]
      .sort((a, b) => a.line - b.line)
      // A family is one line of the block: one entry.
      .filter((entry, i, all) => i === 0 || all[i - 1].line !== entry.line),
    problems
  }
}

export function rangeFromExprs(spec: PlotSpec, range: { from: import('../formulas/expression').Expr; to: import('../formulas/expression').Expr }, env: Env): [number, number] | null {
  try {
    const from = compile(range.from, spec.functions)(env)
    const to = compile(range.to, spec.functions)(env)
    return finite(from) && finite(to) && to > from ? [from, to] : null
  } catch {
    return null
  }
}

// ------------------------------------------------------------ Curves

interface Frame {
  width: number
  height: number
}

const STEP = 5
const DEPTH = 10

/**
 * A curve as an SVG path: `at` gives the point, in the picture's units,
 * for each value of the variable from `a` to `b`. Pieces too far apart are
 * filled in; a gap that does not close as they are, as at an asymptote,
 * stays a gap, and so does a stretch without values.
 */
export function trace(at: (s: number) => [number, number], a: number, b: number, count: number, frame: Frame): string {
  const out = new PathWriter(frame)
  let budget = 40_000
  const far = Math.max(frame.width, frame.height) * 0.5
  const offscreen = (y: number): number => (y < -frame.height ? -1 : y > 2 * frame.height ? 1 : 0)
  const offside = (x: number): number => (x < -frame.width ? -1 : x > 2 * frame.width ? 1 : 0)
  const valid = (p: [number, number]): boolean => finite(p[0]) && finite(p[1])

  /** Whether the curve jumps between s0 and s1: halved again and again toward the wider half, the gap stays. */
  const jumps = (s0: number, p0: [number, number], s1: number, p1: [number, number]): boolean => {
    const gap = (p: [number, number], q: [number, number]): number => Math.hypot(q[0] - p[0], q[1] - p[1])
    for (let k = 0; k < 48; k++) {
      const sm = (s0 + s1) / 2
      if (sm === s0 || sm === s1) break
      const pm = at(sm)
      if (!valid(pm)) return true
      if (gap(p0, pm) >= gap(pm, p1)) [s1, p1] = [sm, pm]
      else [s0, p0] = [sm, pm]
    }
    return gap(p0, p1) > STEP
  }

  const between = (s0: number, p0: [number, number], s1: number, p1: [number, number], depth: number): void => {
    const ok0 = valid(p0)
    const ok1 = valid(p1)
    if (!ok0 && !ok1) return
    if (ok0 !== ok1) {
      // An edge of where it has values, as √x at 0: found, and drawn to.
      if (depth >= DEPTH + 6 || budget-- <= 0) {
        if (!ok1) out.end()
        else out.move(p1)
        return
      }
      const sm = (s0 + s1) / 2
      const pm = at(sm)
      between(s0, p0, sm, pm, depth + 1)
      between(sm, pm, s1, p1, depth + 1)
      return
    }
    // Both far off the same side: nothing of it shows.
    const away = (offscreen(p0[1]) !== 0 && offscreen(p0[1]) === offscreen(p1[1])) || (offside(p0[0]) !== 0 && offside(p0[0]) === offside(p1[0]))
    const distance = Math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    if (distance <= STEP || away) {
      if (away) out.end()
      out.line(p0, p1)
      return
    }
    if (depth >= DEPTH || budget-- <= 0) {
      // Still apart after so many halvings: a jump, as between the pieces of a function by cases, unless it is short,
      // or only steep, as x^{1/7} at 0, which closes up when followed further down.
      if (depth >= DEPTH ? distance > STEP && jumps(s0, p0, s1, p1) : distance > far) out.end()
      else out.line(p0, p1)
      return
    }
    const sm = (s0 + s1) / 2
    const pm = at(sm)
    between(s0, p0, sm, pm, depth + 1)
    between(sm, pm, s1, p1, depth + 1)
  }

  let s0 = a
  let p0 = at(a)
  for (let i = 1; i <= count; i++) {
    const s1 = a + ((b - a) * i) / count
    const p1 = at(s1)
    between(s0, p0, s1, p1, 0)
    s0 = s1
    p0 = p1
  }
  return out.toString()
}

/** Writes lines into a path, cut to the picture with a little room around it. */
class PathWriter {
  private parts: string[] = []
  private last: [number, number] | null = null

  constructor(private readonly frame: Frame) {}

  end(): void {
    this.last = null
  }

  move(p: [number, number]): void {
    this.last = null
    this.line(p, p)
  }

  line(p0: [number, number], p1: [number, number]): void {
    const clipped = clip(p0, p1, -MARGIN, -MARGIN, this.frame.width + MARGIN, this.frame.height + MARGIN)
    if (!clipped) {
      this.last = null
      return
    }
    const [a, b] = clipped
    if (!this.last || Math.abs(this.last[0] - a[0]) > 0.05 || Math.abs(this.last[1] - a[1]) > 0.05) {
      this.parts.push(`M${round(a[0])} ${round(a[1])}`)
    }
    if (a !== b && (a[0] !== b[0] || a[1] !== b[1])) this.parts.push(`L${round(b[0])} ${round(b[1])}`)
    // A line cut at its end leaves the picture there.
    this.last = b === p1 || (b[0] === p1[0] && b[1] === p1[1]) ? b : null
  }

  toString(): string {
    return this.parts.join('')
  }
}

const round = (value: number): string => (Math.round(value * 10) / 10).toString()

/** Liang–Barsky: the part of a segment inside a box, or null. */
function clip(p0: [number, number], p1: [number, number], x0: number, y0: number, x1: number, y1: number): [[number, number], [number, number]] | null {
  const dx = p1[0] - p0[0]
  const dy = p1[1] - p0[1]
  let t0 = 0
  let t1 = 1
  const checks: [number, number][] = [
    [-dx, p0[0] - x0],
    [dx, x1 - p0[0]],
    [-dy, p0[1] - y0],
    [dy, y1 - p0[1]]
  ]
  for (const [p, q] of checks) {
    if (p === 0) {
      if (q < 0) return null
      continue
    }
    const r = q / p
    if (p < 0) {
      if (r > t1) return null
      if (r > t0) t0 = r
    } else {
      if (r < t0) return null
      if (r < t1) t1 = r
    }
  }
  const a: [number, number] = t0 === 0 ? p0 : [p0[0] + t0 * dx, p0[1] + t0 * dy]
  const b: [number, number] = t1 === 1 ? p1 : [p0[0] + t1 * dx, p0[1] + t1 * dy]
  return [a, b]
}

// --------------------------------------------------------- Equations

/** Where an equation in x and y holds, roughly, over [-10, 10]²: to know what to show. */
function implicitBox(fn: Compiled, env: Env, xs: [number, number], ys: [number, number], box: Box, where?: (env: Env) => boolean): void {
  const n = 120
  const grid: number[] = []
  for (let j = 0; j <= n; j++) {
    env.y = ys[0] + ((ys[1] - ys[0]) * j) / n
    for (let i = 0; i <= n; i++) {
      env.x = xs[0] + ((xs[1] - xs[0]) * i) / n
      grid.push(fn(env))
    }
  }
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const corners = [grid[j * (n + 1) + i], grid[j * (n + 1) + i + 1], grid[(j + 1) * (n + 1) + i], grid[(j + 1) * (n + 1) + i + 1]]
      if (!corners.every(finite)) continue
      if (corners.some((value) => value > 0) && corners.some((value) => value <= 0)) {
        if (where) {
          env.x = xs[0] + ((xs[1] - xs[0]) * (i + 0.5)) / n
          env.y = ys[0] + ((ys[1] - ys[0]) * (j + 0.5)) / n
          if (!where(env)) continue
        }
        box.add(xs[0] + ((xs[1] - xs[0]) * i) / n, ys[0] + ((ys[1] - ys[0]) * j) / n)
        box.add(xs[0] + ((xs[1] - xs[0]) * (i + 1)) / n, ys[0] + ((ys[1] - ys[0]) * (j + 1)) / n)
      }
    }
  }
}

/** Where `fn` is zero, by marching squares, as a path. */
function contour(fn: Compiled, env: Env, view: PlotView, frame: Frame): string {
  const columns = 220
  const rows = Math.max(20, Math.round((columns * frame.height) / frame.width))
  const xAt = (i: number): number => view.x0 + ((view.x1 - view.x0) * i) / columns
  const yAt = (j: number): number => view.y0 + ((view.y1 - view.y0) * j) / rows
  const values = new Float64Array((columns + 1) * (rows + 1))
  for (let j = 0; j <= rows; j++) {
    env.y = yAt(j)
    for (let i = 0; i <= columns; i++) {
      env.x = xAt(i)
      values[j * (columns + 1) + i] = fn(env)
    }
  }
  const sx = frame.width / columns
  const sy = frame.height / rows
  const parts: string[] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      // Corners counterclockwise from the bottom left.
      const v = [
        values[j * (columns + 1) + i],
        values[j * (columns + 1) + i + 1],
        values[(j + 1) * (columns + 1) + i + 1],
        values[(j + 1) * (columns + 1) + i]
      ]
      if (!v.every(finite)) continue
      const corner = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1]
      ]
      const crossings: [number, number][] = []
      for (let edge = 0; edge < 4; edge++) {
        const a = v[edge]
        const b = v[(edge + 1) % 4]
        if (a > 0 === b > 0) continue
        const t = a / (a - b)
        const [ci, cj] = corner[edge]
        const [di, dj] = corner[(edge + 1) % 4]
        crossings.push([ci + (di - ci) * t, cj + (dj - cj) * t])
      }
      if (crossings.length < 2) continue
      const pairs: [[number, number], [number, number]][] =
        crossings.length === 2
          ? [[crossings[0], crossings[1]]]
          : // A saddle: the value in the middle says which way the lines go.
            (() => {
              env.x = xAt(i + 0.5)
              env.y = yAt(j + 0.5)
              const middle = fn(env)
              return middle > 0 === v[0] > 0
                ? [
                    [crossings[0], crossings[1]],
                    [crossings[2], crossings[3]]
                  ]
                : [
                    [crossings[0], crossings[3]],
                    [crossings[1], crossings[2]]
                  ]
            })()
      const largest = Math.max(...v.map(Math.abs))
      for (const [p, q] of pairs) {
        // Where the sign changes by jumping through infinity, as 1/x does, there is no zero.
        env.x = xAt((p[0] + q[0]) / 2)
        env.y = yAt((p[1] + q[1]) / 2)
        const middle = fn(env)
        if (!finite(middle) || Math.abs(middle) > largest * 0.75) continue
        parts.push(`M${round(p[0] * sx)} ${round(frame.height - p[1] * sy)}L${round(q[0] * sx)} ${round(frame.height - q[1] * sy)}`)
      }
    }
  }
  return parts.join('')
}

// ------------------------------------------------------------ Fields

function arrows(fx: Compiled, fy: Compiled, env: Env, view: PlotView, frame: Frame, [h, v]: [string, string] = ['x', 'y']): string {
  const columns = 17
  const rows = Math.max(4, Math.round((columns * frame.height) / frame.width))
  const cell = Math.min(frame.width / columns, frame.height / rows)
  const vectors: [number, number, number, number][] = []
  let largest = 0
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) {
      const cx = ((i + 0.5) * frame.width) / columns
      const cy = ((j + 0.5) * frame.height) / rows
      env[h] = view.x0 + ((view.x1 - view.x0) * cx) / frame.width
      env[v] = view.y1 - ((view.y1 - view.y0) * cy) / frame.height
      const u = fx(env)
      const w = fy(env)
      if (!finite(u) || !finite(w)) continue
      // Up in the plane is down in the picture; scales may differ.
      const dx = (u * frame.width) / (view.x1 - view.x0)
      const dy = (-w * frame.height) / (view.y1 - view.y0)
      vectors.push([cx, cy, dx, dy])
      largest = Math.max(largest, Math.hypot(dx, dy))
    }
  }
  if (largest === 0) return ''
  const parts: string[] = []
  for (const [cx, cy, dx, dy] of vectors) {
    const length = Math.hypot(dx, dy)
    if (length === 0) continue
    // Lengths grow with the field, but even a weak one shows its way.
    const shown = cell * 0.85 * Math.max(0.25, Math.sqrt(length / largest))
    const ux = dx / length
    const uy = dy / length
    const x0 = cx - (ux * shown) / 2
    const y0 = cy - (uy * shown) / 2
    const x1 = cx + (ux * shown) / 2
    const y1 = cy + (uy * shown) / 2
    const head = Math.min(5, shown * 0.4)
    const hx = x1 - ux * head
    const hy = y1 - uy * head
    parts.push(
      `M${round(x0)} ${round(y0)}L${round(x1)} ${round(y1)}` +
        `M${round(hx - uy * head * 0.55)} ${round(hy + ux * head * 0.55)}L${round(x1)} ${round(y1)}L${round(hx + uy * head * 0.55)} ${round(hy - ux * head * 0.55)}`
    )
  }
  return parts.join('')
}

// ------------------------------------------------------- Phase plane

/** How long a path is followed each way when the block gives no `t \\in [a, b]`. */
const ORBIT_TIME = 20
const ORBIT_STEPS = 20_000
/** How far the rates may turn within one step, as a share of their size. */
const TURN_PER_STEP = 0.1

type Flow = { variables: [string, string]; rates: [import('../formulas/expression').Expr, import('../formulas/expression').Expr]; fx: Compiled; fy: Compiled }

function usesTime(rates: readonly import('../formulas/expression').Expr[], functions: ReadonlyMap<string, PlotFunction>): boolean {
  // With what the functions by cases in them use, as `t < 1` in a condition.
  return rates.some((rate) => symbolsWith(rate, functions).includes('t'))
}

/**
 * The path of a flow from (x, y): over `time` from its start when the block
 * gives one, else forward and back for ORBIT_TIME, by fourth-order
 * Runge–Kutta in steps `step` says. Each way is one list of points, forward first.
 */
function orbitPoints(flow: Flow, x: number, y: number, env: Env, time: [number, number] | null, step: (x: number, y: number) => number): [number, number][][] {
  if (!finite(x) || !finite(y)) return []
  const [h, v] = flow.variables
  const rate = (t: number, p: [number, number]): [number, number] => {
    env[h] = p[0]
    env[v] = p[1]
    env.t = t
    return [flow.fx(env), flow.fy(env)]
  }
  const follow = (t0: number, t1: number): [number, number][] => {
    const direction = Math.sign(t1 - t0)
    const points: [number, number][] = [[x, y]]
    let p: [number, number] = [x, y]
    let t = t0
    // The step is also kept short enough that the rates turn little within it, so a fast oscillation stays stable.
    let most = Infinity
    for (let i = 0; i < ORBIT_STEPS && direction * (t1 - t) > 1e-12; i++) {
      const dt = direction * Math.min(Math.abs(t1 - t), step(p[0], p[1]), most)
      const k1 = rate(t, p)
      const k2 = rate(t + dt / 2, [p[0] + (dt / 2) * k1[0], p[1] + (dt / 2) * k1[1]])
      const k3 = rate(t + dt / 2, [p[0] + (dt / 2) * k2[0], p[1] + (dt / 2) * k2[1]])
      const k4 = rate(t + dt, [p[0] + dt * k3[0], p[1] + dt * k3[1]])
      const turn = Math.hypot(k4[0] - k1[0], k4[1] - k1[1]) / (Math.hypot(...k1) + Math.hypot(...k4) || 1)
      if (turn > TURN_PER_STEP && Math.abs(dt) > 1e-12 * Math.max(1, Math.abs(t))) {
        most = Math.abs(dt) / 2
        i--
        continue
      }
      if (turn < TURN_PER_STEP / 4) most *= 1.5
      p = [p[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]), p[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1])]
      t += dt
      if (!finite(p[0]) || !finite(p[1]) || Math.abs(p[0]) > 1e9 || Math.abs(p[1]) > 1e9) break
      points.push(p)
    }
    return points
  }
  if (time) return [follow(time[0], time[1])]
  return [follow(0, ORBIT_TIME), follow(0, -ORBIT_TIME)]
}

/** Points in the picture as a path, cut to it. */
function polyline(points: [number, number][], frame: Frame): string {
  const out = new PathWriter(frame)
  for (let i = 1; i < points.length; i++) out.line(points[i - 1], points[i])
  return out.toString()
}

/** An arrowhead a little way along a path, pointing along it. */
function arrowAlong(points: [number, number][]): string | null {
  let gone = 0
  for (let i = 1; i < points.length; i++) {
    gone += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
    if (gone < 36) continue
    const [x1, y1] = points[i]
    const [x0, y0] = points[Math.max(0, i - 3)]
    const length = Math.hypot(x1 - x0, y1 - y0)
    if (length === 0) return null
    const ux = (x1 - x0) / length
    const uy = (y1 - y0) / length
    const head = 6
    const hx = x1 - ux * head
    const hy = y1 - uy * head
    return `M${round(hx - uy * head * 0.55)} ${round(hy + ux * head * 0.55)}L${round(x1)} ${round(y1)}L${round(hx + uy * head * 0.55)} ${round(hy - ux * head * 0.55)}`
  }
  return null
}
