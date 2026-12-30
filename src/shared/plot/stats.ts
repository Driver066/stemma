import { ParseError, parseRelation, symbolName } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import { distribution, familyNamed, FAMILIES, probabilityOf } from '../stats/distributions'
import type { Distribution, Family, Interval } from '../stats/distributions'
import { compile } from './compile'
import type { Env } from './compile'
import type { LineProblem, PlotFunction, PlotProblem } from './read'
import { valueTex } from './svg'

/**
 * Probability and statistics in a ```plot block, as STAT 4201 and 4202
 * write them:
 *
 *     X \sim N(0, 1)                the density; for a discrete one, sticks
 *     P(-1.96 \le X \le 1.96)       shaded under it, with the probability
 *     P(|T| > c) = 0.05             c solved for, and shaded
 *     D = \{2.1, 3.4, 3.9\}         data, to draw by name
 *     \operatorname{hist}(D)        a histogram; \text{bins} = 8, \text{density}
 *     \operatorname{box}(D)         a box plot
 *     \operatorname{scatter}(P), \text{fit}   points and their least-squares line
 *
 * N(μ, σ²) is by its variance; Exp(λ) and Gamma(α, λ) by their rate; Geo(p)
 * and NegBin(k, p) count the trials up to the k-th success.
 */

/** Values of a random variable: `from < X ≤ to` and the like; a missing end is ±∞. */
export interface EventInterval {
  from: Expr | null
  fromIncluded: boolean
  to: Expr | null
  toIncluded: boolean
  /** Empty unless this is at least 0: the c of `|X - m| = c`, whose two points are no event when c < 0. */
  atLeastZero?: Expr
}

export type StatItem =
  /** `X \sim N(0, 1)`: the density, or for a discrete distribution its probabilities as sticks. */
  | { kind: 'distribution'; family: Family; params: Expr[]; label: string | null }
  /**
   * `P(a \le X \le b)`: the probability, shaded under the distribution of X.
   * With `target`, as `P(X \le c) = 0.95`: the symbol c is what makes it so.
   */
  | { kind: 'probability'; label: string | null; intervals: EventInterval[]; target?: { symbol: string; p: Expr } }
  /** Data: a histogram, a box plot, or points, with their least-squares line when `fit`. */
  | { kind: 'data'; chart: 'histogram' | 'box' | 'scatter'; values: number[]; pairs: [number, number][]; bins?: number; width?: number; density?: boolean; fit?: boolean }

export type StatKind = StatItem['kind']
export const STAT_KINDS: ReadonlySet<string> = new Set<StatKind>(['distribution', 'probability', 'data'])

/** Numbers of a data set, or pairs of them. */
export interface DataSet {
  values: number[]
  pairs: [number, number][]
}

export interface StatReader {
  parse: (latex: string) => Expr
  functions: ReadonlySet<string>
  data: ReadonlyMap<string, DataSet>
  /** The names the block gives a distribution, as X in `X \sim N(0, 1)`. */
  labels: ReadonlySet<string>
  free: (expr: Expr) => string[]
  hasValue: (symbol: string) => boolean
}

// ------------------------------------------------------------ Reading

/** Splits at a separator outside brackets. */
export function splitTop(text: string, separator: RegExp): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      const word = /^\\[A-Za-z]+/.exec(text.slice(index))?.[0]
      if (depth === 0) {
        const match = separator.exec(text.slice(index))
        if (match && match.index === 0) {
          out.push(text.slice(start, index))
          start = index + match[0].length
          index = start - 1
          continue
        }
      }
      if (text[index + 1] === '{') depth++
      else if (text[index + 1] === '}') depth--
      index += word ? word.length - 1 : 1
      continue
    }
    if (depth === 0) {
      const match = separator.exec(text.slice(index))
      if (match && match.index === 0) {
        out.push(text.slice(start, index))
        start = index + match[0].length
        index = start - 1
        continue
      }
    }
    if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth--
  }
  out.push(text.slice(start))
  return out.map((part) => part.trim())
}

const COMMA = /^,/

/** Where the bracket that opens at `open` closes, counting `\{ \}` too; -1 when it does not. */
export function closing(text: string, open: number): number {
  let depth = 0
  for (let index = open; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      if (text[index + 1] === '{') depth++
      else if (text[index + 1] === '}') depth--
      index++
      if (depth === 0 && index > open) return index
      continue
    }
    if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth--
    if (depth === 0) return index
  }
  return -1
}

/** Without `\left` and `\right`, which only size brackets. */
export function unsized(text: string): string {
  return text.replace(/\\(?:left|right|bigl?|bigr?|Bigl?|Bigr?)(?![A-Za-z])\s*/g, '')
}

/** A number written in a data list or as an option: made of numbers only. */
function numberOf(latex: string, reader: Pick<StatReader, 'parse'>): number {
  const expr = reader.parse(latex)
  let value = NaN
  try {
    value = compile(expr, new Map())({})
  } catch {
    // Not a number.
  }
  if (!Number.isFinite(value)) throw new ParseError('number', latex.trim())
  return value
}

/** The numbers, or pairs, of a list: `\{1, 2, 3\}`, `[1, 2, 3]`, `(1, 2), (3, 4)`, or the inside of one. */
function readList(text: string, reader: Pick<StatReader, 'parse'>): DataSet {
  let inner = unsized(text).trim()
  const braced = /^\\\{([\s\S]*)\\\}$/.exec(inner) ?? /^\[([\s\S]*)\]$/.exec(inner)
  if (braced) inner = braced[1]
  const values: number[] = []
  const pairs: [number, number][] = []
  for (const part of splitTop(inner, COMMA)) {
    if (part === '') continue
    const pair = /^\(([\s\S]*)\)$/.exec(part)
    if (pair) {
      const sides = splitTop(pair[1], COMMA)
      if (sides.length !== 2) throw new ParseError('pair', part)
      pairs.push([numberOf(sides[0], reader), numberOf(sides[1], reader)])
    } else values.push(numberOf(part, reader))
  }
  if (values.length > 0 && pairs.length > 0) throw new ParseError('data', text.trim())
  return { values, pairs }
}

/** `D = \{1, 2, 3\}` or `D = [1, 2, 3]`: a data set and its name, or null when the line is not one. */
export function readDataDefinition(text: string, reader: Pick<StatReader, 'parse'>): { name: string; set: DataSet } | null {
  const match = /^\s*((?:[A-Za-z]|\\[A-Za-z]+)(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?)\s*=\s*((?:\\left\s*)?(?:\\\{|\[)[\s\S]*)$/.exec(text)
  if (!match) return null
  const list = unsized(match[2]).trim()
  if (!/^(?:\\\{[\s\S]*\\\}|\[[\s\S]*\])$/.test(list)) return null
  // `x \in [0, 1]` is a range, and `[a, b]` with symbols is not data: only numbers make a data set.
  const set = readList(list, reader)
  if (set.values.length + set.pairs.length === 0) throw new ParseError('data', list)
  return { name: symbolName(match[1]), set }
}

const WRAPPED = /^\\(?:operatorname\*?|text|textrm|textit|textsf|mathrm|mathsf|mathcal|mathit|mathbf|mathscr)\s*\{\s*([A-Za-z][A-Za-z\- ]*?)\s*\}/
const CALLIGRAPHIC = /^\\mathcal\s+([A-Za-z])/
const GREEK = /^\\(Gamma|chi)(?![A-Za-z])/
const LETTERS = /^[A-Za-z]+/
const SQUARED = /^\s*\^\s*(?:2|\{\s*2\s*\})/
const SUBSCRIPT = /^\s*_\s*(?:\{([^{}]*)\}|([A-Za-z0-9]))/

/** The family and parameters of `N(0, 1)`, `\chi^2_{5}`, `t_{n-1}`, `\operatorname{Uniform}([0, 1])`, or null. */
export function readDistribution(text: string, afterSim: boolean, reader: Pick<StatReader, 'parse' | 'functions'>): { family: Family; params: Expr[] } | null {
  let rest = text.trim()
  let name: string
  const wrapped = WRAPPED.exec(rest) ?? CALLIGRAPHIC.exec(rest)
  const greek = GREEK.exec(rest)
  if (wrapped) {
    name = wrapped[1]
    rest = rest.slice(wrapped[0].length)
  } else if (greek) {
    name = greek[1] === 'Gamma' ? 'gamma' : 'chi'
    rest = rest.slice(greek[0].length)
  } else {
    const letters = LETTERS.exec(rest)
    if (!letters) return null
    name = letters[0]
    rest = rest.slice(name.length)
  }
  // A function of the block is called, not a distribution.
  if (reader.functions.has(name)) return null
  let squared = false
  let subscript: string | null = null
  for (let round = 0; round < 2; round++) {
    const square = SQUARED.exec(rest)
    if (square) {
      squared = true
      rest = rest.slice(square[0].length)
    }
    const sub = SUBSCRIPT.exec(rest)
    if (sub && subscript === null) {
      subscript = sub[1] ?? sub[2]
      rest = rest.slice(sub[0].length)
    }
  }
  if (name === 'chi' || /^chi$/i.test(name)) {
    if (!squared) return null
    name = 'chisq'
  } else if (squared) return null
  const family = familyNamed(name, afterSim)
  if (!family) return null
  rest = unsized(rest).trim()
  let args: string[]
  if (rest === '') {
    if (subscript === null) return null
    args = splitTop(subscript, COMMA)
  } else {
    if (subscript !== null) return null
    // `\operatorname{Uniform}\{1, \ldots, 6\}`: the braces are the brackets.
    const open = rest[0] === '(' ? 0 : rest.startsWith('\\{') ? 0 : -1
    if (open < 0) return null
    const close = closing(rest, open)
    if (close !== rest.length - 1) return null
    args = rest[0] === '(' ? splitTop(rest.slice(1, -1), COMMA) : [rest]
  }
  // `Uniform([a, b])`, `Uniform(\{1, \ldots, 6\})`: one argument that is a set of values.
  let chosen = family
  if ((family === 'uniform' || family === 'duniform') && args.length === 1) {
    const only = unsized(args[0]).trim()
    const interval = /^[[(]([\s\S]*)[\])]$/.exec(only)
    const set = /^\\\{([\s\S]*)\\\}$/.exec(only)
    if (set) {
      const parts = splitTop(set[1], COMMA)
      const dots = parts.findIndex((part) => /^\\[lc]?dots$|^\\ldots$/.test(part))
      if (dots === 1 && parts.length === 3) args = [parts[0], parts[2]]
      else {
        // Whole numbers one after another.
        const numbers = parts.map((part) => numberOf(part, reader))
        if (!numbers.every((value, i) => Number.isInteger(value) && (i === 0 || value === numbers[i - 1] + 1))) throw new ParseError('set', only)
        args = [String(numbers[0]), String(numbers[numbers.length - 1])]
      }
      chosen = 'duniform'
    } else if (interval) {
      args = splitTop(interval[1], COMMA)
    }
  }
  const [least, most] = FAMILIES[chosen].arity
  if (args.length < least || args.length > most || args.some((arg) => arg === '')) throw new ParseError('parameters', text.trim())
  return { family: chosen, params: args.map((arg) => reader.parse(arg)) }
}

const RELATIONS: Record<string, '<' | '<=' | '>' | '>=' | '='> = {
  '<': '<',
  '>': '>',
  '\\le': '<=',
  '\\leq': '<=',
  '\\leqslant': '<=',
  '\\ge': '>=',
  '\\geq': '>=',
  '\\geqslant': '>=',
  '=': '='
}

export const PROBABILITY = /^(?:\\mathbb\s*\{\s*P\s*\}|\\mathbb\s+P|\\Pr(?![A-Za-z])|\\operatorname\s*\{\s*P\s*\}|\\mathrm\s*\{\s*P\s*\}|P)\s*(?:\\left\s*)?(?=[([])/
export const OR = /^(?:\\cup(?![A-Za-z])|\\lor(?![A-Za-z])|\\vee(?![A-Za-z])|\\(?:text|mathrm)\s*\{\s*(?:or|或)\s*\})/

const negate = (expr: Expr): Expr => ({ kind: 'negate', operand: expr })
const minus = (left: Expr, right: Expr): Expr => ({ kind: 'subtract', left, right })
const plus = (left: Expr, right: Expr): Expr => ({ kind: 'add', left, right })

/** The variable of a side, as X, and what is taken from it: `|X - m|` is X around m. */
function variableOf(side: Expr, labels: ReadonlySet<string>): { name: string; around?: Expr | null } | null {
  if (side.kind === 'symbol') return { name: side.name }
  if (side.kind === 'call' && side.fn === 'abs') {
    const inner = side.argument
    if (inner.kind === 'symbol') return { name: inner.name, around: null }
    if (inner.kind === 'subtract' && inner.left.kind === 'symbol' && (labels.size === 0 || labels.has(inner.left.name))) return { name: inner.left.name, around: inner.right }
    if (inner.kind === 'subtract' && inner.right.kind === 'symbol' && labels.has(inner.right.name)) return { name: inner.right.name, around: inner.left }
  }
  return null
}

/** One condition on the variable, as intervals of its values; the variable's name too. */
export function readEvent(text: string, reader: StatReader): { label: string; intervals: EventInterval[] } {
  const { sides, relations: written } = parseRelation(text, [], { functions: reader.functions })
  const relations = written.map((relation) => RELATIONS[relation])
  if (relations.length === 0 || relations.some((relation) => relation === undefined) || sides.length !== relations.length + 1) throw new ParseError('event', text.trim())
  const of = (side: Expr): ReturnType<typeof variableOf> => variableOf(side, reader.labels)
  const lt = (relation: string): boolean => relation === '<' || relation === '<='
  if (sides.length === 3) {
    // `a < X ≤ b`, or `b > X ≥ a`.
    const variable = of(sides[1])
    if (!variable || variable.around !== undefined || relations[0] === '=' || relations[1] === '=' || lt(relations[0]) !== lt(relations[1])) throw new ParseError('event', text.trim())
    const [low, high, lowRelation, highRelation] = lt(relations[0]) ? [sides[0], sides[2], relations[0], relations[1]] : [sides[2], sides[0], relations[1], relations[0]]
    return { label: variable.name, intervals: [{ from: low, fromIncluded: lowRelation.endsWith('='), to: high, toIncluded: highRelation.endsWith('=') }] }
  }
  if (sides.length !== 2) throw new ParseError('event', text.trim())
  // Which side is the variable: the one named as a distribution, else the left.
  let [left, right] = sides
  let relation = relations[0]
  const leftVariable = of(left)
  const rightVariable = of(right)
  const named = (found: ReturnType<typeof variableOf>): boolean => found !== null && reader.labels.has(found.name)
  if (!(leftVariable && (named(leftVariable) || !named(rightVariable))) && rightVariable) {
    ;[left, right] = [right, left]
    relation = ({ '<': '>', '<=': '>=', '>': '<', '>=': '<=', '=': '=' } as const)[relation]
  }
  const variable = of(left)
  if (!variable) throw new ParseError('event', text.trim())
  const bound = right
  if (variable.around === undefined) {
    switch (relation) {
      case '=':
        return { label: variable.name, intervals: [{ from: bound, fromIncluded: true, to: bound, toIncluded: true }] }
      case '<':
      case '<=':
        return { label: variable.name, intervals: [{ from: null, fromIncluded: false, to: bound, toIncluded: relation === '<=' }] }
      default:
        return { label: variable.name, intervals: [{ from: bound, fromIncluded: relation === '>=', to: null, toIncluded: false }] }
    }
  }
  // `|X - m| < c`: within c of m; `> c`: beyond it, on both sides.
  const center = variable.around
  const low = center ? minus(center, bound) : negate(bound)
  const high = center ? plus(center, bound) : bound
  switch (relation) {
    case '=':
      return {
        label: variable.name,
        intervals: [
          { from: low, fromIncluded: true, to: low, toIncluded: true, atLeastZero: bound },
          { from: high, fromIncluded: true, to: high, toIncluded: true, atLeastZero: bound }
        ]
      }
    case '<':
    case '<=':
      return { label: variable.name, intervals: [{ from: low, fromIncluded: relation === '<=', to: high, toIncluded: relation === '<=' }] }
    default:
      return {
        label: variable.name,
        intervals: [
          { from: null, fromIncluded: false, to: low, toIncluded: relation === '>=' },
          { from: high, fromIncluded: relation === '>=', to: null, toIncluded: false }
        ]
      }
  }
}

const CHARTS: Record<string, 'histogram' | 'box' | 'scatter'> = {
  hist: 'histogram',
  histogram: 'histogram',
  box: 'box',
  boxplot: 'box',
  scatter: 'scatter',
  scatterplot: 'scatter'
}
const CHART = /^(?:\\(?:operatorname\*?|text|mathrm)\s*\{\s*([A-Za-z]+)\s*\}|([A-Za-z]+))\s*(?:\\left\s*)?\(/
const OPTION_VALUE = /^(?:\\(?:text|mathrm|operatorname)\s*\{\s*([^{}]+?)\s*\}|([A-Za-z]+))\s*=\s*([\s\S]+)$/
const OPTION_WORD = /^\\(?:text|mathrm)\s*\{\s*([^{}]+?)\s*\}$/

/** Whether a line is one of probability or data, by its look alone: to keep it from being read as anything else. */
export function isStatLine(text: string): boolean {
  const trimmed = text.trim()
  if (/\\sim(?![A-Za-z])/.test(trimmed) || PROBABILITY.test(trimmed)) return true
  const chart = CHART.exec(trimmed)
  return chart !== null && CHARTS[(chart[1] ?? chart[2]).toLowerCase()] !== undefined
}

export type StatRead = { item: StatItem } | { problem: PlotProblem } | null

/** Reads a line of the block as probability or statistics: an item, what is wrong with it, or null when it is neither. */
export function readStatLine(main: string, rest: readonly string[], reader: StatReader): StatRead {
  const text = main.trim()
  const unknownOf = (exprs: Expr[], except: ReadonlySet<string> = new Set()): string[] => [
    ...new Set(exprs.flatMap((expr) => reader.free(expr)).filter((symbol) => !except.has(symbol) && !reader.hasValue(symbol)))
  ]
  // `X \sim N(0, 1)`.
  const sim = /^([\s\S]*?)\\sim(?![A-Za-z])([\s\S]*)$/.exec(text)
  const bare = sim ? null : readDistribution(text, false, reader)
  if (sim || bare) {
    const found = sim ? readDistribution(sim[2], true, reader) : bare
    if (!found) throw new ParseError('distribution', sim ? sim[2].trim() : text)
    if (rest.length > 0) throw new ParseError('option', rest[0])
    const unknown = unknownOf(found.params)
    if (unknown.length > 0) return { problem: { kind: 'unknown', symbols: unknown } }
    const label = sim && sim[1].trim() !== '' ? symbolName(sim[1]) : null
    return { item: { kind: 'distribution', family: found.family, params: found.params, label } }
  }
  // `P(a < X < b)`, and `= p` to solve for a bound.
  const probability = PROBABILITY.exec(text)
  if (probability) {
    const open = probability[0].length
    const close = closing(text, open)
    if (close < 0) throw new ParseError('event', text)
    const event = text.slice(open + 1, close).replace(/\\right\s*$/, '')
    const after = text.slice(close + 1).trim()
    const equals = /^=\s*([\s\S]+)$/.exec(after)
    if (after !== '' && !equals) throw new ParseError('event', after)
    if (rest.length > 0) throw new ParseError('option', rest[0])
    const parts = splitTop(event, OR).map((part) => readEvent(part, reader))
    const label = parts[0].label
    if (parts.some((part) => part.label !== label)) throw new ParseError('event', event)
    const intervals = parts.flatMap((part) => part.intervals)
    const bounds = intervals.flatMap((interval) => [interval.from, interval.to].filter((bound): bound is Expr => bound !== null))
    const unknown = unknownOf(bounds, new Set([label]))
    if (equals) {
      const p = reader.parse(equals[1])
      const unknownP = unknownOf([p])
      if (unknownP.length > 0 || unknown.length > 1) return { problem: { kind: 'unknown', symbols: [...new Set([...unknownP, ...unknown])] } }
      if (unknown.length === 1) return { item: { kind: 'probability', label, intervals, target: { symbol: unknown[0], p } } }
    } else if (unknown.length > 0) return { problem: { kind: 'unknown', symbols: unknown } }
    return { item: { kind: 'probability', label, intervals } }
  }
  // `\operatorname{hist}(D)` and the like.
  const chart = CHART.exec(text)
  const kind = chart && CHARTS[(chart[1] ?? chart[2]).toLowerCase()]
  if (chart && kind) {
    const open = chart[0].length - 1
    const close = closing(text, open)
    if (close < 0) throw new ParseError('data', text)
    const tail = unsized(text.slice(close + 1)).trim()
    if (tail !== '') throw new ParseError('data', tail)
    const inside = unsized(text.slice(open + 1, close)).replace(/\\$/, '').trim()
    const named = reader.data.get(symbolName(inside))
    let set: DataSet
    if (/^(?:[A-Za-z]|\\[A-Za-z]+)(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?$/.test(inside) && !/^\\(?:infty|pi)$/.test(inside)) {
      if (!named) return { problem: { kind: 'unknown', symbols: [symbolName(inside)] } }
      set = named
    } else set = readList(inside, reader)
    const item: Extract<StatItem, { kind: 'data' }> = { kind: 'data', chart: kind, values: set.values, pairs: set.pairs }
    for (const option of rest) {
      const valued = OPTION_VALUE.exec(option.trim())
      const word = OPTION_WORD.exec(option.trim())
      const key = (valued ? (valued[1] ?? valued[2]) : word?.[1] ?? '').toLowerCase()
      if (valued && (key === 'bins' || key === '组数')) {
        const bins = numberOf(valued[3], reader)
        if (!(Number.isInteger(bins) && bins >= 1 && bins <= 200)) throw new ParseError('option', option)
        item.bins = bins
      } else if (valued && (key === 'width' || key === '组距')) {
        const width = numberOf(valued[3], reader)
        if (!(width > 0)) throw new ParseError('option', option)
        item.width = width
      } else if (!valued && (key === 'density' || key === '密度')) item.density = true
      else if (!valued && (key === 'fit' || key === '回归' || key === 'lsrl' || key === 'regression')) item.fit = true
      else throw new ParseError('option', option)
    }
    if (kind === 'scatter' ? set.pairs.length === 0 : set.values.length === 0) throw new ParseError('data', inside)
    // A width that would make more bins than can be drawn.
    if (item.width !== undefined) {
      const span = Math.max(...set.values) - Math.min(...set.values)
      if (!(span / item.width <= MAX_BINS - 2)) throw new ParseError('option', rest.find((option) => /width|组距/.test(option)) ?? '')
    }
    return { item }
  }
  return null
}

/** The expressions of a statistics item, for what they use. */
export function statParts(item: StatItem): Expr[] {
  switch (item.kind) {
    case 'distribution':
      return item.params
    case 'probability':
      return [
        ...item.intervals.flatMap((interval) => [interval.from, interval.to].filter((bound): bound is Expr => bound !== null)),
        ...(item.target ? [item.target.p] : [])
      ]
    case 'data':
      return []
  }
}

/** The item with each expression replaced as `at` says: for a family of lines. */
export function mapStatItem<T extends StatItem>(item: T, at: (expr: Expr) => Expr): T {
  switch (item.kind) {
    case 'distribution':
      return { ...item, params: item.params.map(at) }
    case 'probability':
      return {
        ...item,
        intervals: item.intervals.map((interval) => ({
          ...interval,
          from: interval.from && at(interval.from),
          to: interval.to && at(interval.to),
          ...(interval.atLeastZero ? { atLeastZero: at(interval.atLeastZero) } : {})
        })),
        ...(item.target ? { target: { ...item.target, p: at(item.target.p) } } : {})
      }
    default:
      return item
  }
}

// ------------------------------------------------------------ Drawing

/** The distribution an item gives, with the parameters' values, or null. */
export function distributionOf(item: Extract<StatItem, { kind: 'distribution' }>, functions: ReadonlyMap<string, PlotFunction>, env: Env): Distribution | null {
  try {
    return distribution(
      item.family,
      item.params.map((param) => compile(param, functions)(env))
    )
  } catch {
    return null
  }
}

/** A legend's math without the options after it, as `\text{fit}`: what is drawn, not how. */
function withoutOptions(latex: string): string {
  return splitTop(latex, COMMA)[0]
}

/** A shape as scene.ts draws it. */
type Shape =
  | { kind: 'path'; d: string; color: string; item: number; width?: 'thick' | 'thin'; dash?: 'dashed' | 'dotted' }
  | { kind: 'fill'; d: string; color: string; item: number }
  | { kind: 'point'; x: number; y: number; color: string; label: string | null; item: number; note?: string }

interface View {
  x0: number
  x1: number
  y0: number
  y1: number
}

export interface StatEntry {
  item: StatItem & { line: number; latex: string }
  index: number
  color: string
}

export interface PreparedStats {
  /** Points the view should take in. */
  points: [number, number][]
  shapes: (view: View, width: number, height: number) => Shape[]
  legend: { latex: string; color: string; line: number }[]
  problems: LineProblem[]
  /** Values of the symbols solved for, as c in `P(X \le c) = 0.95`. */
  solved: Map<string, number>
}

/** The median of sorted numbers. */
function medianOf(sorted: readonly number[]): number {
  const n = sorted.length
  return n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2
}

/** Q1, the median and Q3, each quartile the median of its half, without the median when n is odd. */
export function quartiles(values: readonly number[]): [number, number, number] {
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  if (n === 1) return [sorted[0], sorted[0], sorted[0]]
  const half = Math.floor(n / 2)
  return [medianOf(sorted.slice(0, half)), medianOf(sorted), medianOf(sorted.slice(n - half))]
}

/** The mean and the sample standard deviation. */
export function meanAndDeviation(values: readonly number[]): { mean: number; sd: number } {
  const n = values.length
  const mean = values.reduce((sum, value) => sum + value, 0) / n
  const sd = n > 1 ? Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1)) : NaN
  return { mean, sd }
}

/** The least-squares line through pairs, and the correlation. */
export function leastSquares(pairs: readonly [number, number][]): { intercept: number; slope: number; r: number } {
  const n = pairs.length
  const mx = pairs.reduce((sum, [x]) => sum + x, 0) / n
  const my = pairs.reduce((sum, [, y]) => sum + y, 0) / n
  let sxx = 0
  let syy = 0
  let sxy = 0
  for (const [x, y] of pairs) {
    sxx += (x - mx) ** 2
    syy += (y - my) ** 2
    sxy += (x - mx) * (y - my)
  }
  const slope = sxy / sxx
  // Avoid overflow and the loss of precision in subnormal products.
  const product = sxx * syy
  const scale = product >= 2 ** -1022 && Number.isFinite(product) ? Math.sqrt(product) : Math.sqrt(sxx) * Math.sqrt(syy)
  const r = scale > 0 && Number.isFinite(scale) ? sxy / scale : NaN
  return { intercept: my - slope * mx, slope, r: Math.max(-1, Math.min(1, r)) }
}

/** The smallest of 1, 2, 2.5, 5 times a power of ten at least `value`. */
function niceStep(value: number): number {
  if (!(value > 0)) return 1
  const power = Math.pow(10, Math.floor(Math.log10(value)))
  for (const step of [1, 2, 2.5, 5, 10]) if (step * power >= value * (1 - 1e-12)) return step * power
  return 10 * power
}

/** The most bins a histogram has: more is a width too small for the data. */
export const MAX_BINS = 500

/** The bins of a histogram: their edges and how many values fall in each. */
export function histogramBins(values: readonly number[], bins?: number, width?: number): { edges: number[]; counts: number[] } {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const k = bins ?? Math.ceil(Math.log2(values.length) + 1)
  let step: number
  let start: number
  if (width) {
    step = width
    start = Math.floor(min / step) * step
  } else if (bins) {
    // As many bins as asked, over the data exactly.
    step = max > min ? (max - min) / bins : 1
    start = max > min ? min : min - 0.5
  } else {
    step = max > min ? niceStep((max - min) / k) : 1
    start = max > min ? Math.floor(min / step + 1e-9) * step : min - 0.5
  }
  const count = Math.max(1, bins && !width ? bins : Math.ceil((max - start) / step + 1e-9) || 1)
  // Reading refuses such a width; should one get here, the usual bins rather than millions.
  if (!(count <= MAX_BINS)) return width ? histogramBins(values, bins) : histogramBins(values)
  const edges = Array.from({ length: count + 1 }, (_, i) => start + i * step)
  // The last bin takes its right edge: a value on it is counted, not lost.
  while (edges[edges.length - 1] < max - 1e-12 * Math.max(1, Math.abs(max))) edges.push(edges[edges.length - 1] + step)
  const counts = new Array(edges.length - 1).fill(0)
  for (const value of values) {
    let bin = Math.floor((value - start) / step + 1e-9)
    bin = Math.min(counts.length - 1, Math.max(0, bin))
    counts[bin]++
  }
  return { edges, counts }
}

/** P(X in the intervals) with the given ends. */
function chance(d: Distribution, intervals: readonly EventInterval[], ends: [number, number][]): number {
  const read: Interval[] = intervals.map((interval, i) => ({ from: ends[i][0], fromIncluded: interval.fromIncluded, to: ends[i][1], toIncluded: interval.toIncluded }))
  return probabilityOf(d, read)
}

/**
 * The value of `symbol` that makes P(event) = p: the root nearest 0 of a
 * scan, then halving; for a discrete distribution, the whole number whose
 * probability is nearest p.
 */
export function solveFor(d: Distribution, probabilityAt: (u: number) => number, p: number): number | null {
  const far = Math.max(
    1,
    ...[1e-7, 1 - 1e-7].map((q) => Math.abs(d.quantile(q))).filter(Number.isFinite),
    Number.isFinite(d.lower) ? Math.abs(d.lower) : 0,
    Number.isFinite(d.upper) ? Math.abs(d.upper) : 0
  )
  // An unknown in a shifted bound (P(X ≤ c + 100)) lies far from the distribution: look wider and wider.
  let reach = far * 1.5 + 1
  let nearest: number | null | undefined
  for (let widen = 0; widen <= 7; widen++, reach *= 8) {
    if (!d.discrete) {
      // Fine enough near the distribution for an event as narrow as it, as P(c < X < c + 0.001) of N(0, 10^{-6}).
      const spread = d.quantile(0.75) - d.quantile(0.25)
      const count = widen === 0 && spread > 0 ? Math.min(100_000, Math.max(1600, Math.ceil((2 * reach) / (spread / 20)))) : 1600
      const found = solveWithin(probabilityAt, p, reach, count)
      if (found !== undefined) return found
      continue
    }
    // Where the distribution's mass is too, which a coarse look over a wide range could step over, as P(X = c).
    const span = Math.ceil(reach)
    const mass: [number, number] = [Math.max(-span, Math.floor(d.quantile(1e-6))), Math.min(span, Math.ceil(d.quantile(1 - 1e-6)))]
    const { best, reached } = solveWholeWithin(probabilityAt, p, [mass, [-span, span]])
    if (reached) return best
    // A probability no whole number gives, as P(X = c) = 0.9: the nearest, among those near the distribution.
    nearest ??= best
  }
  return nearest ?? null
}

/** The whole number in the ranges whose probability is nearest p, and whether p lies between the probabilities there. */
function solveWholeWithin(probabilityAt: (u: number) => number, p: number, ranges: readonly [number, number][]): { best: number | null; reached: boolean } {
  let best: number | null = null
  let bestGap = Infinity
  let [lowest, highest] = [Infinity, -Infinity]
  const look = (u: number): void => {
    const at = probabilityAt(u)
    lowest = Math.min(lowest, at)
    highest = Math.max(highest, at)
    const gap = Math.abs(at - p)
    if (gap < bestGap - 1e-12 || (Math.abs(gap - bestGap) <= 1e-12 && best !== null && Math.abs(u) < Math.abs(best))) {
      bestGap = gap
      best = u
    }
  }
  // Every whole number when they are few; else every step-th, then so again around the best of those, until every one.
  for (const range of ranges) {
    let [from, to] = range
    if (!(to >= from)) continue
    for (;;) {
      const step = Math.max(1, Math.ceil((to - from + 1) / 20_000))
      for (let u = from; u <= to; u += step) look(u)
      if (step === 1 || best === null) break
      const around: number = best
      ;[from, to] = [around - step, around + step]
    }
  }
  return { best, reached: lowest <= p + 1e-12 && highest >= p - 1e-12 }
}

/** The root in [-reach, reach] nearest 0 of P(event at u) = p, from `count` steps; undefined when there is none there. */
function solveWithin(probabilityAt: (u: number) => number, p: number, reach: number, count: number): number | undefined {
  const g = (u: number): number => probabilityAt(u) - p
  const roots: number[] = []
  let previous = -reach
  let before = g(previous)
  for (let i = 1; i <= count; i++) {
    const u = -reach + (2 * reach * i) / count
    const value = g(u)
    if (Number.isFinite(before) && Number.isFinite(value) && (before === 0 || Math.sign(before) !== Math.sign(value))) {
      let [a, b, ga] = [previous, u, before]
      for (let k = 0; k < 100; k++) {
        const m = (a + b) / 2
        const gm = g(m)
        if (gm === 0) {
          a = b = m
          break
        }
        if (Math.sign(gm) === Math.sign(ga)) [a, ga] = [m, gm]
        else b = m
      }
      // A sign change at a jump, as at c = 0 of P(X < 1/c), is no root.
      const root = (a + b) / 2
      if (Math.abs(g(root)) <= 1e-6) roots.push(root)
    }
    previous = u
    before = value
  }
  if (roots.length === 0) return undefined
  return roots.reduce((best, root) => (Math.abs(root) < Math.abs(best) ? root : best))
}

/** Works out what the statistics items of a plot show, with the parameters' values. */
export function prepareStats(entries: readonly StatEntry[], functions: ReadonlyMap<string, PlotFunction>, env: Env, digits = 4): PreparedStats {
  const shown = (value: number): string => {
    if (!Number.isFinite(value)) return value > 0 ? '\\infty' : value < 0 ? '-\\infty' : '—'
    return valueTex(value, digits)
  }
  const problems: LineProblem[] = []
  const points: [number, number][] = []
  const legend: PreparedStats['legend'] = []
  const solved = new Map<string, number>()
  const value = (expr: Expr, own: Env = env): number => {
    try {
      return compile(expr, functions)(own)
    } catch {
      return NaN
    }
  }
  const painters: ((view: View, px: (x: number) => number, py: (y: number) => number, width: number, height: number) => Shape[])[] = []
  /** The distribution of each named variable, the first written; and the only one, for a probability of no name. */
  const byLabel = new Map<string, Distribution>()
  const all: Distribution[] = []
  /** How high the distributions and histograms go: box plots go under them. */
  let top = 0
  const boxes: { entry: StatEntry; values: number[] }[] = []
  const continuous = entries.some((entry) => entry.item.kind === 'distribution' && !FAMILIES[entry.item.family].discrete)

  for (const entry of entries) {
    const { item, index, color } = entry
    if (item.kind !== 'distribution') continue
    const d = distributionOf(item, functions, env)
    if (!d) {
      problems.push({ line: item.line, problem: { kind: 'parameters' } })
      continue
    }
    all.push(d)
    if (item.label && !byLabel.has(item.label)) byLabel.set(item.label, d)
    const facts: string[] = []
    // A family of lines has one legend: the mean of one of them would mislead.
    const family = entries.filter((other) => other.item.line === item.line).length > 1
    if (!family && Number.isFinite(d.mean)) facts.push(`\\mu = ${shown(d.mean)}`)
    if (!family && Number.isFinite(d.variance)) facts.push(`\\sigma^2 = ${shown(d.variance)}`)
    legend.push({ latex: facts.length > 0 ? `${item.latex} \\quad ${facts.join(',\\ ')}` : item.latex, color, line: item.line })
    if (d.discrete) {
      const first = Math.max(d.lower, d.quantile(0.0005))
      const last = Math.min(d.upper, d.quantile(0.9995))
      // The tallest stick: every one when they are few, else every step-th and those around the mean.
      let high = 0
      const every = Math.max(1, Math.ceil((last - first) / 2000))
      for (let k = first; k <= last; k += every) high = Math.max(high, d.density(k))
      for (const k of [Math.floor(d.mean), Math.ceil(d.mean)]) if (Number.isFinite(k)) high = Math.max(high, d.density(k))
      top = Math.max(top, high)
      points.push([first - 0.8, 0], [last + 0.8, high])
      painters.push((view, px, py, width, height) => {
        const from = Math.max(Math.ceil(view.x0), d.lower)
        const to = Math.min(Math.floor(view.x1), d.upper)
        if (!(to >= from)) return []
        // More whole numbers than pixels, as Bin(2000000, 0.5): the tops of the sticks, as a curve.
        if (to - from > width) return [{ kind: 'path', d: curve((x) => d.density(Math.round(x)), from, to, Math.ceil(width * 1.5), px, py, height), color, item: index }]
        let d0 = ''
        const dots: Shape[] = []
        for (let k = from; k <= to; k++) {
          const p = d.density(k)
          if (!(p > 0)) continue
          d0 += `M${round(px(k))} ${round(py(0))}V${round(py(p))}`
          dots.push({ kind: 'point', x: px(k), y: py(p), color, label: null, item: index })
        }
        // Dots only where they do not run into each other.
        const spaced = to === from || px(from + 1) - px(from) >= 10
        return [{ kind: 'path', d: d0, color, item: index }, ...(spaced ? dots : [])]
      })
    } else {
      let a = Number.isFinite(d.lower) ? d.lower : d.quantile(0.001)
      let b = Number.isFinite(d.upper) ? d.upper : d.quantile(0.999)
      // A heavy tail, as Cauchy's, would make the middle a needle: the part around the middle instead.
      const [q1, median, q3] = [d.quantile(0.25), d.quantile(0.5), d.quantile(0.75)]
      // Not past 4 interquartile ranges from the median: a normal's 99.9% stays, t(3)'s tails, which would leave the middle narrow, go.
      const spread = q3 - q1
      a = Math.max(a, median - 4 * spread)
      b = Math.min(b, median + 4 * spread)
      const heights: number[] = []
      for (let i = 0; i <= 400; i++) {
        const y = d.density(a + ((b - a) * i) / 400)
        if (Number.isFinite(y)) heights.push(y)
      }
      heights.sort((x, y) => x - y)
      let high = heights[heights.length - 1] ?? 1
      // A density that runs off to infinity, as Gamma's with α < 1 at 0: as high as most of it.
      const usual = heights[Math.floor(heights.length * 0.9)] ?? high
      if (high > 4 * usual) high = usual * 1.6
      top = Math.max(top, high)
      points.push([a, 0], [b, high])
      painters.push((view, px, py, width, height) => {
        const from = Math.max(view.x0, d.lower)
        const to = Math.min(view.x1, d.upper)
        if (!(to > from)) return []
        return [{ kind: 'path', d: curve((x) => d.density(x), from, to, Math.ceil(width * 1.5), px, py, height), color, item: index }]
      })
    }
  }

  for (const entry of entries) {
    const { item, index, color } = entry
    if (item.kind === 'probability') {
      // The distribution the event names; or the block's only one, when that has no name, as `N(0, 1)` alone.
      const d = (item.label !== null ? byLabel.get(item.label) : undefined) ?? (all.length === 1 && byLabel.size === 0 ? all[0] : undefined)
      if (!d) {
        if (!problems.some((found) => found.line === item.line)) problems.push({ line: item.line, problem: { kind: 'unknown', symbols: item.label ? [item.label] : [] } })
        continue
      }
      const endsAt = (own: Env): [number, number][] =>
        item.intervals.map((interval) =>
          // An event that cannot happen, as |X| = -1: an empty piece.
          interval.atLeastZero && value(interval.atLeastZero, own) < 0 ? [1, 0] : [interval.from ? value(interval.from, own) : -Infinity, interval.to ? value(interval.to, own) : Infinity]
        )
      let own: Env = env
      let note = ''
      if (item.target) {
        const p = value(item.target.p)
        const symbol = item.target.symbol
        const at = (u: number): number => chance(d, item.intervals, endsAt({ ...env, [symbol]: u }))
        const u = p >= 0 && p <= 1 ? solveFor(d, at, p) : null
        if (u === null) {
          problems.push({ line: item.line, problem: { kind: 'unsolvable' } })
          continue
        }
        solved.set(symbol, u)
        own = { ...env, [symbol]: u }
        const name = symbol.replace(/ /g, '')
        note = d.discrete ? `\\quad ${name} = ${u}\\ (P = ${shown(at(u))})` : `\\quad ${name} \\approx ${shown(u)}`
      }
      const ends = endsAt(own)
      const probability = chance(d, item.intervals, ends)
      // Its ends are seen, as 12.7 of P(|T| > c) = 0.05 for T with one degree of freedom.
      for (const end of ends.flat()) if (Number.isFinite(end)) points.push([end, 0])
      legend.push({ latex: item.target ? `${item.latex}${note}` : `${item.latex} \\approx ${shown(probability)}`, color, line: item.line })
      painters.push((view, px, py, width, height) => {
        const shapes: Shape[] = []
        for (let i = 0; i < ends.length; i++) {
          const interval = item.intervals[i]
          let [from, to] = ends[i]
          if (!(to >= from)) continue
          if (d.discrete) {
            const low = Math.max(interval.fromIncluded ? Math.ceil(from) : Math.floor(from) + 1, d.lower, Math.ceil(view.x0))
            const high = Math.min(interval.toIncluded ? Math.floor(to) : Math.ceil(to) - 1, d.upper, Math.floor(view.x1))
            if (!(high >= low)) continue
            // More whole numbers than pixels: the area under the tops of the sticks.
            if (high - low > width) {
              const tops = curve((x) => d.density(Math.round(x)), low - 0.5, high + 0.5, Math.max(2, Math.ceil(((high - low) / (view.x1 - view.x0)) * width * 1.5)), px, py, height)
              if (tops) shapes.push({ kind: 'fill', d: `${tops.replace(/^M/, `M${round(px(low - 0.5))} ${round(py(0))}L`)}L${round(px(high + 0.5))} ${round(py(0))}Z`, color, item: index })
              continue
            }
            let fill = ''
            for (let k = low; k <= high; k++) {
              const p = d.density(k)
              if (!(p > 0)) continue
              fill += `M${round(px(k - 0.4))} ${round(py(0))}V${round(py(p))}H${round(px(k + 0.4))}V${round(py(0))}Z`
            }
            if (fill) shapes.push({ kind: 'fill', d: fill, color, item: index }, { kind: 'path', d: fill, color, item: index, width: 'thin' })
            continue
          }
          from = Math.max(from, view.x0, d.lower)
          to = Math.min(to, view.x1, d.upper)
          if (!(to > from)) continue
          const line = curve((x) => d.density(x), from, to, Math.max(2, Math.ceil(((to - from) / (view.x1 - view.x0)) * width)), px, py, height)
          if (!line) continue
          shapes.push({ kind: 'fill', d: `${line.replace(/^M/, `M${round(px(from))} ${round(py(0))}L`)}L${round(px(to))} ${round(py(0))}Z`, color, item: index })
          // The ends that were solved for, marked.
          if (item.target) {
            for (const end of [ends[i][0], ends[i][1]]) {
              if (Number.isFinite(end) && end >= view.x0 && end <= view.x1) shapes.push({ kind: 'path', d: `M${round(px(end))} ${round(py(0))}V${round(py(d.density(end)))}`, color, item: index, dash: 'dashed', width: 'thin' })
            }
          }
        }
        return shapes
      })
    } else if (item.kind === 'data' && item.chart === 'histogram') {
      const { edges, counts } = histogramBins(item.values, item.bins, item.width)
      const n = item.values.length
      const density = item.density || continuous
      const heights = counts.map((count, i) => (density ? count / (n * (edges[i + 1] - edges[i])) : count))
      const high = Math.max(...heights)
      top = Math.max(top, high)
      points.push([edges[0], 0], [edges[edges.length - 1], high])
      const { mean, sd } = meanAndDeviation(item.values)
      legend.push({ latex: `${withoutOptions(item.latex)} \\quad n = ${n},\\ \\bar x = ${shown(mean)}${Number.isFinite(sd) ? `,\\ s = ${shown(sd)}` : ''}`, color, line: item.line })
      painters.push((_view, px, py) => {
        let bars = ''
        heights.forEach((h, i) => {
          if (h > 0) bars += `M${round(px(edges[i]))} ${round(py(0))}V${round(py(h))}H${round(px(edges[i + 1]))}V${round(py(0))}Z`
        })
        return [
          { kind: 'fill', d: bars, color, item: index },
          { kind: 'path', d: bars, color, item: index, width: 'thin' }
        ]
      })
    } else if (item.kind === 'data' && item.chart === 'box') {
      boxes.push({ entry, values: item.values })
    } else if (item.kind === 'data' && item.chart === 'scatter') {
      for (const pair of item.pairs) points.push(pair)
      const fit = item.fit && item.pairs.length >= 2 ? leastSquares(item.pairs) : null
      const line = fit && Number.isFinite(fit.slope) ? fit : null
      const sign = (v: number): string => (v < 0 ? ` - ${shown(-v)}` : ` + ${shown(v)}`)
      legend.push({
        latex: line ? `${withoutOptions(item.latex)} \\quad \\hat y = ${shown(line.intercept)}${sign(line.slope)}x,\\ r = ${shown(line.r)},\\ R^2 = ${shown(line.r * line.r)}` : `${withoutOptions(item.latex)} \\quad n = ${item.pairs.length}`,
        color,
        line: item.line
      })
      painters.push((view, px, py) => {
        const shapes: Shape[] = item.pairs.map(([x, y]) => ({ kind: 'point', x: px(x), y: py(y), color, label: null, item: index }))
        if (line) {
          const at = (x: number): number => line.intercept + line.slope * x
          shapes.push({ kind: 'path', d: `M${round(px(view.x0))} ${round(py(at(view.x0)))}L${round(px(view.x1))} ${round(py(at(view.x1)))}`, color, item: index })
        }
        return shapes
      })
    }
  }

  // Box plots: under the axis when there is something above it, else one over another.
  if (boxes.length > 0) {
    const under = top > 0
    const band = under ? 0.16 * top : 1
    boxes.forEach(({ entry, values }, i) => {
      const { item, index, color } = entry
      const sorted = [...values].sort((a, b) => a - b)
      const [q1, median, q3] = quartiles(sorted)
      const spread = q3 - q1
      const inside = sorted.filter((v) => v >= q1 - 1.5 * spread && v <= q3 + 1.5 * spread)
      const [low, high] = [inside[0] ?? q1, inside[inside.length - 1] ?? q3]
      const outliers = sorted.filter((v) => v < low || v > high)
      const center = under ? -(i + 0.6) * band : boxes.length - i
      const half = (under ? 0.32 : 0.3) * band
      points.push([sorted[0], center - band / 2], [sorted[sorted.length - 1], center + band / 2])
      if (!under) points.push([sorted[0], 0])
      legend.push({
        latex: `${withoutOptions(item.latex)} \\quad \\min = ${shown(sorted[0])},\\ Q_1 = ${shown(q1)},\\ \\tilde x = ${shown(median)},\\ Q_3 = ${shown(q3)},\\ \\max = ${shown(sorted[sorted.length - 1])}`,
        color,
        line: item.line
      })
      painters.push((_view, px, py) => {
        const [yTop, yBottom, yMid] = [py(center + half), py(center - half), py(center)]
        const rect = `M${round(px(q1))} ${round(yTop)}H${round(px(q3))}V${round(yBottom)}H${round(px(q1))}Z`
        const lines =
          rect +
          `M${round(px(median))} ${round(yTop)}V${round(yBottom)}` +
          `M${round(px(low))} ${round(yMid)}H${round(px(q1))}M${round(px(q3))} ${round(yMid)}H${round(px(high))}` +
          `M${round(px(low))} ${round(py(center + half / 2))}V${round(py(center - half / 2))}` +
          `M${round(px(high))} ${round(py(center + half / 2))}V${round(py(center - half / 2))}`
        return [
          { kind: 'fill', d: rect, color, item: index },
          { kind: 'path', d: lines, color, item: index, width: 'thin' },
          ...outliers.map((v): Shape => ({ kind: 'point', x: px(v), y: yMid, color, label: null, item: index }))
        ]
      })
    })
  }

  return {
    points,
    legend,
    problems,
    solved,
    shapes: (view, width, height) => {
      const sx = width / (view.x1 - view.x0)
      const sy = height / (view.y1 - view.y0)
      const px = (x: number): number => (x - view.x0) * sx
      const py = (y: number): number => height - (y - view.y0) * sy
      return painters.flatMap((paint) => paint(view, px, py, width, height))
    }
  }
}

function round(value: number): number {
  return Math.round(value * 10) / 10
}

/** A graph as a path, cut a little beyond the picture; broken where it has no value. */
function curve(f: (x: number) => number, a: number, b: number, count: number, px: (x: number) => number, py: (y: number) => number, height: number): string {
  let d = ''
  let drawing = false
  for (let i = 0; i <= count; i++) {
    const x = a + ((b - a) * i) / count
    const y = f(x)
    if (Number.isNaN(y)) {
      drawing = false
      continue
    }
    const at = Math.max(-height, Math.min(2 * height, py(y)))
    d += `${drawing ? 'L' : 'M'}${round(px(x))} ${round(at)}`
    drawing = true
  }
  return d
}
