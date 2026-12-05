import { evaluate, EvalError, isVector, solveFor } from './evaluate'
import type { Value, Vector } from './evaluate'
import type { Expr } from './expression'
import { parseFormula, parseRelation, ParseError, symbolName, symbolsIn } from './expression'
import { findSymbols } from './latex'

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

/**
 * The values given to symbols in math such as `$m = 2$` or
 * `$g = 9.81\,\mathrm{m/s^2}$`: one symbol, then a number, maybe with a
 * unit after it. Later values win.
 */
export function assignmentsIn(math: readonly string[]): Map<string, number> {
  const values = new Map<string, number>()
  for (const latex of math) {
    // A unit written after the number is not part of the value.
    const withoutUnit = latex.replace(/\\(?:,|;|:|\s)?\s*\\(?:mathrm|text|operatorname)\{[^}]*\}\s*$/, '')
      .replace(/\\(?:mathrm|text)\{[^}]*\}\s*$/, '')
    let parsed: { sides: Expr[]; relations: string[] }
    try {
      parsed = parseRelation(withoutUnit)
    } catch {
      continue
    }
    const { sides, relations } = parsed
    if (sides.length !== 2 || relations[0] !== '=' || sides[0].kind !== 'symbol') continue
    try {
      const value = evaluate(sides[1], values)
      if (Number.isFinite(value)) values.set(sides[0].name, value)
    } catch {
      // Not a number yet: it uses a symbol without a value.
    }
  }
  return values
}

export type MathResult =
  | { ok: true; value: number; text: string }
  | { ok: false; reason: 'unreadable' | 'missing' | 'not-a-number'; missing?: string[] }

/**
 * Works out the math that ends at the cursor: the expression after the
 * last `=`, or the whole formula if it has none. `values` are the values
 * known for symbols, as `assignmentsIn` finds them. The text to insert is
 * ` = result` after a formula, or `result` after a trailing `=`.
 */
export function evaluateMath(source: string, values: ReadonlyMap<string, number>): MathResult {
  const trimmed = source.trimEnd()
  const open = /(?:=|\\approx)$/.test(trimmed)
  const body = open ? trimmed.replace(/(?:=|\\approx)$/, '') : trimmed
  let sides: Expr[]
  try {
    sides = parseFormula(body)
  } catch {
    return { ok: false, reason: 'unreadable' }
  }
  const expr = sides[sides.length - 1]
  try {
    const value = evaluate(expr, values)
    if (!Number.isFinite(value)) return { ok: false, reason: 'not-a-number' }
    const text = formatNumber(value)
    return { ok: true, value, text: open ? `${source.endsWith(' ') ? '' : ' '}${text}` : ` = ${text}` }
  } catch (error) {
    if (error instanceof EvalError) {
      return error.missing.length > 0
        ? { ok: false, reason: 'missing', missing: [...error.missing] }
        : { ok: false, reason: 'not-a-number' }
    }
    throw error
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
