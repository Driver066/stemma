import type { Expr } from './expression'
import { symbolsIn } from './expression'

/**
 * Working out formulas with numbers: the value of an expression once its
 * symbols have values, and the value of the one symbol of an equation that
 * is left without one.
 */

export class EvalError extends Error {
  constructor(
    message: string,
    /** The symbols that had no value. */
    readonly missing: readonly string[] = []
  ) {
    super(message)
  }
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) throw new EvalError('factorial of a number that is not a whole number')
  // 171! is already more than a double can hold.
  if (n > 170) return Infinity
  let result = 1
  for (let i = 2; i <= n; i++) result *= i
  return result
}

function call(fn: string, x: number): number {
  switch (fn) {
    case 'sin': return Math.sin(x)
    case 'cos': return Math.cos(x)
    case 'tan': return Math.tan(x)
    case 'sec': return 1 / Math.cos(x)
    case 'csc': return 1 / Math.sin(x)
    case 'cot': return 1 / Math.tan(x)
    case 'arcsin': return Math.asin(x)
    case 'arccos': return Math.acos(x)
    case 'arctan': return Math.atan(x)
    case 'sinh': return Math.sinh(x)
    case 'cosh': return Math.cosh(x)
    case 'tanh': return Math.tanh(x)
    case 'ln': return Math.log(x)
    case 'log': return Math.log10(x)
    case 'exp': return Math.exp(x)
    case 'abs': return Math.abs(x)
  }
  throw new EvalError(`unknown function ${fn}`)
}

/** The value of an expression. Throws an EvalError naming the symbols without a value. */
export function evaluate(expr: Expr, values: ReadonlyMap<string, number>): number {
  const missing = symbolsIn(expr).filter((name) => !values.has(name))
  if (missing.length > 0) throw new EvalError('some symbols have no value', missing)
  return valueOf(expr, values)
}

function valueOf(expr: Expr, values: ReadonlyMap<string, number>): number {
  switch (expr.kind) {
    case 'number':
      return expr.value
    case 'constant':
      return expr.name === 'pi' ? Math.PI : Math.E
    case 'symbol':
      return values.get(expr.name) as number
    case 'add':
      return valueOf(expr.left, values) + valueOf(expr.right, values)
    case 'subtract':
      return valueOf(expr.left, values) - valueOf(expr.right, values)
    case 'multiply':
      return valueOf(expr.left, values) * valueOf(expr.right, values)
    case 'divide':
      return valueOf(expr.left, values) / valueOf(expr.right, values)
    case 'power':
      return Math.pow(valueOf(expr.base, values), valueOf(expr.exponent, values))
    case 'negate':
      return -valueOf(expr.operand, values)
    case 'factorial':
      return factorial(valueOf(expr.operand, values))
    case 'call':
      return call(expr.fn, valueOf(expr.argument, values))
    case 'root': {
      const index = valueOf(expr.index, values)
      const radicand = valueOf(expr.radicand, values)
      // An odd root of a negative number is real.
      if (radicand < 0 && Number.isInteger(index) && index % 2 === 1) return -Math.pow(-radicand, 1 / index)
      return Math.pow(radicand, 1 / index)
    }
    case 'derivative':
      throw new EvalError('a derivative has no value to work out')
    case 'integral':
      throw new EvalError('an integral has no value to work out')
    case 'sum':
      throw new EvalError('a sum has no value to work out')
    case 'nabla':
      throw new EvalError('a gradient has no value to work out')
  }
}

/** How close to zero counts as a solution, relative to the size of the sides. */
const TOLERANCE = 1e-10

/**
 * The value of `unknown` that makes the sides of an equation equal, given
 * values for every other symbol. A side that is the unknown by itself is
 * simply worked out from the other; otherwise the answer is searched for,
 * and the one nearest `guess`, which is usually positive, is returned.
 * Throws an EvalError when there is no answer to be found.
 */
export function solveFor(
  sides: readonly Expr[],
  unknown: string,
  values: ReadonlyMap<string, number>,
  guess = 1
): number {
  if (sides.length !== 2) throw new EvalError('needs an equation with two sides')
  const [left, right] = sides
  for (const [alone, other] of [
    [left, right],
    [right, left]
  ] as const) {
    if (alone.kind === 'symbol' && alone.name === unknown && !symbolsIn(other).includes(unknown)) {
      return evaluate(other, values)
    }
  }
  const missing = [...symbolsIn(left), ...symbolsIn(right)].filter(
    (name) => name !== unknown && !values.has(name)
  )
  if (missing.length > 0) throw new EvalError('some symbols have no value', [...new Set(missing)])
  if (![...symbolsIn(left), ...symbolsIn(right)].includes(unknown)) {
    throw new EvalError(`the equation does not contain the unknown`)
  }

  const f = (x: number): Residual => {
    const with_ = new Map(values).set(unknown, x)
    const l = valueOf(left, with_)
    const r = valueOf(right, with_)
    return { y: l - r, scale: Math.max(Math.abs(l), Math.abs(r)) }
  }
  return findRoot(f, guess)
}

/** How far apart the two sides of an equation are at a point, and how large they are. */
interface Residual {
  y: number
  scale: number
}

function bisect(f: (x: number) => Residual, a: number, b: number, fa: number): number {
  for (let i = 0; i < 200; i++) {
    const middle = (a + b) / 2
    const fm = f(middle).y
    if (fm === 0 || Math.abs(b - a) <= Math.abs(middle) * 1e-15) return middle
    if (Math.sign(fm) === Math.sign(fa)) {
      a = middle
      fa = fm
    } else {
      b = middle
    }
  }
  return (a + b) / 2
}

/** A zero of `f` near `guess`, found by stepping outwards on both sides until the sign changes. */
function findRoot(f: (x: number) => Residual, guess: number): number {
  const start = guess === 0 ? 1 : guess
  /** How far from the guess a point is, on a log scale; the other sign counts as far. */
  const distanceOf = (x: number): number =>
    Math.abs(Math.log(Math.abs(x / start) || 1e-300)) + (Math.sign(x) === Math.sign(start) ? 0 : 1000)
  const candidates: number[] = [start, -start]
  // Points spread out on a log scale, on both sides of zero, nearest first.
  for (let power = -12; power <= 15; power += 0.25) {
    candidates.push(10 ** power * Math.sign(start), -(10 ** power) * Math.sign(start))
  }
  candidates.push(0)
  const sorted = [...new Set(candidates)].sort((a, b) => a - b)
  let best: { x: number; distance: number } | null = null
  let previous: { x: number; y: number } | null = null
  for (const x of sorted) {
    const { y, scale } = f(x)
    if (!Number.isFinite(y)) {
      previous = null
      continue
    }
    // Close enough for the size of the sides, so that small quantities such
    // as forces of 1e-13 N are not all taken for zero.
    if (Math.abs(y) <= TOLERANCE * scale) {
      const distance = distanceOf(x)
      if (!best || distance < best.distance) best = { x, distance }
    } else if (previous && Math.sign(previous.y) !== Math.sign(y)) {
      const root = bisect(f, previous.x, x, previous.y)
      const value = f(root).y
      // A sign change across a pole is not a solution.
      if (Number.isFinite(value) && Math.abs(value) < 1e-6 * Math.max(Math.abs(previous.y), Math.abs(y))) {
        const distance = distanceOf(root)
        if (!best || distance < best.distance) best = { x: root, distance }
      }
    }
    previous = { x, y }
  }
  if (!best) throw new EvalError('no solution found')
  return best.x
}
