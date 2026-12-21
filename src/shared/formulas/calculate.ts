import type { ProbabilityFailure } from '../stats/evaluate'
import { evaluate, EvalError, isVector, solveFor, solveForEvery } from './evaluate'
import type { Value, Vector } from './evaluate'
import type { Expr } from './expression'
import { parseFormula, parseRelation, ParseError, symbolName, symbolsIn } from './expression'
import { BASE, checkDimensions, DimensionError, dimensionOf, dimensionUnitLatex, parseUnit, sameDimension, unitOfSymbol, unknownProductUnit } from './units'
import type { Dimension } from './units'
import { findSymbols } from './latex'
import { declarationIn } from '../check/units'
import { relationIntent, splitMath, writtenAsCall } from '../check/structure'
import type { Intent } from '../check/structure'
import { expandMacros } from '../mathMacros'
import { formatSignificant, formatUncertain, leastFigures, significanceOf, withFigures } from './significance'
import type { Significance } from './significance'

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
  /** Significant figures of the values, for notes that count them. */
  significance?: Map<string, Significance>
  /** Uncertainties of values written with `\pm`, in SI units. */
  uncertainty?: Map<string, number>
  /** The units each value was written with: results worked out from it are given in them where they fit. */
  writtenAs?: Map<string, WrittenUnit[]>
  /** The values written exactly, with whole numbers and no symbols, as `\frac{1}{3}` or `\sqrt{2}`: as written. */
  exact?: Map<string, Expr>
  /**
   * Where each value was given: the piece of the math, by its index, and
   * which of the symbol's definitions in it, counted from 1, as the second
   * of `x = 1, \quad x = 2`. The last that could be worked out.
   */
  sources?: Map<string, { index: number; occurrence: number }>
  /**
   * What reads as giving a symbol a value but is an equation, as `E = V(x)`
   * after E was given a value, with x unknown: by the piece of math and
   * the symbol's definition in it, counted as `sources` counts them. They
   * give nothing. See `isEquation`.
   */
  equations?: { index: number; occurrence: number; name: string }[]
}

/** A unit as written in a note: `\mathrm{mL}`, or `\mathrm{g}/\mathrm{mol}`. */
export interface WrittenUnit {
  latex: string
  factor: number
  dimension: Dimension
}

/** The units written in an expression, as a whole where several stand together: `\mathrm{g}/\mathrm{mol}`. */
export function writtenUnits(expr: Expr, found: WrittenUnit[] = []): WrittenUnit[] {
  const whole = unitGroup(expr)
  if (whole) {
    found.push(whole)
    return found
  }
  for (const part of Object.values(expr)) {
    if (typeof part === 'object' && part !== null && 'kind' in part) writtenUnits(part as Expr, found)
  }
  return found
}

function poweredUnit(base: Expr, power: number): WrittenUnit | null {
  const inner = unitGroup(base)
  if (!inner) return null
  // A compound unit is grouped, so that the power is of all of it: (g/mol)² and not g/mol².
  const compound = base.kind === 'multiply' || base.kind === 'divide'
  return { latex: compound ? `\\left(${inner.latex}\\right)^{${power}}` : `${inner.latex}^{${power}}`, factor: inner.factor ** power, dimension: inner.dimension.map((value) => value * power) }
}

/** An expression made of units alone, as one unit; null otherwise. */
function unitGroup(expr: Expr): WrittenUnit | null {
  if (expr.kind === 'unit') {
    return { latex: `\\mathrm{${expr.latex ?? expr.text}}`, factor: expr.factor, dimension: expr.dimension }
  }
  if (expr.kind === 'multiply' || expr.kind === 'divide') {
    const left = unitGroup(expr.left)
    const right = unitGroup(expr.right)
    if (!left || !right) return null
    const power = expr.kind === 'multiply' ? 1 : -1
    return {
      latex: `${left.latex}${expr.kind === 'multiply' ? '\\,' : '/'}${right.latex}`,
      factor: left.factor * right.factor ** power,
      dimension: left.dimension.map((value, i) => value + power * right.dimension[i])
    }
  }
  if (expr.kind === 'power' && expr.exponent.kind === 'number') return poweredUnit(expr.base, expr.exponent.value)
  if (expr.kind === 'power' && expr.exponent.kind === 'negate' && expr.exponent.operand.kind === 'number') {
    return poweredUnit(expr.base, -expr.exponent.operand.value)
  }
  return null
}

const UNIT_AT_END =
  /(?:\\[,;:!]|\\\s|\s)*\\(?:mathrm|text)\s*\{(?:[^{}]|\{[^{}]*\})*\}(?:\s*\/\s*\\(?:mathrm|text)\s*\{(?:[^{}]|\{[^{}]*\})*\})*\s*$/

/**
 * Splits `x = 2.50 \pm 0.02\,\mathrm{g}` or `x = (2.50 \pm 0.02)\,\mathrm{g}`
 * into the value, `x = 2.50\,\mathrm{g}`, and the uncertainty,
 * `0.02\,\mathrm{g}`. Null without `\pm`.
 */
export function splitUncertainty(latex: string): { value: string; uncertainty: string } | null {
  const match = /^([^=]*=)(.*)$/s.exec(latex)
  if (!match || !match[2].includes('\\pm')) return null
  let right = match[2].trim()
  const unit = UNIT_AT_END.exec(right)
  const unitText = unit ? unit[0] : ''
  if (unit) right = right.slice(0, unit.index).trim()
  // A power of ten shared by both, as `\left(1.23 \pm 0.04\right) \times 10^{-3}`, goes on each.
  let power = ''
  const shared = /^(\\left\s*\(.*\\right\s*\)|\(.*\))\s*(\\times|\\cdot)\s*(10\s*\^\s*(?:\{[^{}]*\}|-?\d))$/s.exec(right)
  if (shared) {
    right = shared[1]
    power = ` ${shared[2]} ${shared[3]}`
  }
  right = right.replace(/^\\left\s*\(\s*(.*?)\s*\\right\s*\)$/s, '$1').replace(/^\(\s*(.*?)\s*\)$/s, '$1')
  const parts = right.split('\\pm')
  if (parts.length !== 2) return null
  // `x = \\pm\\sqrt{2}`, two values, has no value before `\\pm`, nor `a = 1 \\implies x = \\pm 2`; `L = d = 2.50 \\pm 0.02` has.
  const nominal = parts[0].split(/=|\\approx|\\(?:implies|Rightarrow|Longrightarrow|iff|therefore|quad|qquad)(?![a-zA-Z])/).at(-1) ?? ''
  if (nominal.trim() === '') return null
  return { value: `${match[1]} ${parts[0].trim()}${power}${unitText}`, uncertainty: `${parts[1].trim()}${power}${unitText}` }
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

/** Keep the precision of the expression before a rounded answer. Fall back to the answer when the expression needs unknowns. */
function preferredValues(sides: (Expr | null)[], relations: readonly string[]): Expr[] {
  const index = relations.indexOf('\\approx')
  const order = index < 0 ? sides.reverse() : [...sides.slice(0, index).reverse(), ...sides.slice(index).reverse()]
  return order.filter((side): side is Expr => side !== null)
}

/**
 * What a piece of math gives symbols: a symbol, then what it is, as
 * `m = 2\,\mathrm{kg}`, `k := 2a`, `g \approx 9.8` or a chain such as
 * `m = 2\,\mathrm{kg} = 2000\,\mathrm{g}`, with what follows the symbol
 * from the last side back. Several can share the math, as in
 * `m = 2, \quad g = 9.8`.
 */
function givenIn(latex: string): Giving[] {
  // The math as one relation, which reads units written in \text too. Not `V(x_0) = 0`, the value of a function at a
  // point, which the parser reads as V: read below, where it is left out.
  const head = latex.split(/:=|=|\\approx|\\coloneqq|\\equiv/)[0]
  if (!writtenAsCall(head)) {
    try {
      const { sides, relations } = parseRelation(latex.replace(/\\(?:coloneqq|equiv)(?![a-zA-Z])/g, ':='))
      if (sides.length >= 2 && sides[0].kind === 'symbol' && relations.every((relation) => GIVING.has(relation))) {
        // With the user's own commands written out, as `\\defeq` for `:=`.
        const intent = /:=|\\coloneqq|\\equiv(?![a-zA-Z])/.test(expandMacros(latex)) ? 'define' : null
        return [{ name: sides[0].name, sides: preferredValues(sides.slice(1), relations), intent }]
      }
    } catch {
      // Maybe several statements, as `m = 2, g = 9.8`: read as the step check does.
    }
  }
  const given: Giving[] = []
  // With the user's own commands written out, as `x \defeq 2` for `x = 2`, as the reading of each side does.
  const read = expandMacros(latex)
  const statements = splitMath(read).statements
  // A solved equation may write several *alternatives*. Treat every named
  // branch as an equation for both the values panel and symbolic definitions.
  // A separate given in the same formula still counts, as m = 2 before solving.
  const alternatives = new Set<string>()
  const separators = Array.from(read.matchAll(/\\(?:text\s*\{\s*(?:or|或)\s*\}|lor\b|vee\b)/gi), (match) => match.index)
  if (separators.length) {
    const branches = new Map<string, number>()
    let branch = 0
    for (const statement of statements) {
      const first = statement.sides[0]
      if (!first || statement.sides.length < 2 || !GIVING.has(statement.relations[0])) continue
      const symbol = readSide(first.text)
      if (symbol?.kind !== 'symbol') continue
      while (branch < separators.length && separators[branch] < first.from) branch++
      const previous = branches.get(symbol.name)
      if (previous !== undefined && previous !== branch) alternatives.add(symbol.name)
      branches.set(symbol.name, branch)
    }
  }
  for (const statement of statements) {
    if (statement.continues || statement.sides.length < 2 || !GIVING.has(statement.relations[0])) continue
    const symbol = readSide(statement.sides[0].text)
    if (symbol?.kind !== 'symbol') continue
    const intents = statement.relations.map((relation, at) => relationIntent(read, statement.relationRanges[at], relation))
    // A check anywhere makes the statement one, as `x = 2 \\overset{?}{=} 3`: as the variables panel takes it.
    const intent = alternatives.has(symbol.name) ? 'equation' : intents.includes('check') ? 'check' : intents[0]
    // `V(x_0) = 0`, `f(2) = 4`: the value of a function at a point, not of V nor f. Not counted, as the variables
    // panel does not count it.
    if (writtenAsCall(statement.sides[0].text)) continue
    // Only the sides joined to the symbol by `=`, `:=` or `\approx`: in `x = 2 < 3`, 3 is not x.
    const joined = statement.relations.findIndex((relation, at) => !GIVING.has(relation) || (at > 0 && intents[at] === 'equation'))
    const sides = statement.sides
      .slice(1, joined === -1 ? undefined : joined + 1)
      .map((side) => readSide(side.text))
    // Kept even with no side that can be read, as `x = \lim_{t \to 0} t`, so that definitions are counted as the
    // variables panel counts them (see sources).
    given.push({ name: symbol.name, sides: preferredValues(sides, statement.relations), intent })
  }
  return given
}

/** What a piece of math gives a symbol (see `givenIn`), and what its writer says the relation is. */
interface Giving {
  name: string
  sides: Expr[]
  intent: Intent | null
}

/**
 * The values given to symbols in math such as `$m = 2$`,
 * `$g = 9.81\,\mathrm{m/s^2}$`, `$k := 2a$` or `$g \approx 9.8$`: one
 * symbol, then what it is, which may use units and symbols given before.
 * Of a chain, the last side that can be worked out before rounding counts. Units can also
 * be given alone, as `$[m] = \mathrm{kg}$`: a value without a unit then
 * takes that unit. Values are kept in SI units, with the unit they were
 * given. Later values win. A value written with `\pm` keeps its
 * uncertainty, and every value its significant figures.
 */
export function quantitiesIn(math: readonly string[], before?: (index: number, known: Known) => void): Known {
  const values = new Map<string, number>()
  const units = new Map<string, Dimension>()
  const significance = new Map<string, Significance>()
  const uncertainty = new Map<string, number>()
  const writtenAs = new Map<string, WrittenUnit[]>()
  const exact = new Map<string, Expr>()
  /** Units given alone, as `[m] = \mathrm{kg}`, with how many SI units one of them is: `[E] = \mathrm{eV}` is 1.6e-19 J. */
  const declared = new Map<string, { dimension: Dimension; scale: number }>()
  const sources = new Map<string, { index: number; occurrence: number }>()
  const equations: { index: number; occurrence: number; name: string }[] = []
  for (const [index, whole] of math.entries()) {
    // What is given before each piece of math, for who asks: the maps as they are, to copy what is needed.
    before?.(index, { values, units, significance, uncertainty, writtenAs, exact, sources, equations })
    const declaration = declarationIn(whole)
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
    // A value with its uncertainty, as `m = 2.50 \pm 0.02\,\mathrm{g}`.
    const split = splitUncertainty(whole)
    const latex = split ? split.value : whole
    const occurrences = new Map<string, number>()
    for (const { name, sides, intent } of givenIn(latex)) {
      const occurrence = (occurrences.get(name) ?? 0) + 1
      occurrences.set(name, occurrence)
      if (isEquation(name, sides, intent, values)) {
        equations.push({ index, occurrence, name })
        continue
      }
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
        let counted = significanceOf(side, values, significance)
        // Units of the values it was worked out from count as its own: `m = n M` with M in g/mol is in grams.
        writtenAs.set(name, [...symbolsIn(side).flatMap((used) => writtenAs.get(used) ?? []), ...writtenUnits(side)])
        let spread = split ? uncertaintyOf(split.uncertainty, values) : propagate(side, values, uncertainty)
        // A value without a unit is in the unit given alone, as `E = 2` after `[E] = \mathrm{eV}`.
        const alone = declared.get(name)
        if (alone && !hasUnit(side, units)) {
          // The uncertainty is in the same unit, and the last figure moves with the value.
          value *= alone.scale
          if (split) spread *= alone.scale
          if (Number.isFinite(counted.figures)) counted = withFigures(value, counted.figures)
        }
        significance.set(name, counted)
        values.set(name, value)
        sources.set(name, { index, occurrence })
        if (exactInput(side) && !alone) exact.set(name, side)
        else exact.delete(name)
        // Worked out from values with an uncertainty, a value has one too.
        if (spread > 0) uncertainty.set(name, spread)
        else uncertainty.delete(name)
        dimension ??= alone?.dimension ?? null
        if (dimension) units.set(name, dimension)
        else units.delete(name)
        break
      }
    }
  }
  return { values, units, significance, uncertainty, writtenAs, exact, sources, equations }
}

/**
 * Whether what reads as giving `name` a value is an equation instead, to
 * be solved, which gives it nothing: when its writer says so, as
 * `E \overset{!}{=} V(x)` (or says it is a check, `\overset{?}{=}`); or,
 * when the writer does not say, as with plain `=`, when the symbol has a
 * value already and every side uses a symbol that has none, as `E = V(x)`
 * after `E = 1\,\mathrm{J}`, with x unknown. `E := V(x)` always gives E.
 * Without a value before, `E = V(x)` defines E, as `F = m a` defines F.
 */
function isEquation(name: string, sides: readonly Expr[], intent: Intent | null, values: ReadonlyMap<string, number>): boolean {
  if (intent === 'equation' || intent === 'check') return true
  if (intent === 'define' || !values.has(name) || sides.length === 0) return false
  return sides.every((side) => symbolsIn(side).some((used) => !values.has(used)))
}

/** The size of an uncertainty as written, `0.02\,\mathrm{g}`, in SI units; 0 when it cannot be read. */
function uncertaintyOf(latex: string, values: ReadonlyMap<string, number>): number {
  try {
    const spread = Math.abs(evaluate(parseFormula(latex)[0], values))
    return Number.isFinite(spread) ? spread : 0
  } catch {
    return 0
  }
}

/**
 * The uncertainty of a value worked out from values with uncertainties, to
 * first order, taking them as independent: the square root of the sum of
 * the squares of each one's effect. `f` works the value out from the values
 * of the symbols, or is an expression.
 */
export function propagate(
  f: Expr | ((values: ReadonlyMap<string, number>) => number),
  values: ReadonlyMap<string, number>,
  uncertainty: ReadonlyMap<string, number>
): number {
  const at = typeof f === 'function' ? f : (given: ReadonlyMap<string, number>) => evaluate(f, given)
  const names = typeof f === 'function' ? [...uncertainty.keys()] : symbolsIn(f).filter((name) => uncertainty.has(name))
  let total = 0
  for (const name of names) {
    const value = values.get(name)
    const spread = uncertainty.get(name)
    if (value === undefined || !spread) continue
    const step = Math.max(Math.abs(value) * 1e-6, spread * 1e-3)
    try {
      const slope = (at(new Map(values).set(name, value + step)) - at(new Map(values).set(name, value - step))) / (2 * step)
      if (Number.isFinite(slope)) total += (slope * spread) ** 2
    } catch {
      // Outside what the formula takes on one side: this one is left out.
    }
  }
  return Math.sqrt(total)
}

/** Whether an expression has a unit written in it, or a symbol whose unit is known. */
export function hasUnit(expr: Expr, units: ReadonlyMap<string, Dimension>): boolean {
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
  /** `exactWanted`: worked out from exact numbers, its value is no fraction, as π/4: an exact form may be found for it. */
  | { kind: 'value'; value: number; text: string; exactWanted?: boolean; rounded?: boolean }
  /** An equation whose one symbol without a value was worked out, with the text to insert; `answer` is its value alone. */
  | { kind: 'solved'; unknown: string; value: number; text: string; answer: string; exactWanted?: boolean; rounded?: boolean }
  /** An equation with nothing left to work out: whether its sides are equal, and their units agree. */
  | { kind: 'check'; equal: boolean; sides: string[]; units: 'agree' | 'disagree' | 'unknown' }
  /** A complete inequality or approximation. Never append a value to its last side. */
  | { kind: 'comparison'; holds: boolean; sides: string[] }
  | { kind: 'failure'; reason: 'condition' | 'zero-power' }
  | { kind: 'failure'; reason: 'unreadable'; near?: string; unknownUnit?: boolean }
  /** Symbols without a value: one in an expression, or more than one in an equation. */
  | { kind: 'failure'; reason: 'missing' | 'too-many-unknowns'; missing: string[] }
  /** Things of different units added or set equal, as 2 s + 3 m. */
  | { kind: 'failure'; reason: 'units'; left: string; right: string }
  | { kind: 'failure'; reason: 'not-a-number' | 'no-solution' | 'cannot-work-out' }
  /** A probability of a random variable with no distribution, or one whose parameters make none. */
  | { kind: 'failure'; reason: 'probability'; problem: ProbabilityFailure }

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

/** Units with a name that have kilograms in them, which a result keeps rather than writing grams. */
const NAMED_WITH_MASS = ['N', 'J', 'W', 'Pa', 'C', 'V', 'F', 'Ohm', 'T', 'Wb', 'H']

/**
 * The unit to give a result of this dimension in, from the units it was
 * worked out from (`written`, the last first): one of those with exactly
 * this dimension; else base units, with grams in place of kilograms and
 * litres in place of cubic metres where those were written; else SI units.
 * `factor` is its size in SI units.
 */
export function displayUnit(dimension: Dimension | null, written: readonly WrittenUnit[]): { latex: string; factor: number } {
  if (!dimension || dimension.every((power) => Math.abs(power) < 1e-9)) return { latex: '', factor: 1 }
  for (let i = written.length - 1; i >= 0; i--) {
    if (sameDimension(written[i].dimension, dimension)) return { latex: `\\,${written[i].latex}`, factor: written[i].factor }
  }
  if (NAMED_WITH_MASS.some((name) => sameDimension(parseUnit(name), dimension))) return { latex: dimensionUnitLatex(dimension), factor: 1 }
  const names = written.map((unit) => unit.latex.replace(/\\mathrm/g, ' '))
  const grams = dimension[0] !== 0 && names.some((name) => /(?:^|[^a-zA-Z])[munpkμ]?g(?![a-zA-Z])/.test(name) && !/(?:^|[^a-zA-Z])kg(?![a-zA-Z])/.test(name))
  const litres = dimension[1] !== 0 && dimension[1] % 3 === 0 && names.some((name) => /(?:^|[^a-zA-Z])[munμd]?L(?![a-zA-Z])/.test(name))
  if (!grams && !litres) return { latex: dimensionUnitLatex(dimension), factor: 1 }
  const parts: [string, number][] = [
    [grams ? 'g' : 'kg', dimension[0]],
    [litres ? 'L' : 'm', litres ? dimension[1] / 3 : dimension[1]],
    ...BASE.slice(2).map((name, i): [string, number] => [name, dimension[i + 2]])
  ]
  const power = (name: string, p: number): string => name + (p === 1 ? '' : `^{${Number(p.toFixed(6))}}`)
  const above = parts.filter(([, p]) => p > 0).map(([name, p]) => power(name, p))
  const below = parts.filter(([, p]) => p < 0).map(([name, p]) => power(name, -p))
  const top = above.length > 0 ? above.join('\\cdot ') : '1'
  const body = below.length === 0 ? top : `${top}/${below.length > 1 ? `(${below.join('\\cdot ')})` : below[0]}`
  return { latex: `\\,\\mathrm{${body}}`, factor: (grams ? 1e-3 ** dimension[0] : 1) * (litres ? 1e-3 ** (dimension[1] / 3) : 1) }
}

/** How to write a result: with its significant figures, or with its uncertainty, in the units of the note. */
/**
 * Whether `expr` is worked out from exact numbers alone, as `\frac{1}{3} + 2` or
 * `\int_1^2 4x^3\,dx`: no decimals, no units and no values but those of `unknowns`.
 */
export function exactInput(expr: Expr, unknowns: readonly string[] = []): boolean {
  if (symbolsIn(expr).some((name) => !unknowns.includes(name))) return false
  const exact = (value: unknown): boolean => {
    if (Array.isArray(value)) return value.every(exact)
    if (typeof value !== 'object' || value === null || !('kind' in value)) return true
    const node = value as Expr
    if (node.kind === 'unit') return false
    if (node.kind === 'number') return node.text !== undefined ? /^\d+$/.test(node.text) : Number.isInteger(node.value)
    return Object.values(node).every(exact)
  }
  return exact(expr)
}

/**
 * A fraction with a denominator of at most 1000 that `value` is, to nearly all the digits
 * it was worked out to; null when there is none, as for 1/10000000000.
 */
export function fractionOf(value: number): { numerator: number; denominator: number } | null {
  if (value === 0) return { numerator: 0, denominator: 1 }
  if (!Number.isFinite(value) || Math.abs(value) >= 1e12) return null
  const tolerance = 1e-11 * Math.abs(value)
  // The convergents of its continued fraction.
  let [p0, q0, p1, q1] = [0, 1, 1, 0]
  let rest = Math.abs(value)
  for (let step = 0; step < 20; step++) {
    const whole = Math.floor(rest)
    ;[p0, q0, p1, q1] = [p1, q1, whole * p1 + p0, whole * q1 + q0]
    if (q1 > 1000) return null
    if (Math.abs(Math.abs(value) - p1 / q1) <= tolerance) return { numerator: Math.sign(value) * p1, denominator: q1 }
    if (rest - whole < 1e-12) return null
    rest = 1 / (rest - whole)
  }
  return null
}

/** A value worked out from exact numbers, as LaTeX: a whole number in full, or a fraction; null for others. */
export function exactLatex(value: number): string | null {
  const fraction = fractionOf(value)
  if (!fraction) return null
  const { numerator, denominator } = fraction
  if (Math.abs(numerator / denominator - value) > 1e-14 * Math.abs(value)) return null
  if (denominator === 1) return String(numerator)
  return `${numerator < 0 ? '-' : ''}\\frac{${Math.abs(numerator)}}{${denominator}}`
}

export interface Presentation {
  digits?: number
  figures?: number
  uncertainty?: number
  written?: readonly WrittenUnit[]
}

/** A result as LaTeX, in the unit it is best given in, with its figures or its uncertainty. */
export function resultLatex(value: number, dimension: Dimension | null, how: Presentation = {}): string {
  const unit = displayUnit(dimension, how.written ?? [])
  const shown = value / unit.factor
  if (how.uncertainty && how.uncertainty > 0) {
    const { text, grouped } = formatUncertain(shown, how.uncertainty / unit.factor)
    return unit.latex && !grouped ? `\\left(${text}\\right)${unit.latex}` : text + unit.latex
  }
  const number = how.figures !== undefined && Number.isFinite(how.figures) ? formatSignificant(shown, how.figures) : formatNumber(shown, how.digits)
  return number + unit.latex
}

/** Ignore binary residue (as in 0.1 + 0.2), but mark a decimal shortened for display. */
export function roundedForDisplay(value: number): boolean {
  return Math.abs(Number(value.toPrecision(DIGITS)) - value) > 1e-14 * Math.abs(value)
}

/** Never blur adjacent integers together, even when they differ by less than one part in a trillion. */
function comparisonTolerance(left: number, right: number): number {
  if (Number.isSafeInteger(left) && Number.isSafeInteger(right)) return 0
  return 1e-14 * Math.max(Math.abs(left), Math.abs(right))
}

/** Compare approximations at the precision of the decimal on the right, including unit prefixes. */
function holds(relation: string, left: number, right: number, written: Expr, known: Known): boolean | null {
  const difference = Math.abs(left - right)
  const tolerance = comparisonTolerance(left, right)
  const near = difference <= tolerance
  switch (relation) {
    case '=': return near
    case '<': return left < right && !near
    case '>': return left > right && !near
    case '\\le': case '\\leq': return left < right || near
    case '\\ge': case '\\geq': return left > right || near
    case '\\ne': case '\\neq': return !near
    case '\\approx': {
      const place = significanceOf(written, known.values, known.significance ?? new Map()).place
      // An integer written as a rounded result, as π ≈ 3, is rounded to the unit.
      const step = Number.isFinite(place) ? 10 ** place : Number.isInteger(right) ? 1 : 0
      return difference <= step / 2 + tolerance
    }
    default: return null
  }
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

interface EvaluationOptions {
  significant?: boolean
  decimal?: boolean
  /** Keep only roots allowed by the note, including when a function has been expanded. */
  acceptRoot?: (symbol: string, value: number) => boolean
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
export function evaluateMath(
  source: string,
  known: Known | ReadonlyMap<string, number>,
  options: EvaluationOptions = {}
): MathResult {
  return withSign(source, (text) => evaluateOne(text, known, options))
}

/**
 * Math whose last expression starts with `\\pm` or `\\mp`, as `\\pm \\frac{\\sqrt{6}}{2} \\approx`, worked out
 * with each sign: `\\pm 1.225` when the two are opposites. Else as `work` does it.
 */
function withSign(source: string, work: (text: string) => MathResult): MathResult {
  const trimmed = source.trimEnd()
  const body = trimmed.replace(/(?:=|\\approx)$/, '')
  // Where the last expression starts: after the last relation, or at the start.
  const relation = /(?:=|\\approx)(?![\s\S]*(?:=|\\approx))/.exec(body)
  const start = relation ? relation.index + relation[0].length : 0
  const sign = /^\s*\\(pm|mp)(?![a-zA-Z])/.exec(body.slice(start))
  if (!sign) return work(source)
  const signed = (put: string): string => source.slice(0, start) + put + source.slice(start + sign[0].length)
  const plus = work(signed(' '))
  const minus = work(signed(' -'))
  // A failure says why; an equation, as `x = \\pm 2`, is no value of its own.
  if (plus.kind === 'failure') return plus
  if (minus.kind === 'failure') return minus
  if (plus.kind !== 'value' || minus.kind !== 'value') return work(source)
  // Not opposites, as `\\pm 1 + 2`: two values, which are not written as one.
  // Compared with both sizes, so that small values in SI units, as `\\pm 1\\,\\mathrm{eV} + 1\\,\\mathrm{eV}`, are held to it too.
  const scale = Math.max(Math.abs(plus.value), Math.abs(minus.value))
  if (scale > 0 && Math.abs(plus.value + minus.value) > 1e-9 * scale) return { kind: 'failure', reason: 'cannot-work-out' }
  // `\\pm` before what is positive; `\\mp` before 0 is `\\pm`.
  const [positive, flip] = plus.value >= 0 ? [plus, false] : [minus, true]
  const symbol = (sign[1] === 'pm') !== flip || positive.value === 0 ? '\\pm' : '\\mp'
  return { ...positive, value: plus.value, text: positive.text.replace(/^(\s*(?:= |\\approx )?)/, `$1${symbol} `) }
}

function evaluateOne(
  source: string,
  known: Known | ReadonlyMap<string, number>,
  options: EvaluationOptions
): MathResult {
  const note: Known =
    known instanceof Map ? { values: known as Map<string, number>, units: new Map<string, Dimension>() } : (known as Known)
  const { values, units } = note
  const uncertainty = note.uncertainty ?? new Map<string, number>()
  const figuresOf = (expr: Expr): number | undefined =>
    options.significant ? significanceOf(expr, values, note.significance ?? new Map()).figures : undefined
  const trimmed = source.trimEnd()
  const open = /(?:=|\\approx)$/.test(trimmed)
  const body = open ? trimmed.replace(/(?:=|\\approx)$/, '') : trimmed
  let sides: Expr[]
  let relations: string[]
  try {
    ;({ sides, relations } = parseRelation(body))
  } catch (error) {
    // A name that is not math, as `\mathrm{pH} = -\log(…) =`: what is worked out is after the last equals sign.
    if (error instanceof ParseError && error.near === 'ambiguousMixedNumber') return failureOf(error)
    const last = body.lastIndexOf('=')
    if (!open || last < 0) return failureOf(error)
    try {
      ;({ sides, relations } = parseRelation(body.slice(last + 1)))
    } catch {
      return failureOf(error)
    }
  }
  const comparing = relations.some((relation) => relation !== '=' && relation !== ':=')
  const equation = (!open || comparing) && sides.length >= 2
  // A bare 0^0 depends on convention. Keep powers inside sums and series as written.
  if (sides.some((expr) => expr.kind === 'power' && expr.base.kind === 'number' && expr.base.value === 0 &&
    expr.exponent.kind === 'number' && expr.exponent.value === 0)) return { kind: 'failure', reason: 'zero-power' }
  // The units of the values used, then those written in this math, which come first.
  const written = [
    ...sides.flatMap((side) => symbolsIn(side)).flatMap((name) => note.writtenAs?.get(name) ?? []),
    ...sides.flatMap((side) => writtenUnits(side))
  ]
  try {
    if (!equation) {
      const expr = sides[sides.length - 1]
      // A product of quantities with units, \\prod_{k=1}^{n} m: its unit is not known, and is not left out.
      if (unknownProductUnit(expr, units)) return { kind: 'failure', reason: 'cannot-work-out' }
      const value = evaluate(expr, values)
      if (!Number.isFinite(value)) return { kind: 'failure', reason: 'not-a-number' }
      // From exact numbers, an exact answer: `= \frac{11}{3}` rather than 3.667. After `\approx`, the decimal.
      const exactWanted = !options.significant && !/\\approx$/.test(trimmed) && exactInput(expr)
      const exact = exactWanted ? exactLatex(value) : null
      const dimension = dimensionOf(expr, units)
      const spread = propagate(expr, values, uncertainty)
      const text = exact ?? resultLatex(value, dimension, { figures: figuresOf(expr), uncertainty: spread, written })
      const rounded = !exact && !options.significant && !spread && roundedForDisplay(value / displayUnit(dimension, written).factor)
      return {
        kind: 'value',
        value,
        text: open ? `${source.endsWith(' ') ? '' : ' '}${text}` : ` ${rounded ? '\\approx' : '='} ${text}`,
        ...(rounded ? { rounded: true } : {}),
        ...(exactWanted && exact === null ? { exactWanted: true } : {})
      }
    }

    const missing = [...new Set(sides.flatMap((side) => symbolsIn(side)))].filter((name) => !values.has(name))
    if (comparing && missing.length) return { kind: 'failure', reason: 'condition' }
    if (missing.length > 1 || (missing.length === 1 && sides.length > 2)) {
      return { kind: 'failure', reason: 'too-many-unknowns', missing }
    }
    if (missing.length === 1) {
      const unknown = missing[0]
      // Units that cannot agree, as in `x = 2\,\mathrm{s} + 3\,\mathrm{m}`, are said before solving.
      const unit = unitOfUnknown(sides, unknown, units)
      // Every solution, as 4 - 2\\sqrt{2} and 4 + 2\\sqrt{2} of `-\\frac{9}{2} r^2 + 36 r - 36 = 0`.
      const { roots, unsure } = solveForEvery(sides, unknown, values)
      // A variable name or a unit does not distinguish speed from signed velocity.
      // Only an explicit restriction on the unknown can discard a branch.
      if (unsure && !roots.length) return { kind: 'failure', reason: 'cannot-work-out' }
      const each = roots.filter((x) => !options.acceptRoot || options.acceptRoot(unknown, x))
      if (!Number.isFinite(each[0])) return { kind: 'failure', reason: 'no-solution' }
      const inEquation = new Set(sides.flatMap((side) => symbolsIn(side)))
      const uncertain = new Map([...uncertainty].filter(([name]) => inEquation.has(name)))
      /** How uncertain the solution at `x` is: each solution of `x^2 - a x + b = 0` moves its own way with a. */
      const spreadAt = (x: number): number => {
        if (uncertain.size === 0) return 0
        const spread = propagate(
          (given) => {
            const solved = solveFor(sides, unknown, given, x)
            return typeof solved === 'number' ? solved : NaN
          },
          values,
          uncertain
        )
        // A root the sides touch, which solveFor does not look for: given without one.
        return Number.isFinite(spread) ? spread : 0
      }
      // An unknown alone on one side, as `m = 100.0 + 0.01`, keeps what the other side works out to, by the
      // rules of its operations; elsewhere the fewest figures of what goes in.
      const counted = note.significance ?? new Map<string, Significance>()
      const alone = sides.length === 2 ? sides.findIndex((side) => side.kind === 'symbol' && side.name === unknown) : -1
      const figures = !options.significant
        ? undefined
        : alone >= 0
          ? significanceOf(sides[1 - alone], values, counted).figures
          : Math.min(...sides.map((side) => leastFigures(side, counted)))
      const exactly = !options.significant && !options.decimal && sides.every((side) => exactInput(side, [unknown]))
      const exacts = each.map((x) => (exactly ? exactLatex(x) : null))
      const results = each.map((x, i) => exacts[i] ?? resultLatex(x, unit, { figures, uncertainty: spreadAt(x), written }))
      const factor = displayUnit(unit, written).factor
      const rounded = each.map((x, i) => !exacts[i] && !options.significant && !uncertain.size && roundedForDisplay(x / factor))
      const relation = (i: number): string => options.decimal || rounded[i] ? '\\approx' : '='
      const result = results.map((answer, i) => i === 0 ? answer : `${symbolLatex(unknown)} ${relation(i)} ${answer}`).join(' \\quad\\text{or}\\quad ')
      // `U = m g h` goes on as `= 58.86`; elsewhere the unknown is named.
      const first = sides[0]
      const prefix = first.kind === 'symbol' && first.name === unknown ? '' : ` \\quad\\Rightarrow\\quad ${symbolLatex(unknown)}`
      const text = `${prefix} ${relation(0)} ${result}`
      // Exact numbers whose solutions are no fractions, as 4 ± 2\\sqrt{2}: an exact form may be found for them.
      // So too where roots may be missed, as close together: SymPy finds them all.
      const exactWanted = exactly && (unsure || exacts.some((found) => found === null))
      return { kind: 'solved', unknown, value: each[0], text, answer: result, ...(rounded[0] ? { rounded: true } : {}), ...(exactWanted ? { exactWanted: true } : {}) }
    }

    const sideValues = sides.map((side) => evaluate(side, values))
    if (!sideValues.every(Number.isFinite)) return { kind: 'failure', reason: 'not-a-number' }
    const check = checkDimensions(sides, units)
    const dimensions = sides.map((side) => {
      try {
        return dimensionOf(side, units)
      } catch {
        return null
      }
    })
    // Show the difference even when both numbers round to the same four digits.
    const shown = (digits: number): string[] => sideValues.map((value, i) => resultLatex(value, dimensions[i], { written, digits }))
    const labels = shown(DIGITS)
    let valuesShown = labels
    const distinct = new Set(sideValues).size
    if (new Set(valuesShown).size < distinct) valuesShown = shown(13)
    if (new Set(valuesShown).size < distinct) valuesShown = shown(17)
    if (comparing) {
      if (check.kind === 'disagree') {
        return { kind: 'failure', reason: 'units', left: dimensionUnitLatex(check.left, true), right: dimensionUnitLatex(check.right, true) }
      }
      const matches = relations.map((rel, i) => holds(rel, sideValues[i], sideValues[i + 1], sides[i + 1], note))
      if (matches.includes(null)) return { kind: 'failure', reason: 'condition' }
      return { kind: 'comparison', holds: matches.every(Boolean), sides: valuesShown }
    }
    const equal = check.kind !== 'disagree' && sideValues.every((value) => Math.abs(value - sideValues[0]) <= comparisonTolerance(value, sideValues[0]))
    return { kind: 'check', equal, sides: equal ? labels : valuesShown, units: check.kind }
  } catch (error) {
    if (error instanceof EvalError && /no solution|more than one/.test(error.message)) {
      return { kind: 'failure', reason: 'no-solution' }
    }
    return failureOf(error)
  }
}

/**
 * `wanted`, as `v =` of `8\,\mathrm{J} = \frac{1}{2} M v^2 \implies v =`, worked out from the
 * equation before it, which holds it: the equation is solved for it, whatever value the note gave it
 * earlier, as it is what the equation leads to. Its value alone goes after the `=`. Null when `wanted`
 * is not one symbol before a trailing `=` or `\approx`, or the equation does not hold it; a failure,
 * as other symbols without a value, when it cannot be solved. With it, the values it was solved with:
 * those given, but not the symbol's own.
 */
export function solveLedTo(
  equation: string,
  wanted: string,
  known: Known,
  options: Omit<EvaluationOptions, 'decimal'> = {}
): { result: MathResult; known: Known } | null {
  const open = /^(.*?)\s*(?:=|\\approx)\s*$/s.exec(wanted)
  if (!open) return null
  let name: string
  try {
    const { sides } = parseRelation(open[1].trim())
    if (sides.length !== 1 || sides[0].kind !== 'symbol') return null
    name = sides[0].name
    const read = parseRelation(equation.trim())
    if (read.sides.length < 2 || read.relations.some((relation) => relation !== '=')) return null
    if (!read.sides.some((side) => symbolsIn(side).includes(name))) return null
  } catch (error) {
    if (error instanceof ParseError && error.near === 'ambiguousMixedNumber') return { result: failureOf(error), known }
    return null
  }
  const without = <T>(map: Map<string, T> | undefined): Map<string, T> | undefined =>
    map && new Map([...map].filter(([key]) => key !== name))
  const given: Known = {
    ...known,
    values: without(known.values)!,
    units: without(known.units)!,
    significance: without(known.significance),
    uncertainty: without(known.uncertainty),
    writtenAs: without(known.writtenAs),
    exact: without(known.exact),
    sources: without(known.sources)
  }
  // After `\\approx`, the decimal, as of math that ends with it.
  const result = evaluateMath(equation, given, { ...options, decimal: /\\approx\s*$/.test(wanted) })
  if (result.kind === 'failure') return { result, known: given }
  if (result.kind !== 'solved') return null
  return { result: { ...result, text: `${/\s$/.test(wanted) ? '' : ' '}${result.answer}` }, known: given }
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
