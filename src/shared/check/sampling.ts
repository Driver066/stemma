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
  for (const name of names) {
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
