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
    case 'ln':
    case 'Log': return Math.log(x)
    case 'log': return Math.log10(x)
    case 'exp': return Math.exp(x)
    case 'abs': return Math.abs(x)
    // On real numbers: the real part is the number, and the argument 0 or π.
    case 're': return x
    case 'im': return 0
    case 'sgn': return Math.sign(x)
    case 'arg':
    case 'Arg':
      if (x === 0) throw new EvalError('the argument of 0')
      return x > 0 ? 0 : Math.PI
  }
  throw new EvalError(`unknown function ${fn}`)
}

/** A vector, given by its components. */
export type Vector = readonly number[]

/** What an expression is worth: a number, or a vector for formulas such as `\vec{L} = \vec{r} \times \vec{p}`. */
export type Value = number | Vector

export function isVector(value: Value): value is Vector {
  return typeof value !== 'number'
}

/** The length of a vector. */
export function norm(vector: Vector): number {
  return Math.hypot(...vector)
}

/** The vector with as many components as `size`, the missing ones zero. */
function padded(vector: Vector, size: number): number[] {
  return Array.from({ length: size }, (_, i) => vector[i] ?? 0)
}

function componentwise(a: Vector, b: Vector, op: (x: number, y: number) => number): Vector {
  const size = Math.max(a.length, b.length)
  const [x, y] = [padded(a, size), padded(b, size)]
  return x.map((value, i) => op(value, y[i]))
}

function dot(a: Vector, b: Vector): number {
  return componentwise(a, b, (x, y) => x * y).reduce((sum, value) => sum + value, 0)
}

/** The cross product; vectors in the plane are taken as lying in the xy-plane of space. */
function cross(a: Vector, b: Vector): Vector {
  if (a.length > 3 || b.length > 3) throw new EvalError('a cross product needs vectors in space')
  // Two vectors on one line: their cross product is zero.
  if (a.length === 1 && b.length === 1) return [0]
  const [a1, a2, a3] = padded(a, 3)
  const [b1, b2, b3] = padded(b, 3)
  return [a2 * b3 - a3 * b2, a3 * b1 - a1 * b3, a1 * b2 - a2 * b1]
}

function scalar(value: Value, what: string): number {
  if (isVector(value)) throw new EvalError(`${what} of a vector`)
  return value
}

/** Functions of one number, by name, for the functions a note applies, as `F` in `F(n)`. */
export type Functions = ReadonlyMap<string, (x: number) => number>

/** The value of an expression that is a number. Throws an EvalError naming the symbols without a value. */
export function evaluate(expr: Expr, values: ReadonlyMap<string, Value>, functions?: Functions): number {
  return scalar(evaluateValue(expr, values, functions), 'the value')
}

/** The value of an expression, a number or a vector. Throws an EvalError naming the symbols without a value. */
export function evaluateValue(expr: Expr, values: ReadonlyMap<string, Value>, functions?: Functions): Value {
  const missing = symbolsIn(expr).filter((name) => !values.has(name))
  if (missing.length > 0) throw new EvalError('some symbols have no value', missing)
  return valueOf(expr, values, functions)
}

/** Nodes and weights of the 5-point Gauss–Legendre rule on [-1, 1]. */
const GAUSS: readonly (readonly [number, number])[] = [
  [0, 0.5688888888888889],
  [-0.5384693101056831, 0.4786286704993665],
  [0.5384693101056831, 0.4786286704993665],
  [-0.906179845938664, 0.2369268850561891],
  [0.906179845938664, 0.2369268850561891]
]

/** The integral of `f` from `a` to `b`, by Gauss–Legendre on equal pieces: exact enough for smooth integrands. */
export function integrate(f: (x: number) => number, a: number, b: number, pieces = 32): number {
  const width = (b - a) / pieces
  let total = 0
  for (let piece = 0; piece < pieces; piece++) {
    const middle = a + (piece + 0.5) * width
    for (const [node, weight] of GAUSS) total += weight * f(middle + (node * width) / 2)
  }
  return (total * width) / 2
}

/**
 * The integral of `f` from `a` to `b`, with the pieces doubled until the
 * result settles. An integrand that blows up at an end, as `1/\\sqrt{x}` at
 * 0, does not settle: its value is not given rather than given wrong.
 */
function settledIntegral(f: (x: number) => number, a: number, b: number): number {
  let previous = integrate(f, a, b, 32)
  for (let pieces = 64; pieces <= 512; pieces *= 2) {
    const next = integrate(f, a, b, pieces)
    if (Math.abs(next - previous) <= 1e-9 * Math.max(1, Math.abs(next))) return next
    previous = next
  }
  throw new EvalError('this integral does not settle to a number')
}

function product(left: Value, right: Value, op: 'dot' | 'cross' | undefined): Value {
  if (!isVector(left) && !isVector(right)) return left * right
  if (!isVector(left)) return (right as Vector).map((value) => left * value)
  if (!isVector(right)) return left.map((value) => value * right)
  return op === 'cross' ? cross(left, right) : dot(left, right)
}

/** The most terms a sum or product with bounds is worked out with, one by one. */
const MOST_TERMS = 100000
/** How deep in sums the one being worked out is, and how many terms those around it have worked out so far. */
let sumDepth = 0
let sumTerms = 0

function valueOf(expr: Expr, values: ReadonlyMap<string, Value>, functions?: Functions): Value {
  const number = (inner: Expr, what: string): number => scalar(valueOf(inner, values, functions), what)
  const valueOf_ = (inner: Expr): Value => valueOf(inner, values, functions)
  switch (expr.kind) {
    case 'number':
      return expr.value
    case 'constant':
      return expr.name === 'pi' ? Math.PI : Math.E
    case 'symbol':
      return values.get(expr.name) as Value
    case 'add':
    case 'subtract': {
      const sign = expr.kind === 'add' ? 1 : -1
      const left = valueOf_(expr.left)
      const right = valueOf_(expr.right)
      if (!isVector(left) && !isVector(right)) return left + sign * right
      if (isVector(left) && isVector(right)) return componentwise(left, right, (x, y) => x + sign * y)
      throw new EvalError('a vector added to a number')
    }
    case 'multiply':
      return product(valueOf_(expr.left), valueOf_(expr.right), expr.op)
    case 'divide': {
      const left = valueOf_(expr.left)
      const right = number(expr.right, 'division by')
      return isVector(left) ? left.map((value) => value / right) : left / right
    }
    case 'power': {
      const base = valueOf_(expr.base)
      const exponent = number(expr.exponent, 'a power')
      if (!isVector(base)) return Math.pow(base, exponent)
      // v^2 is v · v.
      if (exponent === 2) return dot(base, base)
      throw new EvalError('a power of a vector')
    }
    case 'negate': {
      const operand = valueOf_(expr.operand)
      return isVector(operand) ? operand.map((value) => -value) : -operand
    }
    case 'factorial':
      return factorial(number(expr.operand, 'a factorial'))
    case 'call': {
      const argument = valueOf_(expr.argument)
      // |v| is the length of v.
      if (isVector(argument) && expr.fn === 'abs') return norm(argument)
      return call(expr.fn, scalar(argument, expr.fn))
    }
    case 'root': {
      const index = number(expr.index, 'a root')
      const radicand = number(expr.radicand, 'a root')
      // An odd root of a negative number is real.
      if (radicand < 0 && Number.isInteger(index) && index % 2 === 1) return -Math.pow(-radicand, 1 / index)
      return Math.pow(radicand, 1 / index)
    }
    case 'derivative':
      throw new EvalError('a derivative has no value to work out')
    case 'integral': {
      const { lower, upper, over } = expr
      if (!lower || !upper || over[0].kind !== 'symbol') throw new EvalError('an integral has no value to work out')
      const variable = over[0].name
      const f = (x: number): number =>
        scalar(valueOf(expr.integrand, new Map(values).set(variable, x), functions), 'an integral')
      return settledIntegral(f, number(lower, 'a limit'), number(upper, 'a limit'))
    }
    case 'apply': {
      const fn = functions?.get(expr.fn)
      if (!fn) throw new EvalError(`unknown function ${expr.fn}`)
      return fn(number(expr.argument, expr.fn))
    }
    case 'sum': {
      const { index, lower, upper } = expr
      if (!index || !lower || !upper || index.kind !== 'symbol') throw new EvalError('a sum has no value to work out')
      const from = number(lower, 'a bound')
      const to = number(upper, 'a bound')
      if (!Number.isInteger(from) || !Number.isInteger(to)) throw new EvalError('a sum with bounds that are not whole numbers')
      if (to - from > MOST_TERMS) throw new EvalError('a sum of too many terms')
      // Sums in sums count together, so that one of 10^5 terms in another stops.
      if (sumDepth === 0) sumTerms = 0
      sumDepth++
      try {
        let total: Value = expr.product ? 1 : 0
        for (let k = from; k <= to; k++) {
          if (++sumTerms > MOST_TERMS) throw new EvalError('a sum of too many terms')
          const term = valueOf(expr.term, new Map(values).set(index.name, k), functions)
          if (expr.product) total = product(total, term, undefined)
          else if (!isVector(total) && !isVector(term)) total += term
          else if (isVector(total) && isVector(term)) total = componentwise(total, term, (x, y) => x + y)
          else if (k === from) total = term
          else throw new EvalError('a vector added to a number')
        }
        return total
      } finally {
        sumDepth--
      }
    }
    case 'nabla':
      throw new EvalError('a gradient has no value to work out')
    case 'unit':
      return expr.factor
  }
}

/** How close to zero counts as a solution, relative to the size of the sides. */
const TOLERANCE = 1e-10

/** How far apart two values are, and how large they are. */
function difference(l: Value, r: Value): { distance: number; scale: number } {
  if (!isVector(l) && !isVector(r)) return { distance: Math.abs(l - r), scale: Math.max(Math.abs(l), Math.abs(r)) }
  if (isVector(l) && isVector(r)) {
    return { distance: norm(componentwise(l, r, (x, y) => x - y)), scale: Math.max(norm(l), norm(r)) }
  }
  throw new EvalError('a vector equal to a number')
}

/**
 * The value of `unknown` that makes the sides of an equation equal, given
 * values for every other symbol. A side that is the unknown by itself is
 * simply worked out from the other. Otherwise a number is searched for, and
 * the one nearest `guess`, which is usually positive, is returned; when
 * `size` is given the unknown is a vector with that many components, found
 * for equations that are linear in it, such as `\vec{F} = m\vec{a}`.
 * Throws an EvalError when there is no answer to be found.
 */
export function solveFor(
  sides: readonly Expr[],
  unknown: string,
  values: ReadonlyMap<string, Value>,
  guess = 1,
  size?: number
): Value {
  if (sides.length !== 2) throw new EvalError('needs an equation with two sides')
  const [left, right] = sides
  for (const [alone, other] of [
    [left, right],
    [right, left]
  ] as const) {
    if (alone.kind === 'symbol' && alone.name === unknown && !symbolsIn(other).includes(unknown)) {
      return evaluateValue(other, values)
    }
  }
  const missing = [...symbolsIn(left), ...symbolsIn(right)].filter(
    (name) => name !== unknown && !values.has(name)
  )
  if (missing.length > 0) throw new EvalError('some symbols have no value', [...new Set(missing)])
  if (![...symbolsIn(left), ...symbolsIn(right)].includes(unknown)) {
    throw new EvalError(`the equation does not contain the unknown`)
  }

  const sidesAt = (x: Value): [Value, Value] => {
    const with_ = new Map(values).set(unknown, x)
    return [valueOf(left, with_), valueOf(right, with_)]
  }
  if (size !== undefined) return solveLinear(sidesAt, size)

  const [l0, r0] = sidesAt(guess)
  if (!isVector(l0) && !isVector(r0)) {
    return findRoot((x) => {
      const [l, r] = sidesAt(x) as [number, number]
      return { y: l - r, scale: Math.max(Math.abs(l), Math.abs(r)) }
    }, guess)
  }
  // A number that makes two vectors equal, as m in F = m a: it makes one
  // pair of components equal, and then the others must agree too.
  const components = Math.max(isVector(l0) ? l0.length : 0, isVector(r0) ? r0.length : 0)
  const component = (value: Value, i: number): number => (isVector(value) ? (value[i] ?? 0) : NaN)
  for (let i = 0; i < components; i++) {
    let x: number
    try {
      x = findRoot((at) => {
        const [l, r] = sidesAt(at)
        const [a, b] = [component(l, i), component(r, i)]
        return { y: a - b, scale: Math.max(Math.abs(a), Math.abs(b)) }
      }, guess)
    } catch (error) {
      if (error instanceof EvalError) continue
      throw error
    }
    const { distance, scale } = difference(...sidesAt(x))
    if (distance <= 1e-9 * scale) return x
  }
  throw new EvalError('no solution found')
}

/**
 * The vector that makes the sides equal, for an equation that is linear in
 * it: the difference of the sides at zero and at each unit vector gives a
 * system of equations, solved by least squares and then checked.
 */
function solveLinear(sidesAt: (x: Value) => [Value, Value], size: number): Vector {
  const residual = (x: Vector): number[] => {
    const [l, r] = sidesAt(x)
    if (!isVector(l) || !isVector(r)) throw new EvalError('a vector equal to a number')
    return padded(componentwise(l, r, (a, b) => a - b), Math.max(size, l.length, r.length))
  }
  const zero = residual(new Array(size).fill(0))
  // Newton steps: the first from zero with unit probes, then from the answer
  // so far with probes as large as it, so that an answer far larger than 1
  // is not lost to rounding in the differences.
  let x: number[] = new Array(size).fill(0)
  for (let step = 0; step < 4; step++) {
    const here = residual(x)
    const probe = Math.max(1, norm(x))
    const columns = Array.from({ length: size }, (_, j) => {
      const moved = x.map((value, i) => (i === j ? value + probe : value))
      return residual(moved).map((value, i) => (value - (here[i] ?? 0)) / probe)
    })
    // Normal equations: (JᵀJ) dx = -Jᵀ r.
    const matrix = columns.map((a) => columns.map((b) => dot(a, b)))
    const rhs = columns.map((a) => -dot(a, here))
    const dx = gaussianSolve(matrix, rhs)
    if (!dx) throw new EvalError('more than one solution')
    x = x.map((value, i) => value + dx[i])
    const { distance, scale } = difference(...sidesAt(x))
    if (distance <= 1e-9 * Math.max(scale, norm(zero))) return x
  }
  throw new EvalError('no solution found')
}

/** Solves a small linear system; null when it has no single solution. */
function gaussianSolve(matrix: number[][], rhs: number[]): number[] | null {
  const n = rhs.length
  const a = matrix.map((row, i) => [...row, rhs[i]])
  const largest = Math.max(...matrix.flat().map(Math.abs), 0)
  for (let col = 0; col < n; col++) {
    let pivot = col
    for (let row = col + 1; row < n; row++) if (Math.abs(a[row][col]) > Math.abs(a[pivot][col])) pivot = row
    if (Math.abs(a[pivot][col]) <= 1e-12 * largest || largest === 0) return null
    ;[a[col], a[pivot]] = [a[pivot], a[col]]
    for (let row = 0; row < n; row++) {
      if (row === col) continue
      const factor = a[row][col] / a[col][col]
      for (let k = col; k <= n; k++) a[row][k] -= factor * a[col][k]
    }
  }
  return a.map((row, i) => row[n] / row[i])
}

/** How far apart the two sides of an equation are at a point, and how large they are. */
export interface Residual {
  y: number
  scale: number
  /** How far rounding may have put `y` from its value, as `rounding` gives it: a root the sides only touch is no further from 0. */
  rounding?: number
}

/**
 * How far rounding may have put the value of `expr` at `values` from its own: a bound, carried through each
 * operation. What is left of a zero, as of `x^2 - 2.4x + 1.44` at 1.2, is within it; `(x - 2)^2 + 10^{-12}` is not.
 */
export function rounding(expr: Expr, values: ReadonlyMap<string, Value>): number {
  return carried(expr, values).error
}

function carried(expr: Expr, values: ReadonlyMap<string, Value>): { value: number; error: number } {
  const own = (value: number): number => EPSILON * Math.abs(value)
  const plain = (): { value: number; error: number } => {
    const value = valueOf(expr, values)
    return isVector(value) ? { value: NaN, error: NaN } : { value, error: own(value) }
  }
  switch (expr.kind) {
    case 'add':
    case 'subtract': {
      const [l, r] = [carried(expr.left, values), carried(expr.right, values)]
      const value = expr.kind === 'add' ? l.value + r.value : l.value - r.value
      return { value, error: l.error + r.error + own(value) }
    }
    case 'multiply': {
      if (expr.op) return plain()
      const [l, r] = [carried(expr.left, values), carried(expr.right, values)]
      const value = l.value * r.value
      return { value, error: Math.abs(l.value) * r.error + Math.abs(r.value) * l.error + own(value) }
    }
    case 'divide': {
      const [l, r] = [carried(expr.left, values), carried(expr.right, values)]
      const value = l.value / r.value
      return { value, error: (l.error + Math.abs(value) * r.error) / Math.abs(r.value) + own(value) }
    }
    case 'negate': {
      const inner = carried(expr.operand, values)
      return { value: -inner.value, error: inner.error }
    }
    case 'power': {
      const exponent = valueOf(expr.exponent, values)
      if (isVector(exponent)) return plain()
      const base = carried(expr.base, values)
      const value = base.value ** exponent
      if (base.value === 0 && exponent < 1) return plain()
      const slope = Math.abs(exponent) * Math.abs(base.value) ** (exponent - 1)
      return { value, error: slope * base.error + own(value) + carried(expr.exponent, values).error * Math.abs(value * Math.log(Math.abs(base.value) || 1)) }
    }
    case 'call': {
      const inner = carried(expr.argument, values)
      const at = (x: number): Value => valueOf({ ...expr, argument: { kind: 'number', value: x } }, values)
      const value = at(inner.value)
      if (isVector(value)) return plain()
      const h = Math.max(Math.abs(inner.value) * 1e-6, 1e-12)
      const [up, down] = [at(inner.value + h), at(inner.value - h)]
      const slope = isVector(up) || isVector(down) ? NaN : Math.abs((up - down) / (2 * h))
      return { value, error: slope * inner.error + own(value) * 4 }
    }
    default:
      return plain()
  }
}

/** The spacing of doubles near 1. */
const EPSILON = 2 ** -52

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
export function findRoot(f: (x: number) => Residual, guess: number): number {
  const found = rootsNear(f, guess)
  if (found.length === 0) throw new EvalError('no solution found')
  return found.reduce((best, each) => (each.distance < best.distance ? each : best)).x
}

/**
 * Every real value of `unknown` that makes the two sides of an equation equal, from least to greatest, as
 * `2 - \\sqrt{2}` and `2 + \\sqrt{2}` of `x^2 - 4x + 2 = 0`: those `solveFor` chooses from. Throws as it does.
 */
export function solveForAll(sides: readonly Expr[], unknown: string, values: ReadonlyMap<string, Value>, guess = 1): number[] {
  const { roots, unsure } = solveForEvery(sides, unknown, values, guess)
  if (!roots.length && unsure) throw new EvalError('could not determine solution set')
  return roots
}

/**
 * As `solveForAll`, and whether the list may not be all: where the sides come near zero between steps, as of
 * roots close together, roots closer still could be missed.
 */
export function solveForEvery(
  sides: readonly Expr[],
  unknown: string,
  values: ReadonlyMap<string, Value>,
  guess = 1
): { roots: number[]; unsure: boolean } {
  const single = (): { roots: number[]; unsure: boolean } => {
    const one = solveFor(sides, unknown, values, guess)
    return { roots: typeof one === 'number' ? [one] : [], unsure: false }
  }
  if (sides.length !== 2) return single()
  const [left, right] = sides
  const named = [...symbolsIn(left), ...symbolsIn(right)]
  if (!named.includes(unknown) || named.some((name) => name !== unknown && !values.has(name))) return single()
  if (sides.some((side, i) => side.kind === 'symbol' && side.name === unknown && !symbolsIn(sides[1 - i]).includes(unknown))) return single()
  const residual = (x: number): Residual => {
    const at = new Map(values).set(unknown, x)
    const [l, r] = [valueOf(left, at), valueOf(right, at)]
    if (isVector(l) || isVector(r)) return { y: NaN, scale: 0 }
    return { y: l - r, scale: Math.max(Math.abs(l), Math.abs(r)), rounding: rounding(left, at) + rounding(right, at) }
  }
  const at = new Map(values).set(unknown, guess)
  if (isVector(valueOf(left, at)) || isVector(valueOf(right, at))) return single()
  // More finely than solveFor steps, so that roots close together, as 2 and 3, are told apart.
  const roots: number[] = []
  const found = rootsNear(residual, guess, 1 / 16, true)
  for (const { x } of [...found].sort((a, b) => a.x - b.x)) {
    const last = roots.at(-1)
    if (last === undefined || Math.abs(x - last) > 1e-6 * Math.max(Math.abs(x), Math.abs(last), 1e-12)) roots.push(x)
  }
  // One lucky sample is not the solution set of an identity or a periodic equation.
  // Let symbolic solving distinguish these from a finite set or an empty set.
  if (roots.length > MOST_SOLUTIONS) return { roots: [], unsure: true }
  return roots.length > 0 ? { roots, unsure: found.some((each) => each.unsure) } : single()
}

/** The most solutions written out for one unknown, as the four of a polynomial of degree 4. */
const MOST_SOLUTIONS = 4

/** The zeros of `f`, stepping out from `guess` on a log scale on both sides of 0, each with how far it is from `guess`. */
function rootsNear(f: (x: number) => Residual, guess: number, step = 0.25, every = false): { x: number; distance: number; unsure?: true }[] {
  const start = guess === 0 ? 1 : guess
  /** How far from the guess a point is, on a log scale; the other sign counts as far. */
  const distanceOf = (x: number): number =>
    Math.abs(Math.log(Math.abs(x / start) || 1e-300)) + (Math.sign(x) === Math.sign(start) ? 0 : 1000)
  const candidates: number[] = [start, -start]
  // Points spread out on a log scale, on both sides of zero, nearest first.
  for (let power = -12; power <= 15; power += step) {
    candidates.push(10 ** power * Math.sign(start), -(10 ** power) * Math.sign(start))
  }
  candidates.push(0)
  const sorted = [...new Set(candidates)].sort((a, b) => a - b)
  const found: { x: number; distance: number; unsure?: true }[] = []
  let previous: { x: number; y: number } | null = null
  let before: { x: number; y: number } | null = null
  let dips = 0
  for (const x of sorted) {
    const { y, scale } = f(x)
    if (!Number.isFinite(y)) {
      previous = null
      before = null
      continue
    }
    // A root the sides touch without crossing, as 2 of `(x - 2)^2 (x - 3) = 0`: |y| dips between grid points
    // with no change of sign. Where it dips to nothing but rounding of the terms, a root is there.
    // Only where every root is wanted, and not without end, as for `\sin x`: one root is found quickly.
    if (every && dips < MOST_DIPS && before && previous && Math.abs(previous.y) < Math.abs(before.y) && Math.abs(previous.y) < Math.abs(y)) {
      if (Math.sign(before.y) === Math.sign(previous.y) && Math.sign(previous.y) === Math.sign(y)) {
        dips++
        const touch = lowest(f, before.x, x)
        const { y: value, rounding: error } = f(touch)
        // Nothing but rounding: a minimum above zero, however small, is no root.
        const touches = error !== undefined && Number.isFinite(value) && Number.isFinite(error) && Math.abs(value) <= TOUCHING * error
        if (touches || (Number.isFinite(value) && Math.sign(value) !== Math.sign(previous.y))) {
          // Or two roots close together, as 2 and 2.01 of `(x - 2)(x - 2.01)(x - 4) = 0`, whose changes of sign
          // the grid steps over: looked for more finely. Roots closer still may be missed, so these are unsure.
          const crossed: number[] = []
          let last: { x: number; y: number } | null = null
          for (let i = 0; i <= FINER; i++) {
            const at = before.x + ((x - before.x) * i) / FINER
            const here = f(at).y
            if (!Number.isFinite(here)) {
              last = null
              continue
            }
            if (here === 0) crossed.push(at)
            else if (last && last.y !== 0 && Math.sign(last.y) !== Math.sign(here)) {
              const root = bisect(f, last.x, at, last.y)
              const value = f(root).y
              // As below: a change of sign across a pole is not a solution.
              if (Number.isFinite(value) && Math.abs(value) < 1e-6 * Math.max(Math.abs(last.y), Math.abs(here))) crossed.push(root)
            }
            last = { x: at, y: here }
          }
          for (const root of crossed.length > 0 ? crossed : touches ? [touch] : []) {
            found.push({ x: root, distance: distanceOf(root), unsure: true })
          }
        }
      }
    }
    before = previous
    // Close enough for the size of the sides, so that small quantities such
    // as forces of 1e-13 N are not all taken for zero.
    if (Math.abs(y) <= TOLERANCE * scale) {
      found.push({ x, distance: distanceOf(x) })
      before = null
    } else if (previous && Math.sign(previous.y) !== Math.sign(y)) {
      const root = bisect(f, previous.x, x, previous.y)
      const value = f(root).y
      // A sign change across a pole is not a solution.
      if (Number.isFinite(value) && Math.abs(value) < 1e-6 * Math.max(Math.abs(previous.y), Math.abs(y))) {
        found.push({ x: root, distance: distanceOf(root) })
      }
    }
    previous = { x, y }
  }
  // For x^2 + 1 = 1, a whole run of samples around zero is within tolerance. Count that run as
  // one root at zero, not many solutions with a small positive sample chosen in their place.
  if (every && found.length > MOST_SOLUTIONS && f(0).y === 0) {
    const hits = new Set(found.map((root) => root.x))
    let first = sorted.indexOf(0)
    let last = first
    while (first > 0 && hits.has(sorted[first - 1])) first--
    while (last + 1 < sorted.length && hits.has(sorted[last + 1])) last++
    if (first > 0 && last + 1 < sorted.length && first < last) {
      const outside = found.filter(({ x }) => x < sorted[first] || x > sorted[last])
      return [...outside, { x: 0, distance: distanceOf(0), unsure: true }]
    }
  }
  return found
}

/** How many steps a grid step where roots may be close together is looked at in. */
const FINER = 512

/** How many dips toward zero are looked at more closely: more are of an equation with many roots, kept to one. */
const MOST_DIPS = 8

/** How many times what rounding may leave a root the sides touch may be from 0. */
const TOUCHING = 100

/** Where |f| is least between `a` and `b`, by golden-section search. */
function lowest(f: (x: number) => Residual, a: number, b: number): number {
  const ratio = (Math.sqrt(5) - 1) / 2
  let [low, high] = [a, b]
  for (let i = 0; i < 200 && high - low > 1e-15 * Math.max(Math.abs(low), Math.abs(high), 1e-300); i++) {
    const left = high - ratio * (high - low)
    const right = low + ratio * (high - low)
    if (Math.abs(f(left).y) < Math.abs(f(right).y)) high = right
    else low = left
  }
  return (low + high) / 2
}
