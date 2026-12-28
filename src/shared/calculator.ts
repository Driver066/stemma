import { PHYSICAL_CONSTANTS } from './constants/table'
import type { PhysicalConstant } from './constants/model'
import type { Localized } from './formulas/model'
import { fractionOf } from './formulas/calculate'
import { distribution, FAMILIES, familyNamed, probabilityIn } from './stats/distributions'
import type { Distribution, Family } from './stats/distributions'
import { alternativesFor, dimensionName, isNone, multiply, NONE, sameDimension, scale, siUnit, superscript, unitNamed } from './units'
import type { Dimension, Unit } from './units'

/**
 * The scientific calculator of the sidebar: reads what is typed as on a
 * calculator, `2sin(30) + √2`, `5!`, `nCr(5, 2)`, `x = 3`, and works it out.
 * Angles are in degrees or radians as the calculator is set; `30°` is in
 * degrees whatever it is set to. `Ans` is the last result, and a line that
 * starts with an operator, as `×2`, goes on from it.
 */

export type AngleUnit = 'deg' | 'rad'

export type Node =
  /** `text` is the number as typed. */
  | { kind: 'number'; value: number; text: string }
  | { kind: 'name'; name: string }
  | { kind: 'negate'; operand: Node }
  /** `implicit` when nothing was written between, as in `2π`. */
  | { kind: 'binary'; op: '+' | '-' | '*' | '/' | '^' | 'mod'; left: Node; right: Node; implicit?: boolean }
  | { kind: 'postfix'; op: '!' | '%' | '°'; operand: Node }
  /**
   * `distribution`: a distribution, as `N(0, 1)` is in `cdf(N(0, 1), 1.96)`, which only the
   * functions of statistics take; `fn` is its name as typed.
   */
  | { kind: 'call'; fn: string; args: Node[]; distribution?: Family }

export type CalcErrorCode =
  | 'empty'
  | 'syntax'
  | 'number-gap'
  | 'combination-or-unit'
  | 'unknown'
  | 'arguments'
  | 'divide-by-zero'
  | 'domain'
  | 'overflow'
  | 'not-integer'
  | 'reserved'
  | 'no-ans'
  /** Units that cannot be converted into each other; the detail is `from|to`, each a dimension's name or its SI unit. */
  | 'dimension'
  /** Quantities of different dimensions added; the detail is `a|b`. */
  | 'units-add'
  /** A function that takes a pure number given a quantity with a unit, as sin(3 m). */
  | 'units-function'
  /** Hz or rpm added to rad/s: the same in SI, not the same thing. */
  | 'turns-add'

export class CalcError extends Error {
  constructor(
    readonly code: CalcErrorCode,
    /** What it is about: the name not known, the function, the text not understood. */
    readonly detail = ''
  ) {
    super(detail ? `${code}: ${detail}` : code)
  }
}

// ---------------------------------------------------------------------------
// What it knows
// ---------------------------------------------------------------------------

interface FunctionInfo {
  /** How many arguments it takes, at least and at most. */
  arity: [number, number]
  /** Takes an angle, or gives one, in the unit the calculator is set to. */
  angle?: 'in' | 'out'
}

const FUNCTIONS: Record<string, FunctionInfo> = {
  sin: { arity: [1, 1], angle: 'in' },
  cos: { arity: [1, 1], angle: 'in' },
  tan: { arity: [1, 1], angle: 'in' },
  sec: { arity: [1, 1], angle: 'in' },
  csc: { arity: [1, 1], angle: 'in' },
  cot: { arity: [1, 1], angle: 'in' },
  asin: { arity: [1, 1], angle: 'out' },
  acos: { arity: [1, 1], angle: 'out' },
  atan: { arity: [1, 1], angle: 'out' },
  atan2: { arity: [2, 2], angle: 'out' },
  asec: { arity: [1, 1], angle: 'out' },
  acsc: { arity: [1, 1], angle: 'out' },
  acot: { arity: [1, 1], angle: 'out' },
  sinh: { arity: [1, 1] },
  cosh: { arity: [1, 1] },
  tanh: { arity: [1, 1] },
  sech: { arity: [1, 1] },
  csch: { arity: [1, 1] },
  coth: { arity: [1, 1] },
  asinh: { arity: [1, 1] },
  acosh: { arity: [1, 1] },
  atanh: { arity: [1, 1] },
  asech: { arity: [1, 1] },
  acsch: { arity: [1, 1] },
  acoth: { arity: [1, 1] },
  ln: { arity: [1, 1] },
  log: { arity: [1, 2] },
  log2: { arity: [1, 1] },
  log10: { arity: [1, 1] },
  exp: { arity: [1, 1] },
  sqrt: { arity: [1, 1] },
  cbrt: { arity: [1, 1] },
  root: { arity: [2, 2] },
  abs: { arity: [1, 1] },
  floor: { arity: [1, 1] },
  ceil: { arity: [1, 1] },
  round: { arity: [1, 2] },
  sign: { arity: [1, 1] },
  nCr: { arity: [2, 2] },
  nPr: { arity: [2, 2] },
  gcd: { arity: [2, 9] },
  lcm: { arity: [2, 9] },
  max: { arity: [1, 9] },
  min: { arity: [1, 9] },
  gamma: { arity: [1, 1] },
  // Statistics: of a distribution, as cdf(N(0, 1), 1.96), or of data, as mean(2, 3, 7).
  pdf: { arity: [2, 2] },
  cdf: { arity: [2, 3] },
  sf: { arity: [2, 2] },
  quantile: { arity: [2, 2] },
  mean: { arity: [1, 200] },
  median: { arity: [1, 200] },
  var: { arity: [1, 200] },
  sd: { arity: [1, 200] },
  pvar: { arity: [1, 200] },
  psd: { arity: [1, 200] },
  sum: { arity: [1, 200] },
  // As a TI-84 has them; σ, not σ², for the normal distribution.
  normalpdf: { arity: [1, 3] },
  normalcdf: { arity: [2, 4] },
  invNorm: { arity: [1, 3] },
  tpdf: { arity: [2, 2] },
  tcdf: { arity: [3, 3] },
  invT: { arity: [2, 2] },
  chi2pdf: { arity: [2, 2] },
  chi2cdf: { arity: [3, 3] },
  Fpdf: { arity: [3, 3] },
  Fcdf: { arity: [4, 4] },
  binompdf: { arity: [3, 3] },
  binomcdf: { arity: [3, 3] },
  poissonpdf: { arity: [2, 2] },
  poissoncdf: { arity: [2, 2] },
  geometpdf: { arity: [2, 2] },
  geometcdf: { arity: [2, 2] },
  // Upper critical values, as the course writes z_α, t_{ν,α}, χ²_{ν,α}, f_{ν₁,ν₂,α}: P(Z > z_α) = α.
  zcrit: { arity: [1, 1] },
  tcrit: { arity: [2, 2] },
  chi2crit: { arity: [2, 2] },
  Fcrit: { arity: [3, 3] }
}

/** The functions that take a distribution first: cdf(N(0, 1), 1.96). */
const OF_DISTRIBUTION = new Set(['pdf', 'cdf', 'sf', 'quantile', 'mean', 'median', 'var', 'sd'])
/** Those of them that also summarise data, as mean(1, 2, 3). */
const DATA_OR_DISTRIBUTION = new Set(['mean', 'median', 'var', 'sd'])

/** Other ways to write a function. */
const FUNCTION_ALIASES: Record<string, string> = {
  arcsin: 'asin',
  arccos: 'acos',
  arctan: 'atan',
  arcsec: 'asec',
  arccsc: 'acsc',
  arccot: 'acot',
  cosec: 'csc',
  // The inverse hyperbolic functions, as ISO writes them (arsinh) and as many books do (arcsinh).
  arsinh: 'asinh',
  arcosh: 'acosh',
  artanh: 'atanh',
  arsech: 'asech',
  arcsch: 'acsch',
  arcoth: 'acoth',
  arcsinh: 'asinh',
  arccosh: 'acosh',
  arctanh: 'atanh',
  arcsech: 'asech',
  arccsch: 'acsch',
  arccoth: 'acoth',
  sgn: 'sign',
  lg: 'log10',
  '√': 'sqrt',
  '∛': 'cbrt',
  ncr: 'nCr',
  npr: 'nPr',
  pmf: 'pdf',
  invcdf: 'quantile',
  ppf: 'quantile',
  inv: 'quantile',
  stdev: 'sd',
  std: 'sd',
  variance: 'var',
  avg: 'mean',
  normpdf: 'normalpdf',
  normcdf: 'normalcdf',
  invnorm: 'invNorm',
  invt: 'invT',
  fpdf: 'Fpdf',
  fcdf: 'Fcdf',
  fcrit: 'Fcrit',
  χ2pdf: 'chi2pdf',
  χ2cdf: 'chi2cdf',
  χ2crit: 'chi2crit'
}

export interface Constant {
  name: string
  value: number
  /** As LaTeX. */
  latex: string
  /** Its unit in SI, as text; empty for a pure number. */
  unit: string
  /** Other names it can be typed as. */
  aliases?: string[]
  /** Pure numbers, as π, are exact in what they make; measured constants are not. */
  math?: boolean
  /** What it is called, as the constants page says: Planck constant. */
  title?: Localized
  /** Its unit as the constants table writes it, `m^3/(kg*s^2)`, for converting it. */
  si?: string
}

const SUPERSCRIPTS: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹', '-': '⁻'
}

/** A unit as the constants table writes it, `m^3/(kg*s^2)`, as it reads: m³/(kg·s²). */
function unitText(unit: string): string {
  if (unit === '1') return ''
  return unit
    .replace(/\*/g, '·')
    .replace(/\^(-?\d+)/g, (_, power: string) => [...power].map((char) => SUPERSCRIPTS[char]).join(''))
    .replace(/\bOhm\b/g, 'Ω')
}

/** How a constant of the table is written in a calculation. */
function constantLatex(constant: PhysicalConstant): string {
  // The table writes the elementary charge e, which here is Euler's number.
  if (constant.name === 'q_e') return 'q_e'
  if (constant.name === 'atm') return '\\mathrm{atm}'
  // A unit, as 1 eV, is written as the unit in a calculation: 3 eV.
  return /^1\\,(\\mathrm\{[^}]*\})$/.exec(constant.latex)?.[1] ?? constant.latex
}

/**
 * Constants it knows: π and e, and those of the constants page (CODATA 2022
 * and the rest), by the names that page gives for the calculator. A
 * variable of the same name hides one.
 */
export const CONSTANTS: readonly Constant[] = [
  { name: 'π', value: Math.PI, latex: '\\pi', unit: '', aliases: ['pi'], math: true },
  { name: 'e', value: Math.E, latex: 'e', unit: '', math: true },
  ...PHYSICAL_CONSTANTS.map(
    (constant): Constant => ({
      name: constant.name,
      value: constant.value,
      latex: constantLatex(constant),
      unit: unitText(constant.unit),
      aliases: constant.aliases,
      title: constant.title,
      si: constant.unit
    })
  )
]

const CONSTANT_BY_NAME = new Map<string, Constant>()
for (const constant of CONSTANTS) {
  CONSTANT_BY_NAME.set(constant.name, constant)
  for (const alias of constant.aliases ?? []) CONSTANT_BY_NAME.set(alias, constant)
}

export function constantNamed(name: string): Constant | undefined {
  return CONSTANT_BY_NAME.get(name)
}

function functionNamed(name: string): string | undefined {
  // Own names only: `toString` is no function of the calculator.
  if (Object.hasOwn(FUNCTIONS, name)) return name
  return Object.hasOwn(FUNCTION_ALIASES, name) ? FUNCTION_ALIASES[name] : undefined
}

const ANS = 'Ans'

/** Names that cannot be given a value: functions, Ans, and π and e. */
export function isReserved(name: string): boolean {
  return functionNamed(name) !== undefined || name === ANS || name.toLowerCase() === 'ans' || constantNamed(name)?.math === true
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

type Token =
  | { kind: 'number'; value: number; text: string; fraction?: { top: string; bottom: string } }
  | { kind: 'name'; text: string }
  | { kind: 'op'; text: string }

/** Letters a name is made of: Latin and Greek, and ħ. */
const LETTER = /[A-Za-zͰ-Ͽħ]/
const DIGIT = /[0-9]/

/** The same operator, however it was typed. */
const OPERATORS: Record<string, string> = {
  '+': '+',
  '-': '-',
  '−': '-',
  '–': '-',
  '*': '*',
  '×': '*',
  '·': '*',
  '⋅': '*',
  '/': '/',
  '÷': '/',
  '^': '^',
  '(': '(',
  ')': ')',
  '[': '(',
  ']': ')',
  ',': ',',
  '，': ',',
  '（': '(',
  '）': ')',
  '!': '!',
  '%': '%',
  '°': '°',
  '|': '|',
  '=': '=',
  '√': '√',
  '∛': '∛'
}

const SUPERSCRIPT_DIGITS = '⁰¹²³⁴⁵⁶⁷⁸⁹'
/** What a subscript can be written with. */
const SUBSCRIPT = /[\p{L}\p{N}∞☉⊕]/u

/** Fold only the arithmetic characters. Normalizing the entire line would turn x² into the name x2. */
function arithmeticSpelling(input: string): string {
  return input
    .replace(/[！％（）＊＋，－．／０-９＝＾]/g, (char) => char.normalize('NFKC'))
    .replace(/(?:(\d)\s*)?([¼½¾⅐-⅞])/g, (_, digit: string | undefined, char: string) =>
      digit ? digit + ' ' + char.normalize('NFKC') : '(' + char.normalize('NFKC') + ')')
    .replace(/⁄/g, '/')
}

export function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let at = 0
  while (at < input.length) {
    const char = input[at]
    if (/\s/.test(char)) {
      at++
      continue
    }
    // `**` is a power, as in Python.
    if (input.startsWith('**', at)) {
      tokens.push({ kind: 'op', text: '^' })
      at += 2
      continue
    }
    if (input.startsWith(':=', at)) {
      tokens.push({ kind: 'op', text: '=' })
      at += 2
      continue
    }
    if (DIGIT.test(char) || (char === '.' && DIGIT.test(input[at + 1] ?? ''))) {
      if (tokens.at(-1)?.kind === 'number' && /\s/.test(input[at - 1])) throw new CalcError('number-gap')
      const match = /^(\d*\.?\d*)(?:[eE]([+\-−]?\d+))?/.exec(input.slice(at))!
      let text = match[0]
      // `2e` is 2 times e, not a number cut short; `2E` likewise.
      if (match[2] === undefined) text = match[1]
      const value = Number(text.replace('−', '-'))
      at += text.length
      // A mixed number is one factor, so the sign in −2 1/3 applies to all of it.
      // Three digits after a space could be a thousands group, as in 1 234/567.
      const part = /^\d+$/.test(text) && /^\s+([1-9]\d*)\/(\d+)(?![\d.]|[eE][+\-−]?\d)/.exec(input.slice(at))
      if (part) {
        const [, top, bottom] = part
        if (Number(bottom) === 0) throw new CalcError('divide-by-zero')
        if (Number(top) >= Number(bottom) || (top.length === 3 && text.length <= 3)) throw new CalcError('number-gap')
        tokens.push({ kind: 'number', value, text, fraction: { top, bottom } })
        at += part[0].length
      } else tokens.push({ kind: 'number', value, text })
      continue
    }
    // A function whose name has digits inside, as chi2cdf, is one name.
    const word = /^[A-Za-zχ][A-Za-z0-9]*/.exec(input.slice(at))?.[0]
    if (word && /\d[A-Za-z]/.test(word) && functionNamed(word)) {
      tokens.push({ kind: 'name', text: word })
      at += word.length
      continue
    }
    if (LETTER.test(char)) {
      let end = at + 1
      while (end < input.length && LETTER.test(input[end])) end++
      const letters = input.slice(at, end)
      const digits = /^\d+/.exec(input.slice(end))?.[0]
      // A subscript: `k_B`, `m_e`, `ε_0`, and those of the constants table, `m_μ`, `R_∞`, `M_☉`.
      if (input[end] === '_' && SUBSCRIPT.test(input[end + 1] ?? '')) {
        end++
        while (end < input.length && SUBSCRIPT.test(input[end])) end++
      } else if (digits && (functionNamed(letters + digits) || !functionNamed(letters))) {
        // Digits after a name are part of it, as in `v0` and `log2`, but not after a function: `sin30`.
        end += digits.length
      }
      tokens.push({ kind: 'name', text: input.slice(at, end) })
      at = end
      continue
    }
    const superscript = SUPERSCRIPT_DIGITS.indexOf(char)
    if (superscript !== -1) {
      // Superscript digits, as `x²` or `10²⁴`, are a power, all of them together.
      let end = at
      let digits = ''
      while (end < input.length && SUPERSCRIPT_DIGITS.includes(input[end])) digits += SUPERSCRIPT_DIGITS.indexOf(input[end++])
      tokens.push({ kind: 'op', text: '^' }, { kind: 'number', value: Number(digits), text: digits })
      at = end
      continue
    }
    const op = OPERATORS[char]
    if (op) {
      tokens.push({ kind: 'op', text: op })
      at++
      continue
    }
    throw new CalcError('syntax', char)
  }
  return tokens
}

/** What a name stands for, while reading. */
interface Names {
  /** Whether the line is being read as a quantity. */
  units?: boolean
  isFunction(name: string): boolean
  isValue(name: string): boolean
  /** Whether it is a variable given a value. */
  isVariable(name: string): boolean
  /** Whether it is a function only with a bracket after it, as min, which is minutes in a line with units. */
  isCalledFunction?(name: string): boolean
}

/**
 * A name that is no function or value, read as several written together,
 * as `πr` or `xy`, if it can be; the longest known one first.
 */
function splitName(text: string, names: Names, tried = new Map<number, string[] | null>(), from = 0): string[] | null {
  if (from === text.length) return []
  // Each place is tried once, so that a long name that cannot be split fails quickly.
  const known = tried.get(from)
  if (known !== undefined) return known
  let found: string[] | null = null
  for (let end = text.length; end > from && !found; end--) {
    const head = text.slice(from, end)
    if (names.isFunction(head) || names.isValue(head)) {
      const rest = splitName(text, names, tried, end)
      if (rest && !(names.isFunction(head) && takesMeasured(head, rest[0], names))) found = [head, ...rest]
    }
  }
  tried.set(from, found)
  return found
}

/** Functions of a quantity with a unit, as √(g ℓ); the others take pure numbers. */
const OF_QUANTITIES = new Set(['sqrt', 'cbrt', 'abs'])

/**
 * Whether a function would be split off a measured constant, as `sinc` into
 * sin c: no reading anyone means, and `arcsinh` read as arcsin h once was.
 */
function takesMeasured(fn: string, next: string | undefined, names: Names): boolean {
  if (next === undefined || names.isVariable(next) || OF_QUANTITIES.has(functionNamed(fn) ?? fn)) return false
  const constant = constantNamed(next)
  return constant !== undefined && !constant.math
}

function describe(token: Token | undefined): string {
  return token?.text ?? ''
}

class Parser {
  private at = 0
  private tokens: Token[]
  /** How many `|` are open: inside one, a `|` closes it rather than starting a product. */
  private bars = 0

  constructor(
    tokens: Token[],
    private readonly names: Names
  ) {
    // Names written together are split before reading.
    this.tokens = tokens.flatMap((token, index) => {
      if (Parser.isLaw(tokens, index, names)) return [token]
      if (token.kind === 'name' && Parser.variablesBefore(token.text, names)) {
        // `pc` with p given a value is p × c, not the parsec.
        const parts = splitName(token.text, { ...names, isValue: (name) => name !== token.text && names.isValue(name) })
        if (parts?.some((part) => names.isVariable(part))) return parts.map((text): Token => ({ kind: 'name', text }))
      }
      if (token.kind !== 'name' || token.text === 'mod' || names.isFunction(token.text) || names.isValue(token.text)) return [token]
      const parts = splitName(token.text, names)
      if (!parts) throw new CalcError('unknown', token.text)
      return parts.map((text): Token => ({ kind: 'name', text }))
    })
  }

  /** Whether the name at `index` is a distribution's, as N in `cdf(N(0, 1), 2)`: kept whole, not split into letters. */
  private static isLaw(tokens: Token[], index: number, names: Names): boolean {
    const [fn, open, token, next] = tokens.slice(index - 2, index + 2)
    if (index < 2 || token?.kind !== 'name' || next?.text !== '(' || open?.text !== '(' || fn?.kind !== 'name') return false
    const called = names.isFunction(fn.text) ? functionNamed(fn.text) : undefined
    return called !== undefined && OF_DISTRIBUTION.has(called) && familyNamed(token.text.replace(/^χ/, 'chi')) !== undefined
  }

  /**
   * Whether a name written as letters together, as a constant such as `pc`
   * or `kB` is, could rather be variables given values written together.
   */
  private static variablesBefore(text: string, names: Names): boolean {
    if (text.length < 2 || text.includes('_') || names.isVariable(text) || names.isFunction(text)) return false
    const constant = constantNamed(text)
    return constant !== undefined && !constant.math
  }

  private peek(): Token | undefined {
    return this.tokens[this.at]
  }

  private isOp(text: string, token = this.peek()): boolean {
    return token?.kind === 'op' && token.text === text
  }

  private take(): Token {
    const token = this.tokens[this.at++]
    if (!token) throw new CalcError('syntax')
    return token
  }

  next(): Token | undefined {
    return this.peek()
  }

  done(): boolean {
    return this.at >= this.tokens.length
  }

  /** A closing bracket, which may be left out at the end. */
  private close(): void {
    if (this.done()) return
    if (!this.isOp(')')) throw new CalcError('syntax', describe(this.peek()))
    this.at++
  }

  expression(): Node {
    let left = this.term()
    for (;;) {
      if (this.isOp('+') || this.isOp('-')) {
        const op = this.take().text as '+' | '-'
        left = { kind: 'binary', op, left, right: this.term() }
      } else return left
    }
  }

  /** Whether the next token begins a factor, as after `2` in `2π`. */
  private startsFactor(): boolean {
    const token = this.peek()
    if (!token) return false
    if (token.kind === 'number') return true
    if (token.kind === 'name') return token.text !== 'mod'
    return this.isOp('(') || this.isOp('√') || this.isOp('∛') || (this.isOp('|') && this.bars === 0)
  }

  private term(): Node {
    let left = this.unary()
    for (;;) {
      if (this.isOp('*') || this.isOp('/')) {
        const op = this.take().text as '*' | '/'
        // Divide a measured quantity by a measured quantity: 12 mi / 2 h.
        // Keep 1/2 m as half a metre, and an explicit / 2 * h left-associative.
        const coefficient = this.isOp('-') || this.isOp('+') ? this.tokens[this.at + 1] : this.peek()
        const measured = this.names.units && op === '/' && coefficient?.kind === 'number' && splitUnit(left) !== null
        let right = this.unary()
        const unit = this.peek()
        if (measured && unit?.kind === 'name' && unitNamed(unit.text) && !this.isOp('(', this.tokens[this.at + 1])) {
          right = { kind: 'binary', op: '*', left: right, right: this.power(), implicit: true }
        }
        left = { kind: 'binary', op, left, right }
      } else if (this.peek()?.kind === 'name' && (this.peek() as { text: string }).text === 'mod') {
        this.at++
        left = { kind: 'binary', op: 'mod', left, right: this.unary() }
      } else if (this.startsFactor()) {
        left = { kind: 'binary', op: '*', left, right: this.power(), implicit: true }
      } else return left
    }
  }

  private unary(): Node {
    if (this.isOp('-')) {
      this.at++
      return { kind: 'negate', operand: this.unary() }
    }
    if (this.isOp('+')) {
      this.at++
      return this.unary()
    }
    return this.power()
  }

  private power(): Node {
    const base = this.postfix()
    if (this.isOp('^')) {
      this.at++
      // Right to left, and the exponent may be negative: 2^-1.
      return { kind: 'binary', op: '^', left: base, right: this.unary() }
    }
    return base
  }

  private postfix(): Node {
    let node = this.primary()
    for (;;) {
      if (this.isOp('!') || this.isOp('%') || this.isOp('°')) {
        node = { kind: 'postfix', op: this.take().text as '!' | '%' | '°', operand: node }
      } else return node
    }
  }

  /** `N(0, 1)` as the first argument of cdf and the like: a distribution, or null when what follows is not one. */
  private distributionArgument(fn: string): Node | null {
    const token = this.peek()
    const next = this.tokens[this.at + 1]
    if (token?.kind !== 'name' || next?.kind !== 'op' || next.text !== '(') return null
    // Data's mean(exp(1), 2) calls the calculator's exp; the distribution is written Exp(1), as gamma and Gamma.
    if (DATA_OR_DISTRIBUTION.has(fn) && functionNamed(token.text) !== undefined) return null
    // χ2 and chi2 are the chi-square distribution.
    const family = familyNamed(token.text.replace(/^χ/, 'chi'))
    if (!family) return null
    this.at += 2
    const args: Node[] = []
    if (!this.isOp(')')) {
      for (;;) {
        args.push(this.expression())
        if (!this.isOp(',')) break
        this.at++
      }
    }
    this.close()
    const [least, most] = FAMILIES[family].arity
    if (args.length < least || args.length > most) throw new CalcError('arguments', token.text)
    return { kind: 'call', fn: token.text, args, distribution: family }
  }

  private arguments(fn: string): Node[] {
    const args: Node[] = []
    if (this.isOp(')')) this.at++
    else {
      const law = OF_DISTRIBUTION.has(fn) ? this.distributionArgument(fn) : null
      if (law) {
        args.push(law)
        if (this.isOp(',')) this.at++
        else {
          this.close()
          return this.checked(fn, args)
        }
      }
      for (;;) {
        args.push(this.expression())
        if (!this.isOp(',')) break
        this.at++
      }
      this.close()
    }
    return this.checked(fn, args)
  }

  private checked(fn: string, args: Node[]): Node[] {
    const [least, most] = FUNCTIONS[fn].arity
    if (args.length < least || args.length > most) throw new CalcError('arguments', fn)
    // A distribution goes only first, and only into the functions that take one; and those take one number after it.
    const law = args[0]?.kind === 'call' && args[0].distribution !== undefined
    if (args.some((arg, index) => index > 0 && arg.kind === 'call' && arg.distribution)) throw new CalcError('arguments', fn)
    if (law && DATA_OR_DISTRIBUTION.has(fn) && args.length !== 1) throw new CalcError('arguments', fn)
    if (law && ['pdf', 'sf', 'quantile'].includes(fn) && args.length !== 2) throw new CalcError('arguments', fn)
    if (!law && ['pdf', 'cdf', 'sf', 'quantile'].includes(fn)) throw new CalcError('arguments', fn)
    return args
  }

  private primary(): Node {
    const token = this.take()
    if (token.kind === 'number') {
      if (Number.isNaN(token.value)) throw new CalcError('syntax', token.text)
      const whole: Node = { kind: 'number', value: token.value, text: token.text }
      if (!token.fraction) return whole
      // Keep the fraction exact and make the intended sum visible in the preview and in notes.
      const { top, bottom } = token.fraction
      return {
        kind: 'binary', op: '+', left: whole,
        right: {
          kind: 'binary', op: '/',
          left: { kind: 'number', value: Number(top), text: top },
          right: { kind: 'number', value: Number(bottom), text: bottom }
        }
      }
    }
    if (token.kind === 'name') {
      const fn =
        this.names.isFunction(token.text) || (this.isOp('(') && this.names.isCalledFunction?.(token.text)) ? functionNamed(token.text) : undefined
      if (fn) {
        if (this.isOp('(')) {
          this.at++
          return { kind: 'call', fn, args: this.arguments(fn) }
        }
        // `sin 30`, `sin²x` aside, as a calculator reads it: the function of what follows.
        if (this.isOp('^')) throw new CalcError('syntax', token.text)
        if (FUNCTIONS[fn].arity[0] > 1) throw new CalcError('arguments', fn)
        return { kind: 'call', fn, args: [this.unary()] }
      }
      return { kind: 'name', name: token.text }
    }
    if (token.text === '(') {
      const inner = this.expression()
      this.close()
      return inner
    }
    if (token.text === '|') {
      this.bars++
      const inner = this.expression()
      this.bars--
      if (!this.done()) {
        if (!this.isOp('|')) throw new CalcError('syntax', describe(this.peek()))
        this.at++
      }
      return { kind: 'call', fn: 'abs', args: [inner] }
    }
    if (token.text === '√' || token.text === '∛') {
      const fn = token.text === '√' ? 'sqrt' : 'cbrt'
      if (this.isOp('(')) {
        this.at++
        return { kind: 'call', fn, args: this.arguments(fn) }
      }
      return { kind: 'call', fn, args: [this.unary()] }
    }
    throw new CalcError('syntax', token.text)
  }
}

export interface Statement {
  /** The variable it gives a value to, for `x = 3`. */
  assigns?: string
  expression: Node
  /** Whether it went on from the last result, as `×2` does. */
  continued: boolean
}

/** Operators a line can start with to go on from the last result. */
const CONTINUING = new Set(['+', '*', '/', '^', '!', '%'])

export function parse(input: string, names: Names): Statement {
  let tokens = tokenize(input)
  if (tokens.length === 0) throw new CalcError('empty')
  let assigns: string | undefined
  const equals = tokens.findIndex((token) => token.kind === 'op' && token.text === '=')
  if (equals !== -1) {
    const target = tokens[0]
    if (equals !== 1 || target.kind !== 'name') throw new CalcError('syntax', '=')
    if (isReserved(target.text)) throw new CalcError('reserved', target.text)
    assigns = target.text
    tokens = tokens.slice(2)
    if (tokens.length === 0) throw new CalcError('empty')
  }
  let continued = false
  const first = tokens[0]
  if (assigns === undefined && first.kind === 'op' && CONTINUING.has(first.text)) {
    tokens = [{ kind: 'name', text: ANS }, ...tokens]
    continued = true
  }
  const parser = new Parser(tokens, names)
  const expression = parser.expression()
  if (!parser.done()) throw new CalcError('syntax', describe(parser.next()))
  return { assigns, expression, continued }
}

// ---------------------------------------------------------------------------
// Working out
// ---------------------------------------------------------------------------

export interface Variable {
  value: number
  /** Whether it was worked out from whole numbers and fractions alone. */
  exact: boolean
}

export interface Context {
  angle: AngleUnit
  /** The last result. */
  ans: Variable | null
  variables: ReadonlyMap<string, Variable>
}

export interface Outcome {
  value: number
  exact: boolean
  assigns?: string
  /** The constants it used, as `h` in `m g h` when h was not given a value. */
  constants: Constant[]
  /** The calculation, written out plainly: `2 × sin(30°)`. */
  shown: string
  /** The calculation as LaTeX, with Ans as its value. */
  latex: string
  /** For notes, where a physical constant's name might stand for a different variable. */
  substitutedLatex?: string
  /** Whether `latex` writes Ans rounded, so that it is only near the result. */
  approximate?: boolean
  /** Whether the result is an angle in degrees, as that of asin(1) is in degree mode. */
  degrees?: boolean
  /** For a quantity with a unit, as `65 mph to m/s` gives: the unit of `value`, and the same in others. */
  quantity?: Quantity
}

export interface QuantityPart {
  value: number
  /** As shown: m/s, °F. */
  unit: string
  unitLatex: string
}

export interface Quantity {
  /** The unit `value` is in: the one asked for, or SI. Empty for a pure number. */
  unit: string
  unitLatex: string
  /** Show the requested destination with an arrow, just as in the plain expression. */
  explicitTarget?: boolean
  /** For a result in several units, as `to ft in` asks: 5 ft and 10.87 in. */
  parts?: QuantityPart[]
  /** The same in other units of its dimension. */
  alternatives: QuantityPart[]
  /** Whether a temperature was taken as a reading, with the zeros of the scales: 350 °F is 176.7 °C. */
  reading?: boolean
  /** Whether F or C was read as °F or °C, not farad or coulomb. */
  assumedScale?: boolean
}

const INTEGER = (value: number): boolean => Number.isInteger(value)

function factorial(n: number): number {
  if (INTEGER(n)) {
    if (n < 0) throw new CalcError('domain', '!')
    if (n > 170) throw new CalcError('overflow')
    let result = 1
    for (let k = 2; k <= n; k++) result *= k
    return result
  }
  return gamma(n + 1)
}

/** The gamma function, by Lanczos's approximation. */
function gamma(x: number): number {
  if (INTEGER(x) && x <= 0) throw new CalcError('domain', 'gamma')
  const { sign, log } = logGamma(x)
  return sign * Math.exp(log)
}

/**
 * The logarithm of |Γ(x)| and the sign of Γ(x), by Lanczos's approximation,
 * so that only a result out of range overflows or underflows, not a factor
 * on the way to it.
 */
function logGamma(x: number): { sign: number; log: number } {
  if (x < 0.5) {
    // Reflection: Γ(x) = π / (sin(πx) Γ(1 − x)).
    const sine = Math.sin(Math.PI * x)
    const reflected = logGamma(1 - x)
    return { sign: Math.sign(sine) * reflected.sign, log: Math.log(Math.PI) - Math.log(Math.abs(sine)) - reflected.log }
  }
  const g = 7
  const c = [
    0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
    -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
  ]
  const z = x - 1
  let sum = c[0]
  for (let i = 1; i < g + 2; i++) sum += c[i] / (z + i)
  const t = z + g + 0.5
  return { sign: Math.sign(sum), log: 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(Math.abs(sum)) }
}

function wholeArguments(fn: string, ...values: number[]): void {
  if (!values.every(INTEGER)) throw new CalcError('not-integer', fn)
}

function choose(n: number, r: number, ordered: boolean): number {
  wholeArguments(ordered ? 'nPr' : 'nCr', n, r)
  if (n < 0 || r < 0 || r > n) throw new CalcError('domain', ordered ? 'nPr' : 'nCr')
  const k = ordered ? r : Math.min(r, n - r)
  let result = 1
  for (let i = 1; i <= k; i++) {
    const factor = n - k + i
    if (ordered) result *= factor
    else {
      // Whole all the way while it can be; divided first only when the product would overflow.
      const product = result * factor
      result = Number.isFinite(product) ? product / i : result * (factor / i)
    }
    // Stops as soon as it is too large, rather than going on for as many steps as r.
    if (!Number.isFinite(result)) throw new CalcError('overflow')
  }
  return Math.round(result)
}

function gcdOf(a: number, b: number): number {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b) [a, b] = [b, a % b]
  return a
}

/**
 * A sine or cosine close enough to a whole or half number to be one, as
 * sin π is to 0. A small angle's sine is small and kept: sin(1e-16) is not 0.
 */
function snap(value: number, radians: number): number {
  for (const exact of [0, 0.5, -0.5, 1, -1]) {
    if (exact === 0 && Math.abs(radians) < 1) continue
    if (Math.abs(value - exact) < 1e-15) return exact
  }
  return value
}

/** Functions whose result is exact when what goes in is. */
const EXACT_FUNCTIONS = new Set(['abs', 'floor', 'ceil', 'round', 'sign', 'nCr', 'nPr', 'gcd', 'lcm', 'max', 'min', 'mean', 'median', 'sum', 'var', 'pvar'])

/** The functions of statistics: never exact, but for those of data. */
const STATISTICS = new Set([...OF_DISTRIBUTION, 'pvar', 'psd', 'sum', 'normalpdf', 'normalcdf', 'invNorm', 'tpdf', 'tcdf', 'invT', 'chi2pdf', 'chi2cdf', 'Fpdf', 'Fcdf', 'binompdf', 'binomcdf', 'poissonpdf', 'poissoncdf', 'geometpdf', 'geometcdf', 'zcrit', 'tcrit', 'chi2crit', 'Fcrit'])

/** A distribution with these parameters, or a domain error. */
function lawOf(family: Family, params: number[], fn: string): Distribution {
  const found = distribution(family, params)
  if (!found) throw new CalcError('domain', fn)
  return found
}

/** A standard deviation, as the TI-84's functions take: more than 0, not squared into a variance before it is checked. */
function sigma(value: number, fn: string): number {
  if (!(value > 0)) throw new CalcError('domain', fn)
  return value
}

/** A probability, between 0 and 1, or a domain error. */
function probability(p: number, fn: string): number {
  if (!(p >= 0 && p <= 1)) throw new CalcError('domain', fn)
  return p
}

/** The median of numbers. */
function medianOf(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b)
  const n = sorted.length
  return n % 2 === 1 ? sorted[(n - 1) / 2] : (sorted[n / 2 - 1] + sorted[n / 2]) / 2
}

/** Recheck numeric calculator output with the same argument counts and conventions as the calculator. */
export function calculatorNumber(fn: string, args: number[]): number | null {
  if (fn !== 'round' && (!STATISTICS.has(fn) || (OF_DISTRIBUTION.has(fn) && !DATA_OR_DISTRIBUTION.has(fn)))) return null
  const [least, most] = FUNCTIONS[fn].arity
  if (args.length < least || args.length > most || !args.every(Number.isFinite)) return null
  try {
    const value = fn === 'round' ? roundDecimal(args[0], args[1] ?? 0) : statistic(fn, args)
    return Number.isFinite(value) ? value : null
  } catch (error) {
    if (error instanceof CalcError) return null
    throw error
  }
}

/** A function of statistics of numbers: of data, or as a TI-84 has it. */
function statistic(fn: string, args: number[]): number {
  const [a, b, c, d] = args
  const n = args.length
  const mean = args.reduce((sum, value) => sum + value, 0) / n
  const squares = args.reduce((sum, value) => sum + (value - mean) ** 2, 0)
  const between = (law: Distribution, low: number, high: number): number =>
    high < low ? 0 : probabilityIn(law, { from: low, fromIncluded: true, to: high, toIncluded: true })
  switch (fn) {
    case 'mean':
      return mean
    case 'median':
      return medianOf(args)
    case 'sum':
      return args.reduce((sum, value) => sum + value, 0)
    case 'var':
    case 'sd': {
      if (n < 2) throw new CalcError('arguments', fn)
      const variance = squares / (n - 1)
      return fn === 'var' ? variance : Math.sqrt(variance)
    }
    case 'pvar':
      return squares / n
    case 'psd':
      return Math.sqrt(squares / n)
    case 'normalpdf':
      return lawOf('normal', [b ?? 0, sigma(c ?? 1, fn) ** 2], fn).density(a)
    case 'normalcdf':
      return between(lawOf('normal', [c ?? 0, sigma(d ?? 1, fn) ** 2], fn), a, b)
    case 'invNorm':
      return lawOf('normal', [b ?? 0, sigma(c ?? 1, fn) ** 2], fn).quantile(probability(a, fn))
    case 'tpdf':
      return lawOf('t', [b], fn).density(a)
    case 'tcdf':
      return between(lawOf('t', [c], fn), a, b)
    case 'invT':
      return lawOf('t', [b], fn).quantile(probability(a, fn))
    case 'chi2pdf':
      return lawOf('chisq', [b], fn).density(a)
    case 'chi2cdf':
      return between(lawOf('chisq', [c], fn), a, b)
    case 'Fpdf':
      return lawOf('f', [b, c], fn).density(a)
    case 'Fcdf':
      return between(lawOf('f', [c, d], fn), a, b)
    case 'binompdf':
      return lawOf('binomial', [a, b], fn).density(c)
    case 'binomcdf':
      return lawOf('binomial', [a, b], fn).cdf(c)
    case 'poissonpdf':
      return lawOf('poisson', [a], fn).density(b)
    case 'poissoncdf':
      return lawOf('poisson', [a], fn).cdf(b)
    case 'geometpdf':
      return lawOf('geometric', [a], fn).density(b)
    case 'geometcdf':
      return lawOf('geometric', [a], fn).cdf(b)
    case 'zcrit':
      return lawOf('normal', [0, 1], fn).upperQuantile(probability(a, fn))
    case 'tcrit':
      return lawOf('t', [b], fn).upperQuantile(probability(a, fn))
    case 'chi2crit':
      return lawOf('chisq', [b], fn).upperQuantile(probability(a, fn))
    case 'Fcrit':
      return lawOf('f', [b, c], fn).upperQuantile(probability(a, fn))
  }
  throw new CalcError('unknown', fn)
}

/** A function of a distribution: cdf(N(0, 1), 1.96) and the like. */
function ofDistribution(fn: string, law: Distribution, args: number[]): number {
  const [x, y] = args
  switch (fn) {
    case 'pdf':
      return law.density(x)
    case 'cdf':
      // Two numbers: P(a ≤ X ≤ b).
      return args.length === 2 ? probabilityIn(law, { from: x, fromIncluded: true, to: y, toIncluded: true }) : law.cdf(x)
    case 'sf':
      return law.sf(x)
    case 'quantile':
      return law.quantile(probability(x, fn))
    case 'mean':
      return law.mean
    case 'median':
      return law.quantile(0.5)
    case 'var':
      return law.variance
    case 'sd':
      return Math.sqrt(law.variance)
  }
  throw new CalcError('unknown', fn)
}

/** Round the decimal digits directly. Multiplying 1.005 by 100 in binary gives 100.49999999999999. */
function roundDecimal(value: number, places: number): number {
  wholeArguments('round', places)
  if (!Number.isFinite(value) || value === 0) return value
  const [mantissa, exponent] = Math.abs(value).toExponential().split('e')
  const digits = mantissa.replace('.', '')
  const keep = Number(exponent) + places + 1
  if (keep < 0) return 0
  if (keep >= digits.length) return value
  // At a tie, round away from zero. At most 17 digits, even at the limits of a double.
  const rounded = BigInt(digits.slice(0, keep) || '0') + (digits[keep] >= '5' ? 1n : 0n)
  return Math.sign(value) * Number(`${rounded}e${-places}`)
}

class Evaluator {
  readonly constants = new Set<Constant>()
  /** Whether only exact numbers went in. */
  exact = true

  constructor(
    private readonly context: Context,
    /** Whether names of units are units, worth their factor to SI, as in a conversion; constants are then in SI too. */
    private readonly units = false
  ) {}

  /**
   * The unit angles are taken in: the context's, but radians while a function
   * of angles works on one with units, which a line with units has in SI.
   */
  private angleUnit: AngleUnit | null = null

  private get angle(): AngleUnit {
    return this.angleUnit ?? this.context.angle
  }

  private toRadians(angle: number): number {
    return this.angle === 'deg' ? (angle * Math.PI) / 180 : angle
  }

  private fromRadians(angle: number): number {
    return this.angle === 'deg' ? (angle * 180) / Math.PI : angle
  }

  private sine(angle: number, cosine: boolean): number {
    if (this.angle === 'deg') {
      // Within a turn first, which % does without rounding: cos 1e20° is cos 280°.
      if (!Number.isFinite(angle)) throw new CalcError('domain', cosine ? 'cos' : 'sin')
      // Kept near 0 rather than made positive, so that sin(−10⁻²⁰°) stays tiny and negative.
      angle %= 360
      if (angle > 180) angle -= 360
      else if (angle <= -180) angle += 360
      // Whole degrees are worked out without π, so that sin 180° is 0.
      if (INTEGER(angle)) {
        const degrees = (angle + (cosine ? 90 : 0) + 360) % 360
        const exact: Record<number, number> = { 0: 0, 30: 0.5, 90: 1, 150: 0.5, 180: 0, 210: -0.5, 270: -1, 330: -0.5 }
        if (degrees in exact) return exact[degrees]
      }
    }
    const radians = this.toRadians(angle)
    return snap(cosine ? Math.cos(radians) : Math.sin(radians), radians)
  }

  private name(name: string): number {
    if (this.units) {
      const unit = unitNamed(name)
      if (unit) {
        if (!Number.isInteger(unit.factor)) this.exact = false
        return unit.factor
      }
    }
    if (name === ANS || name.toLowerCase() === 'ans') {
      if (!this.context.ans) throw new CalcError('no-ans')
      if (!this.context.ans.exact) this.exact = false
      return this.context.ans.value
    }
    const variable = this.context.variables.get(name)
    if (variable) {
      if (!variable.exact) this.exact = false
      return variable.value
    }
    const constant = constantNamed(name)
    if (constant) {
      this.constants.add(constant)
      if (!constant.math) this.exact = false
      return this.units ? constant.value * constantUnit(constant).factor : constant.value
    }
    throw new CalcError('unknown', name)
  }

  private call(fn: string, args: number[]): number {
    const [x, y] = args
    const positive = (value: number): number => {
      if (value <= 0) throw new CalcError('domain', fn)
      return value
    }
    switch (fn) {
      case 'sin':
        return this.sine(x, false)
      case 'cos':
        return this.sine(x, true)
      case 'tan':
      case 'cot': {
        const sine = this.sine(x, false)
        const cosine = this.sine(x, true)
        const [top, bottom] = fn === 'tan' ? [sine, cosine] : [cosine, sine]
        if (bottom === 0) throw new CalcError('domain', fn)
        // tan 45° is 1, not 0.9999999999999999.
        const ratio = top / bottom
        return Math.abs(Math.abs(ratio) - 1) < 1e-15 ? Math.sign(ratio) : ratio
      }
      case 'sec':
      case 'csc': {
        const value = this.sine(x, fn === 'sec')
        if (value === 0) throw new CalcError('domain', fn)
        return 1 / value
      }
      case 'asin':
      case 'acos':
        if (Math.abs(x) > 1) throw new CalcError('domain', fn)
        return this.fromRadians(fn === 'asin' ? Math.asin(x) : Math.acos(x))
      case 'atan':
        return this.fromRadians(Math.atan(x))
      case 'atan2':
        return this.fromRadians(Math.atan2(x, y))
      case 'asec':
      case 'acsc':
        if (Math.abs(x) < 1) throw new CalcError('domain', fn)
        return this.fromRadians(fn === 'asec' ? Math.acos(1 / x) : Math.asin(1 / x))
      case 'acot':
        // Between −90° and 90°, as arctan is: arccot(−1) = −45°, and arccot 0 = 90°.
        return this.fromRadians(x === 0 ? Math.PI / 2 : Math.atan(1 / x))
      case 'sinh':
        return Math.sinh(x)
      case 'cosh':
        return Math.cosh(x)
      case 'tanh':
        return Math.tanh(x)
      case 'sech':
      case 'csch': {
        if (fn === 'csch' && x === 0) throw new CalcError('domain', fn)
        // Far out, from e^−|x|, so that sech 720 is 4.06e−313 rather than 1/∞ = 0.
        if (Math.abs(x) < 1) return 1 / (fn === 'sech' ? Math.cosh(x) : Math.sinh(x))
        const decay = Math.exp(-2 * Math.abs(x))
        const value = (2 * Math.exp(-Math.abs(x))) / (fn === 'sech' ? 1 + decay : 1 - decay)
        return fn === 'csch' ? Math.sign(x) * value : value
      }
      case 'coth':
        if (x === 0) throw new CalcError('domain', fn)
        return 1 / Math.tanh(x)
      case 'asinh':
        return Math.asinh(x)
      case 'asech':
        if (x <= 0 || x > 1) throw new CalcError('domain', fn)
        // 1/x is ∞ for x as small as 1e−310, whose asech is still 714.49…
        return Number.isFinite(1 / x) ? Math.acosh(1 / x) : Math.log1p(Math.sqrt(1 - x * x)) - Math.log(x)
      case 'acsch':
        if (x === 0) throw new CalcError('domain', fn)
        // arsinh y is ln 2y for y that large.
        return Number.isFinite(1 / x) ? Math.asinh(1 / x) : Math.sign(x) * (Math.LN2 - Math.log(Math.abs(x)))
      case 'acoth':
        if (Math.abs(x) <= 1) throw new CalcError('domain', fn)
        return Math.atanh(1 / x)
      case 'acosh':
        if (x < 1) throw new CalcError('domain', fn)
        return Math.acosh(x)
      case 'atanh':
        if (Math.abs(x) >= 1) throw new CalcError('domain', fn)
        return Math.atanh(x)
      case 'ln':
        return Math.log(positive(x))
      case 'log':
        if (args.length === 2) {
          if (y <= 0 || y === 1) throw new CalcError('domain', fn)
          return this.exactLog(positive(x), y)
        }
        return this.exactLog(positive(x), 10)
      case 'log2':
        return this.exactLog(positive(x), 2)
      case 'log10':
        return this.exactLog(positive(x), 10)
      case 'exp':
        return Math.exp(x)
      case 'sqrt':
        if (x < 0) throw new CalcError('domain', fn)
        return Math.sqrt(x)
      case 'cbrt':
        return Math.cbrt(x)
      case 'root': {
        if (y === 0) throw new CalcError('domain', fn)
        if (x < 0) {
          // An odd root of a negative number is negative.
          if (INTEGER(y) && Math.abs(y) % 2 === 1) return -(Math.abs(x) ** (1 / y))
          throw new CalcError('domain', fn)
        }
        const root = x ** (1 / y)
        const near = Math.round(root)
        return near ** y === x ? near : root
      }
      case 'abs':
        return Math.abs(x)
      case 'floor':
        return Math.floor(x)
      case 'ceil':
        return Math.ceil(x)
      case 'round':
        return roundDecimal(x, args[1] ?? 0)
      case 'sign':
        return Math.sign(x)
      case 'nCr':
        return choose(x, y, false)
      case 'nPr':
        return choose(x, y, true)
      case 'gcd':
      case 'lcm':
        wholeArguments(fn, ...args)
        return args.reduce((a, b) => (fn === 'gcd' ? gcdOf(a, b) : a === 0 || b === 0 ? 0 : Math.abs((a / gcdOf(a, b)) * b)))
      case 'max':
        return Math.max(...args)
      case 'min':
        return Math.min(...args)
      case 'gamma':
        return gamma(x)
    }
    throw new CalcError('unknown', fn)
  }

  /** A logarithm that is whole when it should be: log(1000) is 3, not 2.9999999999999996. */
  private exactLog(x: number, base: number): number {
    const value = Math.log(x) / Math.log(base)
    const near = Math.round(value)
    return Math.abs(value - near) < 1e-12 && base ** near === x ? near : value
  }

  value(node: Node): number {
    switch (node.kind) {
      case 'number':
        if (!INTEGER(node.value)) this.exact = false
        return node.value
      case 'name':
        return this.name(node.name)
      case 'negate':
        return -this.value(node.operand)
      case 'postfix': {
        const operand = this.value(node.operand)
        if (node.op === '!') return factorial(operand)
        if (node.op === '%') return operand / 100
        // Degrees, in the unit angles are taken in; in SI, radians, in a line with units.
        if (this.context.angle === 'deg' && !this.units) return operand
        this.exact = false
        // One factor, not × π then ÷ 180, so that 1e308° does not overflow on the way.
        return operand * (Math.PI / 180)
      }
      case 'call': {
        // A distribution is no number: it goes only into the functions of statistics.
        if (node.distribution) throw new CalcError('syntax', node.fn)
        const [first] = node.args
        if (first?.kind === 'call' && first.distribution) {
          const law = lawOf(first.distribution, first.args.map((arg) => this.value(arg)), first.fn)
          const result = ofDistribution(node.fn, law, node.args.slice(1).map((arg) => this.value(arg)))
          this.exact = false
          if (Number.isNaN(result)) throw new CalcError('domain', node.fn)
          return result
        }
        const args = node.args.map((arg) => this.value(arg))
        // In a line with units angles are in radians, as SI has them: what asin
        // gives, and what sin takes when it is written with a unit, as sin(30 deg).
        // sin(30) without one is still 30° in degree mode.
        const kind = FUNCTIONS[node.fn]?.angle
        // Cycles are turns: sin(1 Hz*s) is sin(1 rev), 2π radians to a cycle.
        const cycles = this.units && kind === 'in' ? node.args.map((arg) => turnsOf(arg, this.context).cycles) : []
        cycles.forEach((power, i) => {
          if (power !== 0) args[i] *= (2 * Math.PI) ** power
        })
        const inRadians = this.units && (kind === 'out' || (kind === 'in' && node.args.some((arg, i) => cycles[i] !== 0 || degreePower(arg, this.context) !== 0)))
        const outer = this.angleUnit
        if (inRadians) this.angleUnit = 'rad'
        let result: number
        try {
          result = STATISTICS.has(node.fn) ? statistic(node.fn, args) : this.call(node.fn, args)
        } finally {
          this.angleUnit = outer
        }
        if (Number.isNaN(result)) throw new CalcError('domain', node.fn)
        // Other functions of exact numbers are exact only when they come out whole, as √4.
        if (!EXACT_FUNCTIONS.has(node.fn) && !INTEGER(result)) this.exact = false
        return result
      }
      case 'binary': {
        const left = this.value(node.left)
        const right = this.value(node.right)
        switch (node.op) {
          case '+':
            return left + right
          case '-':
            return left - right
          case '*':
            return left * right
          case '/':
            if (right === 0) throw new CalcError('divide-by-zero')
            return left / right
          case 'mod':
            if (right === 0) throw new CalcError('divide-by-zero')
          {
            // The sign of the divisor, as in mathematics: −7 mod 3 is 2.
            const rest = left % right
            return rest !== 0 && rest < 0 !== right < 0 ? rest + right : rest
          }
          case '^': {
            if (left === 0 && right < 0) throw new CalcError('divide-by-zero')
            if (left < 0 && !INTEGER(right)) {
              // An odd root of a negative number, as (-8)^(1/3).
              const fraction = fractionOf(right)
              if (fraction && fraction.denominator % 2 === 1) {
                const magnitude = Math.abs(left) ** right
                return fraction.numerator % 2 === 0 ? magnitude : -magnitude
              }
              throw new CalcError('domain', '^')
            }
            if (!INTEGER(right)) this.exact = false
            return left ** right
          }
        }
      }
    }
  }
}

function namesOf(context: Context, units = false): Names {
  return {
    units,
    // In a conversion, min is minutes.
    isFunction: (name) => functionNamed(name) !== undefined && !context.variables.has(name) && !(units && unitNamed(name)),
    isValue: (name) =>
      context.variables.has(name) || constantNamed(name) !== undefined || name === ANS || name === 'ans' || (units && unitNamed(name) !== undefined),
    isVariable: (name) => context.variables.has(name) && !(units && unitNamed(name)),
    // min(3 m, 4 m) is still the function.
    isCalledFunction: (name) => units && functionNamed(name) !== undefined && !context.variables.has(name)
  }
}

/**
 * Works out a line typed into the calculator. Throws a CalcError when it
 * cannot. A line with `to`, as `65 mph to m/s`, converts units; one with
 * units and no `to`, as `65 mph`, gives the quantity in SI.
 */
export function calculate(input: string, context: Context): Outcome {
  input = arithmeticSpelling(input)
  const conversion = conversionOf(input)
  if (conversion) return convert(conversion, context)
  // In a conversion, C2 is square coulombs. Elsewhere a compact 5C2 also reads as "5 choose 2".
  for (const match of input.matchAll(/(?<![\w.])(\d+)C(\d+)(?![\w.])/g)) {
    if (!context.variables.has('C' + match[2])) throw new CalcError('combination-or-unit', match[0])
  }
  try {
    return calculatePlain(input, context)
  } catch (error) {
    // A name with no value that is a unit, as mph: the line is a quantity.
    const quantity = error instanceof CalcError && error.code === 'unknown' && isUnitText(error.detail) ? quantityOf(input) : null
    if (quantity) return convert(quantity, context)
    // A unit the plain reading cannot take as it is written, as µm or Å.
    // Or a unit that is also a function, as min in `90 min`, used without brackets.
    if (error instanceof CalcError && error.code === 'syntax' && (unitSpelling(input) !== input || namesUnitFunction(input))) {
      try {
        return convert(quantityOf(input), context)
      } catch {
        throw error
      }
    }
    throw error
  }
}

/** Whether a line has a name that is a unit and a function, as min, with no bracket after it. */
function namesUnitFunction(input: string): boolean {
  let tokens: Token[]
  try {
    tokens = tokenize(input)
  } catch {
    return false
  }
  return tokens.some(
    (token, i) =>
      token.kind === 'name' &&
      functionNamed(token.text) !== undefined &&
      unitNamed(token.text) !== undefined &&
      !(tokens[i + 1]?.kind === 'op' && tokens[i + 1].text === '(')
  )
}

function calculatePlain(input: string, context: Context): Outcome {
  const statement = parse(input, namesOf(context))
  const evaluator = new Evaluator(context)
  const value = evaluator.value(statement.expression)
  if (Number.isNaN(value)) throw new CalcError('domain')
  if (!Number.isFinite(value)) throw new CalcError('overflow')
  return {
    value: value === 0 ? 0 : value,
    exact: evaluator.exact,
    assigns: statement.assigns,
    constants: [...evaluator.constants],
    shown: (statement.assigns ? `${statement.assigns} = ` : '') + show(statement.expression),
    ...expressionLatex(statement.expression, context, evaluator.constants, statement.assigns),
    approximate: roundsAns(statement.expression, context),
    degrees: context.angle === 'deg' && givesDegrees(statement.expression)
  }
}

// ---------------------------------------------------------------------------
// Writing out
// ---------------------------------------------------------------------------

const SHOWN_OPS: Record<string, string> = { '+': ' + ', '-': ' − ', '*': ' × ', '/' : ' ÷ ', mod: ' mod ' }

function precedence(node: Node): number {
  switch (node.kind) {
    case 'number':
      // `2e3` is written as a product, 2 × 10³.
      return /[eE]/.test(node.text) ? 2 : 6
    case 'binary':
      return node.op === '+' || node.op === '-' ? 1 : node.op === '^' ? 4 : 2
    case 'negate':
      return 3
    case 'postfix':
      // 30° is written 30^\circ, a power already: another power takes it in brackets.
      return node.op === '°' ? 4 : 5
    default:
      return 6
  }
}

/** The calculation written out plainly, with the brackets it was read with; units, in a conversion, as `65 mph`. */
export function show(node: Node, units = false): string {
  const wrap = (inner: Node, least: number): string => (precedence(inner) < least ? `(${show(inner, units)})` : show(inner, units))
  switch (node.kind) {
    case 'number':
      return node.text.replace(/^\./, '0.').replace(/[eE]([+\-−]?\d+)$/, (_, power: string) => `×10^${power.replace('-', '−')}`)
    case 'name':
      return (units && unitNamed(node.name)?.name) || node.name
    case 'negate':
      return `−${wrap(node.operand, 4)}`
    case 'postfix':
      return `${wrap(node.operand, 6)}${node.op}`
    case 'call': {
      const name = node.fn === 'sqrt' ? '√' : node.fn === 'cbrt' ? '∛' : node.fn
      return `${name}(${node.args.map((arg) => show(arg, units)).join(', ')})`
    }
    case 'binary': {
      const p = precedence(node)
      const split = units && (node.op === '*' || node.op === '/') ? splitUnit(node) : null
      if (split) return `${wrap(split.coefficient, 2)} ${unitShown(split.unit)}`
      if (node.op === '^') return `${wrap(node.left, 5)}^${wrap(node.right, 4)}`
      // The right side of − and ÷ is in brackets when it is a sum or a product.
      const modulo = node.right.kind === 'binary' && node.right.op === 'mod'
      const right = wrap(node.right, node.op === '-' || node.op === '/' || node.op === 'mod' || modulo ? p + 1 : p)
      return `${wrap(node.left, p)}${SHOWN_OPS[node.op]}${right}`
    }
  }
}

const GREEK_LATEX: Record<string, string> = {
  α: 'alpha', β: 'beta', γ: 'gamma', δ: 'delta', ε: 'varepsilon', ζ: 'zeta', η: 'eta', θ: 'theta', ι: 'iota', κ: 'kappa',
  λ: 'lambda', μ: 'mu', ν: 'nu', ξ: 'xi', ρ: 'rho', σ: 'sigma', τ: 'tau', υ: 'upsilon', φ: 'varphi', χ: 'chi', ψ: 'psi',
  ω: 'omega', Γ: 'Gamma', Δ: 'Delta', Θ: 'Theta', Λ: 'Lambda', Ξ: 'Xi', Π: 'Pi', Σ: 'Sigma', Φ: 'Phi', Ψ: 'Psi', Ω: 'Omega'
}

/** A variable's name as LaTeX: `x`, `v_0`, `\theta`, `\mathrm{speed}`. */
export function nameLatex(name: string): string {
  // `v0` is v with 0 below, as `v_0` is.
  const [stem, subscript] = name.includes('_') ? name.split('_') : (/^(\D+)(\d+)$/.exec(name)?.slice(1) ?? [name])
  const letters = [...stem]
  let body: string
  if (letters.length === 1) body = GREEK_LATEX[stem] ? `\\${GREEK_LATEX[stem]}` : stem
  else body = `\\mathrm{${stem}}`
  if (subscript === undefined) return body
  return `${body}_${subscript.length === 1 ? subscript : `{${subscript}}`}`
}

const FUNCTION_LATEX: Record<string, string> = {
  sin: '\\sin', cos: '\\cos', tan: '\\tan', sec: '\\sec', csc: '\\csc', cot: '\\cot',
  asin: '\\arcsin', acos: '\\arccos', atan: '\\arctan',
  asec: '\\operatorname{arcsec}', acsc: '\\operatorname{arccsc}', acot: '\\operatorname{arccot}',
  sinh: '\\sinh', cosh: '\\cosh', tanh: '\\tanh',
  sech: '\\operatorname{sech}', csch: '\\operatorname{csch}', coth: '\\coth',
  asinh: '\\operatorname{arsinh}', acosh: '\\operatorname{arcosh}', atanh: '\\operatorname{artanh}',
  asech: '\\operatorname{arsech}', acsch: '\\operatorname{arcsch}', acoth: '\\operatorname{arcoth}',
  ln: '\\ln', exp: '\\exp', sign: '\\operatorname{sgn}', gcd: '\\gcd', lcm: '\\operatorname{lcm}', max: '\\max', min: '\\min',
  round: '\\operatorname{round}', gamma: '\\Gamma', atan2: '\\operatorname{atan2}'
}

/** A number as LaTeX: `1.5e3` as `1.5 \times 10^{3}`. */
function numberLatex(text: string): string {
  const match = /^([\d.]*)[eE]([+\-−]?\d+)$/.exec(text)
  const plain = (digits: string): string => digits.replace(/^\./, '0.')
  if (!match) return plain(text)
  const power = match[2].replace('+', '').replace('−', '-')
  return `${plain(match[1])} \\times 10^{${power}}`
}

/** The last result as LaTeX: exactly, as a fraction or of π, where it is one. */
function ansLatex(context: Context): string {
  const ans = context.ans
  if (!ans) return '0'
  return exactForm(ans.value, ans.exact)?.latex ?? formatNumber(ans.value).latex
}

/** Whether the LaTeX of `node` writes Ans rounded, so that what it says is only near the result. */
function roundsAns(node: Node, context: Context): boolean {
  const ans = context.ans
  if (!ans || exactForm(ans.value, ans.exact) || formatNumber(ans.value).whole) return false
  const uses = (inner: Node): boolean => {
    switch (inner.kind) {
      case 'name':
        return inner.name === ANS || inner.name === 'ans'
      case 'negate':
      case 'postfix':
        return uses(inner.operand)
      case 'binary':
        return uses(inner.left) || uses(inner.right)
      case 'call':
        return inner.args.some(uses)
      default:
        return false
    }
  }
  return uses(node)
}

function hasDegrees(node: Node): boolean {
  switch (node.kind) {
    case 'postfix':
      return node.op === '°' || hasDegrees(node.operand)
    case 'negate':
      return hasDegrees(node.operand)
    case 'binary':
      return hasDegrees(node.left) || hasDegrees(node.right)
    case 'call':
      // An inverse function gives an angle in the calculator's unit already.
      return FUNCTIONS[node.fn]?.angle === 'out' || node.args.some(hasDegrees)
    default:
      return false
  }
}

/**
 * Whether what `node` works out is an angle in degrees, in degree mode: as
 * asin(1) is 90°, 2 asin(1) is 180°, and 30° is.
 */
function givesDegrees(node: Node): boolean {
  switch (node.kind) {
    case 'call':
      return FUNCTIONS[node.fn]?.angle === 'out'
    case 'postfix':
      return node.op === '°' || (node.op === '%' && givesDegrees(node.operand))
    case 'negate':
      return givesDegrees(node.operand)
    case 'binary':
      switch (node.op) {
        case '+':
        case '-':
          return givesDegrees(node.left) || givesDegrees(node.right)
        case '*':
          return givesDegrees(node.left) !== givesDegrees(node.right)
        case '/':
        case 'mod':
          return givesDegrees(node.left) && !givesDegrees(node.right)
        default:
          return false
      }
    default:
      return false
  }
}

function isPlainNumber(node: Node): boolean {
  return node.kind === 'number' || (node.kind === 'negate' && node.operand.kind === 'number')
}

/** The calculation as LaTeX, with Ans written as its value. */
/** How a distribution is written, as in a statistics course: \mathcal{N}(0, 1), \chi^2_{4}, t_{5}, \operatorname{Bin}(10, 0.3). */
const LAW_LATEX: Partial<Record<Family, string>> = {
  normal: '\\mathcal{N}',
  binomial: '\\operatorname{Bin}',
  bernoulli: '\\operatorname{Ber}',
  geometric: '\\operatorname{Geo}',
  negbinomial: '\\operatorname{NegBin}',
  hypergeometric: '\\operatorname{Hypergeo}',
  poisson: '\\operatorname{Pois}',
  duniform: '\\operatorname{DU}',
  uniform: '\\operatorname{Unif}',
  exponential: '\\operatorname{Exp}',
  gamma: '\\operatorname{Gamma}',
  beta: '\\operatorname{Beta}',
  lognormal: '\\operatorname{LogNormal}',
  weibull: '\\operatorname{Weibull}',
  cauchy: '\\operatorname{Cauchy}',
  laplace: '\\operatorname{Laplace}'
}

function lawLatex(family: Family, args: string[]): string {
  if (family === 'chisq') return `\\chi^2_{${args[0]}}`
  if (family === 't') return `t_{${args[0]}}`
  if (family === 'f') return `F_{${args.join(', ')}}`
  return `${LAW_LATEX[family] ?? `\\operatorname{${family}}`}\\left(${args.join(', ')}\\right)`
}

/** Keep the symbols in the calculator. In a copied equation make each physical
 * constant explicit so that the note cannot solve 5g + 3g = 78.4532 for g.
 * A standalone constant such as q_e is already a definition of its value. */
function expressionLatex(node: Node, context: Context, constants: Set<Constant>, assigns?: string, units = false) {
  const prefix = assigns ? nameLatex(assigns) + ' = ' : ''
  const latex = prefix + toLatex(node, context, units)
  if ((!assigns && !units && node.kind === 'name') || ![...constants].some((constant) => !constant.math)) return { latex }
  return { latex, substitutedLatex: prefix + toLatex(node, context, units, true) }
}

export function toLatex(node: Node, context: Context, units = false, substitute = false): string {
  const write = (inner: Node): string => toLatex(inner, context, units, substitute)
  const brackets = (inner: Node, least: number): string =>
    precedence(inner) < least ? `\\left(${write(inner)}\\right)` : write(inner)
  switch (node.kind) {
    case 'number':
      return numberLatex(node.text)
    case 'name': {
      if (node.name === ANS || node.name === 'ans') {
        const ans = context.ans?.value ?? 0
        const text = ansLatex(context)
        return ans < 0 || /\\times|\\frac|\\pi/.test(text) ? `\\left(${text}\\right)` : text
      }
      const unit = units ? unitNamed(node.name) : undefined
      if (unit) return unit.latex
      if (!context.variables.has(node.name)) {
        const constant = constantNamed(node.name)
        if (constant && !constant.math && substitute) {
          const value = numberLatex(String(constant.value))
          const dimension = units && constant.si ? unitExpression(constant.si) : null
          const suffix = dimension ? '\\,' + unitLatexOf(dimension) : ''
          return '\\left(' + value + suffix + '\\right)'
        }
        if (constant) return constant.latex
      }
      return nameLatex(node.name)
    }
    case 'negate':
      return `-${brackets(node.operand, 4)}`
    case 'postfix':
      if (node.op === '!') return `${brackets(node.operand, 6)}!`
      if (node.op === '%') return `${brackets(node.operand, 6)}\\%`
      return `${brackets(node.operand, 6)}^\\circ`
    case 'call': {
      const args = node.args.map(write)
      if (node.distribution) return lawLatex(node.distribution, args)
      const [x, y] = args
      const info = FUNCTIONS[node.fn]
      // An angle typed as a number is in degrees when the calculator says so.
      // An angle is in degrees when the calculator says so: marked, unless it is marked already, as 30° + x is.
      const angle = (arg: Node, text: string): string => {
        // With units, an angle in a unit, as 1 rad, is no number of degrees either.
        // Nor is one in cycles, as 0.25 Hz*s, a quarter turn.
        if (info?.angle !== 'in' || context.angle !== 'deg' || hasDegrees(arg) || (units && (degreePower(arg, context) !== 0 || turnsOf(arg, context).cycles !== 0))) return text
        const atomic = isPlainNumber(arg) ? !text.includes('\\times') : precedence(arg) >= 5
        return `${atomic ? text : `\\left(${text}\\right)`}^\\circ`
      }
      switch (node.fn) {
        case 'sqrt':
          return `\\sqrt{${x}}`
        case 'cbrt':
          return `\\sqrt[3]{${x}}`
        case 'root':
          return `\\sqrt[${y}]{${x}}`
        case 'abs':
          return `\\left|${x}\\right|`
        case 'floor':
          return `\\left\\lfloor ${x}\\right\\rfloor`
        case 'ceil':
          return `\\left\\lceil ${x}\\right\\rceil`
        case 'log':
          return args.length === 2 ? `\\log_{${y}}\\left(${x}\\right)` : `\\log_{10}\\left(${x}\\right)`
        case 'log2':
          return `\\log_{2}\\left(${x}\\right)`
        case 'log10':
          return `\\log_{10}\\left(${x}\\right)`
        case 'nCr':
          return `\\binom{${x}}{${y}}`
        case 'nPr':
          return `{}^{${x}}P_{${y}}`
      }
      const name = FUNCTION_LATEX[node.fn] ?? `\\operatorname{${node.fn}}`
      return `${name}\\left(${node.args.map((arg, index) => angle(arg, args[index])).join(', ')}\\right)`
    }
    case 'binary': {
      const p = precedence(node)
      // A number and its unit: 9.8\,\mathrm{m}/\mathrm{s}^{2}.
      const split = units && (node.op === '*' || node.op === '/') ? splitUnit(node) : null
      if (split) return `${brackets(split.coefficient, 2)}\\,${unitLatexOf(split.unit)}`
      switch (node.op) {
        case '+':
          return `${brackets(node.left, p)} + ${brackets(node.right, p)}`
        case '-':
          return `${brackets(node.left, p)} - ${brackets(node.right, p + 1)}`
        case '/':
          return `\\frac{${write(node.left)}}{${write(node.right)}}`
        case 'mod':
          return `${brackets(node.left, p)} \\bmod ${brackets(node.right, p + 1)}`
        case '^':
          return `${brackets(node.left, 5)}^{${write(node.right)}}`
        case '*': {
          const left = brackets(node.left, p)
          // 2 · (3 mod 2) keeps its brackets: 2 · 3 mod 2 is (2 · 3) mod 2.
          const right = brackets(node.right, node.right.kind === 'binary' && node.right.op === 'mod' ? p + 1 : p)
          // Written together only where it reads as a product: 2\pi, not 2 3.
          // Not before a fraction either: 2\frac{3}{4} reads as two and three quarters.
          const together = node.implicit && !/^[\d.]/.test(right) && !right.startsWith('-') && !right.startsWith('\\frac')
          return together ? `${left}${/^[A-Za-z]/.test(right) && /[A-Za-z]$/.test(left) ? ' ' : ''}${right}` : `${left} \\cdot ${right}`
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Results
// ---------------------------------------------------------------------------

/** Significant digits a result is shown with. */
export const DIGITS = 10

export interface Formatted {
  /** As it can be typed back in: `1.5e-7`. */
  plain: string
  /** As it is shown: `1.5 × 10⁻⁷`. */
  shown: string
  latex: string
  /** Whether it is the value itself, not rounded. */
  whole: boolean
}

/**
 * Whether a rounded result is the value itself, but for the last bits that
 * binary numbers get wrong, as 0.1 + 0.2 is 0.3.
 */
function same(rounded: number, value: number): boolean {
  return Math.abs(rounded - value) <= Math.abs(value) * 1e-14
}

/**
 * Clipboard text for a report. Keep significant zeroes and write a power
 * of ten when an integer ending in zero would leave the precision unclear.
 * For a split result, value is already in the first unit (feet for ft/in).
 */
export function reportResult(result: Pick<Outcome, 'value' | 'degrees' | 'quantity'>, digits: 3 | 4 | 6): string {
  const { quantity, degrees } = result
  // Converting 1.005 m to cm can produce 100.49999999999999 instead of
  // 100.5. Recover the guard digit only within floating point roundoff,
  // without rounding the history, Ans, or a genuinely smaller number.
  const guard = Number(result.value.toPrecision(digits + 1))
  const value = quantity && Math.abs(guard - result.value) <= Math.abs(result.value) * Number.EPSILON
    ? guard
    : result.value
  const unit = quantity?.parts?.[0]?.unit ?? quantity?.unit ?? (degrees ? '°' : '')
  const options = { useGrouping: false, minimumSignificantDigits: digits, maximumSignificantDigits: digits }
  let text = value.toLocaleString('en-US', options)
  if ((value !== 0 && Math.abs(value) < 1e-6) || (!text.includes('.') && text.endsWith('0'))) {
    text = value.toLocaleString('en-US', { ...options, notation: 'scientific' }).replace('E', 'e')
  }
  return text + (unit && unit !== '°' ? ' ' : '') + unit
}

/** A result, to `DIGITS` significant digits; very large and small ones in powers of ten. */
export function formatNumber(value: number, digits = DIGITS): Formatted {
  if (value === 0) return { plain: '0', shown: '0', latex: '0', whole: true }
  const exponent = Math.floor(Math.log10(Math.abs(value)))
  if (Number.isInteger(value) && Math.abs(value) < 1e15) {
    const text = String(value)
    return { plain: text, shown: text.replace('-', '−'), latex: text, whole: true }
  }
  const trim = (text: string): string => (text.includes('.') ? text.replace(/0+$/, '').replace(/\.$/, '') : text)
  if (exponent >= -6 && exponent < 15) {
    const text = trim(value.toPrecision(digits))
    // toPrecision may still write a power of ten for some.
    // Fewer digits than it was rounded to means the rest were the noise of binary numbers, as in 0.1 + 0.2.
    if (!/e/.test(text)) return { plain: text, shown: text.replace('-', '−'), latex: text, whole: same(Number(text), value) }
  }
  const [mantissa, power] = value.toExponential(digits - 1).split('e')
  const m = trim(mantissa)
  const p = String(Number(power))
  const shownPower = [...p].map((char) => SUPERSCRIPTS[char] ?? char).join('')
  return {
    plain: `${m}e${p}`,
    shown: `${m.replace('-', '−')} × 10${shownPower}`,
    latex: `${m} \\times 10^{${p}}`,
    whole: same(Number(`${m}e${p}`), value)
  }
}

export interface ExactForm {
  shown: string
  latex: string
  /** As it can be typed back in. */
  plain: string
}

/**
 * The result as a fraction, or as a fraction of π, when it is one and the
 * calculation was exact: 1/3, 3π/4. Null when there is none, or it would
 * say no more than the number does.
 */
export function exactForm(value: number, exact: boolean): ExactForm | null {
  if (Number.isInteger(value)) return null
  if (exact) {
    const fraction = fractionOf(value)
    // Only when the fraction is the value, not one near it: 1/3 + 10⁻¹² is not 1/3.
    if (fraction && fraction.denominator > 1 && same(fraction.numerator / fraction.denominator, value)) {
      const { numerator, denominator } = fraction
      const sign = numerator < 0 ? '−' : ''
      return {
        shown: `${sign}${Math.abs(numerator)}/${denominator}`,
        latex: `${numerator < 0 ? '-' : ''}\\frac{${Math.abs(numerator)}}{${denominator}}`,
        plain: `${numerator}/${denominator}`
      }
    }
  }
  // A multiple of π, as an angle in radians is.
  const ofPi = fractionOf(value / Math.PI)
  if (
    ofPi &&
    ofPi.denominator <= 12 &&
    Math.abs(ofPi.numerator) <= 24 &&
    ofPi.numerator !== 0 &&
    same((ofPi.numerator * Math.PI) / ofPi.denominator, value)
  ) {
    const { numerator, denominator } = ofPi
    const sign = numerator < 0 ? '−' : ''
    const top = Math.abs(numerator) === 1 ? 'π' : `${Math.abs(numerator)}π`
    const topLatex = Math.abs(numerator) === 1 ? '\\pi' : `${Math.abs(numerator)}\\pi`
    return {
      shown: `${sign}${top}${denominator === 1 ? '' : `/${denominator}`}`,
      latex: `${numerator < 0 ? '-' : ''}${denominator === 1 ? topLatex : `\\frac{${topLatex}}{${denominator}}`}`,
      plain: `${numerator < 0 ? '-' : ''}${top}${denominator === 1 ? '' : `/${denominator}`}`
    }
  }
  return null
}

/**
 * The calculation and its result, to put in a note: `2 \cdot 3 = 6`, or with
 * ≈ when the result is rounded. An assignment of a plain number is just
 * `x = 3`.
 */
export function equationLatex(outcome: Outcome): string {
  if (outcome.substitutedLatex) outcome = { ...outcome, latex: outcome.substitutedLatex }
  if (outcome.quantity) return quantityLatex(outcome, outcome.quantity)
  // An angle in degrees says so: \arcsin(1) = 90°, not 90.
  const unit = outcome.degrees ? '^\\circ' : ''
  const plain = formatNumber(outcome.value)
  // 9 \times 10^{21} takes its degree sign outside brackets, so as not to have two superscripts.
  const withUnit = (latex: string): string => (unit && latex.includes('\\times') ? `\\left(${latex}\\right)${unit}` : latex + unit)
  const number = { ...plain, latex: withUnit(plain.latex) }
  const found = exactForm(outcome.value, outcome.exact)
  const exact = found && { ...found, latex: withUnit(found.latex) }
  const body = outcome.assigns ? outcome.latex.slice(outcome.latex.indexOf(' = ') + 3) : outcome.latex
  if (body === number.latex) return outcome.latex
  // A fraction or a multiple of π says it exactly; otherwise the number, rounded or not.
  // With Ans written rounded, the calculation as written is only near its result.
  const equals = outcome.approximate ? '\\approx' : '='
  if (exact && exact.latex !== body) return `${outcome.latex} ${equals} ${exact.latex}`
  return `${outcome.latex} ${number.whole && !outcome.approximate ? '=' : '\\approx'} ${number.latex}`
}

export type Hint =
  | { kind: 'pi-in-degrees' | 'gravity' | 'planck' | 'percent-base' | 'divide-fraction' | 'zero-power-zero' }
  | { kind: 'degrees-in-radians'; angle: string }

/** Flag readings that are valid but easy to mistake, next to the preview. */
export function hintsFor(input: string, context: Context): Hint[] {
  input = arithmeticSpelling(input)
  let statement: Statement
  try {
    statement = parse(input, namesOf(context))
  } catch {
    return []
  }
  const hints = new Map<string, Hint>()
  if (/÷\s*\d+\s*\/\s*\d/.test(input)) hints.set('divide-fraction', { kind: 'divide-fraction' })
  const mentionsPi = (node: Node): boolean => {
    switch (node.kind) {
      case 'name':
        return constantNamed(node.name)?.name === 'π' && !context.variables.has(node.name)
      case 'negate':
      case 'postfix':
        return node.kind === 'postfix' && node.op === '°' ? false : mentionsPi(node.operand)
      case 'binary':
        return mentionsPi(node.left) || mentionsPi(node.right)
      case 'call':
        return node.args.some(mentionsPi)
      default:
        return false
    }
  }
  const visit = (node: Node): void => {
    if (node.kind === 'call') {
      const [arg] = node.args
      if (FUNCTIONS[node.fn]?.angle === 'in' && arg) {
        if (context.angle === 'deg' && mentionsPi(arg)) hints.set('pi', { kind: 'pi-in-degrees' })
        const plain = arg.kind === 'negate' ? arg.operand : arg
        if (context.angle === 'rad' && plain.kind === 'number' && plain.value !== 0 && plain.value % 15 === 0 && !hints.has('rad')) {
          hints.set('rad', { kind: 'degrees-in-radians', angle: plain.text })
        }
      }
      node.args.forEach(visit)
    } else if (node.kind === 'binary') {
      if (node.implicit && node.right.kind === 'name' && !context.variables.has(node.right.name)) {
        if (node.right.name === 'g') hints.set('gravity', { kind: 'gravity' })
        if (node.right.name === 'h') hints.set('planck', { kind: 'planck' })
      }
      if ((node.op === '+' || node.op === '-') && node.right.kind === 'postfix' && node.right.op === '%' &&
          !(node.left.kind === 'number' && node.left.value === 1)) {
        hints.set('percent-base', { kind: 'percent-base' })
      }
      if (node.op === '^' && node.left.kind === 'number' && node.left.value === 0 && node.right.kind === 'number' && node.right.value === 0) {
        hints.set('zero-power-zero', { kind: 'zero-power-zero' })
      }
      visit(node.left)
      visit(node.right)
    } else if (node.kind === 'negate' || node.kind === 'postfix') visit(node.operand)
  }
  visit(statement.expression)
  return [...hints.values()]
}

// ---------------------------------------------------------------------------
// Units: `65 mph to m/s`, `350 °F to °C`, `5 ft 11 in to cm`
// ---------------------------------------------------------------------------

interface Conversion {
  assigns?: string
  source: string
  /** The unit asked for, as typed; null for the quantity in SI. */
  target: string | null
  assumedScale?: boolean
}

const NO_VARIABLES: Context = { angle: 'rad', ans: null, variables: new Map() }

/** How units are written that the reading of a calculation would take apart: °F, Δ°C, ℃, fl oz, µ. */
function unitSpelling(text: string): string {
  return text
    .replace(/℉/g, '°F')
    .replace(/℃/g, '°C')
    .replace(/(Δ\s*)?°\s*([FCR])(?![A-Za-z])/g, (_, delta: string | undefined, scale: string) => `${delta ? 'Δ' : ''}deg${scale}`)
    .replace(/\bfl\.?\s*oz\b/g, 'floz')
    .replace(/µ/g, 'μ')
    .replace(/Å/g, 'angstrom')
}

/** Whether a line names a temperature scale the way only a unit can: 350 °F, ℃. */
function namesScale(text: string): boolean {
  return /°\s*[FCR](?![A-Za-z])|℉|℃/.test(text)
}

const UNIT_NAMES: Names = {
  isFunction: () => false,
  isValue: (name) => unitNamed(name) !== undefined,
  isVariable: () => false
}

/** A unit as typed, `m/s^2`, `kWh`, `°F`, read; null when it is not one. */
function unitExpression(text: string): Node | null {
  try {
    const tokens = tokenize(unitSpelling(text.trim()))
    if (!tokens.some((token) => token.kind === 'name')) return null
    const parser = new Parser(tokens, UNIT_NAMES)
    const node = parser.expression()
    return parser.done() ? node : null
  } catch {
    return null
  }
}

function isSi(text: string): boolean {
  return /^\s*SI\s*$/i.test(text)
}

/**
 * Whether text is units alone, as a conversion goes to: m/s, ft in, °C. Not
 * `+ 2 cm`, so that `5 in + 2 cm` adds rather than converts at the inch.
 */
function isUnitText(text: string): boolean {
  if (isSi(text)) return true
  const node = unitExpression(text)
  return node !== null && isTarget(node)
}

/** Units a conversion can go to: units alone, or 1 over them, as 1/min. */
function isTarget(node: Node): boolean {
  return isPureUnit(node) || (node.kind === 'binary' && node.op === '/' && node.left.kind === 'number' && node.left.value === 1 && isPureUnit(node.right))
}

const ASSIGNMENT = /^\s*([A-Za-zͰ-Ͽħ][A-Za-zͰ-Ͽħ0-9_]*)\s*(?::=|=)(?!=)\s*/

function assignmentOf(input: string): { assigns?: string; rest: string } {
  const found = ASSIGNMENT.exec(input)
  return found ? { assigns: found[1], rest: input.slice(found[0].length) } : { rest: input }
}

/**
 * A line that converts: what is converted and the unit it goes to, split at
 * the last `to`, → or ->; or at `in` where a unit follows, as in `12 in in cm`.
 */
function conversionOf(input: string): Conversion | null {
  const { assigns, rest } = assignmentOf(input)
  let found: { at: number; length: number } | null = null
  for (const match of rest.matchAll(/\s*(?:→|->)\s*|\s+to\s+/g)) found = { at: match.index, length: match[0].length }
  if (!found) {
    // Each `in` with space around it, the last one first: `12 in in cm` has two.
    const ins = [...rest.matchAll(/\s+in(?=\s+\S)/g)].reverse()
    const match = ins.find((candidate) => isUnitText(rest.slice(candidate.index + candidate[0].length)))
    if (match) found = { at: match.index, length: match[0].length }
  }
  if (!found) {
    // 350 °F on its own: a temperature, in kelvin and the other scales.
    return namesScale(rest) ? { assigns, source: rest, target: null } : null
  }
  const source = rest.slice(0, found.at)
  const target = rest.slice(found.at + found.length)
  if (!source.trim() || !target.trim()) return null
  return { assigns, source, target }
}

/** A line with units and no `to`: the quantity, in SI. */
function quantityOf(input: string): Conversion {
  const { assigns, rest } = assignmentOf(input)
  return { assigns, source: rest, target: null }
}

/** The scales F and C may stand for, rather than farad and coulomb. */
const SCALE_LETTERS: Record<string, string> = { F: 'degF', C: 'degC', R: 'degR' }
const TEMPERATURES = new Set(['K', 'degF', 'degC', 'degR', 'F', 'C', 'R', 'kelvin', 'celsius', 'fahrenheit', 'rankine'])

/**
 * `350 F to C`: F and C converted into a temperature, or a temperature into
 * them, are the scales, as nobody converts farads into kelvin.
 */
function withScales(conversion: Conversion): Conversion {
  if (conversion.target === null) return conversion
  const source = /^(.*?)\s*\b([A-Za-z]+)\s*$/.exec(unitSpelling(conversion.source))
  const target = unitSpelling(conversion.target).trim()
  if (!source || !TEMPERATURES.has(source[2]) || !TEMPERATURES.has(target)) return conversion
  if (!(source[2] in SCALE_LETTERS) && !(target in SCALE_LETTERS)) return conversion
  return {
    ...conversion,
    source: `${source[1]} ${SCALE_LETTERS[source[2]] ?? source[2]}`,
    target: SCALE_LETTERS[target] ?? target,
    assumedScale: true
  }
}

/**
 * The tokens of a quantity, with `5 ft 11 in` read as 5 ft + 11 in: a number
 * after a number and its unit begins a new term.
 */
function quantityTokens(text: string): Token[] {
  const tokens = tokenize(unitSpelling(text))
  const out: Token[] = []
  // Whether the run of terms began after a minus: -5 ft 11 in is -(5 ft + 11 in), so 5 ft - 11 in after it.
  let negative = false
  tokens.forEach((token, index) => {
    const [before, unit] = [tokens[index - 2], tokens[index - 1]]
    if (token.kind === 'number' && unit?.kind === 'name' && unitNamed(unit.text) && before?.kind === 'number') {
      out.push({ kind: 'op', text: negative ? '-' : '+' })
    } else if (token.kind === 'number') {
      const sign = tokens[index - 1]
      negative = sign?.kind === 'op' && sign.text === '-'
    }
    out.push(token)
  })
  return out
}

function parseQuantity(text: string, names: Names, continuing = false): Node {
  let tokens = quantityTokens(text)
  if (tokens.length === 0) throw new CalcError('empty')
  // ×3 m to cm goes on from Ans, as ×3 does.
  if (continuing && tokens[0].kind === 'op' && CONTINUING.has(tokens[0].text)) tokens = [{ kind: 'name', text: ANS }, ...tokens]
  const parser = new Parser(tokens, names)
  const node = parser.expression()
  if (!parser.done()) throw new CalcError('syntax', describe(parser.next()))
  return node
}

const CONSTANT_UNITS = new Map<string, { factor: number; dimension: Dimension }>()

/** The unit a constant is given in, as a factor to SI and a dimension. */
function constantUnit(constant: Constant): { factor: number; dimension: Dimension } {
  const known = CONSTANT_UNITS.get(constant.name)
  if (known) return known
  const node = constant.si && constant.si !== '1' ? unitExpression(constant.si) : null
  const found = node
    ? { factor: new Evaluator(NO_VARIABLES, true).value(node), dimension: dimensionOf(node, NO_VARIABLES) }
    : { factor: 1, dimension: NONE }
  CONSTANT_UNITS.set(constant.name, found)
  return found
}

/** A dimension as the messages name it: `length`, or its SI unit when it has no name. */
function dimensionText(dimension: Dimension): string {
  return dimensionName(dimension) ?? siUnit(dimension).name
}

/** Functions of statistics and the like whose result has the unit of what goes in, as mean(3 ft, 40 in). */
const KEEP_UNIT = new Set(['abs', 'max', 'min', 'sum', 'mean', 'median', 'sd', 'psd'])

/** The dimension of what a node works out, in units of the table; throws when the units do not go together. */
function dimensionOf(node: Node, context: Context): Dimension {
  const of = (inner: Node): Dimension => dimensionOf(inner, context)
  switch (node.kind) {
    case 'number':
      return NONE
    case 'name': {
      const unit = unitNamed(node.name)
      if (unit) return unit.dimension
      if (node.name === ANS || node.name.toLowerCase() === 'ans' || context.variables.has(node.name)) return NONE
      const constant = constantNamed(node.name)
      return constant ? constantUnit(constant).dimension : NONE
    }
    case 'negate':
      return of(node.operand)
    case 'postfix': {
      const inner = of(node.operand)
      // (3 m)° is no angle.
      if (node.op === '°' && !isNone(inner)) throw new CalcError('units-function', '°')
      if (node.op === '°') return NONE
      if (node.op === '!' && !isNone(inner)) throw new CalcError('units-function', '!')
      return inner
    }
    case 'binary': {
      const left = of(node.left)
      const right = of(node.right)
      switch (node.op) {
        case '+':
        case '-':
        case 'mod':
          if (!sameDimension(left, right)) throw new CalcError('units-add', `${dimensionText(left)}|${dimensionText(right)}`)
          return left
        case '*':
          return multiply(left, right)
        case '/':
          return multiply(left, right, -1)
        case '^': {
          if (!isNone(right)) throw new CalcError('units-function', '^')
          if (isNone(left)) return NONE
          return scale(left, new Evaluator(context, true).value(node.right))
        }
      }
      return NONE
    }
    case 'call': {
      // A distribution has no unit, but what is in it must still add up: N(1 m + 1 s, 1) does not.
      if (node.distribution) {
        node.args.forEach(of)
        return NONE
      }
      node.args.forEach((arg) => {
        if (arg.kind === 'call' && arg.distribution) of(arg)
      })
      const dims = node.args.filter((arg) => !(arg.kind === 'call' && arg.distribution)).map(of)
      const [first = NONE] = dims
      if (node.fn === 'sqrt') return scale(first, 1 / 2)
      if (node.fn === 'cbrt') return scale(first, 1 / 3)
      if (node.fn === 'root') {
        if (!isNone(dims[1] ?? NONE)) throw new CalcError('units-function', node.fn)
        return isNone(first) ? NONE : scale(first, 1 / new Evaluator(context, true).value(node.args[1]))
      }
      if (KEEP_UNIT.has(node.fn) && !node.args.some((arg) => arg.kind === 'call' && arg.distribution)) {
        if (dims.some((found) => !sameDimension(found, first))) throw new CalcError('units-add', `${dimensionText(first)}|${dimensionText(dims.find((found) => !sameDimension(found, first))!)}`)
        return first
      }
      if (dims.some((found) => !isNone(found))) throw new CalcError('units-function', node.fn)
      return NONE
    }
  }
}

/** A unit as shown: m/s², kg/(m·s), °F. */
function unitShown(node: Node): string {
  switch (node.kind) {
    case 'name':
      return unitNamed(node.name)?.name ?? node.name
    case 'number':
      return node.text
    case 'negate':
      return `−${unitShown(node.operand)}`
    case 'binary': {
      if (node.op === '^') {
        const power = new Evaluator(NO_VARIABLES, true).value(node.right)
        const base = unitShown(node.left)
        return `${/[·/]/.test(base) ? `(${base})` : base}${superscript(power)}`
      }
      const left = unitShown(node.left)
      const right = unitShown(node.right)
      if (node.op === '/') return `${left}/${/[·/]/.test(right) ? `(${right})` : right}`
      return `${left}·${right}`
    }
    default:
      return show(node, true)
  }
}

/** A unit as LaTeX: \mathrm{m}/\mathrm{s}^{2}. */
function unitLatexOf(node: Node): string {
  switch (node.kind) {
    case 'name':
      return unitNamed(node.name)?.latex ?? nameLatex(node.name)
    case 'number':
      return numberLatex(node.text)
    case 'negate':
      return `-${unitLatexOf(node.operand)}`
    case 'binary': {
      if (node.op === '^') {
        const power = new Evaluator(NO_VARIABLES, true).value(node.right)
        const base = unitLatexOf(node.left)
        return `${node.left.kind === 'binary' ? `\\left(${base}\\right)` : base}^{${formatNumber(power).latex}}`
      }
      const left = unitLatexOf(node.left)
      const right = unitLatexOf(node.right)
      if (node.op === '/') return `${left}/${node.right.kind === 'binary' && node.right.op !== '^' ? `\\left(${right}\\right)` : right}`
      return `${left}\\,${right}`
    }
    default:
      return toLatex(node, NO_VARIABLES, true)
  }
}

interface Target {
  factor: number
  dimension: Dimension
  unit: string
  unitLatex: string
  /** The scale, when the target is one temperature unit that has a zero of its own. */
  scale?: Unit
}

function targetOf(node: Node): Target {
  const unit = node.kind === 'name' ? unitNamed(node.name) : undefined
  return {
    factor: new Evaluator(NO_VARIABLES, true).value(node),
    dimension: dimensionOf(node, NO_VARIABLES),
    unit: unitShown(node),
    unitLatex: unitLatexOf(node),
    scale: unit?.offset !== undefined && !unit.difference ? unit : undefined
  }
}

/** The number a power is raised to, as m^2 or m^(1+1); 0 when it is not a number alone. */
function exponentOf(node: Node, context: Context = NO_VARIABLES): number {
  // Worked out once for each node: sin((30 deg)^(sin(…))) nested would otherwise work out each exponent again at each level.
  let known = EXPONENTS.get(context)
  if (!known) EXPONENTS.set(context, (known = new WeakMap()))
  const cached = known.get(node)
  if (cached !== undefined) return cached
  let found = 0
  try {
    // With units, as the quantity is worked out: (1 Hz)^(sin(90 deg)).
    const value = new Evaluator(context, true).value(node)
    found = Number.isFinite(value) ? value : 0
  } catch {
    found = 0
  }
  known.set(node, found)
  return found
}

const EXPONENTS = new WeakMap<Context, WeakMap<Node, number>>()

/** What part of its argument's units root(x, n) keeps: 1/n, or 0 when n is no number. */
function rootPart(node: Node & { kind: 'call' }, context: Context = NO_VARIABLES): number {
  const degree = exponentOf(node.args[1], context)
  return degree === 0 ? 0 : 1 / degree
}

/** How many angles a unit is: 1 for rad, 2 for rad2, 0 for m. */
function angleUnits(unit: Unit | undefined): number {
  return unit?.angle ? (unit.power ?? 1) : 0
}

/**
 * The power of angles in a quantity: 1 for 30°, 30 deg, 1 rad or asin(0.5);
 * 2 for rad^2; -1 for m/rad; 0 for a plain number, which a function of
 * angles takes in the calculator's own unit.
 */
function degreePower(node: Node, context: Context = NO_VARIABLES): number {
  switch (node.kind) {
    case 'name':
      return angleUnits(unitNamed(node.name))
    case 'call': {
      const kind = FUNCTIONS[node.fn]?.angle
      if (kind === 'out') return 1
      if (kind === 'in' || node.distribution || node.args.length === 0) return 0
      // What keeps the unit of its arguments, as abs, round, max or mean; roots take a part of it.
      if (node.fn === 'root') return node.args.length > 1 ? degreePower(node.args[0], context) * rootPart(node, context) : 0
      // sign(30°) is 1, no angle.
      if (!KEEP_UNIT.has(node.fn) && node.fn !== 'sqrt' && node.fn !== 'cbrt') return 0
      const inner = node.args.map((arg) => degreePower(arg, context)).find((power) => power !== 0) ?? 0
      return node.fn === 'sqrt' ? inner / 2 : node.fn === 'cbrt' ? inner / 3 : inner
    }
    case 'postfix':
      return node.op === '°' ? 1 : node.op === '%' ? degreePower(node.operand, context) : 0
    case 'negate':
      return degreePower(node.operand, context)
    case 'binary': {
      const left = degreePower(node.left, context)
      switch (node.op) {
        case '+':
        case '-':
          return left || degreePower(node.right, context)
        case '*':
          return left + degreePower(node.right, context)
        case '/':
          return left - degreePower(node.right, context)
        case 'mod':
          // 1 mod (30 deg) is an angle, as 1 rad mod 30 deg is.
          return left || degreePower(node.right, context)
        case '^':
          return left === 0 ? 0 : left * exponentOf(node.right, context)
        default:
          return 0
      }
    }
    default:
      return 0
  }
}

/**
 * How many angle units, and how many units of turns a time (Hz, rpm), a
 * quantity is written with: rad/s has one angle, rpm one turn, rad/s² one
 * angle too.
 */
function turnsOf(node: Node, context: Context = NO_VARIABLES): { angle: number; cycles: number } {
  switch (node.kind) {
    case 'name': {
      const unit = unitNamed(node.name)
      if (!unit && node.name !== ANS && node.name.toLowerCase() !== 'ans' && !context.variables.has(node.name)) {
        // A constant in Hz, as K_J in Hz/V, counts turns as its unit does.
        const si = constantNamed(node.name)?.si
        const declared = si && si !== '1' ? unitExpression(si) : null
        return declared ? turnsOf(declared) : { angle: 0, cycles: 0 }
      }
      return { angle: angleUnits(unit), cycles: unit?.cycles ? (unit.power ?? 1) : 0 }
    }
    case 'negate':
      return turnsOf(node.operand, context)
    case 'postfix': {
      // (1 Hz)% is still in turns, and 30° an angle.
      const inner = turnsOf(node.operand, context)
      if (node.op === '%') return inner
      return node.op === '°' ? { angle: inner.angle + 1, cycles: inner.cycles } : { angle: 0, cycles: 0 }
    }
    case 'call': {
      // What keeps the unit of its argument, as abs, round, max or mean; roots take a part of it.
      // sin((1 Hz + 1 rad/s)·s) is as wrong as what it takes the sine of. Each argument once: nested calls stay quick.
      const each = node.args.map((arg) => turnsOf(arg, context))
      // asin(0.5) is an angle, in radians; sin(30°) is none.
      if (FUNCTIONS[node.fn]?.angle === 'out') return { angle: 1, cycles: 0 }
      if (FUNCTIONS[node.fn]?.angle !== undefined || node.distribution || node.args.length === 0) return { angle: 0, cycles: 0 }
      if (node.fn === 'root') {
        const inner = each[0]
        const part = node.args.length > 1 ? rootPart(node, context) : 0
        return { angle: inner.angle * part, cycles: inner.cycles * part }
      }
      if (!KEEP_UNIT.has(node.fn) && node.fn !== 'sqrt' && node.fn !== 'cbrt') return { angle: 0, cycles: 0 }
      // mean(60 rpm, 1 rad/s) is as wrong as 60 rpm + 1 rad/s.
      const inner = each.find((side) => side.angle !== 0 || side.cycles !== 0) ?? each[0]
      if (each.some((side) => (side.angle !== 0 || side.cycles !== 0) && (side.angle !== inner.angle || side.cycles !== inner.cycles))) throw new CalcError('turns-add')
      const part = node.fn === 'sqrt' ? 1 / 2 : node.fn === 'cbrt' ? 1 / 3 : 1
      return { angle: inner.angle * part, cycles: inner.cycles * part }
    }
    case 'binary': {
      const left = turnsOf(node.left, context)
      if (node.op === '^') {
        // 2^((1 Hz + 1 rad/s)·s) is as wrong as its exponent.
        turnsOf(node.right, context)
        if (left.angle === 0 && left.cycles === 0) return left
        const power = exponentOf(node.right, context)
        return { angle: left.angle * power, cycles: left.cycles * power }
      }
      const right = turnsOf(node.right, context)
      if (node.op === '*') return { angle: left.angle + right.angle, cycles: left.cycles + right.cycles }
      if (node.op === '/') return { angle: left.angle - right.angle, cycles: left.cycles - right.cycles }
      // (1 Hz) mod (0.3 Hz) is in Hz, as 1 Hz + 0.3 Hz is.
      if (node.op !== '+' && node.op !== '-' && node.op !== 'mod') return { angle: 0, cycles: 0 }
      // Hz and rad/s are both 1/s in SI, but not the same thing: 1 Hz is 2π rad/s.
      const turns = (side: { angle: number; cycles: number }): boolean => side.angle !== 0 || side.cycles !== 0
      if (turns(left) && turns(right) && (left.angle !== right.angle || left.cycles !== right.cycles)) throw new CalcError('turns-add')
      return turns(left) ? left : right
    }
    default:
      return { angle: 0, cycles: 0 }
  }
}

/**
 * What a value in SI is divided by, beyond the target's factor, when an
 * angle in radians becomes turns or back: 5 rad/s is 47.7 rpm and 60 rpm
 * 2π rad/s, as ω = 2πf, though SI takes rad and Hz both as 1.
 */
function turnFactor(source: { angle: number; cycles: number }, target: Node): number {
  const goal = turnsOf(target)
  const angles = source.angle - goal.angle
  return angles !== 0 && goal.cycles - source.cycles === angles ? (2 * Math.PI) ** angles : 1
}

interface TemperatureReading {
  scale: Unit
  number: number
}

/**
 * Whether a quantity is a reading on a temperature scale, as `350 °F` or
 * `-40 °C`: one unit with a zero of its own after a pure number. Its scale
 * and the number; null for anything else, which is a difference.
 */
function readingOf(node: Node, context: Context): TemperatureReading | null {
  const scaleOf = (inner: Node): Unit | null => {
    if (inner.kind !== 'name') return null
    const unit = unitNamed(inner.name)
    return unit?.offset !== undefined && !unit.difference ? unit : null
  }
  const alone = scaleOf(node)
  if (alone) return { scale: alone, number: 1 }
  if (node.kind === 'negate') {
    const inner = readingOf(node.operand, context)
    return inner && { ...inner, number: -inner.number }
  }
  if (node.kind !== 'binary' || node.op !== '*') return null
  const scale = scaleOf(node.right)
  if (!scale || !isNone(dimensionOf(node.left, context))) return null
  return { scale, number: new Evaluator(context, true).value(node.left) }
}

/** Kelvin of a reading on a scale, and back. */
function toKelvin(reading: number, scale: Unit): number {
  return (reading + (scale.offset ?? 0)) * scale.factor
}

function convertReading(reading: TemperatureReading, kelvin: number, scale: Unit): number {
  // Avoid adding and subtracting the Kelvin offsets when the two scales
  // share a known reference point. 32 °F is exactly 0 °C, while a reading
  // a little above or below it must retain its sign and magnitude.
  if (reading.scale === scale) return reading.number
  if (reading.scale === unitNamed('degF') && scale === unitNamed('degC')) return (reading.number - 32) * reading.scale.factor
  if (reading.scale === unitNamed('degC') && scale === unitNamed('degF')) return reading.number / scale.factor + 32
  return kelvin / scale.factor - (scale.offset ?? 0)
}

/** A quantity in several units, largest first: 5 ft and 10.87 in. The last takes the fraction. */
function inParts(si: number, units: { unit: Unit; node: Node }[]): QuantityPart[] {
  const sorted = [...units].sort((a, b) => b.unit.factor - a.unit.factor)
  let rest = Math.abs(si)
  const parts = sorted.map(({ unit, node }, index): QuantityPart => {
    const shown = { unit: unitShown(node), unitLatex: unitLatexOf(node) }
    if (index === sorted.length - 1) return { value: rest / unit.factor, ...shown }
    const whole = Math.floor(rest / unit.factor + 1e-9)
    rest = Math.max(0, rest - whole * unit.factor)
    return { value: whole, ...shown }
  })
  // A last part that rounds up to one of the unit before it carries over: 5 ft 12 in is 6 ft 0 in.
  for (let index = parts.length - 1; index > 0; index--) {
    const ratio = sorted[index - 1].unit.factor / sorted[index].unit.factor
    if (Number(formatNumber(parts[index].value).plain) >= ratio - 1e-9) {
      parts[index].value = Math.max(0, parts[index].value - ratio)
      parts[index - 1].value += 1
    }
  }
  if (si >= 0) return parts
  // The sign goes on the first part that is not 0, as -3.94 in for -10 cm in ft
  // and in: on a 0 ft it would be lost.
  const first = parts.findIndex((part, index) => part.value !== 0 || index === parts.length - 1)
  const signed = parts.slice(first)
  signed[0].value = -signed[0].value
  return signed
}

/** The same quantity in the other units of its dimension, but the one it is shown in. */
function alternativesOf(si: number, dimension: Dimension, reading: TemperatureReading | null, shownIn: string, turns = { angle: 0, cycles: 0 }): QuantityPart[] {
  const found: QuantityPart[] = []
  for (const text of alternativesFor(dimension, reading !== null)) {
    const node = unitExpression(text)
    if (!node) continue
    const target = targetOf(node)
    if (target.unit === shownIn) continue
    const value = reading && target.scale ? convertReading(reading, si, target.scale) : si / target.factor / turnFactor(turns, node)
    found.push({ value, unit: target.unit, unitLatex: target.unitLatex })
  }
  // Not 0.0000010 km for 1 mm: only units it reads well in, unless none does.
  const readable = found.filter((part) => part.value === 0 || (Math.abs(part.value) >= 1e-3 && Math.abs(part.value) < 1e7))
  return readable.length > 0 ? readable : found
}

/** Whether a node is units alone, as m/s² or kg·m: names of units, products, quotients and whole powers of them. */
function isPureUnit(node: Node): boolean {
  if (node.kind === 'name') return unitNamed(node.name) !== undefined
  if (node.kind !== 'binary') return false
  if (node.op === '^') return isPureUnit(node.left) && (node.right.kind === 'number' || (node.right.kind === 'negate' && node.right.operand.kind === 'number'))
  return (node.op === '*' || node.op === '/') && isPureUnit(node.left) && isPureUnit(node.right)
}

/**
 * A quantity as a number and its unit, as `9.8 m/s^2` is read ((9.8 m) / s²):
 * 9.8 and m/s², so that it is written 9.8 m/s² and not as a fraction. Null
 * when it is not one.
 */
function splitUnit(node: Node): { coefficient: Node; unit: Node } | null {
  const factors: { op: '*' | '/'; node: Node }[] = []
  let at = node
  while (at.kind === 'binary' && (at.op === '*' || at.op === '/') && isPureUnit(at.right)) {
    factors.unshift({ op: at.op, node: at.right })
    at = at.left
  }
  if (factors.length === 0 || isPureUnit(at) || factors[0].op !== '*') return null
  let unit = factors[0].node
  for (const factor of factors.slice(1)) unit = { kind: 'binary', op: factor.op, left: unit, right: factor.node }
  return { coefficient: at, unit }
}

function convert(asked: Conversion, context: Context): Outcome {
  const conversion = withScales(asked)
  if (conversion.assigns && isReserved(conversion.assigns)) throw new CalcError('reserved', conversion.assigns)
  const names = namesOf(context, true)
  const source = parseQuantity(conversion.source, names, conversion.assigns === undefined)
  const evaluator = new Evaluator(context, true)
  let si = evaluator.value(source)
  const dimension = dimensionOf(source, context)
  // An angle in degrees, as asin(0.5) is in degree mode, is in radians in SI.
  const reading = readingOf(source, context)
  if (reading) si = toKelvin(reading.number, reading.scale)
  if (!Number.isFinite(si)) throw new CalcError(Number.isNaN(si) ? 'domain' : 'overflow')

  let value = si
  const turns = turnsOf(source, context)
  // 5 rad/s is an angular velocity, in rad/s, not 5 Hz.
  let unit = turns.angle === 1 && turns.cycles === 0 && sameDimension(dimension, unitNamed('Hz')!.dimension) ? { name: 'rad/s', latex: '\\mathrm{rad}/\\mathrm{s}' } : siUnit(dimension)
  let parts: QuantityPart[] | undefined
  let asReading = false
  const target = conversion.target !== null && !isSi(conversion.target) ? conversion.target : null
  if (target !== null) {
    const words = unitSpelling(target).trim().split(/\s+/)
    const each = words.map((word) => ({ word, unit: unitNamed(word) }))
    if (words.length > 1 && each.every((part) => part.unit && sameDimension(part.unit.dimension, dimension) && !part.unit.offset)) {
      // To several units: `to ft in`.
      // Hz and rpm from rad/s, by 2π; the parts must all count turns the same way.
      const factors = each.map((part) => turnFactor(turns, { kind: 'name', name: part.word }))
      if (factors.some((factor) => factor !== factors[0])) throw new CalcError('turns-add')
      const whole = si / factors[0]
      parts = inParts(whole, each.map((part) => ({ unit: part.unit!, node: { kind: 'name', name: part.word } as Node })))
      // The whole of it in the first unit shown, 5.906 ft for 5 ft 10.87 in, so that Ans and Copy keep the inches.
      const first = each.find((part) => unitShown({ kind: 'name', name: part.word }) === parts![0].unit)!
      value = whole / first.unit!.factor
      unit = { name: parts.map((part) => part.unit).join(' '), latex: parts.map((part) => part.unitLatex).join('\\ ') }
    } else {
      const node = unitExpression(target)
      // Units alone: m+cm would be shown as m·cm, an area.
      if (!node || !isTarget(node)) {
        throw new CalcError('unknown', target.trim())
      }
      const goal = targetOf(node)
      if (!sameDimension(goal.dimension, dimension)) throw new CalcError('dimension', `${dimensionText(dimension)}|${dimensionText(goal.dimension)}`)
      asReading = reading !== null && goal.scale !== undefined
      value = reading && goal.scale ? convertReading(reading, si, goal.scale) : si / goal.factor / turnFactor(turns, node)
      unit = { name: goal.unit, latex: goal.unitLatex }
    }
  } else if (reading) asReading = true
  if (!Number.isFinite(value)) throw new CalcError('overflow')

  // Not again in the unit it was given in.
  const split = splitUnit(source)
  const given = split ? unitShown(split.unit) : source.kind === 'name' && unitNamed(source.name) ? unitShown(source) : null
  const assigned = conversion.assigns ? `${conversion.assigns} = ` : ''
  const shownTarget = target !== null ? ` → ${unit.name}` : ''
  return {
    value: value === 0 ? 0 : value,
    exact: Number.isInteger(value) && evaluator.exact,
    assigns: conversion.assigns,
    constants: [...evaluator.constants],
    shown: `${assigned}${show(source, true)}${shownTarget}`,
    ...expressionLatex(source, context, evaluator.constants, conversion.assigns, true),
    approximate: roundsAns(source, context),
    quantity: {
      unit: unit.name,
      unitLatex: unit.latex,
      explicitTarget: target !== null || undefined,
      parts,
      alternatives: alternativesOf(si, dimension, asReading ? reading : null, parts ? '' : unit.name, turns).filter(
        (part) => part.unit !== given && !parts?.some((own) => own.unit === part.unit)
      ),
      reading: asReading || undefined,
      assumedScale: conversion.assumedScale || undefined
    }
  }
}

/** A conversion and its result, to put in a note: 65\,\mathrm{mph} \approx 29.06\,\mathrm{m/s}. */
function quantityLatex(outcome: Outcome, quantity: Quantity): string {
  const write = (value: number, unitLatex: string, exact: boolean): { latex: string; whole: boolean } => {
    const number = formatNumber(value)
    const form = exact ? null : exactForm(value, false)
    const latex = form?.latex ?? number.latex
    return { latex: unitLatex ? `${latex}\\,${unitLatex}` : latex, whole: number.whole || form !== null }
  }
  const written = quantity.parts
    ? quantity.parts.map((part) => write(part.value, part.unitLatex, true))
    : [write(outcome.value, quantity.unitLatex, false)]
  // Rounded, or Ans written rounded on the left: only near.
  const equals = !outcome.approximate && written.every((part) => part.whole) ? '=' : '\\approx'
  // In a note, juxtaposition means multiplication. Spell out the sum of
  // parts, including the sign that inParts writes only on the first one.
  const separator = outcome.value < 0 ? ' - ' : ' + '
  return `${outcome.latex} ${equals} ${written.map((part) => part.latex).join(separator)}`
}
