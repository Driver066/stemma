import { quantitiesIn, resultLatex, splitUncertainty } from '../formulas/calculate'
import type { Known } from '../formulas/calculate'
import { ParseError, parseRelation, symbolsIn } from '../formulas/expression'
import type { Expr, ParseOptions } from '../formulas/expression'
import { expandMacros } from '../mathMacros'
import { evaluate } from '../formulas/evaluate'
import { DIMENSIONLESS, dimensionOf, DimensionError, sameDimension } from '../formulas/units'
import type { Dimension } from '../formulas/units'
import { addDefinedFunctions, complexAt, definedFunctions, inlineFunctions, matrixNames, positiveSymbol } from '../symbolic'
import type { FunctionDefinition } from '../symbolic'
import type { MathItem } from './steps'
import { relationIntent, splitMath, writtenAsCall } from './structure'
import type { Relation, Statement } from './structure'
import { declarationIn } from './units'

/**
 * What a note says before a place in it, as the side bar's Variables panel
 * shows it: the symbols given values, the functions and matrices defined,
 * the units given alone, and the conditions written down, as `x > 0`. It
 * reads the math by the same rules as working out the math at the cursor,
 * symbolic math and the step check, from the math they can use there (see
 * `visibleBefore`), so that it shows what they will take.
 */

/** Where in the note something was written: the math's start, and the stretch of it, from the math's start. */
export interface Written {
  /** The start of the math in the note. */
  from: number
  /** Where in the math it starts. */
  offset: number
  /** In a `[!given]` callout. */
  given: boolean
  /** The whole math it is in, to show if what was taken out of it cannot be typeset. */
  whole: string
}

/** A symbol given a value or an expression, as `m = 2\,\mathrm{kg}` or `v = a t`. */
export interface VariableEntry extends Written {
  kind: 'variable' | 'matrix'
  /** The parser's name of the symbol, as `v _ { 0 }`. */
  name: string
  /** The symbol as written, as `v_0` or `\vec{F}`. */
  symbol: string
  /** What it was given last, as written: everything after the first relation. */
  definition: string
  /** `=`, `:=` or `\approx`, as written. */
  relation: string
  /**
   * The value the math at the place will take for it, as LaTeX with its
   * unit and figures, when the definition does not show it already, as
   * for `v = a t` with a and t given; undefined when there is none, or the
   * definition is the value as it stands, as `m = 2\,\mathrm{kg}`.
   */
  value?: string
  /** The value comes from an earlier definition, at this place in the note: the last could not be worked out. */
  valueFrom?: number
  /** How many times it was given before the last. */
  earlier: number
}

/**
 * Solutions found, written with `\\pm` or `\\mp`, as `x = \\pm\\sqrt{2}\\,\\mathrm{m}`: two values, a result
 * of the working, not a value put in where the symbol is used. Each is listed, as for the cases of a problem.
 */
export interface ResultEntry extends Written {
  kind: 'result'
  latex: string
  /** The symbol as written, as `x`. */
  symbol: string
}

/** A function defined in the note, as `f(x) = x^2 + 1`. */
export interface FunctionEntry extends Written {
  kind: 'function'
  /** The name as written, as `f` or `h_{1}`. */
  name: string
  variable: string
  body: string
}

/** A unit given to symbols alone, as `[m] = \mathrm{kg}`. */
export interface UnitEntry extends Written {
  kind: 'unit'
  latex: string
}

/** A condition written down, as `x > 0`, `0 < t < T`, `n \in \mathbb{Z}` or `a \neq 0`. */
export interface AssumptionEntry extends Written {
  kind: 'assumption'
  latex: string
  /**
   * What the tools make of it: `positive`, a symbol that symbolic math takes
   * as positive, as for `x > 0`; else `noted`, written down for the reader.
   */
  effect: 'positive' | 'noted'
}

/**
 * What reads as giving a symbol a value but is an equation, to be solved:
 * `E = V(x)` after E was given a value, with x unknown, or written as one,
 * `E \overset{!}{=} V(x)`. It does not change E.
 */
export interface EquationEntry extends Written {
  kind: 'equation'
  latex: string
  /** The symbol as written, as `E`. */
  symbol: string
  /** Written as an equation, with `\overset{!}{=}`, rather than read as one. */
  written: boolean
}

/**
 * A relation of values already given, to see whether it holds, as
 * `V(x_0) \le E` with V, x_0 and E given, or one written as a check,
 * `a \overset{?}{=} b`: not a condition that the tools take.
 */
export interface CheckEntry extends Written {
  kind: 'check'
  latex: string
  /** `holds`, `fails`, or `unknown` when a side has no value or the sides have different units. */
  verdict: 'holds' | 'fails' | 'unknown'
  /** The relation with the values of its sides, as `0\,\mathrm{J} \le 1\,\mathrm{J}`; undefined when a side has none. */
  values?: string
}

export interface ProblemContext {
  variables: VariableEntry[]
  functions: FunctionEntry[]
  units: UnitEntry[]
  assumptions: AssumptionEntry[]
  equations: EquationEntry[]
  checks: CheckEntry[]
  results: ResultEntry[]
  /** The math works with complex numbers: z, w and ζ are complex, `\arg` and `\operatorname{Log}` take branches. */
  complex: boolean
}

const GIVING = new Set(['=', ':=', '\\approx'])
const ORDER = new Set(['<', '\\le', '>', '\\ge'])
/** Relations of a condition that the step check does not tell apart, by how they are written. */
const CONDITION = /^\\(?:neq?|in|notin)$/

/** What is given before a statement: values and units, and functions. */
interface Before {
  known: Known
  functions: Map<string, FunctionDefinition>
}

const RELATION_LATEX: Partial<Record<Relation, string>> = { '=': '=', '\\approx': '\\approx', '<': '<', '\\le': '\\le', '>': '>', '\\ge': '\\ge' }

/** Whether `a relation b` holds, a little loosely for `=`, `\\le` and `\\ge`; null when it cannot tell, as for `\\in`. */
function compare(relation: Relation, written: string, a: number, b: number, scale = 0): boolean | null {
  // Rounding is to the size of the numbers worked with, as π of `\\sin \\pi = 0`, not of the result.
  const near = Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b), scale, 1e-300)
  switch (relation) {
    case '=':
    case ':=':
      return near
    case '\\approx':
      return Math.abs(a - b) <= 0.05 * Math.max(Math.abs(a), Math.abs(b))
    case '<':
      return a < b && !near
    case '\\le':
      return a <= b || near
    case '>':
      return a > b && !near
    case '\\ge':
      return a >= b || near
    default:
      return /^\\neq?$/.test(written.trim()) ? !near : null
  }
}

/** Functions whose zeros come from where their argument is, rounded: sines and cosines. */
const PERIODIC = new Set(['sin', 'cos', 'tan', 'cot', 'sec', 'csc'])

/**
 * The size of the numbers an expression is worked out from, for how much rounding to allow, as π of
 * `\\sin \\pi` or 0.3 of `0.1 + 0.2 - 0.3`: what is added or taken a function of counts on its own, what
 * is multiplied counts as the product, so `1 \\times 10^{-19}` is of the size 10^{-19}.
 */
function magnitude(expr: Expr, values: ReadonlyMap<string, number>): number {
  const own = (): number => {
    try {
      const value = evaluate(expr, values)
      return typeof value === 'number' && Number.isFinite(value) ? Math.abs(value) : 0
    } catch {
      return 0
    }
  }
  switch (expr.kind) {
    case 'add':
    case 'subtract':
      return Math.max(own(), magnitude(expr.left, values), magnitude(expr.right, values))
    case 'negate':
      return magnitude(expr.operand, values)
    case 'multiply':
      return magnitude(expr.left, values) * magnitude(expr.right, values)
    case 'divide': {
      const below = magnitude(expr.right, values)
      return below === 0 ? own() : magnitude(expr.left, values) / below
    }
    case 'call':
      // A sine or cosine is 0 where its argument, rounded, is a multiple of π, as `\\sin \\pi`: the argument's rounding
      // counts, but no more than of numbers about 1, which is what these give. Other functions, as `\\exp(-30)`, by the result.
      return PERIODIC.has(expr.fn) ? Math.max(own(), Math.min(magnitude(expr.argument, values), 1)) : own()
    default:
      return own()
  }
}

/** For reading math in which no symbol is a function. */
const NO_FUNCTIONS = { functions: new Set<string>() }

/** Reads one side of a relation alone; null when it does not read. */
function readSide(text: string, options?: ParseOptions): Expr | null {
  try {
    const { sides, relations } = parseRelation(text, [], options)
    return relations.length === 0 && sides.length === 1 ? sides[0] : null
  } catch (error) {
    if (error instanceof ParseError) return null
    throw error
  }
}

/**
 * The text of `latex` from `from` to `to`, widened over the decorations
 * around it that `splitMath` leaves out, as `\boxed{` and `}` of
 * `\boxed{2}` or `\mathbf{` of `\mathbf{v}`, so that its braces match.
 */
export function wholeText(latex: string, from: number, to: number): string {
  let start = from
  let end = to
  for (;;) {
    let depth = 0
    for (const char of latex.slice(start, end)) {
      if (char === '{') depth++
      else if (char === '}') depth--
    }
    if (depth > 0) {
      // An opening brace without its closing one: take in what follows up to it.
      const close = latex.indexOf('}', end)
      if (close === -1) break
      end = close + 1
      continue
    }
    if (depth < 0) {
      // A closing brace without its opening one, as of `\mathbf{a} t` from `a`: take in what comes before, with its command.
      let open = -1
      for (let i = start - 1, level = 0; i >= 0; i--) {
        if (latex[i] === '}') level++
        else if (latex[i] === '{' && level-- === 0) {
          open = i
          break
        }
      }
      if (open === -1) break
      start = /\\[a-zA-Z]+\s*$/.exec(latex.slice(0, open))?.index ?? open
      continue
    }
    // A `\right(` without its `\left`, which `splitMath` leaves out of a side, or the other way round.
    const text = latex.slice(start, end)
    const lefts = text.match(/\\left(?![a-zA-Z])/g)?.length ?? 0
    const rights = text.match(/\\right(?![a-zA-Z])/g)?.length ?? 0
    const left = /\\left\s*$/.exec(latex.slice(0, start))
    if (rights > lefts && left) {
      start = left.index
      continue
    }
    const right = /^\s*\\right\s*(?:\\[a-zA-Z]+|\\.|[^\s\\])/.exec(latex.slice(end))
    if (lefts > rights && right) {
      end += right[0].length
      continue
    }
    // Inside a command's argument, as `v` of `\mathbf{v}`: take in the command and the closing brace.
    const opening = /\\[a-zA-Z]+\s*\{\s*$/.exec(latex.slice(0, start))
    const closing = /^\s*\}/.exec(latex.slice(end))
    if (depth === 0 && opening && closing) {
      start = opening.index
      end += closing[0].length
      continue
    }
    break
  }
  return latex.slice(start, end).trim()
}

/**
 * Math as one line, as the panel shows it: the line breaks `\\\\` and
 * alignment marks `&` of an aligned block are left out, but not those of a
 * matrix or another environment inside it.
 */
export function oneLine(latex: string): string {
  let out = ''
  let depth = 0
  const token = /\\begin\s*\{[^{}]*\}|\\end\s*\{[^{}]*\}|\\\\(?:\s*\[[^\]]*\])?|\\.|&|[^\\&]+/gs
  for (const [part] of latex.matchAll(token)) {
    if (part.startsWith('\\begin')) depth++
    else if (part.startsWith('\\end')) depth = Math.max(0, depth - 1)
    else if (depth === 0 && (part === '&' || part.startsWith('\\\\'))) {
      out += ' '
      continue
    }
    out += part
  }
  return out.replace(/\s+/g, ' ').trim()
}

/** The stretch of math a statement covers. */
function extent(statement: Statement): { from: number; to: number } {
  return { from: statement.sides[0].from, to: statement.sides[statement.sides.length - 1].to }
}

/**
 * A value as written: a number, with a unit or not, and nothing worked out
 * in it, as `2`, `-9.81\,\mathrm{m/s^2}` or `3 \times 10^{8}`.
 */
function standsAsWritten(expr: Expr): boolean {
  let numbers = 0
  const walk = (node: Expr, inPower = false): boolean => {
    switch (node.kind) {
      case 'number':
        if (!inPower) numbers++
        return true
      case 'unit':
        return true
      case 'negate':
        return walk(node.operand, inPower)
      case 'multiply':
      case 'divide':
        return walk(node.left, inPower) && walk(node.right, inPower)
      case 'power':
        // `10^{8}` of `3 \times 10^{8}` is how the number is written, and `\mathrm{s}^{-2}` a unit; `2.5^2` is worked out.
        if ((node.base.kind === 'number' && node.base.value === 10) || node.base.kind === 'unit') return walk(node.exponent, true)
        return false
      default:
        return false
    }
  }
  return walk(expr) && numbers <= 1 && symbolsIn(expr).length === 0
}

/**
 * What `items`, the math a place can use in the order it is written, says
 * there; see ProblemContext. `significant` gives values with their
 * significant figures, as notes that count them do.
 */
export function problemContext(items: readonly MathItem[], options: { significant?: boolean } = {}): ProblemContext {
  const texts = items.map((item) => item.latex)
  // What is given before each piece of math that may hold a check or a condition, read once as the math is read.
  const mayCheck = new Set(texts.flatMap((text, index) => (/[<>]|\\(?:le|ge|leq|geq|leqslant|geqslant|neq?|overset|stackrel)(?![a-zA-Z])/.test(text) ? [index] : [])))
  const snapshots = new Map<number, Before>()
  const functionsSoFar = new Map<string, FunctionDefinition>()
  const known = quantitiesIn(texts, (index, so) => {
    if (index > 0) addDefinedFunctions(functionsSoFar, texts[index - 1])
    if (!mayCheck.has(index)) return
    snapshots.set(index, {
      known: { ...so, values: new Map(so.values), units: new Map(so.units) },
      functions: new Map(functionsSoFar)
    })
  })
  const matrices = matrixNames(texts)
  const variables = new Map<string, VariableEntry>()
  const functions = new Map<string, FunctionEntry>()
  // As symbolic math reads them, in order: `f(x) = 10` after f is defined is an equation, not f again.
  const functionsUsed = definedFunctions(texts)
  /** Where each variable's last definition is: the math's index, and which of the symbol's definitions in it. */
  const lastDefined = new Map<VariableEntry, { index: number; occurrence: number }>()
  const units: UnitEntry[] = []
  const assumptions: AssumptionEntry[] = []
  const equations: EquationEntry[] = []
  const checks: CheckEntry[] = []
  const results: ResultEntry[] = []
  const equationAt = new Set((known.equations ?? []).map(({ index, occurrence, name }) => `${index} ${occurrence} ${name}`))
  /** A side's value and unit, with the functions the note defines put in, as V(x_0); null when it has no value. */
  const valueOf = (text: string, at: Before): { value: number; dimension: Dimension | null; scale: number } | null => {
    // With the functions the note defines put in, brackets after a symbol multiply it, as `a(3)`: nothing is passed over.
    const side = readSide(inlineFunctions(text, at.functions), NO_FUNCTIONS)
    if (!side) return null
    const known = at.known
    try {
      const value = evaluate(side, known.values)
      if (typeof value !== 'number' || !Number.isFinite(value)) return null
      let dimension: Dimension | null = null
      try {
        dimension = dimensionOf(side, known.units)
      } catch (error) {
        // Things of different units added, as metres and seconds: nothing to check.
        if (error instanceof DimensionError) return null
        throw error
      }
      return { value, dimension, scale: Math.max(Math.abs(value), magnitude(side, known.values)) }
    } catch {
      return null
    }
  }
  /** What is given before a statement, in the math before it and in its own math before it: what a check there takes. */
  const beforeStatement = (index: number, read: string, statement: Statement): Before => {
    const own = read.slice(0, statement.sides[0].from).trim()
    const before = snapshots.get(index)
    // Its own math before it gives nothing, as is most often so: what was read once.
    if (before && !/=|\\(?:approx|coloneqq|equiv)(?![a-zA-Z])/.test(own)) return before
    const earlier = texts.slice(0, index)
    if (own !== '') earlier.push(own)
    return { known: quantitiesIn(earlier), functions: definedFunctions(earlier) }
  }
  /** Whether a relation of values holds, as `V(x_0) \le E`, with what is given before it: see CheckEntry. */
  const check = (statement: Statement, read: string, index: number, latex: string, from: number, offset: number, given: boolean, whole: string): CheckEntry => {
    const at = beforeStatement(index, read, statement)
    /** The relation as written, as `\\ne` of `\\overset{?}{\\ne}`. */
    const relationText = (at: number): string => read.slice(statement.relationRanges[at].from, statement.relationRanges[at].to)
    const entry: CheckEntry = { kind: 'check', latex, verdict: 'unknown', from, offset, given, whole }
    const sides = statement.sides.map((side) => valueOf(side.text, at))
    if (sides.some((side) => side === null)) return entry
    const numbers = sides as { value: number; dimension: Dimension | null; scale: number }[]
    // Of one unit: a side with a unit is not compared with one whose unit is not known (a symbol given a plain
    // number, as b of `b = 1`), save 0, which is 0 in any unit.
    const units = numbers.map((side) => side.dimension).filter((dimension): dimension is Dimension => dimension !== null)
    if (units.some((dimension) => !sameDimension(dimension, units[0]))) return entry
    const withUnit = units.find((dimension) => !sameDimension(dimension, DIMENSIONLESS))
    if (withUnit && numbers.some((side) => side.dimension === null && side.value !== 0)) return entry
    const shown = numbers.map(({ value, dimension }) => resultLatex(value, dimension))
    entry.values = shown.reduce((text, side, at) => `${text} ${RELATION_LATEX[statement.relations[at - 1]] ?? relationText(at - 1)} ${side}`)
    let verdict: boolean | null = true
    for (const [at, relation] of statement.relations.entries()) {
      const holds = compare(relation, relationText(at), numbers[at].value, numbers[at + 1].value, Math.max(numbers[at].scale, numbers[at + 1].scale))
      if (holds === null) verdict = null
      else if (verdict !== null) verdict = verdict && holds
    }
    entry.verdict = verdict === null ? 'unknown' : verdict ? 'holds' : 'fails'
    if (verdict === null) entry.values = undefined
    return entry
  }

  for (const [index, item] of items.entries()) {
    const { latex, from, given } = item
    if (declarationIn(latex)) {
      units.push({ kind: 'unit', latex: latex.trim(), from, offset: 0, given, whole: latex })
      continue
    }
    const positive = positiveSymbol(latex)
    for (const [name, definition] of definedFunctions([latex])) {
      const used = functionsUsed.get(name)
      if (used?.body !== definition.body || used.variable !== definition.variable) continue
      const offset = Math.max(0, latex.indexOf(name))
      functions.delete(name)
      functions.set(name, { kind: 'function', name, variable: definition.variable, body: definition.body, from, offset, given, whole: latex })
    }
    // Read with the user's own commands written out, as calculations read it: `x \defeq 2` defines x. Places in the
    // written-out math are not places in the note, so its entries go to the start of the math.
    const read = expandMacros(latex)
    const place = (offset: number): number => (read === latex ? offset : 0)
    const occurrences = new Map<string, number>()
    for (const statement of splitMath(read).statements) {
      if (statement.continues || statement.sides.length < 2) continue
      const { relations } = statement
      const written = (range: { from: number; to: number }): string => oneLine(wholeText(read, range.from, range.to))
      const intents = relations.map((relation, at) => relationIntent(read, statement.relationRanges[at], relation))
      const range = extent(statement)
      if (intents.includes('check')) {
        // Counted as calculations count what gives a symbol a value, as `x \\overset{?}{=} 2` is to them.
        if (GIVING.has(relations[0]) && !writtenAsCall(statement.sides[0].text)) {
          const symbol = readSide(statement.sides[0].text)
          if (symbol?.kind === 'symbol') occurrences.set(symbol.name, (occurrences.get(symbol.name) ?? 0) + 1)
        }
        checks.push(check(statement, read, index, written(range), from, place(range.from), given, latex))
        continue
      }
      if (GIVING.has(relations[0])) {
        // `f(x) = …`, a name with brackets after it, defines a function, above; `(x) = 2` gives x a value.
        const symbol = writtenAsCall(statement.sides[0].text) ? null : readSide(statement.sides[0].text)
        if (symbol?.kind !== 'symbol') continue
        // Only the sides joined to the symbol by `=`, `:=` or `\approx`: in `x = 2 < 3`, 3 is not x.
        const joined = relations.findIndex((relation) => !GIVING.has(relation))
        const last = statement.sides[joined === -1 ? statement.sides.length - 1 : joined]
        // From the first side after the relation, which may itself be decorated, as `\overset{\text{def}}{=}`.
        const definition = oneLine(wholeText(read, statement.sides[1].from, last.to))
        const name = symbol.name
        // Counted as calculations count them, even when there is nothing to show.
        const occurrence = (occurrences.get(name) ?? 0) + 1
        occurrences.set(name, occurrence)
        if (definition === '') continue
        if (equationAt.has(`${index} ${occurrence} ${name}`)) {
          equations.push({
            kind: 'equation',
            latex: written(range),
            symbol: written(statement.sides[0]),
            written: intents[0] === 'equation',
            from,
            offset: place(range.from),
            given,
            whole: latex
          })
          continue
        }
        if (/^\\[mp][pm](?![a-zA-Z])/.test(definition.split(/=|\\approx/).at(-1)?.trim() ?? '')) {
          results.push({ kind: 'result', latex: written(range), symbol: written(statement.sides[0]), from, offset: place(range.from), given, whole: latex })
          continue
        }
        const before = variables.get(name)
        variables.delete(name)
        const entry: VariableEntry = {
          kind: matrices.has(name) ? 'matrix' : 'variable',
          name,
          symbol: written(statement.sides[0]),
          definition,
          relation: written(statement.relationRanges[0]),
          earlier: before ? before.earlier + 1 : 0,
          from,
          offset: place(statement.sides[0].from),
          given,
          whole: latex
        }
        variables.set(name, entry)
        lastDefined.set(entry, { index, occurrence })
        continue
      }
      const condition = relations.some(
        (relation, at) => ORDER.has(relation) || (relation === '?' && CONDITION.test(written(statement.relationRanges[at])))
      )
      if (!condition || relations.some((relation) => GIVING.has(relation))) continue
      // About symbols: `2 < 3` says nothing of the problem.
      if (!statement.sides.some((side) => symbolsIn(readSide(side.text) ?? { kind: 'number', value: 0 }).length > 0)) continue
      // Of values all given already, as `V(x_0) \le E`: a check of the working, not a condition on the problem.
      const seen = check(statement, read, index, written(range), from, place(range.from), given, latex)
      if (seen.verdict !== 'unknown' || seen.values !== undefined) {
        checks.push(seen)
        continue
      }
      // Written again, a condition is listed once, where it was written last.
      const again = assumptions.findIndex((other) => other.latex === written(range))
      if (again !== -1) assumptions.splice(again, 1)
      assumptions.push({
        kind: 'assumption',
        latex: written(range),
        effect: positive !== null && statement.sides.length === 2 ? 'positive' : 'noted',
        from,
        offset: place(range.from),
        given,
        whole: latex
      })
    }
  }

  const { values, units: dimensions, significance, uncertainty, writtenAs, exact, sources } = known
  for (const entry of variables.values()) {
    const defined = lastDefined.get(entry)!
    const value = values.get(entry.name)
    const source = sources?.get(entry.name)
    if (value === undefined || source === undefined || entry.kind === 'matrix') continue
    const shown = resultLatex(value, dimensions.get(entry.name) ?? null, {
      figures: options.significant ? significance?.get(entry.name)?.figures : undefined,
      uncertainty: uncertainty?.get(entry.name),
      written: writtenAs?.get(entry.name)
    })
    if (source.index !== defined.index || source.occurrence !== defined.occurrence) {
      // The last definition could not be worked out: the value is that of an earlier one.
      entry.value = shown
      entry.valueFrom = items[source.index].from
      continue
    }
    if (exact?.has(entry.name)) continue
    // A value written with its uncertainty, as `2.50 \pm 0.02\,\mathrm{m}`, stands as written if its value does.
    const split = splitUncertainty(`x = ${entry.definition}`)
    const nominal = split ? split.value.slice(split.value.indexOf('=') + 1) : entry.definition
    const last = readSide(nominal.split(/=|\\approx/).at(-1) ?? '')
    if (last && standsAsWritten(last)) continue
    entry.value = shown
  }

  return {
    variables: [...variables.values()].sort((a, b) => a.from - b.from || a.offset - b.offset),
    functions: [...functions.values()].sort((a, b) => a.from - b.from || a.offset - b.offset),
    units,
    assumptions,
    equations,
    checks,
    results,
    complex: items.some((item) => complexAt([], 0, item.latex))
  }
}
