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
/** The units in the term of a sum or product with bounds: its index has none there, whatever the symbol has outside. */
function indexed(expr: Expr & { kind: 'sum' }, units: UnitTable): UnitTable {
  if (expr.index?.kind !== 'symbol' || !expr.lower || !expr.upper) return units
  return new Map(units).set(expr.index.name, DIMENSIONLESS)
}

/** How many terms a sum or product with bounds written as numbers has, as 3 of `\\prod_{k=1}^{3}`; null when that is not written. */
function termCount(expr: Expr & { kind: 'sum' }): number | null {
  if (!expr.lower || !expr.upper) return null
  const [lower, upper] = [exponentValue(expr.lower), exponentValue(expr.upper)]
  if (lower === null || upper === null || !Number.isInteger(lower) || !Number.isInteger(upper)) return null
  return Math.max(0, upper - lower + 1)
}

/**
 * Whether expr has a sum or product with bounds whose unit cannot be told though it has quantities with
 * units in it: a product whose number of factors is not written, as `\\prod_{k=1}^{n} m`, or one whose
 * terms have a unit that depends on the index, as `(2\\,\\mathrm{m})^k`. Its value would lose its unit.
 */
export function unknownProductUnit(expr: Expr, units: UnitTable): boolean {
  if (expr.kind === 'sum' && expr.index && expr.lower && expr.upper) {
    const inner = indexed(expr, units)
    try {
      const term = dimensionOf(expr.term, inner)
      if (term === null ? hasUnit(expr.term, inner) : expr.product && termCount(expr) === null && !sameDimension(term, DIMENSIONLESS)) return true
    } catch (error) {
      if (!(error instanceof DimensionError)) throw error
    }
  }
  const inner = expr.kind === 'sum' ? indexed(expr, units) : units
  return Object.entries(expr).some(
    ([key, value]) => typeof value === 'object' && value !== null && 'kind' in value && unknownProductUnit(value as Expr, key === 'term' ? inner : units)
  )
}

/** Whether expr has a quantity with a unit in it: a unit written, or a symbol with one. */
function hasUnit(expr: Expr, units: UnitTable): boolean {
  if (expr.kind === 'unit') return !sameDimension(expr.dimension, DIMENSIONLESS)
  if (expr.kind === 'symbol') {
    const dimension = units.get(expr.name)
    return dimension !== undefined && !sameDimension(dimension, DIMENSIONLESS)
  }
  return Object.values(expr).some((value) => typeof value === 'object' && value !== null && 'kind' in value && hasUnit(value as Expr, units))
}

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
      if (expr.fn === 'abs' || expr.fn === 're' || expr.fn === 'im') return argument
      // The sign and the argument of a quantity are numbers, whatever its unit.
      if (expr.fn === 'sgn' || expr.fn === 'arg' || expr.fn === 'Arg') return DIMENSIONLESS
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
    case 'sum': {
      const term = dimensionOf(expr.term, indexed(expr, units))
      if (!expr.product || term === null || sameDimension(term, DIMENSIONLESS)) return term
      // A product of quantities with a unit has a unit that depends on how many there are.
      const count = termCount(expr)
      return count === null ? null : scale(term, count)
    }
    case 'apply':
      return null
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

/**
 * The unit of an expression as a known dimension plus the powers of
 * each unknown dimension. In xy metres the powers of x and y are both 1.
 */
interface Affine {
  a: Dimension
  k: readonly number[]
}

/** That `k D = c` must hold for the expression to make sense. */
interface Constraint {
  k: readonly number[]
  c: Dimension
  left: Affine
  right: Affine
}

function requireSame(left: Affine | null, right: Affine | null, constraints: Constraint[]): void {
  if (left && right) constraints.push({ k: times(left.k, right.k, -1), c: times(right.a, left.a, -1), left, right })
}

interface UnitSystem {
  unknowns: readonly string[]
  constraints: Constraint[]
  fixedDimensions: boolean
  none: Affine
}

function affineOf(expr: Expr, units: UnitTable, system: UnitSystem): Affine | null {
  const { unknowns, constraints, none } = system
  const of = (part: Expr): Affine | null => affineOf(part, units, system)
  const same = (left: Affine | null, right: Affine | null): void => requireSame(left, right, constraints)
  const combine = (left: Affine | null, right: Affine | null, sign: number): Affine | null =>
    left && right ? { a: times(left.a, right.a, sign), k: times(left.k, right.k, sign) } : null
  const raise = (base: Affine | null, power: number | null): Affine | null => {
    // A power that varies between samples can have a fixed dimension
    // only if its base is dimensionless. Keep that constraint even when
    // the exponent itself cannot be evaluated yet.
    if (system.fixedDimensions && power === null) {
      same(base, none)
      return none
    }
    if (base && base.k.every((k) => k === 0) && sameDimension(base.a, DIMENSIONLESS)) return none
    return base && power !== null ? { a: scale(base.a, power), k: scale(base.k, power) } : null
  }
  switch (expr.kind) {
    case 'number':
      return expr.value === 0 ? null : none
    case 'constant':
      return none
    case 'symbol': {
      if (unknowns.includes(expr.name)) return { a: DIMENSIONLESS, k: unknowns.map((name) => Number(name === expr.name)) }
      const dimension = units.get(expr.name) ?? dotted(expr.name, units)
      return dimension ? { a: dimension, k: none.k } : null
    }
    case 'add':
    case 'subtract': {
      const [left, right] = [of(expr.left), of(expr.right)]
      same(left, right)
      return left ?? right
    }
    case 'multiply':
    case 'divide': {
      // A bare zero may have any unit. As the coefficient of a product,
      // it must not erase an explicit unit such as the metre in 0 m.
      const factor = (part: Expr): Affine | null => of(part) ?? (system.fixedDimensions ? none : null)
      return combine(factor(expr.left), factor(expr.right), expr.kind === 'multiply' ? 1 : -1)
    }
    case 'negate':
      return of(expr.operand)
    case 'factorial':
      same(of(expr.operand), none)
      return none
    case 'power': {
      const base = of(expr.base)
      same(of(expr.exponent), none)
      return raise(base, exponentValue(expr.exponent))
    }
    case 'root': {
      if (system.fixedDimensions) same(of(expr.index), none)
      const index = exponentValue(expr.index)
      return raise(of(expr.radicand), index === null ? null : 1 / index)
    }
    case 'call': {
      const argument = of(expr.argument)
      if (expr.fn === 'abs' || expr.fn === 're' || expr.fn === 'im') return argument
      if (expr.fn === 'sgn' || expr.fn === 'arg' || expr.fn === 'Arg') return none
      same(argument, none)
      return none
    }
    case 'derivative':
      return combine(of(expr.of), raise(of(expr.by), expr.order), -1)
    case 'integral':
      return expr.over.reduce<Affine | null>((result, variable) => combine(result, of(variable), 1), of(expr.integrand))
    case 'sum': {
      // The index stands for whole numbers in the term, whatever the symbol is outside it.
      const index = expr.index?.kind === 'symbol' && expr.lower && expr.upper ? expr.index.name : null
      const term = index
        ? affineOf(expr.term, indexed(expr, units), { ...system, unknowns: unknowns.map((name) => name === index ? '' : name) })
        : of(expr.term)
      if (!expr.product) return term
      return raise(term, termCount(expr))
    }
    case 'apply':
      return null
    case 'nabla':
      return combine(of(expr.operand), { a: METRE, k: none.k }, -1)
    case 'unit':
      return { a: expr.dimension, k: none.k }
  }
}

function constraintsFor(sides: readonly Expr[], unknowns: readonly string[], units: UnitTable, fixedDimensions: boolean): Constraint[] {
  const constraints: Constraint[] = []
  const none: Affine = { a: DIMENSIONLESS, k: unknowns.map(() => 0) }
  const system = { unknowns, constraints, fixedDimensions, none }
  const affine = sides.map((side) => affineOf(side, units, system))
  const first = fixedDimensions ? affine.find((side) => side !== null) : affine[0]
  if (first) {
    for (const side of affine) if (side !== first) requireSame(first, side, constraints)
  }
  return constraints
}

/** Can the symbols have any units that satisfy all sums, functions and equalities together? */
export function compatibleDimensions(sides: readonly Expr[], unknowns: readonly string[]): boolean {
  // Eliminate each pivot from subsequent constraints. Unfixed dimensions
  // are fine, but a row with no unknowns left must have equal units.
  const pivots = new Map<number, { k: readonly number[]; c: Dimension }>()
  for (let { k, c } of constraintsFor(sides, unknowns, new Map(), true)) {
    for (const [column, pivot] of pivots) {
      const factor = k[column]
      if (!factor) continue
      k = times(k, pivot.k, -factor)
      c = times(c, pivot.c, -factor)
    }
    const column = k.findIndex((value) => Math.abs(value) > 1e-9)
    if (column < 0) {
      if (!sameDimension(c, DIMENSIONLESS)) return false
    } else {
      pivots.set(column, { k: scale(k, 1 / k[column]), c: scale(c, 1 / k[column]) })
    }
  }
  return true
}

/**
 * The unit a symbol must have for the sides of an equation, and every sum
 * and function in it, to agree: from `x + 1\,\mathrm{s} = 3\,\mathrm{s}`,
 * seconds. Null when nothing in the equation fixes it. Throws a
 * DimensionError when no unit would do, as in `x = 2\,\mathrm{s} + 3\,\mathrm{m}`.
 */
export function unitOfSymbol(sides: readonly Expr[], unknown: string, units: UnitTable): Dimension | null {
  const constraints = constraintsFor(sides, [unknown], units, false)
  const fixing = constraints.find((constraint) => Math.abs(constraint.k[0]) > 1e-9)
  const dimension = fixing ? fixing.c.map((value) => Number((value / fixing.k[0]).toFixed(9)) || 0) : null
  for (const constraint of constraints) {
    if (sameDimension(dimension ? scale(dimension, constraint.k[0]) : DIMENSIONLESS, constraint.c)) continue
    const at = (side: Affine): Dimension => (dimension ? times(side.a, dimension, side.k[0]) : side.a)
    throw new DimensionError('the terms have different units', at(constraint.left), at(constraint.right))
  }
  return dimension
}
