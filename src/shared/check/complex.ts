import { EvalError } from '../formulas/evaluate'
import type { Expr, FunctionName } from '../formulas/expression'

/**
 * Working out math with complex numbers, for checking the working of
 * complex analysis.
 *
 * Functions with branches are worked out on one branch: the principal one,
 * with the argument in (−π, π], or the one a note chose, as
 * `0 < \arg z \le 2\pi`. Which of them may take other values is noted, so
 * that a step whose sides differ only by a choice of branch, as
 * `\log(z w) = \log z + \log w`, is told apart from a wrong one.
 */

export interface Complex {
  re: number
  im: number
}

export const complex = (re: number, im = 0): Complex => ({ re, im })

const I = complex(0, 1)
const ONE = complex(1)

export function add(a: Complex, b: Complex): Complex {
  return complex(a.re + b.re, a.im + b.im)
}

export function subtract(a: Complex, b: Complex): Complex {
  return complex(a.re - b.re, a.im - b.im)
}

export function multiply(a: Complex, b: Complex): Complex {
  return complex(a.re * b.re - a.im * b.im, a.re * b.im + a.im * b.re)
}

export function divide(a: Complex, b: Complex): Complex {
  const size = b.re * b.re + b.im * b.im
  if (size === 0) throw new EvalError('division by zero')
  return complex((a.re * b.re + a.im * b.im) / size, (a.im * b.re - a.re * b.im) / size)
}

export function modulus(a: Complex): number {
  return Math.hypot(a.re, a.im)
}

const conjugate = (a: Complex): Complex => complex(a.re, -a.im)
const scale = (a: Complex, k: number): Complex => complex(a.re * k, a.im * k)

function exp(a: Complex): Complex {
  const size = Math.exp(a.re)
  return complex(size * Math.cos(a.im), size * Math.sin(a.im))
}

/** Where the arguments of a branch start: they are in (start, start + 2π]. */
export type Branch = number

/** The principal branch, with the argument in (−π, π]. */
export const PRINCIPAL: Branch = -Math.PI

/** The argument of `a` in (start, start + 2π]. */
function argument(a: Complex, start: Branch): number {
  if (a.re === 0 && a.im === 0) throw new EvalError('the argument of 0')
  let angle = Math.atan2(a.im, a.re)
  while (angle <= start) angle += 2 * Math.PI
  while (angle > start + 2 * Math.PI) angle -= 2 * Math.PI
  return angle
}

function log(a: Complex, start: Branch): Complex {
  return complex(Math.log(modulus(a)), argument(a, start))
}

function sin(a: Complex): Complex {
  return complex(Math.sin(a.re) * Math.cosh(a.im), Math.cos(a.re) * Math.sinh(a.im))
}

function cos(a: Complex): Complex {
  return complex(Math.cos(a.re) * Math.cosh(a.im), -Math.sin(a.re) * Math.sinh(a.im))
}

function sinh(a: Complex): Complex {
  return scale(subtract(exp(a), exp(scale(a, -1))), 0.5)
}

function cosh(a: Complex): Complex {
  return scale(add(exp(a), exp(scale(a, -1))), 0.5)
}

/** A whole number, if `a` is one. */
function whole(a: Complex): number | null {
  return a.im === 0 && Number.isInteger(a.re) ? a.re : null
}

function integerPower(base: Complex, n: number): Complex {
  if (Math.abs(n) > 1000) throw new EvalError('too large a power')
  let result = ONE
  for (let i = 0; i < Math.abs(n); i++) result = multiply(result, base)
  return n < 0 ? divide(ONE, result) : result
}

/** How math is worked out: the branch of the functions that have many, and what was met on the way. */
export interface ComplexContext {
  /** The branch of `\log`, `\arg` and powers: the principal one unless the note chose another. */
  branch: Branch
  /** Set when a function with many values was worked out on one branch it did not choose. */
  multivalued: boolean
  /** Which of them: logarithms and arguments, whose branches differ by adding 2πik or 2πk. */
  logs?: boolean
  /** Powers, whose branches differ by a factor that is a root of unity. */
  powers?: boolean
}

/**
 * The conjugate of what it is applied to, as a function no LaTeX names: put
 * in for `\overline{z}` when z is replaced by more than a symbol.
 */
export const CONJUGATE = 'conj' as FunctionName

/** The symbol a bar or line over it conjugates, as `z` for `\overline { z }`. */
export function conjugated(name: string): string | null {
  const match = /^\\(?:overline|bar) \{ (.*) \}$/.exec(name)
  return match ? match[1] : null
}

/** The value of `expr` with complex values for its symbols; `i` is the imaginary unit. */
export function evaluateComplex(expr: Expr, values: ReadonlyMap<string, Complex>, context: ComplexContext): Complex {
  const value = (inner: Expr): Complex => evaluateComplex(inner, values, context)
  switch (expr.kind) {
    case 'number':
      return complex(expr.value)
    case 'constant':
      return complex(expr.name === 'pi' ? Math.PI : Math.E)
    case 'symbol': {
      const known = values.get(expr.name)
      if (known) return known
      if (expr.name === 'i') return I
      const under = conjugated(expr.name)
      const inner = under === null ? undefined : values.get(under)
      if (inner) return conjugate(inner)
      throw new EvalError('some symbols have no value', [expr.name])
    }
    case 'add':
      return add(value(expr.left), value(expr.right))
    case 'subtract':
      return subtract(value(expr.left), value(expr.right))
    case 'multiply':
      if (expr.op === 'cross') throw new EvalError('a cross product of complex numbers')
      return multiply(value(expr.left), value(expr.right))
    case 'divide':
      return divide(value(expr.left), value(expr.right))
    case 'negate':
      return scale(value(expr.operand), -1)
    case 'power': {
      const exponent = value(expr.exponent)
      // e^{w} has one value.
      if (expr.base.kind === 'constant' && expr.base.name === 'e') return exp(exponent)
      const base = value(expr.base)
      const n = whole(exponent)
      if (n !== null) return integerPower(base, n)
      if (base.re === 0 && base.im === 0) {
        if (exponent.re > 0) return complex(0)
        throw new EvalError('0 to a power that is not positive')
      }
      context.multivalued = true
      context.powers = true
      return exp(multiply(exponent, log(base, context.branch)))
    }
    case 'root': {
      // `\sqrt` and `\sqrt[n]` are the principal roots.
      const index = whole(value(expr.index))
      if (index === null || index === 0) throw new EvalError('a root that is not of a whole order')
      const radicand = value(expr.radicand)
      if (radicand.re === 0 && radicand.im === 0) return complex(0)
      return exp(divide(log(radicand, PRINCIPAL), complex(index)))
    }
    case 'factorial': {
      const n = whole(value(expr.operand))
      if (n === null || n < 0 || n > 170) throw new EvalError('factorial of a number that is not a whole number')
      let result = 1
      for (let k = 2; k <= n; k++) result *= k
      return complex(result)
    }
    case 'call': {
      const x = value(expr.argument)
      switch (expr.fn) {
        case 'sin': return sin(x)
        case 'cos': return cos(x)
        case 'tan': return divide(sin(x), cos(x))
        case 'sec': return divide(ONE, cos(x))
        case 'csc': return divide(ONE, sin(x))
        case 'cot': return divide(cos(x), sin(x))
        case 'sinh': return sinh(x)
        case 'cosh': return cosh(x)
        case 'tanh': return divide(sinh(x), cosh(x))
        case 'exp': return exp(x)
        case 'abs': return complex(modulus(x))
        case 're': return complex(x.re)
        case 'im': return complex(x.im)
        case 'Log': return log(x, PRINCIPAL)
        case 'Arg': return complex(argument(x, PRINCIPAL))
        case 'ln':
        case 'log':
          if (context.branch === PRINCIPAL) context.multivalued = context.logs = true
          return log(x, context.branch)
        case 'arg':
          if (context.branch === PRINCIPAL) context.multivalued = context.logs = true
          return complex(argument(x, context.branch))
        case CONJUGATE:
          return conjugate(x)
      }
      throw new EvalError(`${expr.fn} of a complex number`)
    }
    default:
      throw new EvalError(`${expr.kind} with complex numbers`)
  }
}

/**
 * Whether `left` and `right` may differ only by a choice of branch: by
 * 2πik, as logarithms do, by 2πk, as arguments do, or by a factor that is
 * a root of unity, as powers do. `kinds` says which of these the math
 * worked out could have: a sign error in `\log z = -\log z` is no branch.
 */
export function differByBranch(left: Complex, right: Complex, tol: number, kinds: { logs?: boolean; powers?: boolean } = { logs: true, powers: true }): boolean {
  const near = (x: number): boolean => Math.abs(x - Math.round(x)) <= Math.max(tol, 1e-7) * Math.max(1, Math.abs(x))
  const difference = subtract(left, right)
  const size = Math.max(modulus(left), modulus(right), 1)
  const turns = (x: number): boolean => near(x / (2 * Math.PI)) && Math.round(x / (2 * Math.PI)) !== 0
  if (kinds.logs && Math.abs(difference.re) <= tol * size && turns(difference.im)) return true
  if (kinds.logs && Math.abs(difference.im) <= tol * size && turns(difference.re)) return true
  if (!kinds.powers || modulus(right) === 0) return false
  const ratio = divide(left, right)
  if (Math.abs(modulus(ratio) - 1) > tol * 10) return false
  // e^{2πi p/q} for a small q.
  const turn = Math.atan2(ratio.im, ratio.re) / (2 * Math.PI)
  // A ratio of 1 is no choice of branch: the sides are only unequal.
  for (let q = 2; q <= 12; q++) if (near(turn * q) && Math.round(turn * q) % q !== 0) return true
  return false
}

const COMPLEX_CALLS: Record<string, (x: Complex) => Complex> = {
  sin,
  cos,
  tan: (x) => divide(sin(x), cos(x)),
  sec: (x) => divide(ONE, cos(x)),
  csc: (x) => divide(ONE, sin(x)),
  cot: (x) => divide(cos(x), sin(x)),
  sinh,
  cosh,
  tanh: (x) => divide(sinh(x), cosh(x)),
  exp,
  abs: (x) => complex(modulus(x)),
  re: (x) => complex(x.re),
  im: (x) => complex(x.im),
  Log: (x) => log(x, PRINCIPAL),
  ln: (x) => log(x, PRINCIPAL),
  log: (x) => log(x, PRINCIPAL),
  Arg: (x) => complex(argument(x, PRINCIPAL)),
  arg: (x) => complex(argument(x, PRINCIPAL)),
  [CONJUGATE]: conjugate
}

/**
 * `expr` made into a function, for working it out many times, as for each
 * pixel of a picture: the values of its symbols are read from `slots` each
 * time. Functions with many values are on their principal branch. Throws an
 * EvalError, when made or when worked out, for what has no value.
 */
export function compileComplex(expr: Expr, slots: Record<string, Complex>): () => Complex {
  const of = (inner: Expr): (() => Complex) => compileComplex(inner, slots)
  switch (expr.kind) {
    case 'number': {
      const value = complex(expr.value)
      return () => value
    }
    case 'constant': {
      const value = complex(expr.name === 'pi' ? Math.PI : Math.E)
      return () => value
    }
    case 'symbol': {
      const name = expr.name
      if (name === 'i' && !(name in slots)) return () => I
      const under = conjugated(name)
      if (under !== null && !(name in slots)) return () => conjugate(slots[under] ?? complex(NaN, NaN))
      return () => slots[name] ?? complex(NaN, NaN)
    }
    case 'add': {
      const [a, b] = [of(expr.left), of(expr.right)]
      return () => add(a(), b())
    }
    case 'subtract': {
      const [a, b] = [of(expr.left), of(expr.right)]
      return () => subtract(a(), b())
    }
    case 'multiply': {
      if (expr.op === 'cross') throw new EvalError('a cross product of complex numbers')
      const [a, b] = [of(expr.left), of(expr.right)]
      return () => multiply(a(), b())
    }
    case 'divide': {
      const [a, b] = [of(expr.left), of(expr.right)]
      return () => divide(a(), b())
    }
    case 'negate': {
      const a = of(expr.operand)
      return () => scale(a(), -1)
    }
    case 'power': {
      const exponent = of(expr.exponent)
      if (expr.base.kind === 'constant' && expr.base.name === 'e') return () => exp(exponent())
      const base = of(expr.base)
      return () => {
        const [b, e] = [base(), exponent()]
        const n = whole(e)
        if (n !== null) return integerPower(b, n)
        if (b.re === 0 && b.im === 0) return e.re > 0 ? complex(0) : complex(NaN, NaN)
        return exp(multiply(e, log(b, PRINCIPAL)))
      }
    }
    case 'root': {
      const [index, radicand] = [of(expr.index), of(expr.radicand)]
      return () => {
        const n = whole(index())
        const r = radicand()
        if (n === null || n === 0) return complex(NaN, NaN)
        if (r.re === 0 && r.im === 0) return complex(0)
        return exp(divide(log(r, PRINCIPAL), complex(n)))
      }
    }
    case 'call': {
      const fn = COMPLEX_CALLS[expr.fn]
      if (!fn) throw new EvalError(`${expr.fn} of a complex number`)
      const a = of(expr.argument)
      return () => fn(a())
    }
    default:
      throw new EvalError(`${expr.kind} with complex numbers`)
  }
}
