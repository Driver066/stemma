import type { Expr } from '../formulas/expression'
import type { Condition, PlotFunction, Relation } from './read'

/**
 * Expressions as functions of their symbols' values, to be worked out
 * thousands of times while a plot is drawn. Where a value does not exist,
 * as √−1 or 1/0, the result is NaN or ±Infinity, and the curve has a gap.
 */

export type Env = Record<string, number>
export type Compiled = (env: Env) => number

export class PlotError extends Error {
  constructor(readonly near?: string) {
    super('cannot plot')
  }
}

/** The Gamma function, by Lanczos: n! is Γ(n + 1). */
function gamma(x: number): number {
  if (x < 0.5) return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x))
  const g = 7
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
  ]
  x -= 1
  let a = c[0]
  const t = x + g + 0.5
  for (let i = 1; i < g + 2; i++) a += c[i] / (x + i)
  return Math.sqrt(2 * Math.PI) * Math.pow(t, x + 0.5) * Math.exp(-t) * a
}

const CALLS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  sec: (x) => 1 / Math.cos(x),
  csc: (x) => 1 / Math.sin(x),
  cot: (x) => 1 / Math.tan(x),
  arcsin: Math.asin,
  arccos: Math.acos,
  arctan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  ln: Math.log,
  Log: Math.log,
  log: Math.log10,
  exp: Math.exp,
  abs: Math.abs,
  re: (x) => x,
  im: () => 0,
  sgn: Math.sign,
  arg: (x) => (x > 0 ? 0 : x < 0 ? Math.PI : NaN),
  Arg: (x) => (x > 0 ? 0 : x < 0 ? Math.PI : NaN)
}

/** p/q for an exponent written as a fraction of whole numbers, so that x^{1/3} is real for x < 0. */
export function fraction(expr: Expr): [number, number] | null {
  if (expr.kind === 'negate') {
    const inner = fraction(expr.operand)
    return inner && [-inner[0], inner[1]]
  }
  if (expr.kind === 'number' && Number.isInteger(expr.value)) return [expr.value, 1]
  if (expr.kind === 'divide') {
    // -1/3 is read as (-1)/3: whole numbers with their signs, over and under.
    const [top, bottom] = [fraction(expr.left), fraction(expr.right)]
    if (!top || !bottom || top[1] !== 1 || bottom[1] !== 1) return null
    const [p, q] = [top[0], bottom[0]]
    if (q !== 0) {
      // In lowest terms: x^{2/6} is the cube root of x², real for x < 0.
      const divisor = gcd(Math.abs(p), Math.abs(q))
      return [(p / divisor) * Math.sign(q), Math.abs(q) / divisor]
    }
  }
  return null
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

/** 5-point Gauss–Legendre on 24 pieces: smooth integrands come out exact enough to draw. */
const GAUSS: readonly (readonly [number, number])[] = [
  [0, 0.5688888888888889],
  [-0.5384693101056831, 0.4786286704993665],
  [0.5384693101056831, 0.4786286704993665],
  [-0.906179845938664, 0.2369268850561891],
  [0.906179845938664, 0.2369268850561891]
]

function integral(f: (x: number) => number, a: number, b: number, pieces = 24): number {
  const width = (b - a) / pieces
  let total = 0
  for (let piece = 0; piece < pieces; piece++) {
    const middle = a + (piece + 0.5) * width
    for (const [node, weight] of GAUSS) total += weight * f(middle + (node * width) / 2)
  }
  return (total * width) / 2
}

export function compile(expr: Expr, functions: ReadonlyMap<string, PlotFunction>, depth = 0): Compiled {
  if (depth > 20) throw new PlotError()
  const inner = (e: Expr): Compiled => compile(e, functions, depth)
  switch (expr.kind) {
    case 'number': {
      const value = expr.value
      return () => value
    }
    case 'constant': {
      const value = expr.name === 'pi' ? Math.PI : Math.E
      return () => value
    }
    case 'symbol': {
      const name = expr.name
      const cases = functions.get(name)?.cases
      if (cases) {
        // A function by cases: the value of the first piece whose condition holds.
        const pieces = cases.map((piece) => ({
          value: compile(piece.value, functions, depth + 1),
          when: piece.when ? compileCondition(piece.when, functions, depth + 1) : () => true
        }))
        return (env) => {
          for (const piece of pieces) if (piece.when(env)) return piece.value(env)
          return NaN
        }
      }
      return (env) => env[name] ?? NaN
    }
    case 'unit': {
      const value = expr.factor
      return () => value
    }
    case 'add': {
      const [l, r] = [inner(expr.left), inner(expr.right)]
      return (env) => l(env) + r(env)
    }
    case 'subtract': {
      const [l, r] = [inner(expr.left), inner(expr.right)]
      return (env) => l(env) - r(env)
    }
    case 'multiply': {
      const [l, r] = [inner(expr.left), inner(expr.right)]
      return (env) => l(env) * r(env)
    }
    case 'divide': {
      const [l, r] = [inner(expr.left), inner(expr.right)]
      return (env) => l(env) / r(env)
    }
    case 'negate': {
      const operand = inner(expr.operand)
      return (env) => -operand(env)
    }
    case 'power': {
      const base = inner(expr.base)
      const exact = fraction(expr.exponent)
      if (exact && exact[1] % 2 !== 0 && exact[1] !== 1) {
        // An odd root of a negative number is real.
        const [p, q] = exact
        return (env) => {
          const b = base(env)
          const size = Math.pow(Math.abs(b), p / q)
          return b < 0 && p % 2 !== 0 ? -size : size
        }
      }
      const exponent = inner(expr.exponent)
      return (env) => Math.pow(base(env), exponent(env))
    }
    case 'root': {
      const index = inner(expr.index)
      const radicand = inner(expr.radicand)
      return (env) => {
        const n = index(env)
        const value = radicand(env)
        if (value < 0 && Number.isInteger(n) && n % 2 === 1) return -Math.pow(-value, 1 / n)
        return n === 2 ? Math.sqrt(value) : Math.pow(value, 1 / n)
      }
    }
    case 'factorial': {
      const operand = inner(expr.operand)
      return (env) => {
        const n = operand(env)
        if (n > 170) return Infinity
        if (Number.isInteger(n)) {
          if (n < 0) return NaN
          let result = 1
          for (let i = 2; i <= n; i++) result *= i
          return result
        }
        return gamma(n + 1)
      }
    }
    case 'call': {
      const fn = CALLS[expr.fn]
      const argument = inner(expr.argument)
      return (env) => fn(argument(env))
    }
    case 'apply': {
      const definition = functions.get(expr.fn)
      if (!definition) throw new PlotError(expr.fn)
      const body = compile(definition.body, functions, depth + 1)
      const argument = inner(expr.argument)
      const variable = definition.variable
      return (env) => {
        const value = argument(env)
        const saved = env[variable]
        env[variable] = value
        const result = body(env)
        env[variable] = saved
        return result
      }
    }
    case 'derivative': {
      if (expr.by.kind !== 'symbol' || expr.order > 2) throw new PlotError('d')
      const of = inner(expr.of)
      const by = expr.by.name
      const order = expr.order
      return (env) => {
        const at = env[by]
        const h = 1e-4 * Math.max(1, Math.abs(at))
        const value = (x: number): number => {
          env[by] = x
          return of(env)
        }
        const result = order === 1 ? (value(at + h) - value(at - h)) / (2 * h) : (value(at + h) - 2 * value(at) + value(at - h)) / (h * h)
        env[by] = at
        return result
      }
    }
    case 'integral': {
      const { lower, upper, over } = expr
      if (!lower || !upper || over.length !== 1 || over[0].kind !== 'symbol') throw new PlotError('\\int')
      const variable = over[0].name
      const integrand = inner(expr.integrand)
      const [low, high] = [inner(lower), inner(upper)]
      return (env) => {
        const saved = env[variable]
        const result = integral(
          (x) => {
            env[variable] = x
            return integrand(env)
          },
          low(env),
          high(env)
        )
        env[variable] = saved
        return result
      }
    }
    case 'sum':
      throw new PlotError('\\sum')
    case 'nabla':
      throw new PlotError('\\nabla')
  }
}

/** Whether `a relation b` holds; never where either has no value. */
export function holds(a: number, relation: Relation, b: number): boolean {
  switch (relation) {
    case '<':
      return a < b
    case '<=':
      return a <= b
    case '>':
      return a > b
    case '>=':
      return a >= b
    case '=':
      return a === b
    case '!=':
      return a !== b && !Number.isNaN(a) && !Number.isNaN(b)
  }
}

/** A condition, as `0 \le x < 1`, as a test of the symbols' values. */
export function compileCondition(condition: Condition, functions: ReadonlyMap<string, PlotFunction>, depth = 0): (env: Env) => boolean {
  const sides = condition.sides.map((side) => compile(side, functions, depth))
  const { relations } = condition
  return (env) => {
    let left = sides[0](env)
    for (let i = 0; i < relations.length; i++) {
      const right = sides[i + 1](env)
      if (!holds(left, relations[i], right)) return false
      left = right
    }
    return true
  }
}
