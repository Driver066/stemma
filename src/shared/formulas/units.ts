import type { Expr } from './expression'
import { evaluate, EvalError } from './evaluate'
import { base, BASE, DIMENSIONLESS, parseUnit, sameDimension, scale, times } from './unitTable'
import type { Dimension } from './unitTable'

/**
 * Units and dimensions: reading a unit such as `kg*m/s^2`, and working out
 * the unit of each side of a formula from the units of its symbols, to see
 * whether the sides agree.
 */

export { BASE, DIMENSIONLESS, parseUnit, parseUnitValue, sameDimension, UnitError } from './unitTable'
export type { Dimension, UnitValue } from './unitTable'

const SUPERSCRIPT: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '.': '·'
}

/** A dimension in base units, as `kg·m²/s²`; `1` when it has none. */
export function formatDimension(dimension: Dimension): string {
  const part = (index: number, power: number): string =>
    BASE[index] + (power === 1 ? '' : [...String(power)].map((char) => SUPERSCRIPT[char] ?? char).join(''))
  const above = dimension.flatMap((power, i) => (power > 0 ? [part(i, power)] : []))
  const below = dimension.flatMap((power, i) => (power < 0 ? [part(i, -power)] : []))
  const top = above.length > 0 ? above.join('·') : '1'
  if (below.length === 0) return top
  return `${top}/${below.length > 1 ? `(${below.join('·')})` : below[0]}`
}

/** Units with a name that a result is written in when its dimension is theirs exactly. */
const NAMED = ['N', 'J', 'W', 'Pa', 'C', 'V', 'F', 'Ohm', 'T', 'Wb', 'H'] as const

/**
 * A dimension as a unit to write after a number in LaTeX, as `\,\mathrm{J}`
 * or `\,\mathrm{kg\cdot m^{2}/s}`; empty when it has none. With `bare`, only
 * the unit, as `\mathrm{J}`, and `1` for none.
 */
export function dimensionUnitLatex(dimension: Dimension, bare = false): string {
  if (sameDimension(dimension, DIMENSIONLESS)) return bare ? '1' : ''
  const named = NAMED.find((name) => sameDimension(parseUnit(name), dimension))
  let body: string
  if (named) body = named === 'Ohm' ? '\\Omega' : named
  else {
    const part = (index: number, power: number): string =>
      BASE[index] + (power === 1 ? '' : `^{${Number(power.toFixed(6))}}`)
    const above = dimension.flatMap((power, i) => (power > 0 ? [part(i, power)] : []))
    const below = dimension.flatMap((power, i) => (power < 0 ? [part(i, -power)] : []))
    const top = above.length > 0 ? above.join('\\cdot ') : '1'
    body = below.length === 0 ? top : `${top}/${below.length > 1 ? `(${below.join('\\cdot ')})` : below[0]}`
  }
  return bare ? `\\mathrm{${body}}` : `\\,\\mathrm{${body}}`
}

/** The units of the symbols, by name; a symbol without one is left out. */
export type UnitTable = ReadonlyMap<string, Dimension>

const METRE = base(1)
const SECOND = base(2)

/** The unit of a time derivative written with dots, as `\dot{x}`, from the unit of `x`. */
function dotted(name: string, units: UnitTable): Dimension | null {
  const match = /^\\(d?dot) \{ (.+) \}$/.exec(name)
  const inner = match && units.get(match[2])
  if (!match || !inner) return null
  return times(inner, SECOND, match[1] === 'ddot' ? -2 : -1)
}

/** Null when the unit cannot be known, because a symbol in it has none. */
type Maybe = Dimension | null

export class DimensionError extends Error {
  constructor(
    message: string,
    readonly left: Dimension,
    readonly right: Dimension
  ) {
    super(message)
  }
}

function mustBeDimensionless(value: Maybe, what: string): void {
  if (value !== null && !sameDimension(value, DIMENSIONLESS)) {
    throw new DimensionError(`${what} must have no unit`, value, DIMENSIONLESS)
  }
}

/** The number an exponent stands for, or null if it holds symbols. */
function exponentValue(expr: Expr): number | null {
  try {
    return evaluate(expr, new Map())
  } catch (error) {
    if (error instanceof EvalError) return null
    throw error
  }
}

/**
 * The unit of an expression, or null if a symbol in it has no unit. Throws
 * a DimensionError where it adds things of different units or takes a
 * function of something that has a unit.
 */
export function dimensionOf(expr: Expr, units: UnitTable): Maybe {
  switch (expr.kind) {
    case 'number':
      // Zero is zero in any unit, as in ẍ + ω²x = 0.
      return expr.value === 0 ? null : DIMENSIONLESS
    case 'constant':
      return DIMENSIONLESS
    case 'symbol':
      return units.get(expr.name) ?? dotted(expr.name, units)
    case 'add':
    case 'subtract': {
      const left = dimensionOf(expr.left, units)
      const right = dimensionOf(expr.right, units)
      if (left !== null && right !== null && !sameDimension(left, right)) {
        throw new DimensionError('the terms have different units', left, right)
      }
      return left ?? right
    }
    case 'multiply':
    case 'divide': {
      const left = dimensionOf(expr.left, units)
      const right = dimensionOf(expr.right, units)
      if (left === null || right === null) return null
      return times(left, right, expr.kind === 'multiply' ? 1 : -1)
    }
    case 'negate':
      return dimensionOf(expr.operand, units)
    case 'factorial':
      mustBeDimensionless(dimensionOf(expr.operand, units), 'a factorial')
      return DIMENSIONLESS
    case 'power': {
      const base = dimensionOf(expr.base, units)
      mustBeDimensionless(dimensionOf(expr.exponent, units), 'an exponent')
      if (base !== null && sameDimension(base, DIMENSIONLESS)) return DIMENSIONLESS
      const power = exponentValue(expr.exponent)
      if (base === null || power === null) return null
      return scale(base, power)
    }
    case 'root': {
      const radicand = dimensionOf(expr.radicand, units)
      if (radicand !== null && sameDimension(radicand, DIMENSIONLESS)) return DIMENSIONLESS
      const index = exponentValue(expr.index)
      if (radicand === null || index === null) return null
      return scale(radicand, 1 / index)
    }
    case 'call': {
      const argument = dimensionOf(expr.argument, units)
      if (expr.fn === 'abs') return argument
      mustBeDimensionless(argument, `the argument of ${expr.fn}`)
      return DIMENSIONLESS
    }
    case 'derivative': {
      const of = dimensionOf(expr.of, units)
      const by = dimensionOf(expr.by, units)
      if (of === null || by === null) return null
      return times(of, by, -expr.order)
    }
    case 'integral': {
      let result = dimensionOf(expr.integrand, units)
      for (const variable of expr.over) {
        const dimension = dimensionOf(variable, units)
        result = result === null || dimension === null ? null : times(result, dimension)
      }
      return result
    }
    case 'sum':
      return dimensionOf(expr.term, units)
    case 'nabla': {
      const operand = dimensionOf(expr.operand, units)
      return operand === null ? null : times(operand, METRE, -1)
    }
    case 'unit':
      return expr.dimension
  }
}

export type DimensionCheck =
  /** Every side has the same unit. */
  | { kind: 'agree'; dimension: Dimension }
  /** Some symbol has no unit, so nothing can be said. */
  | { kind: 'unknown' }
  | { kind: 'disagree'; message: string; left: Dimension; right: Dimension }

/** Checks that the sides of an equation have the same unit. */
export function checkDimensions(sides: readonly Expr[], units: UnitTable): DimensionCheck {
  let known: Dimension | null = null
  let unknown = false
  for (const side of sides) {
    let dimension: Maybe
    try {
      dimension = dimensionOf(side, units)
    } catch (error) {
      if (!(error instanceof DimensionError)) throw error
      return { kind: 'disagree', message: error.message, left: error.left, right: error.right }
    }
    if (dimension === null) {
      unknown = true
      continue
    }
    if (known !== null && !sameDimension(known, dimension)) {
      return { kind: 'disagree', message: 'the sides have different units', left: known, right: dimension }
    }
    known = dimension
  }
  return unknown || known === null ? { kind: 'unknown' } : { kind: 'agree', dimension: known }
}
