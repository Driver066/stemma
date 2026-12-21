import { calculatorNumber } from '../calculator'
import { hasUnit } from '../formulas/calculate'
import { evaluate } from '../formulas/evaluate'
import { splitMath } from '../check/structure'
import { ParseError, parseRelation, symbolName, symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import { compile } from '../plot/compile'
import { closing, OR, PROBABILITY, readDistribution, readEvent, solveFor, splitTop, unsized } from '../plot/stats'
import type { EventInterval, StatReader } from '../plot/stats'
import { distribution, probabilityOf } from './distributions'
import type { Distribution, Interval } from './distributions'

/**
 * Probability for Work Out Result (⇧⌘E): `P(X \le 3) =` after the note
 * says `X \sim \operatorname{Bin}(10, 0.3)`, in the math before or earlier
 * on the line. What it reads, each put in as its value so that the
 * calculation around it goes on as any other:
 *
 *   P(a < X \le b), \mathbb{P}(…), \Pr(…)  the probability; `|X - m| < c` and
 *                                       `X < a \cup X > b` too
 *   P(A \mid B)                         a conditional probability, of one variable
 *   E[X], E[X^2], \mathbb{E}(X)         its mean, and that of its square
 *   \operatorname{Var}(X), \operatorname{SD}(X)
 *   F_X(x), f_X(x), p_X(x)              its distribution function, density, probabilities
 *   \Phi(z), \Phi^{-1}(p)               the standard normal's
 *
 * and `P(X \le c) = 0.95 \implies c =`: the value that makes it so.
 */

/** The values the note gives its symbols, by name; and the names of the functions it defines, which are not read as these. */
export interface ProbabilityContext {
  values: ReadonlyMap<string, number>
  functions: ReadonlySet<string>
}

/** What a law read from the note is: its distribution, or the symbols its parameters need. */
type Law = { distribution: Distribution } | { missing: string[] } | { bad: true }

/** A random variable the note gives no distribution, one whose parameters have no value, or no distribution. */
export type ProbabilityFailure = { failure: 'no-distribution'; name: string } | { failure: 'missing'; missing: string[] } | { failure: 'parameters'; name: string }

/** The math with each probability put in as a number; or why it cannot be. */
export type ProbabilityWork = { text: string } | ProbabilityFailure

const NO_FUNCTIONS = new Map()

function parseExpr(latex: string): Expr {
  const { sides, relations } = parseRelation(latex, [], {})
  if (sides.length !== 1 || relations.length > 0) throw new ParseError('expression', latex.trim())
  return sides[0]
}

function reader(labels: ReadonlySet<string>): StatReader {
  return {
    parse: parseExpr,
    functions: new Set(),
    data: new Map(),
    labels,
    free: (expr) => symbolsIn(expr),
    hasValue: () => true
  }
}

/** The value of an expression with the note's values; NaN when a symbol has none. */
function valueOf(expr: Expr, values: ReadonlyMap<string, number>, extra: Record<string, number> = {}): number {
  try {
    return compile(expr, NO_FUNCTIONS)({ ...Object.fromEntries(values), ...extra })
  } catch {
    return NaN
  }
}

/** The distributions the math gives its random variables, as X of `X \sim N(0, 1)`: the last given each. */
export function lawsIn(texts: readonly string[], values: ReadonlyMap<string, number>): Map<string, Law> {
  const laws = new Map<string, Law>()
  for (const text of texts) {
    if (!/\\sim(?![A-Za-z])/.test(text)) continue
    let statements
    try {
      statements = splitMath(text).statements
    } catch {
      continue
    }
    for (const statement of statements) {
      statement.relations.forEach((relation, index) => {
        if (relation !== '?') return
        const left = statement.sides[index - (statement.continues ? 1 : 0)]
        const right = statement.sides[index + (statement.continues ? 0 : 1)]
        if (!left || !right) return
        let found
        try {
          found = readDistribution(right.text.replace(/[.;]\s*$/, ''), true, { parse: parseExpr, functions: new Set() })
        } catch {
          found = null
        }
        if (!found) return
        let name: string
        try {
          name = symbolName(left.text)
        } catch {
          return
        }
        const params = found.params.map((param) => valueOf(param, values))
        const missing = [...new Set(found.params.flatMap((param) => symbolsIn(param)).filter((symbol) => !values.has(symbol)))]
        if (missing.length > 0) laws.set(name, { missing })
        else {
          const made = distribution(found.family, params)
          laws.set(name, made ? { distribution: made } : { bad: true })
        }
      })
    }
  }
  return laws
}

/** A number as LaTeX, with all the digits it has: 6.2\times 10^{-16}, not 6.2e-16. */
export function numberLatex(value: number): string {
  if (value === 0) return '0'
  const exponent = Math.floor(Math.log10(Math.abs(value)))
  if (exponent >= -6 && exponent < 15) return String(Number(value.toPrecision(15)))
  const mantissa = Number((value / 10 ** exponent).toPrecision(15))
  return `${mantissa} \\times 10^{${exponent}}`
}

/** `\\operatorname{mean}\\left(1, 2\\right)` or a TI-style probability from calculator history. */
const CALCULATOR_CALL = /^(?:\\operatorname\s*\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}|(round))\s*(?:\\left\s*)?(?=\()/

function fromCalculator(name: string, inside: string): number | null {
  // Only numbers. Keep a random variable for Var(X), a symbol for a named function, and never discard units.
  const args = splitTop(inside, /^,/)
  const values: number[] = []
  for (const arg of args) {
    try {
      const expr = parseExpr(arg)
      if (symbolsIn(expr).length || hasUnit(expr, new Map())) return null
      values.push(evaluate(expr, new Map()))
    } catch {
      return null
    }
  }
  return calculatorNumber(name, values)
}

const EXPECTATION = /^(?:\\mathbb\s*\{\s*E\s*\}|\\mathbb\s+E|\\operatorname\s*\{\s*E\s*\}|\\mathrm\s*\{\s*E\s*\}|E)\s*(?:\\left\s*)?(?=[([])/
const SPREAD = /^(?:\\(?:operatorname|mathrm|text)\s*\{\s*(Var|SD|sd)\s*\}|(Var|SD))\s*(?:\\left\s*)?(?=[([])/
const PHI = /^\\Phi\s*(\^\s*\{\s*-\s*1\s*\}|\^\s*-\s*1)?\s*(?:\\left\s*)?(?=\()/
const OF_LAW = /^([Ffp])\s*_\s*(\{[^{}]*\}|[A-Za-z])\s*(?:\\left\s*)?(?=\()/

/** Why a law cannot be used, or its distribution. */
function lawNamed(laws: ReadonlyMap<string, Law>, name: string): Distribution | ProbabilityFailure {
  const law = laws.get(name)
  if (!law) return { failure: 'no-distribution', name }
  if ('missing' in law) return { failure: 'missing', missing: law.missing }
  if ('bad' in law) return { failure: 'parameters', name }
  return law.distribution
}

/** The event's intervals, with numbers for their ends. */
function intervalsOf(event: string, labels: ReadonlySet<string>, values: ReadonlyMap<string, number>, extra: Record<string, number> = {}): { label: string; intervals: Interval[] } {
  const parts = splitTop(event, OR).map((part) => readEvent(part, reader(labels)))
  const label = parts[0].label
  if (parts.some((part) => part.label !== label)) throw new ParseError('event', event)
  const end = (bound: Expr | null, otherwise: number): number => (bound === null ? otherwise : valueOf(bound, values, extra))
  const intervals = parts
    .flatMap((part) => part.intervals)
    .map((interval: EventInterval) =>
      // An event that cannot happen, as |X| = -1: an empty piece.
      interval.atLeastZero && valueOf(interval.atLeastZero, values, extra) < 0
        ? { from: 1, fromIncluded: true, to: 0, toIncluded: true }
        : { from: end(interval.from, -Infinity), fromIncluded: interval.fromIncluded, to: end(interval.to, Infinity), toIncluded: interval.toIncluded }
    )
  return { label, intervals }
}

/** Where two sets of intervals overlap. */
function overlap(a: readonly Interval[], b: readonly Interval[]): Interval[] {
  const out: Interval[] = []
  for (const x of a) {
    for (const y of b) {
      const [from, fromIncluded] = x.from > y.from ? [x.from, x.fromIncluded] : x.from < y.from ? [y.from, y.fromIncluded] : [x.from, x.fromIncluded && y.fromIncluded]
      const [to, toIncluded] = x.to < y.to ? [x.to, x.toIncluded] : x.to > y.to ? [y.to, y.toIncluded] : [x.to, x.toIncluded && y.toIncluded]
      if (from < to || (from === to && fromIncluded && toIncluded)) out.push({ from, fromIncluded, to, toIncluded })
    }
  }
  return out
}

/** `A \mid B` split at the bar, when both sides read as events; else null. Bars of `|X - m|` are tried too. */
function conditional(event: string, labels: ReadonlySet<string>): [string, string] | null {
  for (const cut of event.matchAll(/\\mid(?![A-Za-z])|\\vert(?![A-Za-z])|\|/g)) {
    const a = event.slice(0, cut.index).trim()
    const b = event.slice(cut.index + cut[0].length).trim()
    if (a === '' || b === '') continue
    try {
      readEvent(a, reader(labels))
      readEvent(b, reader(labels))
      return [a, b]
    } catch {
      continue
    }
  }
  return null
}

/**
 * The math with each probability, mean, variance and the like put in as its value, in brackets; null when
 * it holds none, or none of a variable with a distribution, so that it is worked out as before.
 */
export function withProbabilities(source: string, laws: ReadonlyMap<string, Law>, context: ProbabilityContext): ProbabilityWork | null {
  const labels = new Set(laws.keys())
  let out = ''
  let changed = false
  let index = 0
  while (index < source.length) {
    const rest = source.slice(index)
    const before = source[index - 1] ?? ''
    // Not inside a name, as the P of `\Psi(` or of `aP(`, a product.
    const starts = !/[A-Za-z\\]/.test(before)
    const probability = starts && !context.functions.has('P') ? PROBABILITY.exec(rest) : null
    const expectation = starts && !context.functions.has('E') ? EXPECTATION.exec(rest) : null
    const spread = starts ? SPREAD.exec(rest) : null
    const phi = !context.functions.has('\\Phi') ? PHI.exec(rest) : null
    const ofLaw = starts ? OF_LAW.exec(rest) : null
    const calculator = starts || rest.startsWith('\\') ? CALCULATOR_CALL.exec(rest) : null
    const match = probability ?? expectation ?? spread ?? phi ?? ofLaw ?? calculator
    if (!match) {
      out += source[index]
      index++
      continue
    }
    const open = index + match[0].length
    const close = closing(source, open)
    if (close < 0) return null
    const inside = unsized(source.slice(open + 1, close)).trim()
    const name = calculator && (calculator[1] ?? calculator[2])
    const calculated = name && !context.functions.has(name) ? fromCalculator(name, inside) : null
    let value: number
    if (calculated !== null) {
      value = calculated
    } else if (calculator && !spread && !expectation && !probability) {
      out += source.slice(index, open)
      index = open
      continue
    } else if (probability) {
      let event = inside
      let given: string | null = null
      const split = conditional(inside, labels)
      if (split) [event, given] = split
      let read
      try {
        read = intervalsOf(event, labels, context.values)
      } catch {
        return null
      }
      const law = lawNamed(laws, read.label)
      if (!('cdf' in law)) return law
      if (given !== null) {
        let condition
        try {
          condition = intervalsOf(given, labels, context.values)
        } catch {
          return null
        }
        if (condition.label !== read.label) return null
        // An end with no value, as c of P(X < c \mid X < 1), leaves the probability unknown, not 0.
        const ends = [...read.intervals, ...condition.intervals].flatMap((interval) => [interval.from, interval.to])
        if (ends.some(Number.isNaN)) return null
        const both = probabilityOf(law, overlap(read.intervals, condition.intervals))
        value = both / probabilityOf(law, condition.intervals)
      } else value = probabilityOf(law, read.intervals)
    } else if (expectation || spread) {
      const square = /^([\s\S]+?)\s*\^\s*(?:2|\{\s*2\s*\})$/.exec(inside)
      let name: string
      try {
        name = symbolName(square && expectation ? square[1] : inside)
      } catch {
        return null
      }
      // E of what the note gives no distribution, as the energy E(x), is not this.
      if (!labels.has(name)) {
        out += source.slice(index, open)
        index = open
        continue
      }
      const law = lawNamed(laws, name)
      if (!('cdf' in law)) return law
      if (expectation) value = square ? law.variance + law.mean ** 2 : law.mean
      else value = /^sd$/i.test(spread![1] ?? spread![2]) ? Math.sqrt(law.variance) : law.variance
    } else if (phi) {
      const at = valueOf(parseOr(inside), context.values)
      const normal = distribution('normal', [0, 1])!
      value = phi[1] ? (at > 0 && at < 1 ? normal.quantile(at) : NaN) : normal.cdf(at)
    } else {
      const [, kind, written] = ofLaw!
      let name: string
      try {
        name = symbolName(written.replace(/^\{|\}$/g, ''))
      } catch {
        return null
      }
      // Not a variable with a distribution, or a function the note defines itself, as f_X(t) = t^2.
      if (!labels.has(name) || [name, written.replace(/^\{|\}$/g, '')].some((label) => context.functions.has(`${kind}_{${label.replace(/\s+/g, '')}}`))) {
        out += source.slice(index, open)
        index = open
        continue
      }
      const law = lawNamed(laws, name)
      if (!('cdf' in law)) return law
      const at = valueOf(parseOr(inside), context.values)
      value = kind === 'F' ? law.cdf(at) : law.density(at)
    }
    if (!Number.isFinite(value)) return null
    out += `\\left(${numberLatex(value)}\\right)`
    changed = true
    index = close + 1
  }
  return changed ? { text: out } : null
}

/** An expression, or one that has no value when it does not read. */
function parseOr(latex: string): Expr {
  try {
    return parseExpr(latex)
  } catch {
    return { kind: 'number', value: NaN } as Expr
  }
}

/**
 * The value of `wanted` that makes an equation of a probability hold, as c
 * of `P(X \le c) = 0.95`: the root nearest 0, or for a discrete distribution
 * the whole number whose probability is nearest. Null when the equation is
 * not one of a probability with `wanted` in its event.
 */
export function solveProbability(equation: string, wanted: string, laws: ReadonlyMap<string, Law>, context: ProbabilityContext): { value: number } | ProbabilityFailure | null {
  const text = equation.trim()
  if (context.functions.has('P')) return null
  const probability = PROBABILITY.exec(text)
  if (!probability) return null
  const open = probability[0].length
  const close = closing(text, open)
  if (close < 0) return null
  const after = /^=\s*([\s\S]+)$/.exec(text.slice(close + 1).trim())
  if (!after) return null
  const labels = new Set(laws.keys())
  const event = unsized(text.slice(open + 1, close)).trim()
  let read: ReturnType<typeof intervalsOf>
  let target: Expr
  let symbol: string
  try {
    symbol = symbolName(wanted)
    // Only when the wanted symbol is in the event's bounds: else nothing changes with it.
    const bounds = splitTop(event, OR)
      .flatMap((part) => readEvent(part, reader(labels)).intervals)
      .flatMap((interval) => [interval.from, interval.to])
      .filter((bound): bound is Expr => bound !== null)
    if (!bounds.some((bound) => symbolsIn(bound).includes(symbol))) return null
    read = intervalsOf(event, labels, context.values, { [symbol]: 0 })
    target = parseExpr(after[1])
  } catch {
    return null
  }
  const p = valueOf(target, context.values)
  if (!(p >= 0 && p <= 1)) return null
  const law = lawNamed(laws, read.label)
  if (!('cdf' in law)) return law
  const at = (u: number): number => probabilityOf(law, intervalsOf(event, labels, context.values, { [symbol]: u }).intervals)
  const value = solveFor(law, at, p)
  return value === null ? null : { value }
}
