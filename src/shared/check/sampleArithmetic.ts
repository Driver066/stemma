import { add, div, isZero, mul, ONE, parseRational, rational, sub, toNumber, ZERO } from '../chemistry/rational'
import type { Rational } from '../chemistry/rational'
import type { Expr } from '../formulas/expression'
import { modulus, subtract } from './complex'
import type { Complex } from './complex'

/**
 * Keep scalar sums, products and integer powers exact at a sample. With
 * doubles, (x + 10^20) - 10^20 can give 0 for every small x. Evaluating
 * inner arithmetic first also avoids carrying that error into a root.
 * Functions and non-integer powers still use the step checker's evaluator.
 */
interface Scalar {
  re: Rational
  im: Rational
}

const one = { re: ONE, im: ZERO }
const limit = 1n << 1023n
class Unusable extends Error {}

// Keep nested powers bounded during live editing, and each part convertible
// to a finite double when a function needs the value.
function bounded(value: Rational): Rational {
  if (value.num >= limit || value.num <= -limit || value.den >= limit) throw new Unusable()
  return value
}

function fraction(value: number): Rational {
  if (!Number.isFinite(value)) throw new Unusable()
  if (value === 0) return ZERO
  if (Number.isSafeInteger(value)) return rational(value)
  const [digits, exponent] = value.toExponential().split('e')
  const places = (digits.split('.')[1]?.length ?? 0) - Number(exponent)
  const n = BigInt(digits.replace('.', ''))
  return bounded(places > 0 ? rational(n, 10n ** BigInt(places)) : rational(n * 10n ** BigInt(-places)))
}

function product(a: Scalar, b: Scalar): Scalar {
  if (isZero(a.im) && isZero(b.im)) return { re: bounded(mul(a.re, b.re)), im: ZERO }
  return {
    re: bounded(sub(mul(a.re, b.re), mul(a.im, b.im))),
    im: bounded(add(mul(a.re, b.im), mul(a.im, b.re)))
  }
}

function inverse(a: Scalar): Scalar {
  const square = add(mul(a.re, a.re), mul(a.im, a.im))
  if (isZero(square)) throw new Unusable()
  return { re: bounded(div(a.re, square)), im: bounded(div(sub(ZERO, a.im), square)) }
}

function literal(a: Scalar): Expr {
  const left: Expr = { kind: 'number', value: toNumber(a.re) }
  if (isZero(a.im)) return left
  const right: Expr = { kind: 'multiply', left: { kind: 'number', value: toNumber(a.im) }, right: { kind: 'symbol', name: 'i' } }
  return { kind: 'add', left, right }
}

interface Sample extends Complex {
  exact: Scalar | null
}

/** Compare reduced fractions directly unless an operation needed floating-point arithmetic. */
export function sameSample(left: Sample, right: Sample): boolean {
  if (!left.exact || !right.exact) {
    const scale = Math.max(modulus(left), modulus(right))
    return Number.isFinite(scale) && modulus(subtract(left, right)) <= 1e-9 * scale + 1e-10
  }
  const same = (a: Rational, b: Rational): boolean => a.num === b.num && a.den === b.den
  return same(left.exact.re, right.exact.re) && same(left.exact.im, right.exact.im)
}

export function scalarSample(expr: Expr, evaluate: (expr: Expr) => Complex, unitless = false): Sample | null {
  let exact = true
  function read(part: Expr): Scalar {
    switch (part.kind) {
      case 'unit':
        if (unitless) throw new Unusable()
        // Some unit factors are themselves rounded, e.g. 101325/760 for a torr.
        if (Number(part.factor.toPrecision(15)) !== part.factor) exact = false
        return { re: fraction(part.factor), im: ZERO }
      case 'number': {
        const written = part.text && part.text.length < 310 ? parseRational(part.text) : null
        return { re: written ? bounded(written) : fraction(part.value), im: ZERO }
      }
      case 'negate': {
        const a = read(part.operand)
        return { re: sub(ZERO, a.re), im: sub(ZERO, a.im) }
      }
      case 'add':
      case 'subtract': {
        const a = read(part.left)
        const b = read(part.right)
        const op = part.kind === 'add' ? add : sub
        return { re: bounded(op(a.re, b.re)), im: bounded(op(a.im, b.im)) }
      }
      case 'multiply':
      case 'divide': {
        const right = read(part.right)
        return product(read(part.left), part.kind === 'divide' ? inverse(right) : right)
      }
      case 'power': {
        let base = read(part.base)
        const exponent = read(part.exponent)
        const n = toNumber(exponent.re)
        if (isZero(exponent.im) && exponent.re.den === 1n && Math.abs(n) <= 1000) {
          if (n < 0) base = inverse(base)
          let result = one
          for (let k = Math.abs(n); k; k >>= 1) {
            if (k & 1) result = product(result, base)
            if (k > 1) base = product(base, base)
          }
          return result
        }
        part = { ...part, base: literal(base), exponent: literal(exponent) }
        break
      }
      case 'root':
        part = { ...part, index: literal(read(part.index)), radicand: literal(read(part.radicand)) }
        break
      case 'call':
        part = { ...part, argument: literal(read(part.argument)) }
        break
      case 'factorial':
        part = { ...part, operand: literal(read(part.operand)) }
        break
    }
    if (part.kind !== 'symbol') exact = false
    const value = evaluate(part)
    return { re: fraction(value.re), im: fraction(value.im) }
  }

  try {
    const value = read(expr)
    return { re: toNumber(value.re), im: toNumber(value.im), exact: exact ? value : null }
  } catch (error) {
    if (error instanceof Unusable) return null
    throw error
  }
}

/** Bare arithmetic only. Units may carry measurement precision, and
 * transcendental functions and radicals may need a rounded comparison. */
export function exactNumber(expr: Expr): Rational | null {
  switch (expr.kind) {
    case 'number':
    case 'negate':
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
    case 'power':
      break
    default:
      return null
  }
  const sample = scalarSample(expr, () => { throw new Unusable() }, true)
  return sample?.exact?.re ?? null
}
