import type { Value } from '../formulas/evaluate'

/**
 * Random values for the symbols of a step, to compare its sides at: two
 * expressions that differ are equal at random points only by chance, which
 * comes to nothing over a few points.
 */

/** A seeded random number generator (mulberry32), so that the same note is always checked the same way. */
export function random(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** What is known about the values a symbol takes: bounds from `x > 0` or `0 < \theta < \pi/2`. */
export interface Range {
  min?: number
  max?: number
  minClosed?: boolean
  maxClosed?: boolean
}

/** How signs are chosen for symbols without a range. */
export type Signs =
  /** Either sign, so that a step that only holds for positive values is caught. */
  | { kind: 'mixed' }
  /** Every symbol positive. */
  | { kind: 'positive' }
  /** Every symbol positive but these, which are negative. */
  | { kind: 'negative'; names: ReadonlySet<string> }

/** Whether a symbol stands for a vector: written with an arrow, a hat or in bold. */
export function isVectorName(name: string): boolean {
  return /\\(vec|hat|mathbf|boldsymbol|bm) \{/.test(name)
}

/** Constants of nature that are positive whatever else is: ħ, ε₀, μ₀. */
const POSITIVE = new Set(['\\hbar', '\\varepsilon _ { 0 }', '\\epsilon _ { 0 }', '\\mu _ { 0 }'])

function magnitude(next: () => number): number {
  // Spread over a decade either side of 1, away from 0, where steps that
  // are wrong still look right more often.
  return Math.exp(Math.log(0.25) + next() * Math.log(16))
}

function scalarValue(next: () => number, range: Range | undefined, negative: boolean): number {
  const { min, max } = range ?? {}
  if (min !== undefined && max !== undefined) return min + (0.02 + 0.96 * next()) * (max - min)
  if (min !== undefined) return min + magnitude(next)
  if (max !== undefined) return max - magnitude(next)
  return negative ? -magnitude(next) : magnitude(next)
}

/** The letter a unit vector is written with, as `x` in `\hat{\mathbf{x}}`, when it has no subscript. */
function unitLetter(name: string): string | null {
  const match = /^\\hat \{ (?:\\(?:mathbf|boldsymbol|bm) \{ )?(\\?[a-zA-Z]+)(?: \})? \}$/.exec(name) ??
    /^\\(?:mathbf|boldsymbol|bm) \{ \\hat \{ (\\?[a-zA-Z]+) \} \}$/.exec(name)
  return match ? match[1] : null
}

const CARTESIAN: Record<string, number> = { x: 0, y: 1, z: 2, i: 0, j: 1, k: 2, '\\imath': 0, '\\jmath': 1 }
const CURVED: Record<string, number> = { r: 0, '\\rho': 0, s: 0, '\\theta': 1 }
const AZIMUTH = new Set(['\\phi', '\\varphi'])

/**
 * The unit vectors of coordinates among `names`, as x̂, ŷ, ẑ or r̂, θ̂, φ̂:
 * the frame each belongs to and its axis. Those of one frame are at right
 * angles to each other, as they are in the note.
 */
function frameAxes(names: readonly string[]): Map<string, { frame: number; axis: number }> {
  const letters = new Map<string, string>()
  for (const name of names) {
    const letter = unitLetter(name)
    if (letter) letters.set(name, letter)
  }
  const present = new Set(letters.values())
  const spherical = present.has('\\theta')
  // ẑ with r̂ and φ̂ but no x̂ or ŷ: cylindrical coordinates.
  const cylindrical = !spherical && [...AZIMUTH].some((a) => present.has(a)) && !present.has('x') && !present.has('y')
  const axes = new Map<string, { frame: number; axis: number }>()
  for (const [name, letter] of letters) {
    if (letter === 'z' && cylindrical) axes.set(name, { frame: 1, axis: 2 })
    else if (letter in CARTESIAN) axes.set(name, { frame: 0, axis: CARTESIAN[letter] })
    else if (letter in CURVED) axes.set(name, { frame: 1, axis: CURVED[letter] })
    else if (AZIMUTH.has(letter)) axes.set(name, { frame: 1, axis: spherical ? 2 : 1 })
  }
  return axes
}

/** Three random vectors at right angles, of length 1. */
function frame(next: () => number): number[][] {
  const axes: number[][] = []
  while (axes.length < 3) {
    let vector = [0, 0, 0].map(() => next() * 4 - 2)
    for (const axis of axes) {
      const along = vector.reduce((sum, value, i) => sum + value * axis[i], 0)
      vector = vector.map((value, i) => value - along * axis[i])
    }
    const length = Math.hypot(...vector)
    if (length > 1e-3) axes.push(vector.map((value) => value / length))
  }
  return axes
}

/** Random values for `names`. Vectors get three components; a hat makes one of length 1. */
export function sampleValues(
  names: readonly string[],
  next: () => number,
  ranges: ReadonlyMap<string, Range>,
  signs: Signs,
  index?: number
): Map<string, Value> {
  const values = new Map<string, Value>()
  let scalars = 0
  const axes = frameAxes(names)
  const frames: number[][][] = []
  for (const name of names) {
    const axis = axes.get(name)
    if (axis) {
      frames[axis.frame] ??= frame(next)
      values.set(name, frames[axis.frame][axis.axis])
      continue
    }
    if (isVectorName(name)) {
      const vector = [0, 0, 0].map(() => next() * 4 - 2)
      if (name.includes('\\hat')) {
        const length = Math.hypot(...vector) || 1
        values.set(name, vector.map((component) => component / length))
      } else {
        values.set(name, vector)
      }
      continue
    }
    if (POSITIVE.has(name) && !ranges.has(name)) {
      values.set(name, magnitude(next))
      continue
    }
    // With either sign, the first three symbols take every way of signs in turn, so that over
    // eight points each is negative at four: a step that only holds for positive values fails at half.
    const turn = scalars++
    const negative =
      signs.kind === 'mixed'
        ? index !== undefined && turn < 3
          ? ((index >> turn) & 1) === 1
          : next() < 0.5
        : signs.kind === 'negative'
          ? signs.names.has(name)
          : false
    values.set(name, scalarValue(next, ranges.get(name), negative))
  }
  return values
}

/**
 * A random smooth function of one number, standing for a function that the
 * note names but does not define, as `F` in `F(n) = n F(n-1)`.
 */
export function randomFunction(next: () => number): (x: number) => number {
  const [a, b, c, d, k] = [0, 0, 0, 0, 0].map(() => next() * 2 - 1)
  return (x) => a + b * x + c * x * x + d * Math.sin(2 * k * x + 1)
}
