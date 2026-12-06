import { CONJUGATE, compileComplex, complex, conjugated } from '../check/complex'
import type { Complex } from '../check/complex'
import type { Expr } from '../formulas/expression'
import type { Env } from './compile'
import { pngDataUrl } from './png'
import type { PlotFunction } from './read'

/**
 * Pictures of complex functions w = f(z): domain coloring, where each
 * point z of the plane is colored by f(z), its argument as the hue and its
 * size as the lightness, and the picture of a grid, the lines Re z = c and
 * Im z = c taken by f into the w-plane.
 */

export type ComplexFunction = (z: Complex) => Complex

/** `f(g(z))` with what the block defines written in, so that the complex numbers can be worked out. */
function inline(expr: Expr, functions: ReadonlyMap<string, PlotFunction>, depth = 0): Expr {
  if (depth > 20) throw new Error('functions call themselves')
  if (expr.kind === 'apply') {
    const definition = functions.get(expr.fn)
    if (!definition) return expr
    const argument = inline(expr.argument, functions, depth)
    return inline(substitute(definition.body, definition.variable, argument), functions, depth + 1)
  }
  return mapChildren(expr, (child) => inline(child, functions, depth))
}

function substitute(expr: Expr, name: string, by: Expr): Expr {
  if (expr.kind === 'symbol') {
    if (expr.name === name) return by
    // `\overline{z}` with z put in: the conjugate of all of what is put in.
    if (conjugated(expr.name) === name) return { kind: 'call', fn: CONJUGATE, argument: by }
    return expr
  }
  return mapChildren(expr, (child) => substitute(child, name, by))
}

function mapChildren(expr: Expr, fn: (child: Expr) => Expr): Expr {
  const copy: Record<string, unknown> = { ...expr }
  for (const [key, value] of Object.entries(expr)) {
    if (Array.isArray(value)) copy[key] = value.map((each) => (isExpr(each) ? fn(each) : each))
    else if (isExpr(value)) copy[key] = fn(value)
  }
  return copy as unknown as Expr
}

function isExpr(value: unknown): value is Expr {
  return typeof value === 'object' && value !== null && 'kind' in value
}

/**
 * `expr` as a function of `variable`, with the values of the block's
 * parameters; where it has no value, as at a pole, it gives NaN.
 */
export function complexFunction(expr: Expr, variable: string, functions: ReadonlyMap<string, PlotFunction>, env: Env): ComplexFunction {
  const slots: Record<string, Complex> = {}
  for (const [name, value] of Object.entries(env)) slots[name] = complex(value)
  let worked: () => Complex
  try {
    worked = compileComplex(inline(expr, functions), slots)
  } catch {
    return () => complex(NaN, NaN)
  }
  return (z) => {
    slots[variable] = z
    try {
      return worked()
    } catch {
      // Division by zero, at a pole.
      return complex(Infinity, Infinity)
    }
  }
}

/** The color of a value: its argument as the hue, red for positive numbers; black at 0, white at ∞, with rings where |w| doubles. */
export function colorOf(w: Complex): [number, number, number] | null {
  const size = Math.hypot(w.re, w.im)
  if (Number.isNaN(size)) return null
  if (!Number.isFinite(size)) return [255, 255, 255]
  if (size === 0) return [0, 0, 0]
  let hue = Math.atan2(w.im, w.re) / (2 * Math.PI)
  if (hue < 0) hue += 1
  // 0 is dark and ∞ is light; the rings show how fast |w| grows.
  const level = 1 - 1 / (1 + Math.pow(size, 0.4))
  const power = Math.log2(size)
  const shade = 255 * (0.82 + 0.18 * (power - Math.floor(power)))
  const l = 0.1 + 0.8 * level
  const q = l < 0.5 ? l * 1.85 : l + 0.85 - l * 0.85
  const p = 2 * l - q
  return [
    Math.round(shade * channel(p, q, hue + 1 / 3)),
    Math.round(shade * channel(p, q, hue)),
    Math.round(shade * channel(p, q, hue - 1 / 3))
  ]
}

/** A channel of a color given by hue, saturation and lightness, from 0 to 1. */
function channel(p: number, q: number, t: number): number {
  const u = t < 0 ? t + 1 : t > 1 ? t - 1 : t
  if (u < 1 / 6) return p + (q - p) * 6 * u
  if (u < 1 / 2) return q
  if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6
  return p
}

/** The view, as the corners of the plane shown. */
export interface PlaneView {
  x0: number
  x1: number
  y0: number
  y1: number
}

/** Domain coloring of `fn` over `view`, `columns` pixels across, as a PNG data URL. */
export function domainColoring(fn: ComplexFunction, view: PlaneView, columns: number, rows: number): string {
  const rgba = new Uint8Array(columns * rows * 4)
  for (let j = 0; j < rows; j++) {
    // The top row is the largest imaginary part.
    const im = view.y1 - ((j + 0.5) / rows) * (view.y1 - view.y0)
    for (let i = 0; i < columns; i++) {
      const re = view.x0 + ((i + 0.5) / columns) * (view.x1 - view.x0)
      const color = colorOf(fn(complex(re, im)))
      if (!color) continue
      const at = (j * columns + i) * 4
      rgba[at] = color[0]
      rgba[at + 1] = color[1]
      rgba[at + 2] = color[2]
      rgba[at + 3] = 255
    }
  }
  return pngDataUrl(columns, rows, rgba)
}

/** The values of c for the lines of a grid over [from, to]: about `count` of them, at round numbers when they can be. */
export function gridValues(from: number, to: number, count = 10): number[] {
  const step = (to - from) / count
  return Array.from({ length: count + 1 }, (_, k) => from + k * step)
}

const CALLS = new Set(['sin', 'cos', 'tan', 'sec', 'csc', 'cot', 'sinh', 'cosh', 'tanh', 'exp', 'abs', 're', 'im', 'Log', 'Arg', 'ln', 'log', 'arg'])
const KINDS = new Set(['number', 'constant', 'symbol', 'add', 'subtract', 'multiply', 'divide', 'negate', 'power', 'root', 'call', 'apply'])

/** What in `expr` complex numbers cannot be put into, as `\arcsin`, or null when they can. */
export function notComplex(expr: Expr): string | null {
  if (!KINDS.has(expr.kind)) return expr.kind
  if (expr.kind === 'call' && !CALLS.has(expr.fn)) return `\\${expr.fn}`
  if (expr.kind === 'multiply' && expr.op === 'cross') return '\\times'
  for (const value of Object.values(expr)) {
    if (isExpr(value)) {
      const found = notComplex(value)
      if (found) return found
    }
  }
  return null
}
