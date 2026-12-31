import { ParseError, parseRelation, symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import { DIMENSIONLESS, DimensionError, dimensionOf, formatDimension, parseUnit, sameDimension } from '../formulas/units'
import type { Dimension } from '../formulas/units'
import { inherited } from './scope'
import { AMBIGUOUS_SLASH } from './steps'
import type { MathItem } from './steps'
import { plainMath, relationIntent, splitMath } from './structure'
import type { Side } from './structure'

/**
 * Checks the units of a note's working: that the sides of every equation,
 * and the terms of every sum, have the same unit, and that what goes into a
 * function or an exponent has none.
 *
 * Only symbols the note gives a unit to have one: written `[m] = \mathrm{kg}`
 * or `[v] = L/T`, or given a value with a unit, as `g = 9.8\,\mathrm{m/s^2}`.
 * A symbol defined from those, as `p = mv`, takes the unit of what defines
 * it. Anything with a symbol of no known unit is not checked.
 */

export type UnitFinding =
  /** One side of a statement has another unit than the side before it. */
  | { kind: 'units-sides'; from: number; to: number; left: Dimension; right: Dimension }
  /** Things of different units are added within a side. */
  | { kind: 'units-terms'; from: number; to: number; left: Dimension; right: Dimension }
  /** What goes into a function or an exponent has a unit. */
  | { kind: 'units-inside'; from: number; to: number; unit: Dimension }
  /** A symbol defined again with another unit than it had: maybe a name for something else. */
  | { kind: 'units-changed'; from: number; to: number; symbol: string; before: Dimension; after: Dimension }

/** Where a symbol's unit comes from: said outright, or worked out from what defines it. */
interface Unit {
  dimension: Dimension
  declared: boolean
}

type Units = Map<string, Unit>

/** `[m] = \mathrm{kg}`, `[m] = [M] = \mathrm{kg}` or `[v] = LT^{-1}`. */
const DECLARATION = /^\s*((?:\[[^[\]]+\]\s*=\s*)+)([^[\]]+?)\s*[.,;]?\s*$/s

/** Letters of dimensions, as in `[v] = LT^{-1}`, and the units they stand for. */
const LETTERS: [RegExp, string][] = [
  [/\\Theta/g, ' \\mathrm{K} '],
  [/(?<!\\[a-zA-Z]*)M/g, ' \\mathrm{kg} '],
  [/(?<!\\[a-zA-Z]*)L/g, ' \\mathrm{m} '],
  [/(?<!\\[a-zA-Z]*)T/g, ' \\mathrm{s} ']
]

/**
 * Reads one expression. Brackets after a symbol are a factor, as in `m(g + a)`;
 * with `dependencies`, brackets that hold only symbols say what it depends on, as in `x(t)`.
 */
function read(text: string, dependencies = false): Expr | null {
  try {
    const { sides, relations } = parseRelation(text, [], dependencies ? {} : { functions: new Set() })
    return relations.length === 0 && sides.length === 1 ? sides[0] : null
  } catch (error) {
    if (error instanceof ParseError) return null
    throw error
  }
}

/** Whether `expr` has a unit written in it. */
function hasUnit(expr: Expr): boolean {
  if (expr.kind === 'unit') return true
  return Object.values(expr).some((part) => typeof part === 'object' && part !== null && 'kind' in part && hasUnit(part as Expr))
}

/** The unit a declaration gives, read from `\mathrm{kg}`, `L/T` or `1`. */
function declaredUnit(text: string): Dimension | null {
  const written = /\\(?:mathrm|text|textrm|rm|operatorname)\b/.test(text) ? text : LETTERS.reduce((all, [letter, unit]) => all.replace(letter, unit), text)
  const expr = read(written)
  if (!expr || symbolsIn(expr).length > 0) return null
  if (!hasUnit(expr) && !(expr.kind === 'number' && expr.value === 1)) return null
  try {
    return dimensionOf(expr, new Map())
  } catch (error) {
    if (error instanceof DimensionError) return null
    throw error
  }
}

/** The symbols a declaration gives a unit to, and the unit; null when the math is not one. */
export function declarationIn(latex: string): { names: string[]; dimension: Dimension; unit: string } | null {
  const match = DECLARATION.exec(latex)
  if (!match) return null
  const dimension = declaredUnit(match[2])
  if (!dimension) return null
  const names: string[] = []
  for (const [, inner] of match[1].matchAll(/\[([^[\]]+)\]/g)) {
    for (const part of inner.split(',')) {
      // Bold and the like are taken off as they are in the working: `[\mathbf{v}]` is v's.
      const expr = read(plainMath(part))
      if (!expr || expr.kind !== 'symbol') return null
      names.push(expr.name)
    }
  }
  return names.length > 0 ? { names, dimension, unit: match[2] } : null
}

/**
 * A bare number added to something, as the 1 in `x + 1`, often stands for
 * a quantity whose unit was left out: it counts as having any unit.
 */
function withoutBareNumbers(expr: Expr): Expr {
  const bare = (part: Expr): boolean =>
    (part.kind === 'number' && part.value !== 0) || (part.kind === 'negate' && bare(part.operand)) || (symbolsIn(part).length === 0 && !hasUnit(part) && part.kind !== 'constant')
  const zero: Expr = { kind: 'number', value: 0 }
  const walk = (part: Expr): Expr => {
    // Only beside something with a unit: `1 + 1` is a number, as in `x^{1+1}`.
    if ((part.kind === 'add' || part.kind === 'subtract') && !(bare(part.left) && bare(part.right))) {
      return { ...part, left: bare(part.left) ? zero : walk(part.left), right: bare(part.right) ? zero : walk(part.right) }
    }
    const copy: Record<string, unknown> = { ...part }
    for (const [key, value] of Object.entries(part)) {
      if (typeof value === 'object' && value !== null && 'kind' in value) copy[key] = walk(value as Expr)
      else if (Array.isArray(value)) copy[key] = value.map((each) => (typeof each === 'object' && each !== null && 'kind' in each ? walk(each as Expr) : each))
    }
    return copy as Expr
  }
  return walk(expr)
}

/** A slash before a number with a unit, as `2\\pi/86164\\ \\mathrm{s}`: meant as `2\\pi/(86164\\,\\mathrm{s})`, which is not how it reads. */
const DIVIDED_UNIT = /\/\s*\d[\d.]*\s*(?:\\[,;:! ]|\\q?quad|~|\s)*\\(?:mathrm|text|textrm|rm)(?![a-zA-Z])/
const DOTS = /\\d?dot(?![a-zA-Z])/
const SECOND = parseUnit('s')

type Reading =
  | { kind: 'known'; dimension: Dimension }
  | { kind: 'unknown' }
  | { kind: 'error'; error: DimensionError }

/** The unit of a side, as far as `units` tells it. */
function unitOf(side: Side, units: Units): Reading {
  // `p^2/2m` is meant as `p^2/(2m)`, which is not how it reads.
  if (AMBIGUOUS_SLASH.test(side.text) || DIVIDED_UNIT.test(side.text)) return { kind: 'unknown' }
  const table = new Map([...units].map(([name, unit]) => [name, unit.dimension]))
  // Dots are taken as derivatives in time only when t is a time: in math they are often in another variable.
  const time = table.get('t')
  if (DOTS.test(side.text) && !(time && sameDimension(time, SECOND))) return { kind: 'unknown' }
  // `x(t)` is x of t or x times t: only what both readings agree on is told.
  const reading = readingOf(read(side.text), table)
  const other = readingOf(read(side.text, true), table)
  return sameReading(reading, other) ? reading : { kind: 'unknown' }
}

function readingOf(expr: Expr | null, table: Map<string, Dimension>): Reading {
  if (!expr) return { kind: 'unknown' }
  // A side that is only a number, as `2` in `x = 2`, may have had its unit left out.
  if (symbolsIn(expr).length === 0 && !hasUnit(expr)) return { kind: 'unknown' }
  try {
    const dimension = dimensionOf(withoutBareNumbers(expr), table)
    return dimension ? { kind: 'known', dimension } : { kind: 'unknown' }
  } catch (error) {
    if (error instanceof DimensionError) return { kind: 'error', error }
    throw error
  }
}

function sameReading(one: Reading, other: Reading): boolean {
  if (one.kind === 'known' && other.kind === 'known') return sameDimension(one.dimension, other.dimension)
  return one.kind === other.kind
}

/** The symbol a side is, alone; null when it is more than one. */
function loneSymbol(side: Side): string | null {
  const expr = read(side.text)
  return expr?.kind === 'symbol' ? expr.name : null
}

/** Checks the units of `items`, in order, section by section as `checkMath` does. */
export function checkUnits(items: readonly MathItem[]): UnitFinding[] {
  const findings: UnitFinding[] = []
  const known = new Map<number, Units>()
  let units: Units = new Map()
  // Repeated sides in the same environment have the same reading. Only
  // the caller attaches source positions, even when the reading is an error.
  const readings = new Map<string, Reading>()
  function define(name: string, unit: Unit): void {
    units.set(name, unit)
    readings.clear()
  }
  let section = 0
  let last: { side: Side; item: MathItem } | null = null
  for (const item of items) {
    if (item.section !== section) {
      known.set(section, units)
      section = item.section
      units = new Map(inherited(known, item))
      readings.clear()
      last = null
    }
    const declaration = declarationIn(item.latex)
    if (declaration) {
      for (const name of declaration.names) define(name, { dimension: declaration.dimension, declared: true })
      last = null
      continue
    }
    const report = !item.ignored
    const at = (side: Side): { from: number; to: number } => ({ from: item.from + side.from, to: item.from + side.to })
    const { statements } = splitMath(item.latex)
    for (let s = 0; s < statements.length; s++) {
      const statement = statements[s]
      if (statement.relations.includes('?')) continue
      const sides: { side: Side; own: boolean }[] = statement.sides.map((side) => ({ side, own: true }))
      if (statement.continues) {
        const previous = s > 0 ? statements[s - 1].sides.at(-1) : last && last.item.display && item.display ? last.side : null
        // A side from earlier math is compared with, but marked where it is.
        if (previous) sides.unshift({ side: previous, own: s > 0 })
      }
      // What a symbol alone on the left is defined as. A check, `x \overset{?}{=} …`, or an equation marked
      // `\overset{!}{=}` defines nothing: its sides are only compared.
      const intents = statement.relations.map((relation, at) => relationIntent(item.latex, statement.relationRanges[at], relation))
      const defining = !intents.includes('check') && intents[0] !== 'equation'
      const defined = defining && !statement.continues && statement.sides.length > 1 ? loneSymbol(statement.sides[0]) : null
      let reference: Dimension | null = null
      let wrong = false
      for (const [index, { side, own }] of sides.entries()) {
        if (index === 0 && defined) continue
        let reading = readings.get(side.text)
        if (!reading) {
          reading = unitOf(side, units)
          readings.set(side.text, reading)
        }
        if (reading.kind === 'unknown') continue
        if (reading.kind === 'error') {
          wrong = true
          if (report && own) {
            const { error } = reading
            if (sameDimension(error.right, DIMENSIONLESS) && /must have no unit/.test(error.message)) {
              findings.push({ kind: 'units-inside', ...at(side), unit: error.left })
            } else {
              findings.push({ kind: 'units-terms', ...at(side), left: error.left, right: error.right })
            }
          }
          break
        }
        if (reference && !sameDimension(reference, reading.dimension)) {
          wrong = true
          if (report && own) findings.push({ kind: 'units-sides', ...at(side), left: reference, right: reading.dimension })
          break
        }
        reference = reading.dimension
      }
      if (defined && reference && !wrong) {
        const before = units.get(defined)
        if (!before) {
          define(defined, { dimension: reference, declared: false })
        } else if (!sameDimension(before.dimension, reference)) {
          const left = statement.sides[0]
          if (before.declared) {
            if (report) findings.push({ kind: 'units-sides', ...at(statement.sides[1]), left: before.dimension, right: reference })
          } else {
            if (report) findings.push({ kind: 'units-changed', ...at(left), symbol: left.text.trim(), before: before.dimension, after: reference })
            define(defined, { dimension: reference, declared: false })
          }
        }
      }
    }
    const lastStatement = statements.at(-1)
    last = lastStatement ? { side: lastStatement.sides.at(-1) as Side, item } : null
  }
  return findings
}

/** Units that a dimension is shown in when it is theirs exactly. */
const NAMED = ['N', 'J', 'W', 'Pa', 'C', 'V', 'T'] as const

/** A unit for a message: a named one as `J`, else in base units as `kg·m/s`; `1` for none. */
export function unitLabel(dimension: Dimension): string {
  const named = NAMED.find((name) => sameDimension(parseUnit(name), dimension))
  return named ?? formatDimension(dimension)
}
