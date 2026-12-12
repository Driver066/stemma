import { quantitiesIn, resultLatex, splitUncertainty } from '../formulas/calculate'
import { ParseError, parseRelation, symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import { expandMacros } from '../mathMacros'
import { complexAt, definedFunctions, matrixNames, positiveSymbol } from '../symbolic'
import type { MathItem } from './steps'
import { splitMath } from './structure'
import type { Statement } from './structure'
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

export interface ProblemContext {
  variables: VariableEntry[]
  functions: FunctionEntry[]
  units: UnitEntry[]
  assumptions: AssumptionEntry[]
  /** The math works with complex numbers: z, w and ζ are complex, `\arg` and `\operatorname{Log}` take branches. */
  complex: boolean
}

const GIVING = new Set(['=', ':=', '\\approx'])
const ORDER = new Set(['<', '\\le', '>', '\\ge'])
/** Relations of a condition that the step check does not tell apart, by how they are written. */
const CONDITION = /^\\(?:neq?|in|notin)$/

/** Reads one side of a relation alone; null when it does not read. */
function readSide(text: string): Expr | null {
  try {
    const { sides, relations } = parseRelation(text)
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
  const known = quantitiesIn(texts)
  const matrices = matrixNames(texts)
  const variables = new Map<string, VariableEntry>()
  const functions = new Map<string, FunctionEntry>()
  // As symbolic math reads them, in order: `f(x) = 10` after f is defined is an equation, not f again.
  const functionsUsed = definedFunctions(texts)
  /** Where each variable's last definition is: the math's index, and which of the symbol's definitions in it. */
  const lastDefined = new Map<VariableEntry, { index: number; occurrence: number }>()
  const units: UnitEntry[] = []
  const assumptions: AssumptionEntry[] = []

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
      if (GIVING.has(relations[0])) {
        // `f(x) = …`, a name with brackets after it, defines a function, above; `(x) = 2` gives x a value.
        const left = statement.sides[0].text.replace(/\\(?:left|right)(?![a-zA-Z])/g, '')
        const symbol = /[A-Za-z0-9}]\s*\(/.test(left) ? null : readSide(statement.sides[0].text)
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
      const range = extent(statement)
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
    complex: items.some((item) => complexAt([], 0, item.latex))
  }
}
