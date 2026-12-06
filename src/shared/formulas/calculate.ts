import { evaluate, EvalError, isVector, solveFor } from './evaluate'
import type { Value, Vector } from './evaluate'
import type { Expr } from './expression'
import { parseFormula, parseRelation, ParseError, symbolName, symbolsIn } from './expression'
import { checkDimensions, DimensionError, dimensionOf, dimensionUnitLatex, sameDimension, unitOfSymbol } from './units'
import type { Dimension } from './units'
import { findSymbols } from './latex'
import { declarationIn } from '../check/units'
import { splitMath } from '../check/structure'

/**
 * Putting numbers into formulas: reading a typed value, writing a result
 * as LaTeX, substituting values into a formula, and working out the math
 * at the cursor in a note.
 */

/** Reads a value as typed: `9.81`, `3e8`, `-2`, or math such as `\frac{1}{2}` or `2\pi`. */
export function readValue(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (/^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?$/i.test(trimmed)) return Number(trimmed)
  try {
    const sides = parseFormula(trimmed.replace(/(\d)\s*[eE]\s*([-+]?\d+)/g, '$1 \\times 10^{$2}'))
    if (sides.length !== 1) return null
    const value = evaluate(sides[0], new Map())
    return Number.isFinite(value) ? value : null
  } catch (error) {
    if (error instanceof ParseError || error instanceof EvalError) return null
    throw error
  }
}

/** Whether a symbol stands for a vector: written with an arrow, in bold, or with a hat. */
export function isVectorSymbol(name: string): boolean {
  return /\\(?:vec|mathbf|boldsymbol|bm|hat|overrightarrow)\b/.test(name)
}

/**
 * Reads a vector as typed: its components separated by commas, in round or
 * angle brackets or none, as `(1, 2, 0)`, `<3, -4>` or `1, 0, 0`. Each
 * component is read as `readValue` reads a number. Null if it is not one.
 */
export function readVector(text: string): Vector | null {
  const trimmed = text
    .trim()
    .replace(/^(?:\\left\s*)?(?:\(|\[|<|\\langle)\s*/, '')
    .replace(/\s*(?:\\right\s*)?(?:\)|\]|>|\\rangle)$/, '')
  if (!trimmed.includes(',')) return null
  const components = trimmed.split(',').map(readValue)
  if (components.length < 2 || components.some((value) => value === null)) return null
  return components as number[]
}

/** Reads a number or, for a symbol that is a vector, a vector. */
export function readInput(text: string, vector = false): Value | null {
  return (vector ? readVector(text) : null) ?? readValue(text)
}

export type InputProblem = 'too-many' | 'needs-components'

/**
 * The values typed into a calculator, ready to work with. Vectors get as
 * many components as `dimensions`, or, when it is `auto`, as the longest
 * vector typed (2 or 3), the missing ones zero. When no vector has
 * components, one number for a vector symbol is its component on a line,
 * a vector with one component: so `\vec{r} \times \vec{p}` is zero, as
 * for any two vectors on a line. A vector with more components than the
 * size, or one number for a vector symbol while other vectors were given
 * components, is a problem: the calculation waits for it to be fixed
 * rather than leave the field out.
 */
export function prepareValues(
  typed: ReadonlyMap<string, Value>,
  dimensions: 'auto' | 2 | 3
): { values: Map<string, Value>; size: number; problems: Map<string, InputProblem> } {
  const longest = Math.max(0, ...[...typed.values()].map((value) => (isVector(value) ? value.length : 0)))
  const size = dimensions !== 'auto' ? dimensions : longest === 0 ? 1 : longest === 2 ? 2 : 3
  const values = new Map<string, Value>()
  const problems = new Map<string, InputProblem>()
  for (const [name, value] of typed) {
    if (isVector(value)) {
      if (value.length > size) problems.set(name, 'too-many')
      else values.set(name, Array.from({ length: size }, (_, i) => value[i] ?? 0))
    } else if (size === 1 && isVectorSymbol(name)) {
      values.set(name, [value])
    } else if (isVectorSymbol(name)) {
      // A component on a line means nothing next to vectors in the plane or space.
      problems.set(name, 'needs-components')
    } else {
      values.set(name, value)
    }
  }
  return { values, size, problems }
}

/** Significant digits a result is written with. */
const DIGITS = 4

/** A number as LaTeX: `7.668`, `-0.5`, `2.998 \times 10^{8}`. */
export function formatNumber(value: number, digits = DIGITS): string {
  if (!Number.isFinite(value)) return String(value)
  if (value === 0) return '0'
  const exponent = Math.floor(Math.log10(Math.abs(value)))
  if (exponent >= -3 && exponent < 6) {
    const rounded = Number(value.toPrecision(digits))
    return String(rounded)
  }
  let power = exponent
  let mantissa = Number((value / 10 ** power).toPrecision(digits))
  // Rounding can carry the mantissa up to 10.
  if (Math.abs(mantissa) >= 10) {
    mantissa /= 10
    power++
  }
  return `${mantissa} \\times 10^{${power}}`
}

/** A number or a vector as LaTeX; a vector as `\left(1, 2, 0\right)`. */
export function formatValue(value: Value, digits = DIGITS): string {
  if (!isVector(value)) return formatNumber(value, digits)
  // A component on a line is written as a number.
  if (value.length === 1) return formatNumber(value[0], digits)
  return `\\left(${value.map((component) => formatNumber(component, digits)).join(', ')}\\right)`
}

/** A value written so that it can stand in place of a symbol: in brackets when needed. */
function asFactor(value: Value): string {
  if (isVector(value) && value.length === 1) return asFactor(value[0])
  if (isVector(value)) return formatValue(value)
  const text = formatNumber(value)
  return value < 0 || text.includes('\\times') ? `\\left(${text}\\right)` : text
}

/**
 * The formula with the values put in place of the symbols that have one.
 * `values` is keyed by the symbols as declared. A value that would stand
 * right after another number gets a dot, so that `m v^{2}` with m = 2 and
 * v = 3 becomes `2 \cdot 3^{2}`; a negative value goes in brackets.
 */
export function substitute(latex: string, symbols: readonly string[], values: ReadonlyMap<string, Value>): string {
  let out = ''
  let copied = 0
  for (const occurrence of findSymbols(latex, symbols)) {
    const value = values.get(symbols[occurrence.symbol])
    if (value === undefined) continue
    let text = asFactor(value)
    const before = (out + latex.slice(copied, occurrence.from)).trimEnd()
    if (/(?:[\^_]|\\(?:sqrt|d?t?frac|vec|hat|bar|dot|ddot|tilde|overline|mathbf|boldsymbol|bm|mathrm|text))$/.test(before)) {
      // An exponent, subscript or command argument without braces takes
      // only one character: x^n with n = 12 must become x^{12}.
      if (text.length > 1) text = `{${text}}`
    } else if (/[0-9}\\)]$/.test(before) && !/[=+\-(^_{]$/.test(before) && !before.endsWith('\\left(')) {
      // Two numbers next to each other would read as one, so put a dot between them.
      text = `\\cdot ${text}`
    }
    out += latex.slice(copied, occurrence.from) + text
    copied = occurrence.to
  }
  return out + latex.slice(copied)
}

export interface Assignment {
  /** The symbol's canonical name. */
  name: string
  value: number
}

/** What a note says about its symbols: their values in SI units, and the units of those that have one. */
export interface Known {
  values: Map<string, number>
  units: Map<string, Dimension>
}

/** Relations that give a symbol the value on their other side. */
const GIVING = new Set(['=', ':=', '\\approx'])

/** Reads one side of a relation alone; null when it does not read. */
function readSide(text: string): Expr | null {
  try {
    const { sides, relations } = parseRelation(text)
    return relations.length === 0 && sides.length === 1 ? sides[0] : null
  } catch {
    return null
  }
}

/**
 * What a piece of math gives symbols: a symbol, then what it is, as
 * `m = 2\,\mathrm{kg}`, `k := 2a`, `g \approx 9.8` or a chain such as
 * `m = 2\,\mathrm{kg} = 2000\,\mathrm{g}`, with what follows the symbol
 * from the last side back. Several can share the math, as in
 * `m = 2, \quad g = 9.8`.
 */
function givenIn(latex: string): { name: string; sides: Expr[] }[] {
  // The math as one relation, which reads units written in \text too.
  try {
    const { sides, relations } = parseRelation(latex.replace(/\\(?:coloneqq|equiv)(?![a-zA-Z])/g, ':='))
    if (sides.length >= 2 && sides[0].kind === 'symbol' && relations.every((relation) => GIVING.has(relation))) {
      return [{ name: sides[0].name, sides: sides.slice(1).reverse() }]
    }
  } catch {
    // Maybe several statements, as `m = 2, g = 9.8`: read as the step check does.
  }
  const given: { name: string; sides: Expr[] }[] = []
  for (const statement of splitMath(latex).statements) {
    if (statement.continues || statement.sides.length < 2 || !GIVING.has(statement.relations[0])) continue
    const symbol = readSide(statement.sides[0].text)
    if (symbol?.kind !== 'symbol') continue
    // Only the sides joined to the symbol by `=`, `:=` or `\approx`: in `x = 2 < 3`, 3 is not x.
    const joined = statement.relations.findIndex((relation) => !GIVING.has(relation))
    const sides = statement.sides
      .slice(1, joined === -1 ? undefined : joined + 1)
      .map((side) => readSide(side.text))
      .filter((side): side is Expr => side !== null)
      .reverse()
    if (sides.length > 0) given.push({ name: symbol.name, sides })
  }
  return given
}

/**
 * The values given to symbols in math such as `$m = 2$`,
 * `$g = 9.81\,\mathrm{m/s^2}$`, `$k := 2a$` or `$g \approx 9.8$`: one
 * symbol, then what it is, which may use units and symbols given before.
 * Of a chain, the last side that can be worked out counts. Units can also
 * be given alone, as `$[m] = \mathrm{kg}$`: a value without a unit then
 * takes that unit. Values are kept in SI units, with the unit they were
 * given. Later values win.
 */
export function quantitiesIn(math: readonly string[]): Known {
  const values = new Map<string, number>()
  const units = new Map<string, Dimension>()
  /** Units given alone, as `[m] = \mathrm{kg}`, with how many SI units one of them is: `[E] = \mathrm{eV}` is 1.6e-19 J. */
  const declared = new Map<string, { dimension: Dimension; scale: number }>()
  for (const latex of math) {
    const declaration = declarationIn(latex)
    if (declaration) {
      const unit = readSide(declaration.unit)
      let scale = 1
      try {
        if (unit) scale = Number(evaluate(unit, new Map()))
      } catch {
        // A unit the evaluator does not know is taken as it is.
      }
      for (const name of declaration.names) {
        declared.set(name, { dimension: declaration.dimension, scale: Number.isFinite(scale) && scale !== 0 ? scale : 1 })
        units.set(name, declaration.dimension)
      }
      continue
    }
    for (const { name, sides } of givenIn(latex)) {
      for (const side of sides) {
        let value: number
        try {
          value = evaluate(side, values)
        } catch {
          // Not a number yet: it uses a symbol without a value.
          continue
        }
        if (!Number.isFinite(value)) continue
        // The unit comes from the units before this one, as the value does: `t = 2t` keeps t's unit.
        // A plain number, as in `m = 2`, says nothing about the unit unless it was given alone.
        let dimension: Dimension | null = null
        if (hasUnit(side, units)) {
          try {
            dimension = dimensionOf(side, units)
          } catch (error) {
            if (!(error instanceof DimensionError)) throw error
          }
        }
        // A value without a unit is in the unit given alone, as `E = 2` after `[E] = \mathrm{eV}`.
        const alone = declared.get(name)
        if (alone && !hasUnit(side, units)) value *= alone.scale
        values.set(name, value)
        dimension ??= alone?.dimension ?? null
        if (dimension) units.set(name, dimension)
        else units.delete(name)
        break
      }
    }
  }
  return { values, units }
}

/** Whether an expression has a unit written in it, or a symbol whose unit is known. */
function hasUnit(expr: Expr, units: ReadonlyMap<string, Dimension>): boolean {
  if (expr.kind === 'unit') return true
  if (expr.kind === 'symbol') return units.has(expr.name)
  return Object.values(expr).some(
    (part) => typeof part === 'object' && part !== null && 'kind' in part && hasUnit(part as Expr, units)
  )
}

/** The values given to symbols in math such as `$m = 2$`; see `quantitiesIn`. */
export function assignmentsIn(math: readonly string[]): Map<string, number> {
  return quantitiesIn(math).values
}

/** A symbol's name as LaTeX, from the spaced-out form the parser keeps: `v _ { 0 }` is `v_{0}`. */
export function symbolLatex(name: string): string {
  return name.replace(/ (?=[^a-zA-Z])|(?<=[^a-zA-Z]) /g, '')
}

export type MathResult =
  /** A value worked out, with the text to insert after the cursor. */
  | { kind: 'value'; value: number; text: string }
  /** An equation whose one symbol without a value was worked out, with the text to insert. */
  | { kind: 'solved'; unknown: string; value: number; text: string }
  /** An equation with nothing left to work out: whether its sides are equal, and their units agree. */
  | { kind: 'check'; equal: boolean; sides: string[]; units: 'agree' | 'disagree' | 'unknown' }
  | { kind: 'failure'; reason: 'unreadable'; near?: string; unknownUnit?: boolean }
  /** Symbols without a value: one in an expression, or more than one in an equation. */
  | { kind: 'failure'; reason: 'missing' | 'too-many-unknowns'; missing: string[] }
  /** Things of different units added or set equal, as 2 s + 3 m. */
  | { kind: 'failure'; reason: 'units'; left: string; right: string }
  | { kind: 'failure'; reason: 'not-a-number' | 'no-solution' | 'cannot-work-out' }

const SUPERSCRIPTS: Record<string, string> = {
  '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '.': '·'
}

/** A quantity or unit written by this module in LaTeX, as plain text for a message: `2.998×10⁸ kg·m²/s`. */
export function plainText(latex: string): string {
  return latex
    .replace(/\\,/g, ' ')
    .replace(/\\mathrm\{(.*?)\}$/, '$1')
    .replace(/\\mathrm\{(.*?)\}/g, '$1')
    .replace(/\s*\\times\s*/g, '×')
    .replace(/\\cdot\s*/g, '·')
    .replace(/\\Omega/g, 'Ω')
    .replace(/\^\{([^{}]*)\}/g, (_, power: string) => [...power].map((char) => SUPERSCRIPTS[char] ?? char).join(''))
    .trim()
}

/** A number with its unit as LaTeX, as `2\,\mathrm{s}`; no unit when it has none or it is not known. */
function quantityLatex(value: number, dimension: Dimension | null): string {
  return formatNumber(value) + (dimension ? dimensionUnitLatex(dimension) : '')
}

/**
 * The unit the unknown of an equation must have for its sides, and every
 * sum and function in it, to agree, or null if that cannot be told. Throws
 * a DimensionError when no unit would do.
 */
export function unitOfUnknown(sides: readonly Expr[], unknown: string, units: ReadonlyMap<string, Dimension>): Dimension | null {
  if (sides.length !== 2) return null
  const dimension = unitOfSymbol(sides, unknown, units)
  if (!dimension) return null
  const table = new Map(units).set(unknown, dimension)
  const [left, right] = sides.map((side) => dimensionOf(side, table))
  return left && right && sameDimension(left, right) ? dimension : null
}

function failureOf(error: unknown): MathResult {
  if (error instanceof ParseError) {
    return { kind: 'failure', reason: 'unreadable', near: error.near, unknownUnit: error.unknownUnit || undefined }
  }
  if (error instanceof DimensionError) {
    return { kind: 'failure', reason: 'units', left: dimensionUnitLatex(error.left, true), right: dimensionUnitLatex(error.right, true) }
  }
  if (error instanceof EvalError) {
    if (error.missing.length > 0) return { kind: 'failure', reason: 'missing', missing: [...error.missing] }
    if (/derivative|integral|sum|gradient/.test(error.message)) return { kind: 'failure', reason: 'cannot-work-out' }
    return { kind: 'failure', reason: 'not-a-number' }
  }
  throw error
}

/**
 * Works out the math that ends at the cursor. `known` holds the values and
 * units the note gave symbols earlier, as `quantitiesIn` finds them; units
 * written in the math, as `2\,\mathrm{s}`, count too.
 *
 * - After a trailing `=`, or for math without one, the last expression is
 *   worked out: ` = result` goes after a formula, `result` after the `=`.
 * - An equation with one symbol without a value is solved for it: after
 *   `U = m g h` comes ` = 58.86\,\mathrm{J}`, after `T = 2\pi\sqrt{L/g}`
 *   with T and g known comes `\quad\Rightarrow\quad L = …`.
 * - An equation with every symbol known is checked: whether its sides are
 *   equal, and whether their units agree. Nothing is inserted.
 */
export function evaluateMath(source: string, known: Known | ReadonlyMap<string, number>): MathResult {
  const { values, units } =
    known instanceof Map ? { values: known as ReadonlyMap<string, number>, units: new Map<string, Dimension>() } : (known as Known)
  const trimmed = source.trimEnd()
  const open = /(?:=|\\approx)$/.test(trimmed)
  const body = open ? trimmed.replace(/(?:=|\\approx)$/, '') : trimmed
  let sides: Expr[]
  let relations: string[]
  try {
    ;({ sides, relations } = parseRelation(body))
  } catch (error) {
    return failureOf(error)
  }
  const equation = !open && sides.length >= 2 && relations.every((relation) => relation === '=')
  try {
    if (!equation) {
      const expr = sides[sides.length - 1]
      const value = evaluate(expr, values)
      if (!Number.isFinite(value)) return { kind: 'failure', reason: 'not-a-number' }
      const text = quantityLatex(value, dimensionOf(expr, units))
      return { kind: 'value', value, text: open ? `${source.endsWith(' ') ? '' : ' '}${text}` : ` = ${text}` }
    }

    const missing = [...new Set(sides.flatMap((side) => symbolsIn(side)))].filter((name) => !values.has(name))
    if (missing.length > 1 || (missing.length === 1 && sides.length > 2)) {
      return { kind: 'failure', reason: 'too-many-unknowns', missing }
    }
    if (missing.length === 1) {
      const unknown = missing[0]
      // Units that cannot agree, as in `x = 2\,\mathrm{s} + 3\,\mathrm{m}`, are said before solving.
      const unit = unitOfUnknown(sides, unknown, units)
      const value = solveFor(sides, unknown, values)
      if (typeof value !== 'number' || !Number.isFinite(value)) return { kind: 'failure', reason: 'no-solution' }
      const result = quantityLatex(value, unit)
      // `U = m g h` goes on as `= 58.86`; elsewhere the unknown is named.
      const first = sides[0]
      const text =
        first.kind === 'symbol' && first.name === unknown
          ? ` = ${result}`
          : ` \\quad\\Rightarrow\\quad ${symbolLatex(unknown)} = ${result}`
      return { kind: 'solved', unknown, value, text }
    }

    const sideValues = sides.map((side) => evaluate(side, values))
    if (!sideValues.every(Number.isFinite)) return { kind: 'failure', reason: 'not-a-number' }
    const scale = Math.max(...sideValues.map(Math.abs))
    const equal = sideValues.every((value) => Math.abs(value - sideValues[0]) <= 1e-9 * scale)
    const check = checkDimensions(sides, units)
    const dimensions = sides.map((side) => {
      try {
        return dimensionOf(side, units)
      } catch {
        return null
      }
    })
    return {
      kind: 'check',
      equal,
      sides: sideValues.map((value, i) => quantityLatex(value, dimensions[i])),
      units: check.kind
    }
  } catch (error) {
    if (error instanceof EvalError && /no solution|more than one/.test(error.message)) {
      return { kind: 'failure', reason: 'no-solution' }
    }
    return failureOf(error)
  }
}

export interface Equation {
  /** The LaTeX of this equation, a part of a form when the form holds several. */
  latex: string
  sides: Expr[]
  /** The names of its symbols, in the order they appear. */
  symbols: string[]
}

/**
 * The equations a form holds that can be worked out: those with two sides
 * joined by `=`. A form such as `x = r\cos\theta, \quad y = r\sin\theta`
 * holds two.
 */
export function equationsOf(latex: string, declared: readonly string[]): Equation[] {
  const equations: Equation[] = []
  for (const part of latex.split(/,?\s*\\q?quad\s*/)) {
    try {
      const { sides, relations } = parseRelation(part.trim(), declared)
      if (sides.length !== 2 || relations[0] !== '=') continue
      equations.push({ latex: part.trim(), sides, symbols: symbolsIn(sides[1], symbolsIn(sides[0])) })
    } catch {
      continue
    }
  }
  return equations
}

export type Solution =
  | { ok: true; unknown: string; value: Value }
  | { ok: false; reason: 'one-unknown' | 'no-solution' | 'cannot-work-out' }

/**
 * Works out the one symbol of an equation that has no value. `values` is
 * keyed by symbol name; constants count as having a value. When the unknown
 * is a vector and other symbols were given vectors, it is found as a vector
 * with `size` components.
 */
export function solveEquation(equation: Equation, values: ReadonlyMap<string, Value>, size = 3): Solution {
  const unknowns = equation.symbols.filter((name) => !values.has(name))
  if (unknowns.length !== 1) return { ok: false, reason: 'one-unknown' }
  const unknown = unknowns[0]
  const vectors = [...values.values()].some(isVector)
  try {
    const value = solveFor(equation.sides, unknown, values, 1, vectors && isVectorSymbol(unknown) ? size : undefined)
    const finite = isVector(value) ? value.every(Number.isFinite) : Number.isFinite(value)
    return finite ? { ok: true, unknown, value } : { ok: false, reason: 'no-solution' }
  } catch (error) {
    if (!(error instanceof EvalError)) throw error
    return { ok: false, reason: /derivative|integral|sum|gradient/.test(error.message) ? 'cannot-work-out' : 'no-solution' }
  }
}

export { symbolName }
