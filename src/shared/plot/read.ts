import { ParseError, parseRelation, symbolName, symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import { conjugated } from '../check/complex'
import { compile, PlotError } from './compile'
import { notComplex } from './domain'
import { AUTO_FENCE } from './messages'
import type { PlotFence } from './messages'
import { isStatLine, mapStatItem, readDataDefinition, readStatLine, STAT_KINDS, statParts } from './stats'
import type { DataSet, StatItem } from './stats'

/**
 * Reads a ```plot block of a note: one thing to draw per line, written as
 * math is written in the note, without dollars.
 *
 *     y = a\sin(bx)              a graph; y = …, f(x) = …, v = 3t
 *     x = y^2                    x as a function of y
 *     r = 1 + \cos\theta         polar
 *     (\cos 3t, \sin 2t)         a curve, by t; A = (1, 2) is a point
 *     \vec F = (-y, x)           a vector field
 *     x^2 + y^2 = 4              an equation in x and y
 *     a = 1                      a parameter, with a slider
 *     0 \le a \le 5              the slider's range
 *     x \in [0, 50]              what is shown; also t \in …, \theta \in …
 *     y = \sqrt{x}, 0 \le x \le 4   a graph over part of the axis only
 *     w = \frac{z - 1}{z + 1}   a complex function, by domain coloring
 *     w = z^2, \text{grid}      the picture of a grid of lines in the z-plane
 *     \dot x = v, \dot v = -x    a phase portrait: arrows of the flow, and
 *     \ddot\theta = -\sin\theta   the path through each point of the block
 *     y > x^2, x^2 + y^2 \le 4  a region, shaded; a strict one's edge dashed
 *     x^2 \le y \le 4, x < 1    the part where all of them hold
 *     y = \begin{cases} … \end{cases}   pieces, each where its condition holds
 *     y = f'(a)(x - a) + f(a)    f' and f'' of a function of the block
 *     y = x^2 + c, c \in \{0, 1, 2\}   one curve for each value
 *     \int_0^2 x^2 \, dx         the area under a graph, shaded, with its value
 *     \color{red} y = x, \text{dashed}   how a line is drawn: \text{dotted},
 *                                \text{thick}, \text{thin}; a point's
 *                                \text{coordinates}
 *     A = (a, b)                 with a and b sliders: a point to drag
 *     X \sim N(0, 1)             a distribution; P(-1 \le X \le 1) shades a
 *                                probability, P(X \le c) = 0.95 solves for c;
 *                                \operatorname{hist}(D), \operatorname{box}(D)
 *                                and \operatorname{scatter}(D) draw data, as
 *                                D = \{1, 2, 3\} (see stats.ts)
 *
 * `%` starts a comment. What a line cannot be read as is reported for that
 * line, and the rest is still drawn.
 */

/** What is wrong with a line. */
export type PlotProblem =
  | { kind: 'unreadable'; near?: string }
  /** Symbols that have no value; `a = 1` would give one. */
  | { kind: 'unknown'; symbols: string[] }
  /** Something that can be read but not drawn, as `2 < 3`; `three` in a block in three dimensions. */
  | { kind: 'unsupported'; three?: boolean }
  | { kind: 'range' }
  /** A distribution whose parameters make none, as N(0, -1). */
  | { kind: 'parameters' }
  /** `P(X \le c) = p` with no c that makes it so. */
  | { kind: 'unsolvable' }

export interface LineProblem {
  /** The line of the block, from 0. */
  line: number
  problem: PlotProblem
}

/** A parameter: a symbol given a number, which a slider changes. */
export interface Param {
  name: string
  value: number
  min: number
  max: number
  line: number
  /** Where the number is in its line, to write a new one there. */
  valueFrom: number
  valueTo: number
}

/** A range of values for a symbol, from a line such as `x \in [0, 5]`. */
export interface Range {
  from: Expr
  to: Expr
  line: number
  /** A restriction on a curve can exclude either end. A viewport only uses the bounds. */
  openFrom?: boolean
  openTo?: boolean
  /** The range is written with π, so its ticks are in π. */
  pi: boolean
}

interface Drawn {
  line: number
  /** The line's math, as written, for a legend. */
  latex: string
  /** The parameter of a family and the constant holding this member's value. */
  familyMember?: { name: string; symbol: string }
  look?: Style
}

/** How a line is drawn, as its options say. */
export interface Style {
  color?: string
  dash?: 'dashed' | 'dotted'
  width?: 'thick' | 'thin'
  /** A point's label also gives its coordinates. */
  coordinates?: boolean
  /** In three dimensions, a surface one sees through. */
  clear?: boolean
}

export type Item =
  /** `y = f(x)`, or with `axis: 'y'` `x = g(y)`; `name` is what the vertical axis shows. */
  | (Drawn & { kind: 'graph'; expr: Expr; variable: string; axis: 'x' | 'y'; name: string; restrict?: Range })
  /** A curve by a parameter: `(x(t), y(t))`, and polar `r = f(\theta)`. */
  | (Drawn & { kind: 'curve'; x: Expr; y: Expr; variable: string; polar: boolean; restrict?: Range })
  /** `F(x, y) = 0`, the sides' difference. */
  | (Drawn & { kind: 'implicit'; expr: Expr })
  | (Drawn & { kind: 'field'; x: Expr; y: Expr })
  /** `drag`: the sliders whose values are its coordinates, as in `A = (a, b)`, which dragging it changes. */
  | (Drawn & { kind: 'point'; x: Expr; y: Expr; label: string | null; drag?: { x?: string; y?: string } })
  /**
   * A complex function `w = f(z)`: by domain coloring over the z-plane, or
   * with `grid` the lines Re z = c and Im z = c as f takes them into the w-plane.
   */
  | (Drawn & { kind: 'complex'; expr: Expr; variable: string; style: 'color' | 'grid'; name: string })
  /** A system `\dot u = f(u, v)`, `\dot v = g(u, v)`: its arrows in the plane of u and v. */
  | (Drawn & { kind: 'flow'; variables: [string, string]; rates: [Expr, Expr] })
  /** The path of the flow through a point, as time goes on and back. */
  | (Drawn & { kind: 'orbit'; x: Expr; y: Expr; label: string | null })
  /** Where all of the conditions hold, as `y > x^2` and `x < 1`: shaded, with its edges. */
  | (Drawn & { kind: 'region'; conditions: Condition[] })
  /** `\int_a^b f(x)\,dx`: the area between the graph and the axis, shaded. */
  | (Drawn & { kind: 'area'; integrand: Expr; variable: string; lower: Expr; upper: Expr })
  /** A distribution, a probability under one, or data: see stats.ts. */
  | (Drawn & StatItem)

/**
 * What a block in three dimensions draws: its lines read as surfaces, curves
 * and points in space, with x, y and z. A block is in three dimensions when
 * a line gives z by x and y, an equation uses z with x or y, or a line is a
 * triple, as `(\cos t, \sin t, t)`.
 */
export type Solid =
  /** `z = f(x, y)`, where the conditions after it hold, as `x^2 + y^2 \le 4`. */
  | (Drawn & { kind: 'surface'; expr: Expr; conditions: Condition[] })
  /**
   * A surface by two parameters, `(x(u, v), y(u, v), z(u, v))`, over their ranges; also `z = f(r, \theta)`,
   * in cylindrical coordinates, which is `(r\cos\theta, r\sin\theta, f)`.
   */
  | (Drawn & {
      kind: 'patch'
      x: Expr
      y: Expr
      z: Expr
      variables: [string, string]
      ranges: Partial<Record<string, Range>>
      cylindrical: boolean
      /** `r = f(\theta)`: its second variable is z, over the box's heights, as a cylinder's. */
      upright?: boolean
    })
  /** A curve by one parameter, `(x(t), y(t), z(t))`. */
  | (Drawn & { kind: 'curve'; x: Expr; y: Expr; z: Expr; variable: string; restrict?: Range })
  | (Drawn & { kind: 'point'; x: Expr; y: Expr; z: Expr; label: string | null })
  /**
   * `F(x, y, z) = 0`, the sides' difference, as `x^2 + y^2 + z^2 = 4`, where the conditions hold; with `region`,
   * a side of where inequalities hold, as `x^2 + y^2 + z^2 \le 4, z \ge 0`, seen through.
   */
  | (Drawn & { kind: 'level'; expr: Expr; conditions: Condition[]; region?: boolean })
  /** `\vec F = (P, Q, R)`: arrows over the box. */
  | (Drawn & { kind: 'field'; x: Expr; y: Expr; z: Expr })

/** The expressions of a solid, for what they use. */
export function solidParts(solid: Solid): Expr[] {
  switch (solid.kind) {
    case 'surface':
    case 'level':
      return [solid.expr, ...solid.conditions.flatMap((condition) => condition.sides)]
    case 'patch':
      return [solid.x, solid.y, solid.z, ...Object.values(solid.ranges).flatMap((range) => (range ? [range.from, range.to] : []))]
    case 'curve':
      return [solid.x, solid.y, solid.z, ...(solid.restrict ? [solid.restrict.from, solid.restrict.to] : [])]
    default:
      return [solid.x, solid.y, solid.z]
  }
}

/** A comparison of x and y, or a chain of them: `y > x^2`, `0 \le y \le x`. */
export type Relation = '<' | '<=' | '>' | '>=' | '=' | '!='
export interface Condition {
  sides: Expr[]
  /** Between each side and the next. */
  relations: Relation[]
}

/** A piece of a function by cases: its value, where its condition holds; the last may hold otherwise. */
export interface CasePiece {
  value: Expr
  when: Condition | null
}

/** Whether an item is a distribution, a probability or data: see stats.ts. */
export function isStatItem(item: Item): item is Extract<Item, StatItem> {
  return STAT_KINDS.has(item.kind)
}

/** The expressions of an item, for what they use. */
export function partsOf(item: Item): Expr[] {
  if (isStatItem(item)) return statParts(item)
  switch (item.kind) {
    case 'graph':
    case 'implicit':
    case 'complex':
      return [item.expr]
    case 'flow':
      return item.rates
    case 'region':
      return item.conditions.flatMap((condition) => condition.sides)
    case 'area':
      return [item.integrand, item.lower, item.upper]
    default:
      return [item.x, item.y]
  }
}

export interface PlotFunction {
  variable: string
  body: Expr
  /** A function by cases, `\begin{cases} … \end{cases}`, which stands in the line as a symbol of this name. */
  cases?: CasePiece[]
}

export interface PlotSpec {
  items: Item[]
  /** What a block in three dimensions draws; its `items` are then none. */
  solids: Solid[]
  /** The block is in three dimensions: z is a variable, as x and y are. */
  three: boolean
  params: Param[]
  /** Symbols given a value that is worked out from others, as `k = 2a`. */
  constants: Map<string, Expr>
  /** Values the note gave earlier, as `$g = 9.8$`, that the block uses: fixed, with no slider. */
  fromNote: { name: string; value: number }[]
  functions: Map<string, PlotFunction>
  ranges: Map<string, Range>
  /** Data sets, as `D = \{1, 2, 3\}`, by name. */
  data: Map<string, DataSet>
  problems: LineProblem[]
}

/** The names that are variables of a plot, never parameters. */
const AXES = new Set(['x', 'y', 'r'])
/** And in three dimensions. */
const AXES_3D = new Set(['x', 'y', 'z', 'r'])
/** The names a surface's parameters are usually given, as u and v in `(u\cos v, u\sin v, u)`. */
const PARAMETERS = new Set(['u', 'v', 's', 't', 'r', '\\theta', '\\phi', '\\varphi'])
const THETA = '\\theta'
const DEFAULT_SLIDER = 10

/** A name as written: a letter or Greek letter, with a subscript. */
const NAME = String.raw`(?:\\vec\s*\{?\s*)?(?:[A-Za-z]|\\[A-Za-z]+)(?:\s*\})?(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?`

interface Piece {
  text: string
  /** Where it starts in its line. */
  at: number
}

/** The line without its comment. */
function withoutComment(line: string): string {
  for (let index = 0; index < line.length; index++) {
    if (line[index] === '\\') index++
    else if (line[index] === '%') return line.slice(0, index)
  }
  return line
}

/** Pasted comparisons bypass the editor's math snippets. Keep the original source offsets for slider values. */
export function plotComparisons(text: string): string {
  return text.replace(/<=|≤/g, '\\le ').replace(/>=|≥/g, '\\ge ')
}

/** Splits at commas outside brackets; `\quad` and the like around them go too. */
function pieces(line: string): Piece[] {
  const out: Piece[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < line.length; index++) {
    const char = line[index]
    if (char === '\\') {
      // `\{` and `\}` are brackets; `\langle` and `\rangle` too.
      if (/^\\(?:\{|langle)/.test(line.slice(index))) depth++
      else if (/^\\(?:\}|rangle)/.test(line.slice(index))) depth--
      index++
      continue
    }
    if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth--
    else if (char === ',' && depth === 0) {
      out.push({ text: line.slice(start, index), at: start })
      start = index + 1
    }
  }
  out.push({ text: line.slice(start), at: start })
  const SPACE = /^(?:\s|\\[,;:! ]|\\q?quad(?![a-zA-Z])|~)+/
  return out
    .map(({ text, at }) => {
      const lead = SPACE.exec(text)?.[0].length ?? 0
      let end = text.length
      for (;;) {
        const trail = /(?:\s|\\[,;:! ]|\\q?quad|~)+$/.exec(text.slice(lead, end))
        if (!trail || trail[0].length === 0) break
        end -= trail[0].length
      }
      return { text: plotComparisons(text.slice(lead, end)), at: at + lead }
    })
    .filter((piece) => piece.text !== '')
}

function parseExpr(latex: string, functions: ReadonlySet<string>): Expr {
  const { sides, relations } = parseRelation(latex, [], { functions })
  if (sides.length !== 1 || relations.length > 0) throw new ParseError('expression', latex.trim())
  return sides[0]
}

const INTERVAL = new RegExp(String.raw`^(${NAME})\s*\\in\s*(?:\\left\s*)?([[(])([\s\S]*),([\s\S]*?)(?:\\right\s*)?([\])])$`)
const ASCENDING = new RegExp(String.raw`^([^<>]*?)(<|\\leq?(?![a-z]))\s*(${NAME})\s*(<|\\leq?(?![a-z]))([^<>]*)$`)
const DESCENDING = new RegExp(String.raw`^([^<>]*?)(>|\\geq?(?![a-z]))\s*(${NAME})\s*(>|\\geq?(?![a-z]))([^<>]*)$`)

/** `x \in [a, b)`, `a \le x < b` or `b > x \ge a`, with both inclusion flags intact. */
function readRange(text: string, functions: ReadonlySet<string>): (Omit<Range, 'line'> & { name: string }) | null {
  const interval = INTERVAL.exec(text)
  const ascending = ASCENDING.exec(text)
  const match = interval ?? ascending ?? DESCENDING.exec(text)
  if (!match) return null
  const [, first, second, third, fourth, last] = match
  const [name, low, high] = interval ? [first, third, fourth] : ascending ? [third, first, last] : [third, last, first]
  if (low.trim() === '' || high.trim() === '') return null
  return {
    name: symbolName(name),
    from: parseExpr(low, functions),
    to: parseExpr(high, functions),
    openFrom: interval ? second === '(' : ascending ? second === '<' : fourth === '>',
    openTo: interval ? last === ')' : ascending ? fourth === '<' : second === '>',
    pi: /\\pi/.test(low + high)
  }
}

/** The parts of `(a, b)`, `(a, b, c)` or `\langle a, b \rangle`, or null if it is not one tuple. */
function tuple(text: string): string[] | null {
  const match = /^(?:\\left\s*)?(?:\(|\\langle)([\s\S]*?)(?:\\right\s*)?(?:\)|\\rangle)$/.exec(text.trim())
  if (!match) return null
  const parts = pieces(match[1])
  // A bracket closed early is not one tuple: `(a)(b)`.
  let depth = 0
  for (const char of match[1].replace(/\\./g, '')) {
    if (char === '(') depth++
    else if (char === ')' && --depth < 0) return null
  }
  return parts.length >= 2 ? parts.map((part) => part.text) : null
}

/** The two parts of `(a, b)` or `\langle a, b \rangle`, or null if it is not a pair. */
function pair(text: string): [string, string] | null {
  const parts = tuple(text)
  return parts && parts.length === 2 ? [parts[0], parts[1]] : null
}

/** The three parts of `(a, b, c)`, a point or a direction in space, or null. */
function triple(text: string): [string, string, string] | null {
  const parts = tuple(text)
  return parts && parts.length === 3 ? [parts[0], parts[1], parts[2]] : null
}

/** `f(x) =`, with the function's name and its variable. */
function definitionOf(text: string): { name: string; variable: string; body: string } | null {
  const match = new RegExp(String.raw`^(${NAME})\s*(?:\\left\s*)?\(\s*(${NAME})\s*(?:\\right\s*)?\)\s*:?=([\s\S]*)$`).exec(text)
  if (!match || match[3].includes('=')) return null
  const name = symbolName(match[1])
  // `\vec F(x, y)` is a field, not a function; a function is not called x or y.
  if (AXES.has(name) || /\\vec/.test(match[1])) return null
  return { name, variable: symbolName(match[2]), body: match[3] }
}

/** The part before the first `=` that stands alone, and after it. */
function splitAssignment(text: string): { left: string; right: string } | null {
  let depth = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      index++
      continue
    }
    if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth--
    else if (char === '=' && depth === 0) {
      const colon = text[index - 1] === ':' ? 1 : 0
      return { left: text.slice(0, index - colon), right: text.slice(index + 1) }
    }
  }
  return null
}

/** The name of a side that is one symbol, as `\vec{F}` or `y`, or null. */
function loneName(text: string): string | null {
  const match = new RegExp(String.raw`^\s*(${NAME})\s*(?:\(\s*(?:${NAME})\s*(?:,\s*(?:${NAME})\s*)*\))?\s*$`).exec(text)
  return match ? symbolName(match[1]) : null
}

/** `z \in \mathbb{C}`: the block's z is a complex number. */
const COMPLEX_PLANE = /^z\s*\\in\s*\\mathbb\s*\{?\s*C\s*\}?$/
/** `\text{grid}` after a complex function: the picture of a grid, not domain coloring. */
const GRID = /^\\(?:text|mathrm)\s*\{\s*grid\s*\}$/

/** Whether a symbol is the variable of a complex function, i, or its conjugate: none needs a value. */
function complexSymbol(name: string, variable: string): boolean {
  return name === variable || name === 'i' || conjugated(name) === variable
}

/** A number as written: the slider writes the same form back. */
const NUMBER = /^-?\s*\d*\.?\d+$/

function sliderRange(value: number): [number, number] {
  if (value === 0) return [-DEFAULT_SLIDER, DEFAULT_SLIDER]
  const size = Math.abs(value)
  const top = size >= 1 ? Math.max(DEFAULT_SLIDER, niceAbove(2 * size)) : niceAbove(2 * size)
  return value > 0 ? [0, top] : [-top, 0]
}

/** The smallest of 1, 2, 5 times a power of ten that is at least `value`. */
function niceAbove(value: number): number {
  if (value <= 0) return 1
  const power = Math.pow(10, Math.floor(Math.log10(value)))
  for (const step of [1, 2, 5, 10]) if (step * power >= value) return step * power
  return 10 * power
}

interface Pending {
  line: number
  latex: string
  main: Piece
  rest: Piece[]
}

/** `\dot { x } _ { 1 }` or `\ddot { \theta }`: what is differentiated, and how often; null for other names. */
function dottedName(name: string): { base: string; order: 1 | 2 } | null {
  const tokens = name.split(' ')
  if ((tokens[0] !== '\\dot' && tokens[0] !== '\\ddot') || tokens[1] !== '{') return null
  let depth = 0
  for (let index = 1; index < tokens.length; index++) {
    if (tokens[index] === '{') depth++
    else if (tokens[index] === '}' && --depth === 0) {
      const base = [...tokens.slice(2, index), ...tokens.slice(index + 1)].join(' ')
      return base === '' ? null : { base, order: tokens[0] === '\\dot' ? 1 : 2 }
    }
  }
  return null
}

interface Rate {
  line: number
  latex: string
  name: string
  base: string
  order: 1 | 2
  rate: Expr
}

/**
 * The system of the lines that give a rate, as `\dot x = v` and `\dot v = -x`,
 * or `\ddot x = -x`, which is `\dot x` and its rate: the plane's two
 * variables and their rates.
 */
function systemOf(rates: readonly Rate[]): { variables: [string, string]; rates: [Expr, Expr] } | null {
  const second = rates.filter((each) => each.order === 2)
  if (second.length === 1 && rates.length === 1) {
    const velocity = second[0].name.replace(/^\\ddot/, '\\dot')
    return { variables: [second[0].base, velocity], rates: [{ kind: 'symbol', name: velocity }, second[0].rate] }
  }
  if (second.length === 0 && rates.length === 2 && rates[0].base !== rates[1].base) {
    return { variables: [rates[0].base, rates[1].base], rates: [rates[0].rate, rates[1].rate] }
  }
  return null
}

const RELATION: Record<string, Relation> = {
  '<': '<',
  '>': '>',
  '\\le': '<=',
  '\\leq': '<=',
  '\\ge': '>=',
  '\\geq': '>=',
  '=': '=',
  '\\ne': '!=',
  '\\neq': '!='
}

/** A comparison as written, or null when it is not one. */
function readCondition(text: string, functions: ReadonlySet<string>): Condition | null {
  // `x \in [0, 1)`: a range, open where its bracket is round.
  const inForm = INTERVAL.exec(text.trim())
  if (inForm) {
    const name: Expr = { kind: 'symbol', name: symbolName(inForm[1]) }
    return {
      sides: [parseExpr(inForm[3], functions), name, parseExpr(inForm[4], functions)],
      relations: [inForm[2] === '(' ? '<' : '<=', inForm[5] === ')' ? '<' : '<=']
    }
  }
  const { sides, relations } = parseRelation(text, [], { functions })
  if (relations.length === 0 || sides.length !== relations.length + 1) return null
  const read = relations.map((relation) => RELATION[relation])
  if (read.some((relation) => relation === undefined)) return null
  return { sides, relations: read }
}

const CASES_BEGIN = /\\begin\s*\{\s*cases\s*\}/
const CASES_END = /\\end\s*\{\s*cases\s*\}/

/**
 * Takes the `\begin{cases} … \end{cases}` out of a line: each becomes a
 * symbol, `\Xi_{97n}`, and its text is kept to be read as pieces.
 */
function takeCases(line: string, found: string[]): string {
  // Innermost first: the first end, and the last beginning before it, so that cases inside cases become symbols of their own.
  for (;;) {
    const end = /\\end\s*\{\s*cases\s*\}/.exec(line)
    if (!end) return line
    const pattern = /\\begin\s*\{\s*cases\s*\}/g
    let begin: RegExpExecArray | null = null
    for (let match = pattern.exec(line); match && match.index < end.index; match = pattern.exec(line)) begin = match
    if (!begin) return line
    found.push(line.slice(begin.index + begin[0].length, end.index))
    // Brackets around it, as \left\{ … \right., go with it.
    const before = line.slice(0, begin.index).replace(/\\left\s*\\\{\s*$/, '')
    const after = line.slice(end.index + end[0].length).replace(/^\s*\\right\s*\.?/, '')
    line = `${before} \\Xi_{97${found.length - 1}} ${after}`
  }
}

/** Splits at a separator outside braces and brackets. */
function splitTop(text: string, separator: string): string[] {
  const out: string[] = []
  let depth = 0
  let start = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (text.startsWith(separator, index) && depth === 0) {
      out.push(text.slice(start, index))
      start = index + separator.length
      index += separator.length - 1
      continue
    }
    if (char === '\\') {
      index++
      continue
    }
    if (char === '{' || char === '(' || char === '[') depth++
    else if (char === '}' || char === ')' || char === ']') depth--
  }
  out.push(text.slice(start))
  return out
}

const OTHERWISE = /^(?:\\(?:text|mathrm)\s*\{\s*(?:otherwise|else|sonst|其他|其它|否则)\s*\}|otherwise|else)$/
const IF_WORDS = /\\(?:text|mathrm)\s*\{\s*(?:if|for|when|若|如果|当)\s*\}/g

/** The pieces of a function by cases: rows `value & condition`, split by `\\`. */
function readCases(body: string, functions: ReadonlySet<string>): CasePiece[] {
  const rows = splitTop(body, '\\\\')
    .map((row) => row.trim())
    .filter((row) => row !== '')
  if (rows.length === 0) throw new ParseError('cases', body.trim())
  return rows.map((row) => {
    let [value, when] = splitTop(row, '&')
    if (when === undefined) {
      // `x^2, x < 0`: the condition after the last comma.
      const parts = splitTop(row, ',')
      if (parts.length > 1) [value, when] = [parts.slice(0, -1).join(','), parts[parts.length - 1]]
    }
    const tidy = (text: string): string =>
      text
        .replace(IF_WORDS, ' ')
        .replace(/\\q?quad(?![a-zA-Z])|\\[,;:! ]/g, ' ')
        .trim()
        .replace(/^,|[,.;]$/g, '')
        .trim()
    value = tidy(value)
    const condition = when === undefined ? '' : tidy(when)
    const piece: CasePiece = { value: parseExpr(value, functions), when: null }
    if (condition === '' || OTHERWISE.test(condition)) return piece
    const read = readCondition(condition, functions)
    if (!read) throw new ParseError('condition', condition)
    piece.when = read
    return piece
  })
}

/** The symbols an expression uses, with those of the functions by cases in it. */
export function symbolsWith(expr: Expr, functions: ReadonlyMap<string, PlotFunction>): string[] {
  // The pieces take the place of the function first, so that an integral around it still binds its variable.
  return symbolsIn(expandCases(expr, functions))
}

/** The expression with each function by cases replaced by the sum of what its pieces use: only for finding symbols. */
function expandCases(expr: Expr, functions: ReadonlyMap<string, PlotFunction>, depth = 0): Expr {
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk)
    if (!node || typeof node !== 'object') return node
    const fields = node as Record<string, unknown>
    if (fields.kind === 'symbol' && typeof fields.name === 'string') {
      const cases = functions.get(fields.name)?.cases
      if (!cases || depth > 10) return node
      const parts = cases.flatMap((piece) => [piece.value, ...(piece.when?.sides ?? [])]).map((each) => expandCases(each, functions, depth + 1))
      return parts.length === 0 ? node : parts.reduce((left, right): Expr => ({ kind: 'add', left, right }) as Expr)
    }
    return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, walk(value)]))
  }
  return walk(expr) as Expr
}

/** Colors a line may be given by `\color{…}`, as LaTeX's xcolor names them. */
const COLORS: Record<string, string> = {
  red: '#e5484d',
  blue: '#2f7fe0',
  green: '#2f9e5b',
  orange: '#e8930c',
  purple: '#8e4ec6',
  violet: '#8e4ec6',
  teal: '#0fa3b1',
  cyan: '#0fa3b1',
  magenta: '#d6409f',
  brown: '#a0522d',
  gray: '#888888',
  grey: '#888888',
  black: '#222222',
  红: '#e5484d',
  蓝: '#2f7fe0',
  绿: '#2f9e5b',
  橙: '#e8930c',
  紫: '#8e4ec6',
  青: '#0fa3b1',
  灰: '#888888',
  黑: '#222222'
}

/** `\color{red}` or `\color{#ff8800}` at the start of a line: its color, and the line without it, spaces in its place. */
function takeColor(line: string): { line: string; color?: string } {
  // `{\color{red} y = x}`, as a group: the same, without the braces.
  // A comment after it stays, after it.
  const body = withoutComment(line)
  const group = /^(\s*)\{(\s*\\color\s*\{[^{}]*\}[^]*)\}(\s*)$/.exec(body)
  if (group) {
    const inner = takeColor(group[2])
    if (inner.color) return { line: `${group[1]} ${inner.line} ${group[3]}${line.slice(body.length)}`, color: inner.color }
  }
  const match = /^(\s*)\\color\s*\{\s*([^{}\s]+)\s*\}/.exec(line)
  if (!match) return { line }
  const name = match[2]
  // A hex color is kept in capitals, which the palette never is, so that the
  // color theme leaves a color written out exactly as it is (see themedPlotColor).
  const color = /^#[0-9a-fA-F]{6}$/.test(name) ? name.toUpperCase() : COLORS[name.toLowerCase()]
  if (!color) return { line }
  return { line: ' '.repeat(match[0].length) + line.slice(match[0].length), color }
}

const OPTION = /^\\(?:text|mathrm)\s*\{\s*([^{}]*?)\s*\}$/
const OPTIONS: Record<string, Partial<Style>> = {
  dashed: { dash: 'dashed' },
  虚线: { dash: 'dashed' },
  dotted: { dash: 'dotted' },
  点线: { dash: 'dotted' },
  thick: { width: 'thick' },
  粗: { width: 'thick' },
  thin: { width: 'thin' },
  细: { width: 'thin' },
  coordinates: { coordinates: true },
  坐标: { coordinates: true },
  transparent: { clear: true },
  透明: { clear: true }
}

/** `c \in \{1, 2, 3\}`: a family of the line, one for each value. */
function readFamily(text: string, functions: ReadonlySet<string>): { name: string; values: Expr[] } | null {
  const match = new RegExp(String.raw`^(${NAME})\s*\\in\s*(?:\\left\s*)?\\\{([\s\S]*?)(?:\\right\s*)?\\\}$`).exec(text.trim())
  if (!match) return null
  const values = splitTop(match[2], ',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => parseExpr(part, functions))
  return values.length > 0 ? { name: symbolName(match[1]), values } : null
}

/** The functions of the block an expression calls, and those by cases it uses. */
function callsIn(expr: Expr): string[] {
  const found: string[] = []
  const walk = (node: unknown): void => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    const fields = node as Record<string, unknown>
    if (fields.kind === 'apply' && typeof fields.fn === 'string') found.push(fields.fn)
    if (fields.kind === 'symbol' && typeof fields.name === 'string') found.push(fields.name)
    Object.values(fields).forEach(walk)
  }
  walk(expr)
  return found
}

/** Where a family puts its values: the block's functions and constants, and which member it is. */
interface FamilyMember {
  functions: Map<string, PlotFunction>
  constants: Map<string, Expr>
  tag: string
  /** The constant that has the member's value, for a derivative by the family's name. */
  symbol: string
  /** Only the functions by cases are copied: when renaming a function's own variable, whose cases are its own text. */
  onlyCases?: boolean
}

/**
 * An expression with `by` in place of each symbol `name`, in functions' arguments and integrals too, but not where
 * an integral binds `name` as its own variable. With `member`, a function or a constant of the block that uses `name`
 * is copied with `by` in it, under a name of its own for the member; a derivative by `name` is taken by the member's
 * constant.
 */
export function substitute(expr: Expr, name: string, by: Expr, member?: FamilyMember, bound = false): Expr {
  const own = (base: string): string => `${base}#${name}=${member?.tag ?? ''}`
  const at = (each: Expr): Expr => substitute(each, name, by, member)
  /** The same, keeping where the name is bound here. */
  const here = (each: Expr): Expr => substitute(each, name, by, member, bound)
  /** A function whose own variable is `name`, with that variable renamed: it is its own, but what else it uses is not. */
  const unshadowed = (source: PlotFunction): PlotFunction => {
    if (source.cases || source.variable !== name) return source
    const variable = `${name}#arg`
    const renaming = member && { ...member, tag: `${member.tag}arg`, onlyCases: true }
    return { ...source, variable, body: substitute(source.body, name, { kind: 'symbol', name: variable }, renaming) }
  }
  /** Whether a function or a constant of the block uses `name`, itself or through the others it uses. */
  const uses = (symbol: string, seen: Set<string>): boolean => {
    if (!member || seen.has(symbol)) return false
    seen.add(symbol)
    const found = member.functions.get(symbol)
    const source = found && unshadowed(found)
    const constant = member.constants.get(symbol)
    if (!source && !constant) return false
    const parts = !source ? [constant!] : source.cases ? source.cases.flatMap((piece) => [piece.value, ...(piece.when?.sides ?? [])]) : [source.body]
    return parts.some((part) => symbolsWith(part, member.functions).includes(name) || callsIn(part).some((other) => uses(other, seen)))
  }
  /** A copy of a function or a constant of the block with `by` in it, when it uses `name`. */
  const copied = (symbol: string): string => {
    if (!member || !uses(symbol, new Set())) return symbol
    const found = member.functions.get(symbol)
    if (member.onlyCases && !found?.cases) return symbol
    // Cases are text of where they are written: inside an integral by the name, the name in them is its variable.
    const inline = found?.cases !== undefined && bound
    const copy = inline ? `${own(symbol)}~bound` : own(symbol)
    const source = found && unshadowed(found)
    if (source && !member.functions.has(copy)) {
      // Set first, so that a function that calls itself ends.
      member.functions.set(copy, source)
      member.functions.set(
        copy,
        source.cases
          ? { ...source, cases: source.cases.map((piece) => ({ value: here(piece.value), when: piece.when && { ...piece.when, sides: piece.when.sides.map(here) } })) }
          : { ...source, body: at(source.body) }
      )
    }
    const constant = member.constants.get(symbol)
    if (!source && constant && !member.constants.has(copy)) {
      member.constants.set(copy, constant)
      member.constants.set(copy, at(constant))
    }
    return copy
  }
  const walk = (e: Expr): Expr => {
    switch (e.kind) {
      case 'symbol':
        // Where an integral binds the name, it is that integral's own; what else is used still takes the value.
        if (e.name === name) return bound ? e : by
        return { ...e, name: copied(e.name) }
      case 'add':
      case 'subtract':
      case 'divide':
      case 'multiply':
        return { ...e, left: walk(e.left), right: walk(e.right) }
      case 'power':
        return { ...e, base: walk(e.base), exponent: walk(e.exponent) }
      case 'negate':
      case 'factorial':
        return { ...e, operand: walk(e.operand) }
      case 'call':
        return { ...e, argument: walk(e.argument) }
      case 'apply':
        return { ...e, fn: copied(e.fn), argument: walk(e.argument) }
      case 'root':
        return { ...e, index: walk(e.index), radicand: walk(e.radicand) }
      case 'derivative': {
        if (bound || e.by.kind !== 'symbol' || e.by.name !== name) return { ...e, of: walk(e.of) }
        // By the name, when a symbol takes its place: by that symbol.
        if (by.kind === 'symbol') return { ...e, of: walk(e.of), by }
        // When a number takes it, by the member's constant, which has that number; the functions it calls are
        // copied apart from those with the number, which do not vary with it.
        if (!member) return { ...e, of: walk(e.of) }
        const variable: Expr = { kind: 'symbol', name: member.symbol }
        return { ...e, of: substitute(e.of, name, variable, { ...member, tag: `${member.tag}d` }), by: variable }
      }
      case 'integral': {
        const binds = e.over.some((each) => each.kind === 'symbol' && each.name === name)
        const integrand = binds ? substitute(e.integrand, name, by, member, true) : walk(e.integrand)
        return { ...e, integrand, lower: e.lower && walk(e.lower), upper: e.upper && walk(e.upper) }
      }
      default:
        return e
    }
  }
  return walk(expr)
}

/** A solid with `by` for `name` in all its math: the `tag`-th of a family. */
function substituteSolid(solid: Solid, name: string, by: Expr, member: FamilyMember): Solid {
  const at = (e: Expr): Expr => substitute(e, name, by, member)
  const range = (written: Range | undefined): Range | undefined => written && { ...written, from: at(written.from), to: at(written.to) }
  switch (solid.kind) {
    case 'surface':
    case 'level':
      return { ...solid, expr: at(solid.expr), conditions: solid.conditions.map((condition) => ({ ...condition, sides: condition.sides.map(at) })) }
    case 'patch':
      return { ...solid, x: at(solid.x), y: at(solid.y), z: at(solid.z), ranges: Object.fromEntries(Object.entries(solid.ranges).map(([key, value]) => [key, range(value)])) }
    case 'curve':
      return { ...solid, x: at(solid.x), y: at(solid.y), z: at(solid.z), restrict: range(solid.restrict) }
    default:
      return { ...solid, x: at(solid.x), y: at(solid.y), z: at(solid.z) }
  }
}

/** An item with `by` for `name` in all its math: the `tag`-th of a family. */
function substituteItem(item: Item, name: string, by: Expr, member: FamilyMember): Item {
  const at = (e: Expr): Expr => substitute(e, name, by, member)
  const restrict = (range: Range | undefined): Range | undefined => range && { ...range, from: at(range.from), to: at(range.to) }
  if (isStatItem(item)) return mapStatItem(item, at)
  switch (item.kind) {
    case 'graph':
      return { ...item, expr: at(item.expr), restrict: restrict(item.restrict) }
    case 'curve':
      return { ...item, x: at(item.x), y: at(item.y), restrict: restrict(item.restrict) }
    case 'implicit':
    case 'complex':
      return { ...item, expr: at(item.expr) }
    case 'flow':
      return { ...item, rates: [at(item.rates[0]), at(item.rates[1])] }
    case 'region':
      return { ...item, conditions: item.conditions.map((condition) => ({ ...condition, sides: condition.sides.map(at) })) }
    case 'area':
      // Its variable is its own, as in \int_0^c c \, dc.
      return { ...item, integrand: item.variable === name ? substitute(item.integrand, name, by, member, true) : at(item.integrand), lower: at(item.lower), upper: at(item.upper) }
    default:
      return { ...item, x: at(item.x), y: at(item.y) }
  }
}

export function readPlot(source: string, note: ReadonlyMap<string, number> = new Map(), fence: PlotFence = AUTO_FENCE): PlotSpec {
  // With `local`, as ```plot local, none of the note's values.
  const known: ReadonlyMap<string, number> = fence.local ? new Map() : note
  const spec: PlotSpec = { items: [], solids: [], three: false, params: [], constants: new Map(), fromNote: [], functions: new Map(), ranges: new Map(), data: new Map(), problems: [] }
  const lines = source.split('\n')
  // Cases written over several lines are read as one, on the first of them.
  for (let index = 0; index < lines.length; index++) {
    const opened = (text: string): number =>
      (text.match(new RegExp(CASES_BEGIN.source, 'g')) ?? []).length - (text.match(new RegExp(CASES_END.source, 'g')) ?? []).length
    let open = opened(withoutComment(lines[index]))
    // A comment on the opening line would hide the rows joined after it.
    if (open > 0) lines[index] = withoutComment(lines[index])
    for (let next = index + 1; open > 0 && next < lines.length; next++) {
      lines[index] += ' ' + withoutComment(lines[next])
      open = opened(withoutComment(lines[index]))
      lines[next] = ''
    }
  }
  // `\color{…}` before a line, replaced by spaces, so that where the sliders' values are stays the same.
  const lineColors = new Map<number, string>()
  for (let index = 0; index < lines.length; index++) {
    const { line, color } = takeColor(lines[index])
    lines[index] = line
    if (color) lineColors.set(index, color)
  }
  // What each line shows in the legend: the cases as written, not the symbols that stand for them.
  const shown = lines.map((line) => plotComparisons(withoutComment(line)).trim())
  const caseTexts: string[] = []
  // Not from comments: a commented-out definition is no problem of the plot.
  const caseLines: number[] = []
  for (let index = 0; index < lines.length; index++) {
    lines[index] = takeCases(withoutComment(lines[index]), caseTexts)
    while (caseLines.length < caseTexts.length) caseLines.push(index)
  }
  const problem = (line: number, found: PlotProblem): void => {
    spec.problems.push({ line, problem: found })
  }
  const fail = (line: number, error: unknown): void => {
    if (error instanceof ParseError) problem(line, { kind: 'unreadable', near: error.near })
    else problem(line, { kind: 'unreadable' })
  }

  // Functions first: every line reads `f(…)` as calling them.
  const functionNames = new Set<string>()
  let complexPlane = false
  let nonSliderLines = 0
  /** The names the block gives distributions, as X in `X \sim N(0, 1)`. */
  const labels = new Set<string>()
  for (const line of lines) {
    const [main] = pieces(withoutComment(line))
    if (main) {
      const assignment = splitAssignment(main.text)
      const name = assignment && loneName(assignment.left)
      if (!assignment || !name || AXES.has(name) || !NUMBER.test(assignment.right.trim())) nonSliderLines++
    }
    const definition = main && definitionOf(main.text)
    if (definition) for (const name of [definition.name, `${definition.name} '`, `${definition.name} ' '`]) functionNames.add(name)
    if (main && COMPLEX_PLANE.test(main.text)) complexPlane = true
    const sim = main && /^([\s\S]*?)\\sim(?![A-Za-z])/.exec(main.text)
    if (sim && sim[1].trim() !== '') {
      try {
        labels.add(symbolName(sim[1]))
      } catch {
        // Not a name: the line says so when it is read.
      }
    }
  }

  // The functions by cases, each a symbol of its own.
  const brokenCases = new Set<number>()
  caseTexts.forEach((text, index) => {
    const name = symbolName(`\\Xi_{97${index}}`)
    try {
      spec.functions.set(name, { variable: '', body: { kind: 'number', value: Number.NaN }, cases: readCases(plotComparisons(text), functionNames) })
    } catch (error) {
      const line = caseLines[index]
      fail(line, error)
      // The line says what is wrong with it, and draws nothing.
      brokenCases.add(line)
    }
  })
  const freeIn = (expr: Expr): string[] => symbolsWith(expr, spec.functions)

  // In three dimensions when a line is a triple, gives z by x and y (or r and θ), or is an equation in z and x or y.
  // `z = 2` alone stays a slider.
  // z with a value is a parameter, and an equation with z is then one in x and y: z given a number
  // (`z = 2`, a slider) or a constant (`z = 1/2`, `z = 2a`), or a value from the note.
  const zKnown = Number.isFinite(known.get('z') ?? Number.NaN)
  const zSlider =
    fence.dimension === 2 ||
    zKnown ||
    lines.some((line) => {
      const [main] = pieces(withoutComment(line))
      const assignment = main && splitAssignment(main.text)
      if (!assignment || loneName(assignment.left) !== 'z') return false
      if (NUMBER.test(assignment.right.trim())) return true
      if (triple(assignment.right)) return false
      try {
        const { sides, relations } = parseRelation(main.text, [], { functions: functionNames })
        if (relations.length !== 1 || sides.length !== 2) return false
        return !freeIn(sides[1]).some((symbol) => symbol === 'x' || symbol === 'y' || symbol === 'z' || symbol === 'r' || symbol === THETA)
      } catch {
        return false
      }
    })
  // ```plot3d and ```plot2d say which; ```plot, its lines.
  if (!complexPlane && fence.dimension !== null) spec.three = fence.dimension === 3
  else if (!complexPlane) {
    spec.three = lines.some((line) => {
      const [main] = pieces(withoutComment(line))
      if (!main) return false
      // A rate, as `\dot x = z - x`, is a phase portrait's, in the plane of its two names.
      if (/^\s*\\d?dot(?![a-zA-Z])/.test(main.text)) return false
      const assignment = splitAssignment(main.text)
      if (triple(assignment && loneName(assignment.left) !== null ? assignment.right : main.text)) return true
      try {
        const { sides, relations } = parseRelation(main.text, [], { functions: functionNames })
        const used = new Set(sides.flatMap((side) => freeIn(side)))
        // Inequalities in z and x or y, as `x^2 + y^2 + z^2 \le 4`: a region in space.
        const inequalities = relations.length > 0 && relations.every((relation) => RELATION[relation] !== undefined && RELATION[relation] !== '=' && RELATION[relation] !== '!=')
        if (inequalities) return !zSlider && used.has('z') && (used.has('x') || used.has('y'))
        if (relations.length !== 1 || relations[0] !== '=') return false
        if (!used.has('z')) return false
        const lone = sides[0].kind === 'symbol' && sides[0].name === 'z'
        if (lone) return used.has('x') || used.has('y') || used.has('r') || used.has(THETA)
        return !zSlider && (used.has('x') || used.has('y'))
      } catch {
        return false
      }
    })
  }
  const axes = spec.three ? AXES_3D : AXES
  const space = (symbol: string): boolean => symbol === 'x' || symbol === 'y' || (spec.three && symbol === 'z')

  // A lone x or y interval draws a region even if its bounds have sliders.
  // Alongside another plot, a standalone interval still sets the viewport.
  const onlyLine = !spec.three && nonSliderLines === 1
  const pending: Pending[] = []
  const rates: Rate[] = []
  // Symbols with a value, from `a = 1` or `k = 2a`.
  const assigned = new Map<string, { expr: Expr; line: number; main: Piece; rest: Piece[] }>()
  lines.forEach((raw, line) => {
    if (brokenCases.has(line)) return
    const text = withoutComment(raw)
    const parts = pieces(text)
    if (parts.length === 0) return
    const [main, ...rest] = parts
    if (COMPLEX_PLANE.test(main.text) && rest.length === 0) return
    try {
      // Probability and data are read with the rest, below; data sets first, as the lines that draw them use them.
      if (isStatLine(main.text) && !definitionOf(main.text)) {
        pending.push({ line, latex: shown[line], main, rest })
        return
      }
      const data = readDataDefinition(main.text, { parse: (latex) => parseExpr(latex, functionNames) })
      if (data) {
        if (rest.length > 0) throw new ParseError('data', rest[0].text)
        spec.data.set(data.name, data.set)
        return
      }
      const range = readRange(main.text, functionNames)
      // `0 \le y \le x^2` is a region: its bounds vary over the plane.
      const varying = range !== null && [range.from, range.to].some((bound) => freeIn(bound).some(space))
      if (range && rest.length === 0 && !varying && !(onlyLine && space(range.name))) {
        spec.ranges.set(range.name, { from: range.from, to: range.to, line, pi: range.pi })
        return
      }
      if (/^\s*\\d?dot(?![a-zA-Z])/.test(main.text) && rest.length === 0) {
        const { sides, relations } = parseRelation(main.text, [], { functions: functionNames })
        const name = sides[0]?.kind === 'symbol' ? sides[0].name : ''
        const dotted = dottedName(name)
        if (dotted && relations.length === 1 && relations[0] === '=' && sides.length === 2) {
          rates.push({ line, latex: shown[line], name, ...dotted, rate: sides[1] })
          return
        }
      }
      const definition = definitionOf(main.text)
      if (definition) {
        const body = parseExpr(definition.body, functionNames)
        spec.functions.set(definition.name, { variable: definition.variable, body })
        // f' and f'', worked out numerically.
        const by: Expr = { kind: 'symbol', name: definition.variable }
        spec.functions.set(`${definition.name} '`, { variable: definition.variable, body: { kind: 'derivative', of: body, by, order: 1 } })
        spec.functions.set(`${definition.name} ' '`, { variable: definition.variable, body: { kind: 'derivative', of: body, by, order: 2 } })
        pending.push({ line, latex: shown[line], main, rest })
        return
      }
      const assignment = splitAssignment(main.text)
      const name = assignment && loneName(assignment.left)
      if (assignment && name && !axes.has(name) && !/\\vec/.test(assignment.left) && tuple(assignment.right) === null) {
        const expr = parseExpr(assignment.right, functionNames)
        // A value worked out from numbers and other values; whether those are values is known once all lines are read.
        assigned.set(name, { expr, line, main, rest })
        pending.push({ line, latex: shown[line], main, rest })
        return
      }
      pending.push({ line, latex: shown[line], main, rest })
    } catch (error) {
      fail(line, error)
    }
  })

  // A value is one whose symbols all have values: found until nothing more is.
  const values = new Set<string>()
  // The note's values, unless the block gives the symbol its own or draws against it.
  const noteValues = new Map<string, number>()
  // In three dimensions the names a curve or a surface runs over are its own, not the note's: those of a triple
  // without a name, as a torus's u and v, and those a triple gives ranges, as `P = (u, 0, 0), 0 \le u \le 1`.
  // Elsewhere, as in `z = v x` or the point `P = (v, 0, 0)`, the note's v stands.
  // And r, which `z = r^2` runs over, as θ.
  const bound = new Set<string>(spec.three ? ['r'] : [])
  if (spec.three)
    for (const raw of lines) {
      const [main, ...rest] = pieces(withoutComment(raw))
      if (!main) continue
      const assignment = splitAssignment(main.text)
      const named = !!assignment && loneName(assignment.left) !== null
      const parts = triple(named ? assignment!.right : main.text)
      if (!parts || (assignment && !named)) continue
      const ranged = new Set<string>()
      for (const piece of rest) {
        try {
          const range = readRange(piece.text, functionNames)
          if (range) ranged.add(range.name)
        } catch {
          // Not a range: the line says so when it is read.
        }
      }
      try {
        for (const part of parts)
          for (const symbol of freeIn(parseExpr(part, functionNames))) if (PARAMETERS.has(symbol) && (!named || ranged.has(symbol))) bound.add(symbol)
      } catch {
        // Unreadable: the line says so when it is read.
      }
    }
  for (const [name, value] of known) {
    if (assigned.has(name) || spec.functions.has(name) || spec.ranges.has(name) || axes.has(name) || name === 't' || name === THETA) continue
    if (bound.has(name)) continue
    if (!Number.isFinite(value)) continue
    noteValues.set(name, value)
    values.add(name)
  }
  for (let changed = true; changed; ) {
    changed = false
    for (const [name, { expr }] of assigned) {
      if (values.has(name)) continue
      if (freeIn(expr).every((symbol) => values.has(symbol))) {
        values.add(name)
        changed = true
      }
    }
  }
  // Symbols that are variables of what is drawn, never values.
  const variables = new Set(['x', 'y', 't', THETA, 'r', ...(spec.three ? ['z'] : [])])
  const system = rates.length > 0 ? systemOf(rates) : null
  if (rates.length > 0 && !system) for (const each of rates) problem(each.line, { kind: 'unsupported' })
  if (system) {
    for (const name of system.variables) {
      variables.add(name)
      assigned.delete(name)
    }
  }
  for (const name of spec.ranges.keys()) if (!values.has(name) && !assigned.has(name)) variables.add(name)
  for (const [name, entry] of assigned) {
    // `v = 3t`: a graph of v, not a value.
    if (values.has(name)) continue
    if (freeIn(entry.expr).some((symbol) => variables.has(symbol))) {
      assigned.delete(name)
      continue
    }
  }

  /** The symbol of the line's family, as c in `y = x + c, c \in \{1, 2\}`: it needs no value of its own. */
  let lineAllowed: ReadonlySet<string> = new Set()
  const unknownIn = (expr: Expr, allowed: ReadonlySet<string>): string[] =>
    freeIn(expr).filter((symbol) => !values.has(symbol) && !allowed.has(symbol) && !lineAllowed.has(symbol))
  const families = new Map<number, { name: string; values: Expr[] }>()
  const styles = new Map<number, Style>()
  /** The options of each line, as written: what the legend leaves out. */
  const optionTexts = new Map<number, string[]>()

  /**
   * Where inequalities in x, y and z hold, as `x^2 + y^2 + z^2 \le 4, z \ge 0` or `0 \le z \le 4 - x^2 - y^2`:
   * its sides, each where one of them is an equation and the others hold.
   */
  const readRegion = (line: number, latex: string, chain: Condition, rest: Piece[]): void => {
    const pairs: Condition[] = chain.relations.map((relation, i) => ({ sides: [chain.sides[i], chain.sides[i + 1]], relations: [relation] }))
    for (const piece of rest) {
      const condition = readCondition(piece.text, functionNames)
      if (!condition) throw new ParseError('restriction', piece.text)
      condition.relations.forEach((relation, i) => pairs.push({ sides: [condition.sides[i], condition.sides[i + 1]], relations: [relation] }))
    }
    const used = [...new Set(pairs.flatMap((pair) => pair.sides.flatMap((side) => unknownIn(side, new Set()))))]
    const unknown = used.filter((symbol) => !space(symbol))
    if (unknown.length > 0) {
      problem(line, { kind: 'unknown', symbols: unknown })
      return
    }
    // A bound that is a number only, as z ≥ 0 against z ≥ 0 itself, has no side of its own where nothing varies.
    pairs.forEach((pair, i) => {
      const expr: Expr = { kind: 'subtract', left: pair.sides[0], right: pair.sides[1] }
      if (unknownIn(expr, new Set()).length === 0) return
      spec.solids.push({ kind: 'level', line, latex, expr, conditions: pairs.filter((_, j) => j !== i), region: true })
    })
  }

  /** A line of a block in three dimensions: a surface, a curve, a point or a field in space, or what is wrong with it. */
  const readSolid = (line: number, latex: string, main: Piece, rest: Piece[]): void => {
    const assignment = splitAssignment(main.text)
    const leftName = assignment ? loneName(assignment.left) : null
    const parts = triple(assignment && leftName !== null ? assignment.right : main.text)
    if (parts && (assignment === null || leftName !== null)) {
      const [x, y, z] = parts.map((part) => parseExpr(part, functionNames))
      const free = [...new Set([x, y, z].flatMap((each) => unknownIn(each, new Set())))]
      const field = assignment !== null && /\\vec/.test(assignment.left)
      if (field) {
        // A field, uniform when it uses none of x, y and z, as \vec F = (0, 0, -1).
        if (free.every(space)) spec.solids.push({ kind: 'field', line, latex, x, y, z })
        else problem(line, { kind: 'unknown', symbols: free.filter((symbol) => !space(symbol)) })
        return
      }
      if (rest.length > free.length) throw new ParseError('restriction', rest[rest.length - 1].text)
      if (free.length === 0) {
        if (rest.length > 0) throw new ParseError('restriction', rest[0].text)
        const label = leftName !== null && assignment ? assignment.left.trim() : null
        spec.solids.push({ kind: 'point', line, latex, x, y, z, label })
        return
      }
      // The ranges after it, as `0 \le u \le \pi`, each of one of its variables.
      const ranges: Partial<Record<string, Range>> = {}
      const unbounded: string[] = []
      for (const piece of rest) {
        const range = readRange(piece.text, functionNames)
        if (!range || !free.includes(range.name)) throw new ParseError('restriction', piece.text)
        ranges[range.name] = { from: range.from, to: range.to, line, pi: range.pi }
        // Its ends need values, as a in `0 \le t \le a`.
        for (const symbol of [range.from, range.to].flatMap((end) => unknownIn(end, new Set())))
          if (!unbounded.includes(symbol)) unbounded.push(symbol)
      }
      if (unbounded.length > 0) {
        problem(line, { kind: 'unknown', symbols: unbounded })
        return
      }
      if (free.length === 1) {
        spec.solids.push({ kind: 'curve', line, latex, x, y, z, variable: free[0], restrict: ranges[free[0]] })
        return
      }
      // Two variables are a surface's, when they are names parameters have or are given ranges; another name is
      // more likely a value not given yet.
      const missing = free.filter((symbol) => !PARAMETERS.has(symbol) && !spec.ranges.has(symbol) && !ranges[symbol] && symbol !== 'x' && symbol !== 'y')
      if (free.length === 2 && missing.length === 0 && !free.includes('z')) {
        spec.solids.push({ kind: 'patch', line, latex, x, y, z, variables: [free[0], free[1]], ranges, cylindrical: false })
        return
      }
      problem(line, missing.length > 0 ? { kind: 'unknown', symbols: missing } : { kind: 'unsupported', three: true })
      return
    }
    let left: Expr
    let right: Expr
    if (assignment && leftName !== null) {
      left = { kind: 'symbol', name: leftName }
      right = parseExpr(assignment.right, functionNames)
    } else {
      const { sides, relations } = parseRelation(main.text, [], { functions: functionNames })
      const inequalities = relations.map((relation) => RELATION[relation])
      if (relations.length > 0 && inequalities.every((relation) => relation !== undefined && relation !== '=' && relation !== '!=')) {
        readRegion(line, latex, { sides, relations: inequalities as Relation[] }, rest)
        return
      }
      if (relations.length !== 1 || relations[0] !== '=' || sides.length !== 2) {
        problem(line, relations.length === 0 ? { kind: 'unreadable' } : { kind: 'unsupported', three: true })
        return
      }
      ;[left, right] = sides
    }
    const lone = left.kind === 'symbol' ? left.name : null
    const rightFree = unknownIn(right, new Set())
    // Where it is drawn: conditions in x, y and z, as `x^2 + y^2 \le 4`.
    const conditions = (): Condition[] | null => {
      const read = rest.map((piece) => {
        const condition = readCondition(piece.text, functionNames)
        if (!condition) throw new ParseError('restriction', piece.text)
        return condition
      })
      const unknown = [...new Set(read.flatMap((condition) => condition.sides.flatMap((side) => unknownIn(side, new Set()))))].filter((symbol) => !space(symbol))
      if (unknown.length === 0) return read
      problem(line, { kind: 'unknown', symbols: unknown })
      return null
    }
    if (lone === 'z' && !rightFree.includes('z')) {
      if (rightFree.every((symbol) => symbol === 'x' || symbol === 'y')) {
        const where = conditions()
        if (where) spec.solids.push({ kind: 'surface', line, latex, expr: right, conditions: where })
        return
      }
      if (rightFree.every((symbol) => symbol === 'r' || symbol === THETA)) {
        // z = f(r, θ): over the disc, with r and θ as the ranges after it say.
        const ranges: Partial<Record<string, Range>> = {}
        for (const piece of rest) {
          const range = readRange(piece.text, functionNames)
          if (!range || (range.name !== 'r' && range.name !== THETA)) throw new ParseError('restriction', piece.text)
          ranges[range.name] = { from: range.from, to: range.to, line, pi: range.pi }
        }
        const r: Expr = { kind: 'symbol', name: 'r' }
        const theta: Expr = { kind: 'symbol', name: THETA }
        spec.solids.push({
          kind: 'patch',
          line,
          latex,
          x: { kind: 'multiply', left: r, right: { kind: 'call', fn: 'cos', argument: theta } },
          y: { kind: 'multiply', left: r, right: { kind: 'call', fn: 'sin', argument: theta } },
          z: right,
          variables: ['r', THETA],
          ranges,
          cylindrical: true
        })
        return
      }
    }
    if (lone === 'r' && rightFree.every((symbol) => symbol === THETA || symbol === 'z')) {
      // r = f(θ), and f(θ, z): upright over the curve of the plane, as a cylinder over a circle.
      const ranges: Partial<Record<string, Range>> = {}
      for (const piece of rest) {
        const range = readRange(piece.text, functionNames)
        if (!range || range.name !== THETA) throw new ParseError('restriction', piece.text)
        ranges[range.name] = { from: range.from, to: range.to, line, pi: range.pi }
      }
      const theta: Expr = { kind: 'symbol', name: THETA }
      spec.solids.push({
        kind: 'patch',
        line,
        latex,
        x: { kind: 'multiply', left: right, right: { kind: 'call', fn: 'cos', argument: theta } },
        y: { kind: 'multiply', left: right, right: { kind: 'call', fn: 'sin', argument: theta } },
        z: { kind: 'symbol', name: 'z' },
        variables: [THETA, 'z'],
        ranges,
        cylindrical: false,
        upright: true
      })
      return
    }
    const difference: Expr = { kind: 'subtract', left, right }
    const free = unknownIn(difference, new Set())
    if (free.length > 0 && free.every(space)) {
      const where = conditions()
      if (where) spec.solids.push({ kind: 'level', line, latex, expr: difference, conditions: where })
      return
    }
    const unknown = free.filter((symbol) => !variables.has(symbol))
    problem(line, unknown.length > 0 ? { kind: 'unknown', symbols: unknown } : { kind: 'unsupported', three: true })
  }

  for (const { line, latex, main, rest: written } of pending) {
    try {
      // Options after commas, as `\text{dashed}`, and a family, as `c \in \{1, 2\}`; the rest are conditions.
      const style: Style = {}
      const color = lineColors.get(line)
      if (color) style.color = color
      const rest: Piece[] = []
      lineAllowed = new Set()
      for (const piece of written) {
        const option = OPTION.exec(piece.text)
        const known = option ? OPTIONS[option[1].toLowerCase()] : undefined
        if (known) {
          Object.assign(style, known)
          optionTexts.set(line, [...(optionTexts.get(line) ?? []), piece.text])
          continue
        }
        const family = readFamily(piece.text, functionNames)
        if (family) {
          families.set(line, family)
          lineAllowed = new Set([family.name])
          continue
        }
        rest.push(piece)
      }
      // A value of the family the block does not know, as q in `c \in \{1, q\}`: said, with its slider to add.
      const family = families.get(line)
      const unknownValues = family ? [...new Set(family.values.flatMap((value) => unknownIn(value, new Set()).filter((symbol) => symbol !== family.name)))] : []
      if (unknownValues.length > 0) {
        problem(line, { kind: 'unknown', symbols: unknownValues })
        families.delete(line)
        continue
      }
      if (Object.keys(style).length > 0) styles.set(line, style)
      // A distribution, a probability under one, or data; `P(x) = …` is a function still.
      const stat = !definitionOf(main.text) && readStatLine(
        main.text,
        rest.map((piece) => piece.text),
        {
          parse: (latex) => parseExpr(latex, functionNames),
          functions: functionNames,
          data: spec.data,
          labels,
          free: freeIn,
          hasValue: (symbol) => values.has(symbol) || lineAllowed.has(symbol)
        }
      )
      if (stat) {
        if ('problem' in stat) problem(line, stat.problem)
        else spec.items.push({ ...stat.item, line, latex } as Item)
        continue
      }
      const restriction = (variable: string): Range | undefined => {
        if (rest.length === 0) return undefined
        if (rest.length > 1) throw new ParseError('restriction', rest[1].text)
        const range = readRange(rest[0].text, functionNames)
        if (!range || range.name !== variable) throw new ParseError('restriction', rest[0].text)
        const missing = [...new Set([range.from, range.to].flatMap((side) => unknownIn(side, new Set())))]
        if (missing.some((symbol) => symbol === variable || space(symbol))) throw new ParseError('restriction', rest[0].text)
        if (missing.length) problem(line, { kind: 'unknown', symbols: missing })
        return { from: range.from, to: range.to, line, pi: range.pi, openFrom: range.openFrom, openTo: range.openTo }
      }
      // `w = f(z)`, or `f(z) = …` with i in it or after `z \in \mathbb{C}`: a complex function.
      const definition = definitionOf(main.text)
      const assigned0 = splitAssignment(main.text)
      const complexLine = ((): { expr: Expr; name: string } | null => {
        if (spec.three) return null
        if (definition && definition.variable === 'z') {
          const body = spec.functions.get(definition.name)!.body
          const imaginary = freeIn(body).some((symbol) => symbol === 'i' || conjugated(symbol) === 'z')
          return complexPlane || imaginary ? { expr: body, name: definition.name } : null
        }
        if (assigned0 && loneName(assigned0.left) === 'w') {
          const expr = parseExpr(assigned0.right, functionNames)
          return freeIn(expr).includes('z') || freeIn(expr).some((symbol) => conjugated(symbol) === 'z') ? { expr, name: 'w' } : null
        }
        return null
      })()
      if (complexLine) {
        const unknown = freeIn(complexLine.expr).filter((symbol) => !values.has(symbol) && !complexSymbol(symbol, 'z'))
        if (unknown.length > 0) {
          problem(line, { kind: 'unknown', symbols: unknown })
          continue
        }
        // Cases are drawn over the real plane only.
        if (symbolsIn(complexLine.expr).some((symbol) => spec.functions.get(symbol)?.cases)) {
          problem(line, { kind: 'unsupported' })
          continue
        }
        const not = notComplex(complexLine.expr)
        if (not) {
          problem(line, { kind: 'unreadable', near: not })
          continue
        }
        const grid = rest.some((piece) => GRID.test(piece.text))
        const other = rest.find((piece) => !GRID.test(piece.text))
        if (other) throw new ParseError('restriction', other.text)
        spec.items.push({ kind: 'complex', line, latex, expr: complexLine.expr, variable: 'z', style: grid ? 'grid' : 'color', name: complexLine.name })
        continue
      }
      if (definition) {
        const fn = spec.functions.get(definition.name)!
        const unknown = unknownIn(fn.body, new Set([fn.variable]))
        if (unknown.length > 0) {
          problem(line, { kind: 'unknown', symbols: unknown })
          continue
        }
        // In three dimensions a function is only used, not drawn.
        if (spec.three) continue
        spec.items.push({ kind: 'graph', line, latex, expr: fn.body, variable: fn.variable, axis: 'x', name: 'y', restrict: restriction(fn.variable) })
        continue
      }
      const assignment = splitAssignment(main.text)
      const name = assignment ? loneName(assignment.left) : null
      const entry = name !== null ? assigned.get(name) : undefined
      if (name !== null && entry && entry.line === line) {
        if (!values.has(name)) {
          problem(line, { kind: 'unknown', symbols: unknownIn(entry.expr, new Set()) })
          continue
        }
        const number = NUMBER.exec(assignment!.right.trim())
        if (!number) {
          spec.constants.set(name, entry.expr)
          continue
        }
        const value = Number(number[0].replace(/\s+/g, ''))
        let [min, max] = sliderRange(value)
        const range = rest.length > 0 ? readRange(rest[0].text, functionNames) : null
        const written = spec.ranges.get(name) ?? (range && range.name === name ? { from: range.from, to: range.to, line, pi: false } : null)
        if (written) {
          const low = constantValue(written.from)
          const high = constantValue(written.to)
          if (low !== null && high !== null && high > low) [min, max] = [low, high]
          else problem(written.line, { kind: 'range' })
        }
        const at = /(?:-\s*)?\d*\.?\d+(?=\s*$)/.exec(main.text)!
        spec.params.push({
          name,
          value,
          min: Math.min(min, value),
          max: Math.max(max, value),
          line,
          valueFrom: main.at + at.index,
          valueTo: main.at + at.index + at[0].length
        })
        continue
      }
      if (spec.three) {
        readSolid(line, latex, main, rest)
        continue
      }
      // A pair: a point, a curve or a field.
      const rightText = assignment ? assignment.right : main.text
      const leftName = assignment ? loneName(assignment.left) : null
      const both = pair(rightText)
      if (both && (assignment === null || leftName !== null)) {
        const [first, second] = both.map((part) => parseExpr(part, functionNames))
        const free = [...new Set([...unknownIn(first, new Set()), ...unknownIn(second, new Set())])]
        const plane = free.filter((symbol) => symbol === 'x' || symbol === 'y')
        const field = assignment !== null && /\\vec/.test(assignment.left)
        if (free.length === 0 && !field) {
          const label = leftName !== null && assignment ? assignment.left.trim().replace(/^\\vec\s*/, '') : null
          spec.items.push({ kind: 'point', line, latex, x: first, y: second, label })
        } else if (plane.length === free.length) {
          // A field, uniform when it uses neither x nor y, as \vec F = (1, 0).
          spec.items.push({ kind: 'field', line, latex, x: first, y: second })
        } else if (free.length === 1) {
          spec.items.push({ kind: 'curve', line, latex, x: first, y: second, variable: free[0], polar: false, restrict: restriction(free[0]) })
        } else {
          problem(line, { kind: 'unknown', symbols: free.filter((symbol) => !variables.has(symbol)) })
        }
        continue
      }
      // `\int_0^2 x^2\, dx`: the area under the graph.
      if (!assignment && /^\s*\\int(?![a-zA-Z])/.test(main.text)) {
        const expr = parseExpr(main.text, functionNames)
        if (expr.kind === 'integral' && expr.lower && expr.upper && expr.over.length === 1 && expr.over[0].kind === 'symbol') {
          const variable = expr.over[0].name
          const unknown = [...new Set([...unknownIn(expr.integrand, new Set([variable])), ...unknownIn(expr.lower, new Set()), ...unknownIn(expr.upper, new Set())])]
          if (unknown.length > 0) problem(line, { kind: 'unknown', symbols: unknown })
          else spec.items.push({ kind: 'area', line, latex, integrand: expr.integrand, variable, lower: expr.lower, upper: expr.upper })
          continue
        }
      }
      // `y > x^2`, `0 \le y \le x`: a region, with what follows the comma as more conditions.
      const condition = assignment ? null : readCondition(main.text, functionNames)
      if (condition && condition.relations.every((relation) => relation !== '=' && relation !== '!=')) {
        const conditions = [
          condition,
          ...rest.map((piece) => {
            const more = readCondition(piece.text, functionNames)
            if (!more) throw new ParseError('restriction', piece.text)
            return more
          })
        ]
        const free = [...new Set(conditions.flatMap((each) => each.sides.flatMap((side) => unknownIn(side, new Set()))))]
        const unknown = free.filter((symbol) => symbol !== 'x' && symbol !== 'y')
        if (unknown.length > 0) problem(line, { kind: 'unknown', symbols: unknown })
        else if (free.length === 0) problem(line, { kind: 'unsupported' })
        else spec.items.push({ kind: 'region', line, latex, conditions })
        continue
      }
      // `x(t) = …` is x against t: the brackets after a name that is a side of its own say what it depends on.
      const named = assignment ? loneName(assignment.left) : null
      let left: Expr
      let right: Expr
      if (assignment && named !== null) {
        left = { kind: 'symbol', name: named }
        right = parseExpr(assignment.right, functionNames)
      } else {
        const { sides, relations } = parseRelation(main.text, [], { functions: functionNames })
        if (relations.length !== 1 || relations[0] !== '=' || sides.length !== 2) {
          problem(line, { kind: relations.length === 0 ? 'unreadable' : 'unsupported' })
          continue
        }
        ;[left, right] = sides
      }
      const lone = left.kind === 'symbol' ? left.name : null
      const rightFree = unknownIn(right, new Set())
      if (lone === 'y' && !rightFree.includes('y') && rightFree.length <= 1) {
        spec.items.push({ kind: 'graph', line, latex, expr: right, variable: rightFree[0] ?? 'x', axis: 'x', name: 'y', restrict: restriction(rightFree[0] ?? 'x') })
        continue
      }
      if (lone === 'x' && !rightFree.includes('x') && rightFree.every((symbol) => symbol === 'y')) {
        spec.items.push({ kind: 'graph', line, latex, expr: right, variable: 'y', axis: 'y', name: 'x', restrict: restriction('y') })
        continue
      }
      if (lone === 'r' && rightFree.every((symbol) => symbol === THETA)) {
        const theta: Expr = { kind: 'symbol', name: THETA }
        spec.items.push({
          kind: 'curve',
          line,
          latex,
          x: { kind: 'multiply', left: right, right: { kind: 'call', fn: 'cos', argument: theta } },
          y: { kind: 'multiply', left: right, right: { kind: 'call', fn: 'sin', argument: theta } },
          variable: THETA,
          polar: true,
          restrict: restriction(THETA)
        })
        continue
      }
      if (lone !== null && rightFree.length === 1 && rightFree[0] !== lone && variables.has(rightFree[0]) && !rightFree.includes(lone)) {
        // `v = 3t`, `x = A\\cos(\\omega t)`: v, or x, against t.
        spec.items.push({ kind: 'graph', line, latex, expr: right, variable: rightFree[0], axis: 'x', name: lone, restrict: restriction(rightFree[0]) })
        continue
      }
      if (lone !== null && !rightFree.includes(lone) && rightFree.some((symbol) => variables.has(symbol)) && rightFree.some((symbol) => !variables.has(symbol))) {
        // `v = v_0 - g t` before v_0 and g have values: those are missing.
        problem(line, { kind: 'unknown', symbols: rightFree.filter((symbol) => !variables.has(symbol)) })
        continue
      }
      // Do not silently drop a condition on an implicit equation.
      if (rest.length) throw new ParseError('restriction', rest[0].text)
      const difference: Expr = { kind: 'subtract', left, right }
      const free = unknownIn(difference, new Set())
      if (free.length > 0 && free.every((symbol) => symbol === 'x' || symbol === 'y')) {
        spec.items.push({ kind: 'implicit', line, latex, expr: difference })
        continue
      }
      const unknown = free.filter((symbol) => !variables.has(symbol))
      problem(line, unknown.length > 0 ? { kind: 'unknown', symbols: unknown } : { kind: 'unsupported' })
    } catch (error) {
      fail(line, error)
    }
  }
  // A family's symbol is its line's alone, not the equations' below.
  lineAllowed = new Set()
  if (system) {
    const allowed = new Set([...system.variables, 't'])
    const unknown = [...new Set(system.rates.flatMap((rate) => unknownIn(rate, allowed)))]
    if (unknown.length > 0) {
      for (const each of rates) {
        const missing = unknown.filter((symbol) => freeIn(each.rate).includes(symbol))
        if (missing.length > 0) problem(each.line, { kind: 'unknown', symbols: missing })
      }
    } else {
      // The points of the block are where paths start.
      spec.items = spec.items.map((item) => (item.kind === 'point' ? { ...item, kind: 'orbit' } : item))
      spec.items.unshift({ kind: 'flow', line: rates[0].line, latex: rates.map((each) => each.latex).join(',\\quad '), variables: system.variables, rates: system.rates })
    }
  }
  // A family is one item for each of its values; how each line is drawn.
  const expand = <T extends { line: number; latex: string; look?: Style }>(item: T, replace: (item: T, name: string, by: Expr, member: FamilyMember) => T): T[] => {
    const family = families.get(item.line)
    const style = styles.get(item.line)
    const options = optionTexts.get(item.line) ?? []
    // The legend shows what is drawn, not how: without `\text{dashed}` and the like.
    const latex = options.reduce((text, option) => text.replace(new RegExp(`\\s*,\\s*(?:\\\\[,;:!]|\\\\quad|\\\\qquad|~|\\s)*${option.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`), ''), item.latex).trim()
    const styled = style ? { ...item, latex, look: style } : item
    if (!family) return [styled]
    // Each member's value is a constant of its own, by a name no function or integral of the block can take for its
    // own variable; a derivative by the family's name is one by it.
    return family.values.map((value, k) => {
      const tag = `${item.line}.${k}`
      const own = `${family.name}#${tag}`
      spec.constants.set(own, value)
      // A number as written, as 1/3 in x^{1/3}, whose odd root of a negative number is real; else the constant.
      const by: Expr = freeIn(value).length === 0 ? value : { kind: 'symbol', name: own }
      const drawn = replace(styled, family.name, by, { functions: spec.functions, constants: spec.constants, tag, symbol: own })
      return { ...drawn, familyMember: { name: family.name, symbol: own } }
    })
  }
  spec.items = spec.items.flatMap((item) => expand(item, substituteItem))
  spec.solids = spec.solids.flatMap((solid) => expand(solid, substituteSolid))
  // A point whose coordinates are sliders can be dragged.
  const sliders = new Set(spec.params.map((param) => param.name))
  spec.items = spec.items.map((item) => {
    if (item.kind !== 'point') return item
    const drag: { x?: string; y?: string } = {}
    if (item.x.kind === 'symbol' && sliders.has(item.x.name)) drag.x = item.x.name
    if (item.y.kind === 'symbol' && sliders.has(item.y.name)) drag.y = item.y.name
    return drag.x || drag.y ? { ...item, drag } : item
  })
  // What reads but cannot be worked out, as an integral without limits.
  const workable = (line: number, parts: Expr[]): boolean => {
    try {
      for (const part of parts) compile(part, spec.functions)
      return true
    } catch (error) {
      problem(line, { kind: 'unreadable', near: error instanceof PlotError ? error.near : undefined })
      return false
    }
  }
  spec.items = spec.items.filter((item) => item.kind === 'complex' || workable(item.line, partsOf(item)))
  spec.solids = spec.solids.filter((solid) => workable(solid.line, solidParts(solid)))
  // The note's values the block uses, as constants.
  const used = new Set<string>()
  const pendingNames: string[] = []
  const use = (expr: Expr): void => void pendingNames.push(...freeIn(expr))
  for (const item of spec.items) {
    partsOf(item).forEach(use)
  }
  for (const solid of spec.solids) solidParts(solid).forEach(use)
  for (const fn of spec.functions.values()) if (!fn.cases) use(fn.body)
  for (const range of spec.ranges.values()) [range.from, range.to].forEach(use)
  for (const item of spec.items) if ('restrict' in item && item.restrict) [item.restrict.from, item.restrict.to].forEach(use)
  for (const expr of spec.constants.values()) use(expr)
  while (pendingNames.length > 0) {
    const name = pendingNames.pop() as string
    if (used.has(name)) continue
    used.add(name)
    const constant = spec.constants.get(name)
    if (constant) use(constant)
  }
  // The variables of a phase portrait run over the plane: a value of the note is not theirs.
  const varying = new Set(spec.items.flatMap((item) => (item.kind === 'flow' ? item.variables : [])))
  for (const [name, value] of noteValues) {
    if (!used.has(name) || varying.has(name)) continue
    spec.constants.set(name, { kind: 'number', value })
    spec.fromNote.push({ name, value })
  }
  for (const range of spec.ranges.values()) {
    const [from, to] = [constantValue(range.from), constantValue(range.to)]
    if (from !== null && to !== null && to <= from) problem(range.line, { kind: 'range' })
  }
  const seen = new Set<string>()
  spec.problems = spec.problems
    .filter((found) => {
      const key = JSON.stringify(found)
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
    .sort((a, b) => a.line - b.line)
  return spec
}

/** The value of an expression made of numbers only, or null. */
function constantValue(expr: Expr): number | null {
  if (symbolsIn(expr).length > 0) return null
  try {
    const value = evaluateConstant(expr)
    return Number.isFinite(value) ? value : null
  } catch {
    return null
  }
}

function evaluateConstant(expr: Expr): number {
  switch (expr.kind) {
    case 'number':
      return expr.value
    case 'constant':
      return expr.name === 'pi' ? Math.PI : Math.E
    case 'negate':
      return -evaluateConstant(expr.operand)
    case 'add':
      return evaluateConstant(expr.left) + evaluateConstant(expr.right)
    case 'subtract':
      return evaluateConstant(expr.left) - evaluateConstant(expr.right)
    case 'multiply':
      return evaluateConstant(expr.left) * evaluateConstant(expr.right)
    case 'divide':
      return evaluateConstant(expr.left) / evaluateConstant(expr.right)
    case 'power':
      return Math.pow(evaluateConstant(expr.base), evaluateConstant(expr.exponent))
    default:
      return NaN
  }
}
