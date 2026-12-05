import type { Expr } from './expression'
import { evaluate, EvalError } from './evaluate'

/**
 * Units and dimensions: reading a unit such as `kg*m/s^2`, and working out
 * the unit of each side of a formula from the units of its symbols, to see
 * whether the sides agree.
 */

/** Powers of kg, m, s, A, K, mol and cd. */
export type Dimension = readonly number[]

const BASE = ['kg', 'm', 's', 'A', 'K', 'mol', 'cd'] as const

export const DIMENSIONLESS: Dimension = [0, 0, 0, 0, 0, 0, 0]

function base(index: number): Dimension {
  return DIMENSIONLESS.map((_, i) => (i === index ? 1 : 0))
}

function times(a: Dimension, b: Dimension, power = 1): Dimension {
  return a.map((value, i) => value + power * b[i])
}

function scale(a: Dimension, power: number): Dimension {
  return a.map((value) => value * power)
}

export function sameDimension(a: Dimension, b: Dimension): boolean {
  return a.every((value, i) => Math.abs(value - b[i]) < 1e-9)
}

const UNITS = new Map<string, Dimension>()
BASE.forEach((name, index) => UNITS.set(name, base(index)))
function define(name: string, unit: string): void {
  UNITS.set(name, parseUnit(unit))
}

export class UnitError extends Error {}

/** Reads a unit such as `kg*m/s^2`, `N*m^2/kg^2`, `C^2/(N*m^2)` or `1`. */
export function parseUnit(text: string): Dimension {
  let index = 0
  const source = text.replace(/\s+/g, '')
  const peek = (): string => source[index] ?? ''

  function factor(): Dimension {
    let value: Dimension
    if (peek() === '(') {
      index++
      value = product()
      if (peek() !== ')') throw new UnitError(`unit ${text}: expected )`)
      index++
    } else {
      const name = /^[A-Za-z]+|^1/.exec(source.slice(index))
      if (!name) throw new UnitError(`unit ${text}: unexpected ${peek() || 'end'}`)
      index += name[0].length
      if (name[0] === '1') value = DIMENSIONLESS
      else {
        const known = UNITS.get(name[0])
        if (!known) throw new UnitError(`unit ${text}: unknown unit ${name[0]}`)
        value = known
      }
    }
    if (peek() === '^') {
      index++
      const power = /^-?\d+(?:\.\d+)?/.exec(source.slice(index))
      if (!power) throw new UnitError(`unit ${text}: expected a power`)
      index += power[0].length
      value = scale(value, Number(power[0]))
    }
    return value
  }

  function product(): Dimension {
    let value = factor()
    while (peek() === '*' || peek() === '/') {
      const op = source[index++]
      value = times(value, factor(), op === '*' ? 1 : -1)
    }
    return value
  }

  const result = product()
  if (index !== source.length) throw new UnitError(`unit ${text}: unexpected ${peek()}`)
  return result
}

define('rad', '1')
define('N', 'kg*m/s^2')
define('J', 'N*m')
define('eV', 'J')
define('W', 'J/s')
define('Pa', 'N/m^2')
define('Hz', '1/s')
define('C', 'A*s')
define('V', 'W/A')
define('F', 'C/V')
define('Ohm', 'V/A')
define('T', 'N/(A*m)')
define('Wb', 'T*m^2')
define('H', 'Wb/A')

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
