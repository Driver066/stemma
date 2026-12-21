import { canonicalize, tokenize } from './latex'
import { mixedNumberAt, repeatingDecimal, type MixedNumber } from './numberNotation'
import { expandMacros } from '../mathMacros'
import { parseUnitValue, UnitError } from './unitTable'
import type { Dimension } from './unitTable'
import type { Token } from './latex'

/**
 * Reads LaTeX math as arithmetic, so that a formula can be worked out with
 * numbers and its units checked. It understands what formulas in a course
 * are made of: numbers, symbols, + − · × /, fractions, roots, powers,
 * brackets, absolute values, the usual functions, π, and derivatives
 * written as fractions. Anything else, such as an integral or a sum, makes
 * it give up with a ParseError.
 */

export type Expr =
  /** `text` is the number as written, for its significant figures. */
  | { kind: 'number'; value: number; text?: string }
  /** `name` is the symbol's canonical text, as `canonicalText` gives it. */
  | { kind: 'symbol'; name: string }
  | { kind: 'constant'; name: 'pi' | 'e' }
  | { kind: 'add' | 'subtract' | 'divide'; left: Expr; right: Expr }
  /** `op` is the product written: `\cdot` is a dot product of vectors, `\times` a cross product. */
  | { kind: 'multiply'; left: Expr; right: Expr; op?: 'dot' | 'cross' }
  | { kind: 'power'; base: Expr; exponent: Expr }
  | { kind: 'negate'; operand: Expr }
  | { kind: 'call'; fn: FunctionName; argument: Expr }
  | { kind: 'root'; index: Expr; radicand: Expr }
  | { kind: 'factorial'; operand: Expr }
  /** `d^n y / dx^n`, or with `\partial` a partial derivative: only its unit can be worked out, not its value. */
  | { kind: 'derivative'; of: Expr; by: Expr; order: number; partial?: boolean }
  /**
   * `\int f\, dx`, with the variables integrated over. Its unit can be
   * worked out, and its value when it has limits, as `\int_0^1 x^2\, dx`,
   * and one variable: the limits are kept then.
   */
  | { kind: 'integral'; integrand: Expr; over: Expr[]; lower?: Expr; upper?: Expr }
  /**
   * `\sum a`, or with `product` `\prod a`: only its unit, that of a term, can be worked out. With bounds,
   * as `\sum_{k=1}^{n} k^2`, the index and its bounds are kept: its value can be worked out then.
   */
  | { kind: 'sum'; term: Expr; product?: true; index?: Expr; lower?: Expr; upper?: Expr }
  /** `\nabla f`, `\nabla \cdot \vec{F}`, `\nabla \times \vec{F}`: only its unit can be worked out. */
  | { kind: 'nabla'; operand: Expr }
  /**
   * A function of the note applied to an argument, as `F(n)`: only read so
   * when the parser is told that `F` is a function, since `m(v + u)` is
   * usually a product.
   */
  | { kind: 'apply'; fn: string; argument: Expr }
  /** A unit written in the math, as `\mathrm{m/s^2}` in `9.81\,\mathrm{m/s^2}`: its size in SI units, and its dimension. */
  | { kind: 'unit'; text: string; factor: number; dimension: Dimension; latex?: string }

export const FUNCTIONS = [
  'sin',
  'cos',
  'tan',
  'sec',
  'csc',
  'cot',
  'arcsin',
  'arccos',
  'arctan',
  'sinh',
  'cosh',
  'tanh',
  'ln',
  'log',
  'exp',
  'abs',
  /** The real part, `\\operatorname{Re}` or `\\Re`. */
  're',
  /** The imaginary part, `\\operatorname{Im}` or `\\Im`. */
  'im',
  /** The argument, `\\arg`: one of many in complex math, the principal one with real numbers. */
  'arg',
  /** The principal argument, in (−π, π]: `\\operatorname{Arg}`. */
  'Arg',
  /** The principal logarithm, `\\operatorname{Log}`: the natural one with real numbers. */
  'Log',
  /** The sign, −1, 0 or 1: `\\operatorname{sgn}`. */
  'sgn'
] as const
export type FunctionName = (typeof FUNCTIONS)[number]

export class ParseError extends Error {
  constructor(
    message: string,
    /** The part of the math that could not be read, when there is one. */
    readonly near?: string,
    /** Whether `near` is a unit that is not known. */
    readonly unknownUnit = false
  ) {
    super(message)
  }
}

/** A unit as written in LaTeX, `kg\cdot m/s^{2}` or `N\,m`, in the plain form `parseUnit` reads, `kg*m/s^2`. */
export function unitText(latex: string, inText = false): string {
  // Keep the preposition in `x \text{ in } A` a word. The calculator writes
  // inches as `\mathrm{in}`, and a trailing unit can also be `\text{ in}`.
  if (inText && /^\s+in\s+$/.test(latex)) return ''
  return latex
    // `\mathrm{\frac{J}{m^4}}`: a fraction is a quotient.
    .replace(/\\[dt]?frac\s*\{((?:[^{}]|\{[^{}]*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g, '($1)/($2)')
    .replace(/\\(?:,|;|:|!|\s|quad)/g, ' ')
    .replace(/\bfl\s+oz\b/g, 'floz')
    .replace(/\\cdot|\\times|·/g, '*')
    .replace(/\\Omega|Ω/g, 'Ohm')
    .replace(/\^\{([^{}]*)\}/g, '^$1')
    .replace(/[{}]/g, '')
    .trim()
    .replace(/\s*([*/^])\s*/g, '$1')
    .replace(/\s+/g, '*')
}

const GREEK = new Set([
  'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta',
  'iota', 'kappa', 'lambda', 'mu', 'nu', 'xi', 'rho', 'varrho', 'sigma', 'tau', 'upsilon',
  'phi', 'varphi', 'chi', 'psi', 'omega', 'Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Sigma',
  'Upsilon', 'Phi', 'Psi', 'Omega', 'ell', 'hbar'
])

/** The inverses of the functions that `\sin^{-1}` names: arcsin and the like. */
const INVERSES: Partial<Record<FunctionName, FunctionName>> = { sin: 'arcsin', cos: 'arccos', tan: 'arctan' }

/** Whether an exponent is -1, as in `\sin^{-1}`. */
function isMinusOne(exponent: Expr): boolean {
  if (exponent.kind === 'number') return exponent.value === -1
  return exponent.kind === 'negate' && exponent.operand.kind === 'number' && exponent.operand.value === 1
}

/** A letter, a Greek letter or π: what may follow a number in `\sin 2\theta` or `\cos 2\pi f t`. */
function isLetter(token: string): boolean {
  return /^\p{L}$/u.test(token) || (token.startsWith('\\') && (GREEK.has(token.slice(1)) || token === '\\pi'))
}

/** Commands that put an accent or a typeface on the symbol after them. */
const ACCENTS = new Set([
  '\\vec', '\\hat', '\\bar', '\\dot', '\\ddot', '\\tilde', '\\mathbf', '\\boldsymbol', '\\bm',
  '\\mathcal', '\\overline', '\\widehat', '\\mathit', '\\mathsf'
])

/** Commands that only change spacing or sizes. */
const IGNORED = new Set([
  '\\left', '\\right', '\\big', '\\Big', '\\bigg', '\\Bigg', '\\bigl', '\\bigr', '\\Bigl', '\\Bigr',
  '\\,', '\\;', '\\:', '\\!', '\\ ', '\\quad', '\\qquad', '\\displaystyle', '\\limits'
])

/** The structure reader must preserve the bar even across TeX spacing commands. */
export function endsInDecimal(source: string): boolean {
  const tokens = tokenize(source).filter((token) => !IGNORED.has(token.text))
  let i = tokens.length - 1
  while (i >= 0 && /^\d$/.test(tokens[i].text)) i--
  return tokens[i]?.text === '.'
}

/** Pasted operators have the same arithmetic and vector semantics as their TeX spellings. */
function arithmeticTokens(latex: string): Token[] {
  const tokens = canonicalize(tokenize(latex)).filter((token) => !IGNORED.has(token.text))
  for (const token of tokens) {
    if (token.text === '×') token.text = '\\times'
    if (token.text === '÷') token.text = '\\div'
    if (token.text === '−') token.text = '-'
  }
  return tokens
}

class AmbiguousMixedNumber extends ParseError {
  constructor(readonly mixed: MixedNumber | 'gap') {
    super('ambiguous mixed number', 'ambiguousMixedNumber')
  }
}

/** Only offer edits for a literal the parser actually reached, at its original source offsets. */
export function findMixedNumber(latex: string): MixedNumber | null {
  if (expandMacros(latex) !== latex) return null
  try {
    parseRelation(latex)
  } catch (error) {
    if (!(error instanceof ParseError)) throw error
    if (error instanceof AmbiguousMixedNumber && error.mixed !== 'gap') return error.mixed
  }
  return null
}

const OPEN = new Map([
  ['(', ')'],
  ['[', ']'],
  ['\\lbrack', '\\rbrack'],
  ['\\{', '\\}'],
  ['\\lparen', '\\rparen']
])

const ABS = new Map([
  ['|', '|'],
  ['\\lvert', '\\rvert'],
  ['\\vert', '\\vert'],
  ['\\lVert', '\\rVert'],
  ['\\|', '\\|']
])

const RELATIONS = new Set(['=', '\\approx', '\\equiv', '<', '>', '\\le', '\\leq', '\\ge', '\\geq', '\\neq', '\\ne'])

const INTEGRALS = new Set(['\\int', '\\iint', '\\iiint', '\\oint', '\\oiint'])
const ELLIPSES = new Set(['\\cdots', '\\dots', '\\ldots'])

/** The names of `\\operatorname{…}` that are functions numbers can stand in for. */
const OPERATORS = new Map<string, FunctionName>([
  ['Re', 're'],
  ['Im', 'im'],
  ['re', 're'],
  ['im', 'im'],
  ['Arg', 'Arg'],
  ['arg', 'arg'],
  ['Log', 'Log'],
  ['ln', 'ln'],
  ['sgn', 'sgn'],
  ['sign', 'sgn'],
  ['exp', 'exp']
])

/** How the parser reads what it may read in more than one way. */
export interface ParseOptions {
  /**
   * The symbols that are functions where brackets follow them, as `F` in
   * `F(n-1)`. When given, a symbol not in it is multiplied by the brackets
   * that follow it, whatever they hold; when left out, brackets that hold
   * only symbols, as `(t)` in `x(t)`, say what the symbol depends on and
   * are passed over.
   */
  functions?: ReadonlySet<string>
  /** Told of each symbol that brackets follow but that is not in `functions`, which might be a function. */
  applicable?: (name: string) => void
}

function endsInUnit(expr: Expr): boolean {
  const last = expr.kind === 'multiply' ? expr.right : expr
  return last.kind === 'unit' || (last.kind === 'power' && last.base.kind === 'unit')
}

class Parser {
  private index = 0
  private readonly tokens: Token[]
  /** The math with the user's own commands written out: what the tokens' places are in. */
  private readonly source: string
  /** The bars that close the absolute values the parser is inside, innermost last. */
  private readonly bars: string[] = []

  constructor(
    latex: string,
    /** The symbols the formula declares, as token texts, longest first. */
    private readonly symbols: readonly string[][],
    private readonly options: ParseOptions = {}
  ) {
    // Arguments without braces get braces, so that `x^2` and `x^{2}` read alike.
    // The user's own commands from the settings are written out first.
    this.source = expandMacros(latex)
    this.tokens = arithmeticTokens(this.source)
  }

  private peek(offset = 0): string | undefined {
    return this.tokens[this.index + offset]?.text
  }

  private next(): string {
    const token = this.tokens[this.index++]
    if (!token) throw new ParseError('unexpected end')
    return token.text
  }

  private expect(text: string): void {
    const token = this.next()
    if (token !== text) throw new ParseError(`expected ${text}, found ${token}`)
  }

  atEnd(): boolean {
    return this.index >= this.tokens.length
  }

  /** The relations between the sides, such as `=` or `\\le`. */
  readonly relations: string[] = []

  /** Sides of an equation, split at `=` and the other relations. */
  sides(): Expr[] {
    const sides = [this.expression()]
    for (;;) {
      // A definition, `k := 2a`, says what `k = 2a` says.
      if (this.peek() === ':' && this.peek(1) === '=') {
        this.next()
        this.next()
        this.relations.push('=')
      } else if (this.peek() !== undefined && RELATIONS.has(this.peek() as string)) {
        this.relations.push(this.next())
      } else {
        break
      }
      sides.push(this.expression())
    }
    if (!this.atEnd()) throw new ParseError(`unexpected ${this.peek()}`, this.peek())
    return sides
  }

  /** How many integrals the parser is inside, whose `d x` ends the integrand. */
  private integrals = 0

  /** Whether a differential such as `dx`, `d\\vec{A}` or `\\mathrm{d}V` starts here, inside an integral. */
  private atDifferential(offset = 0): boolean {
    if (this.integrals === 0 || !this.isD(offset)) return false
    const after = this.peek(offset + (this.peek(offset) === '\\mathrm' ? 4 : 1))
    return after !== undefined && (/^\p{L}$/u.test(after) || ACCENTS.has(after) || (after.startsWith('\\') && GREEK.has(after.slice(1))))
  }

  private integral(): Expr {
    // Limits say nothing about the unit, but give the integral a value.
    const limits: { lower?: Expr; upper?: Expr } = {}
    let limited = 0
    while (this.peek() === '_' || this.peek() === '^') {
      const which = this.next() === '_' ? 'lower' : 'upper'
      limited++
      const start = this.index
      try {
        limits[which] = this.group()
      } catch (error) {
        if (!(error instanceof ParseError)) throw error
        this.index = start
        this.skipGroup()
      }
    }
    this.integrals++
    let integrand: Expr = { kind: 'number', value: 1 }
    if (!this.atDifferential()) integrand = this.expression()
    if (this.peek() === '\\cdot' && this.atDifferential(1)) this.next()
    const over: Expr[] = []
    while (this.atDifferential()) {
      this.skipD()
      this.integrals--
      over.push(this.postfix())
      this.integrals++
    }
    this.integrals--
    if (over.length === 0) throw new ParseError('an integral without dx')
    const definite = limited === 2 && limits.lower && limits.upper && over.length === 1 && over[0].kind === 'symbol'
    return definite ? { kind: 'integral', integrand, over, lower: limits.lower, upper: limits.upper } : { kind: 'integral', integrand, over }
  }

  /** What is inside a brace group. */
  private group(): Expr {
    this.expect('{')
    const inside = this.expression()
    this.expect('}')
    return inside
  }

  expression(): Expr {
    let left = this.term()
    for (;;) {
      const token = this.peek()
      if (token === '+' && ELLIPSES.has(this.peek(1) ?? '')) {
        // `a + b + \\cdots`: the terms left out are like the others.
        this.index += 2
      } else if (token === '+') {
        this.next()
        left = { kind: 'add', left, right: this.term() }
      } else if (token === '-') {
        this.next()
        left = { kind: 'subtract', left, right: this.term() }
      } else if (token === '\\pm' || token === '\\mp') {
        throw new ParseError('± has two values')
      } else {
        return left
      }
    }
  }

  private startsFactor(token: string | undefined): boolean {
    if (token === undefined || token === this.bars[this.bars.length - 1]) return false
    if (/^[0-9.]$/.test(token) || /^\p{L}$/u.test(token)) return true
    if (OPEN.has(token) || ABS.has(token) || token === '{') return true
    if (!token.startsWith('\\')) return false
    const name = token.slice(1)
    return (
      GREEK.has(name) ||
      ACCENTS.has(token) ||
      (FUNCTIONS as readonly string[]).includes(name) ||
      ['frac', 'dfrac', 'tfrac', 'sqrt', 'pi', 'partial', 'mathrm', 'text', 'sum', 'prod', 'nabla', 'operatorname', 'Re', 'Im'].includes(name) ||
      INTEGRALS.has(token)
    )
  }

  private term(): Expr {
    let left = this.unary()
    for (;;) {
      const token = this.peek()
      if (this.atDifferential() || (token === '\\cdot' && this.atDifferential(1))) return left
      if (token === '\\cdot' || token === '\\times' || token === '*') {
        this.next()
        const op = token === '\\cdot' ? 'dot' : token === '\\times' ? 'cross' : undefined
        left = { kind: 'multiply', left, right: this.unary(), ...(op ? { op } : {}) }
      } else if (token === '/' || token === '\\div') {
        this.next()
        // 18 km / 3 h divides two quantities. A pure coefficient such as
        // 1/2 m, a parenthesized divisor or an explicit product keeps its grouping.
        const scalar = /^[0-9.]$/.test(this.peek(this.peek() === '-' || this.peek() === '+' ? 1 : 0) ?? '')
        let right = this.unary()
        while (scalar && endsInUnit(left) && (this.peek() === '\\mathrm' || this.peek() === '\\text')) {
          const before = this.index
          const unit = this.power()
          if (endsInUnit(unit)) right = { kind: 'multiply', left: right, right: unit }
          else {
            this.index = before
            break
          }
        }
        left = { kind: 'divide', left, right }
      } else if (this.startsFactor(token)) {
        left = { kind: 'multiply', left, right: this.power() }
      } else {
        return left
      }
    }
  }

  private unary(): Expr {
    if (this.peek() === '-') {
      this.next()
      return { kind: 'negate', operand: this.unary() }
    }
    if (this.peek() === '+') {
      this.next()
      return this.unary()
    }
    return this.power()
  }

  private power(): Expr {
    let base = this.postfix()
    for (;;) {
      if (this.takeDegrees()) {
        base = { kind: 'multiply', left: base, right: { kind: 'divide', left: { kind: 'constant', name: 'pi' }, right: { kind: 'number', value: 180 } } }
      } else if (this.peek() === '\\%') {
        // The escaped TeX percent is an exact scale factor, including on a group.
        this.next()
        base = { kind: 'divide', left: base, right: { kind: 'number', value: 100 } }
      } else if (this.peek() === '^') {
        this.next()
        base = { kind: 'power', base, exponent: this.group() }
      } else {
        return base
      }
    }
  }

  /** Consumes the degree sign of an angle, leaving temperatures such as 25^\circ C or 77\degree\mathrm{F} alone. */
  private takeDegrees(): boolean {
    let length: number
    if (this.peek() === '\\degree') length = 1
    else if (this.peek() === '^' && this.peek(1) === '{' && this.peek(2) === '\\circ' && this.peek(3) === '}') length = 4
    else return false

    const after = this.peek(length)
    const scale = (token: string | undefined): boolean => token === 'C' || token === 'F'
    if (scale(after)) return false
    if (after === '\\mathrm' || after === '\\text' || after === '\\textrm' || after === '\\rm') {
      const next = this.peek(length + 1)
      if (scale(next) || (next === '{' && scale(this.peek(length + 2)))) return false
    }
    this.index += length
    return true
  }

  private postfix(): Expr {
    let operand = this.primary()
    while (this.peek() === '!') {
      this.next()
      operand = { kind: 'factorial', operand }
    }
    return operand
  }

  private number(): Expr {
    const mixed = mixedNumberAt(this.source, this.tokens, this.index)
    if (mixed) throw new AmbiguousMixedNumber(mixed)
    let text = ''
    while (this.peek() !== undefined && /^[0-9.]$/.test(this.peek() as string)) text += this.next()
    const value = Number(text)
    if (!Number.isFinite(value) && text !== '.') throw new ParseError('bad number', text)
    const repeat = repeatingDecimal(text, this.tokens, this.index)
    if (repeat === 'invalid') throw new ParseError('bad repeating decimal', this.peek())
    if (repeat) {
      this.index = repeat.end
      const left: Expr = { kind: 'number', value: repeat.numerator }
      return repeat.denominator === 1 ? left : { kind: 'divide', left, right: { kind: 'number', value: repeat.denominator } }
    }
    if (text === '.') throw new ParseError(`bad number ${text}`)
    return { kind: 'number', value, text }
  }

  /** A declared symbol starting here, longest first. */
  private declared(): string | null {
    for (const texts of this.symbols) {
      const after = this.peek(texts.length)
      // `\\omega_{1}` or `V''` is another symbol than `\\omega` or `V`.
      if (after === '_' || after === "'") continue
      if (texts.every((text, offset) => this.peek(offset) === text)) {
        this.index += texts.length
        return texts.join(' ')
      }
    }
    return null
  }

  /**
   * Skips what says which variables a symbol depends on, as `(t)` in
   * `x(t)` or `(1/u)` in `F(1/u)`: brackets right after a symbol that hold
   * only symbols, numbers, commas and slashes. `m(a + b)` is a product.
   */
  private skipArguments(): void {
    if (this.peek() !== '(') return
    let end = this.index + 1
    while (this.peek(end - this.index) !== undefined && this.peek(end - this.index) !== ')') {
      const token = this.peek(end - this.index) as string
      const plain =
        /^[\p{L}0-9,/_{}'.]$/u.test(token) || (token.startsWith('\\') && GREEK.has(token.slice(1)))
      if (!plain) return
      end++
    }
    if (this.peek(end - this.index) === ')' && end > this.index + 1) this.index = end + 1
  }

  private primary(): Expr {
    const declared = this.declared()
    if (declared !== null) return this.applied(declared)
    const token = this.peek()
    if (token === undefined) throw new ParseError('unexpected end')
    if (/^[0-9.]$/.test(token)) return this.number()
    if (token === '{') return this.group()
    if (OPEN.has(token)) {
      this.next()
      const inside = this.expression()
      this.expect(OPEN.get(token) as string)
      return inside
    }
    if (ABS.has(token)) {
      this.next()
      this.bars.push(ABS.get(token) as string)
      const inside = this.expression()
      this.bars.pop()
      this.expect(ABS.get(token) as string)
      return { kind: 'call', fn: 'abs', argument: inside }
    }
    if (token === '\\frac' || token === '\\dfrac' || token === '\\tfrac') {
      this.next()
      return this.fraction()
    }
    if (token === '\\sqrt') {
      this.next()
      let index: Expr = { kind: 'number', value: 2 }
      if (this.peek() === '[') {
        this.next()
        index = this.expression()
        this.expect(']')
      }
      return { kind: 'root', index, radicand: this.group() }
    }
    if (INTEGRALS.has(token)) {
      this.next()
      return this.integral()
    }
    if (token === '\\sum' || token === '\\prod') {
      this.next()
      return this.sum(token === '\\prod')
    }
    if (token === '\\nabla') {
      this.next()
      if (this.peek() === '\\cdot' || this.peek() === '\\times') this.next()
      return { kind: 'nabla', operand: this.power() }
    }
    if (token === '\\pi') {
      this.next()
      return { kind: 'constant', name: 'pi' }
    }
    if ((token === '\\mathrm' || token === '\\text') && this.peek(1) === '{') return this.unit()
    if (token === 'e' && this.peek(1) !== '_') {
      this.next()
      return { kind: 'constant', name: 'e' }
    }
    const fn = token.startsWith('\\') ? token.slice(1) : ''
    if ((FUNCTIONS as readonly string[]).includes(fn)) {
      this.next()
      return this.call(fn as FunctionName)
    }
    if (token === '\\Re' || token === '\\Im') {
      this.next()
      return this.call(token === '\\Re' ? 're' : 'im')
    }
    if (token === '\\operatorname' && this.peek(1) === '{') return this.operator()
    return this.symbol()
  }

  /** A unit in upright letters, as `\mathrm{kg\cdot m/s^{2}}`, read from the LaTeX as written. */
  private unit(): Expr {
    const inText = this.next() === '\\text'
    const open = this.tokens[this.index]
    let depth = 0
    let close = this.index
    for (; close < this.tokens.length; close++) {
      const text = this.tokens[close].text
      if (text === '{') depth++
      else if (text === '}' && --depth === 0) break
    }
    if (close >= this.tokens.length) throw new ParseError('unexpected end')
    const written = this.source.slice(open.to, this.tokens[close].from)
    this.index = close + 1
    const text = unitText(written, inText)
    if (text === 'e') return { kind: 'constant', name: 'e' }
    try {
      const { dimension, factor } = parseUnitValue(text)
      return { kind: 'unit', text, factor, dimension, latex: written.trim() }
    } catch (error) {
      if (error instanceof UnitError) throw new ParseError(error.message, written.trim(), true)
      throw error
    }
  }

  /**
   * `\\operatorname{name}` and what it applies to. The operators of a
   * course that numbers can stand in for are functions, as `\\operatorname{Re}`;
   * any other, as `\\operatorname{ord}(g)`, is a symbol of its own for each
   * argument, so that a step that writes it the same way on both sides can
   * still be checked, and one that needs to know what it does is not.
   */
  private operator(): Expr {
    this.next()
    this.expect('{')
    let name = ''
    while (this.peek() !== undefined && this.peek() !== '}') name += this.next()
    this.expect('}')
    const known = OPERATORS.get(name)
    if (known) return this.call(known)
    // `\\operatorname{Id}` on its own, as in `S + \\operatorname{Id}`, is a map, not a number.
    if (!this.startsFactor(this.peek())) {
      throw new ParseError('unknown function', `\\operatorname{${name}}`)
    }
    const from = this.index
    this.power()
    const argument = this.tokens
      .slice(from, this.index)
      .map((token) => token.text)
      .join(' ')
    return { kind: 'symbol', name: `\\operatorname{${name}} ${argument}`.trim() }
  }

  /** A function and its argument: in brackets, or the factors that follow. */
  private call(named: FunctionName): Expr {
    let fn = named
    // \sin^{2} x is (\sin x)^2.
    let exponent: Expr | null = null
    if (this.peek() === '^') {
      this.next()
      exponent = this.group()
      // \sin^{-1} x is arcsin x, as courses write it, not 1/sin x.
      if (isMinusOne(exponent)) {
        const inverse = INVERSES[fn]
        if (!inverse) throw new ParseError(`inverse of ${fn}`)
        fn = inverse
        exponent = null
      }
    }
    // `\log_2 8` is ln 8 / ln 2.
    let base: Expr | null = null
    if (fn === 'log' && this.peek() === '_') {
      this.next()
      base = this.group()
      if (this.peek() === '^' && exponent === null) {
        this.next()
        exponent = this.group()
      }
    }
    // Without brackets the argument is the next factor, and the letters
    // right after a number: \sin 2x and \sin 2\theta are sin(2x) and sin(2θ),
    // but \cos\theta\, t is cos(θ)·t.
    const bracketed = this.peek() === '(' || this.peek() === '\\left'
    let argument = this.power()
    if (argument.kind === 'number') {
      while (this.peek() !== undefined && isLetter(this.peek() as string)) {
        argument = { kind: 'multiply', left: argument, right: this.power() }
      }
    }
    // `\tan^{-1}\gamma b` is meant as arctan(γb) as often as arctan(γ)·b.
    if (fn !== named && !bracketed && this.peek() !== undefined && isLetter(this.peek() as string)) {
      throw new ParseError(`argument of ${fn}`)
    }
    const call: Expr = base
      ? { kind: 'divide', left: { kind: 'call', fn: 'ln', argument }, right: { kind: 'call', fn: 'ln', argument: base } }
      : { kind: 'call', fn, argument }
    return exponent ? { kind: 'power', base: call, exponent } : call
  }

  /** `\sum_{k=1}^{n} a` or `\prod`, after the sign: bounds that are not an index from a number to another, as `_{i \in S}`, are skipped. */
  private sum(product: boolean): Expr {
    let index: Expr | undefined
    let lower: Expr | undefined
    let upper: Expr | undefined
    while (this.peek() === '_' || this.peek() === '^') {
      const under = this.next() === '_'
      const start = this.index
      try {
        if (under) {
          this.expect('{')
          const variable = this.postfix()
          if (variable.kind !== 'symbol') throw new ParseError('index of a sum')
          this.expect('=')
          lower = this.expression()
          this.expect('}')
          index = variable
        } else {
          upper = this.group()
        }
      } catch (error) {
        if (!(error instanceof ParseError)) throw error
        this.index = start
        this.skipGroup()
      }
    }
    const term = this.term()
    const bounded = index && lower && upper ? { index, lower, upper } : {}
    return { kind: 'sum', term, ...(product ? { product: true as const } : {}), ...bounded }
  }

  /** `\frac{a}{b}`, which may be a derivative such as `\frac{dv}{dt}` or `\frac{d}{dx} f`. */
  private fraction(): Expr {
    const start = this.index
    try {
      const derivative = this.tryDerivative()
      if (derivative) return derivative
    } catch (error) {
      if (!(error instanceof ParseError)) throw error
    }
    this.index = start
    const numerator = this.group()
    const denominator = this.group()
    return { kind: 'divide', left: numerator, right: denominator }
  }

  private isD(offset = 0): boolean {
    const token = this.peek(offset)
    if (token === 'd' || token === '\\partial') return true
    return token === '\\mathrm' && this.peek(offset + 1) === '{' && this.peek(offset + 2) === 'd' && this.peek(offset + 3) === '}'
  }

  private skipD(): void {
    if (this.next() === '\\mathrm') this.index += 3
  }

  /** An exponent such as `^{2}` after a `d`, as the order of a derivative. */
  private order(): number {
    if (this.peek() !== '^') return 1
    this.next()
    const exponent = this.group()
    if (exponent.kind !== 'number') throw new ParseError('order of a derivative')
    return exponent.value
  }

  private tryDerivative(): Expr | null {
    if (this.peek() !== '{' || !this.isD(1)) return null
    this.next()
    const partial = this.peek() === '\\partial'
    this.skipD()
    const order = this.order()
    // `\frac{d}{dx} f` or `\frac{dy}{dx}`.
    let of: Expr | null = null
    if (this.peek() !== '}') {
      of = this.expression()
    }
    this.expect('}')
    this.expect('{')
    if (!this.isD()) return null
    this.skipD()
    const by = this.postfix()
    this.order()
    this.expect('}')
    if (of === null) of = this.power()
    return partial ? { kind: 'derivative', of, by, order, partial } : { kind: 'derivative', of, by, order }
  }

  /** A symbol: a letter or a Greek letter, maybe accented, with a subscript and primes. */
  private symbol(): Expr {
    const start = this.index
    const token = this.next()
    if (ACCENTS.has(token)) {
      this.skipGroup()
    } else if (!(/^\p{L}$/u.test(token) || (token.startsWith('\\') && GREEK.has(token.slice(1))))) {
      throw new ParseError(`unexpected ${token}`, token)
    }
    if (this.peek() === '_') {
      this.next()
      this.skipGroup()
    }
    while (this.peek() === "'") this.next()
    const name = this.tokens
      .slice(start, this.index)
      .map((t) => t.text)
      .join(' ')
    return this.applied(name)
  }

  /** A symbol, and the brackets after it: an argument if it is a function, or else what it depends on or a factor. */
  private applied(name: string): Expr {
    const { functions } = this.options
    if (functions === undefined) {
      this.skipArguments()
      return { kind: 'symbol', name }
    }
    if (this.peek() === '(') {
      if (functions.has(name)) {
        this.next()
        const argument = this.expression()
        this.expect(')')
        return { kind: 'apply', fn: name, argument }
      }
      this.options.applicable?.(name)
    }
    return { kind: 'symbol', name }
  }

  private skipGroup(): void {
    if (this.peek() !== '{') {
      this.next()
      return
    }
    let depth = 0
    do {
      const token = this.next()
      if (token === '{') depth++
      else if (token === '}') depth--
    } while (depth > 0)
  }
}

/** The symbol's name as the parser gives it, for looking up its value. */
export function symbolName(latex: string): string {
  return canonicalize(tokenize(latex))
    .map((token) => token.text)
    .join(' ')
}

/**
 * Reads a formula into its sides: one for an expression, two or more for
 * an equation. `symbols` are the formula's declared symbols, which win over
 * reading letters one by one, so that `\Delta x` or `v_{\text{esc}}` is one
 * symbol. Throws a ParseError for what it does not understand.
 */
export function parseFormula(latex: string, symbols: readonly string[] = []): Expr[] {
  return parseRelation(latex, symbols).sides
}

/** Like `parseFormula`, with the relations between the sides: `=`, `\\le` and so on. */
export function parseRelation(
  latex: string,
  symbols: readonly string[] = [],
  options: ParseOptions = {}
): { sides: Expr[]; relations: string[] } {
  const declared = symbols
    .map((symbol) => canonicalize(tokenize(symbol)).map((token) => token.text))
    .filter((texts) => texts.length > 0)
    .sort((a, b) => b.length - a.length)
  const parser = new Parser(latex, declared, options)
  const sides = parser.sides()
  return { sides, relations: parser.relations }
}

/** The names of the symbols an expression uses, in the order they first appear. */
export function symbolsIn(expr: Expr, found: string[] = []): string[] {
  switch (expr.kind) {
    case 'symbol':
      if (!found.includes(expr.name)) found.push(expr.name)
      break
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
      symbolsIn(expr.left, found)
      symbolsIn(expr.right, found)
      break
    case 'power':
      symbolsIn(expr.base, found)
      symbolsIn(expr.exponent, found)
      break
    case 'negate':
    case 'factorial':
      symbolsIn(expr.operand, found)
      break
    case 'call':
      symbolsIn(expr.argument, found)
      break
    case 'root':
      symbolsIn(expr.index, found)
      symbolsIn(expr.radicand, found)
      break
    case 'derivative':
      symbolsIn(expr.of, found)
      symbolsIn(expr.by, found)
      break
    case 'integral':
      if (expr.lower && expr.upper) {
        // The variable of a definite integral stands for no value outside it.
        symbolsIn(expr.lower, found)
        symbolsIn(expr.upper, found)
        const bound = symbolsIn(expr.over[0])
        for (const name of symbolsIn(expr.integrand)) {
          if (!bound.includes(name) && !found.includes(name)) found.push(name)
        }
        break
      }
      symbolsIn(expr.integrand, found)
      for (const variable of expr.over) symbolsIn(variable, found)
      break
    case 'apply':
      symbolsIn(expr.argument, found)
      break
    case 'sum':
      if (expr.index && expr.lower && expr.upper) {
        // The index of a sum with bounds stands for no value outside it.
        symbolsIn(expr.lower, found)
        symbolsIn(expr.upper, found)
        const bound = symbolsIn(expr.index)
        for (const name of symbolsIn(expr.term)) {
          if (!bound.includes(name) && !found.includes(name)) found.push(name)
        }
        break
      }
      symbolsIn(expr.term, found)
      break
    case 'nabla':
      symbolsIn(expr.operand, found)
      break
  }
  return found
}
