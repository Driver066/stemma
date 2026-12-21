import { EvalError, evaluate, evaluateValue, findRoot, isVector, solveFor } from '../formulas/evaluate'
import type { Functions, Residual, Value } from '../formulas/evaluate'
import { endsInDecimal, ParseError, parseRelation, symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import { canonicalText } from '../formulas/latex'
import { compatibleDimensions } from '../formulas/units'
import { expandMacros } from '../mathMacros'
import { permutationValue, permutationValueLatex, samePermutationValue } from '../groups'
import { PRINCIPAL, complex, conjugated, differByBranch, evaluateComplex, modulus, subtract } from './complex'
import type { Branch, Complex, ComplexContext } from './complex'
import { functionsIn, hasDerivative, namesIn, resolveDerivatives, UnknownDerivative } from './derivatives'
import type { DerivativeContext } from './derivatives'
import { isVectorName, random, randomFunction, sampleValues } from './sampling'
import { rationalText, toNumber } from '../chemistry/rational'
import { exactNumber, sameSample, scalarSample } from './sampleArithmetic'
import type { Range, Signs } from './sampling'
import { denominatorProbes } from './stepDomain'
import { inherited } from './scope'
import type { Place } from './scope'
import { relationIntent, splitMath } from './structure'
import { DIMENSIONLESS, sameDimension, scale, times } from '../formulas/unitTable'
import type { Dimension } from '../formulas/unitTable'
import type { Relation, Side, Statement } from './structure'

/**
 * Checks the working in a note, step by step, by comparing what each step
 * says is equal at random values of its symbols.
 *
 * - In `A = B = C`, the first `=` states something (a law, a definition),
 *   and the ones after it are working: `B = C` is checked.
 * - A line that starts with `=` goes on from the line before.
 * - `A \Rightarrow B` is checked: B must hold whenever A does.
 * - Definitions and results written earlier in the same section, as
 *   `k = L^2/(m\alpha)`, are used when a step needs them.
 * - Derivatives are worked out by the rules of calculus where the math
 *   says enough, as in Lagrangian mechanics (see derivatives.ts).
 * - What cannot be read or worked out with numbers, such as a proof about
 *   operators or a sum to `n`, is passed over in silence.
 */

/** A piece of math in a note. */
export interface MathItem extends Place {
  latex: string
  /** Where the math starts in the note. */
  from: number
  /** In a `[!given]` callout: definitions and assumptions, not working. */
  given: boolean
  /** Marked not to be checked. */
  ignored: boolean
  display: boolean
}

/** A value in an example: a number, a vector, or a complex number. */
export type SampleValue = number | number[] | Complex

/** The values a step was found wrong at. */
export interface Sample {
  values: [string, SampleValue][]
  left: SampleValue
  right: SampleValue
}

export type Finding =
  /** The two sides of a step are not equal. */
  | { kind: 'unequal'; from: number; to: number; sample: Sample | null; approx: boolean; sides?: [string, string]; worked?: [string, string]; arithmetic?: [string, string] }
  | { kind: 'divide-zero'; from: number; to: number }
  /** A step holds for positive values only: `names` taking a negative value breaks it. */
  | { kind: 'negative'; from: number; to: number; names: string[]; section: number }
  /** What follows `\Rightarrow` does not follow from what comes before. */
  | { kind: 'not-implied'; from: number; to: number; sample: Sample | null }
  /** `symbol = …` that may be a definition, with the range of its `=`. */
  | { kind: 'definition'; from: number; to: number; symbol: string }
  /** Complex math whose sides differ only by a choice of branch, as `\\log(zw) = \\log z + \\log w`. */
  | { kind: 'branch'; from: number; to: number }

/** Why a step was passed over, for saying so when the mouse is over it. */
export type SkipReason =
  /** Something numbers cannot stand in for, as `\\lim` or `y'`: `detail` is what was written. */
  | 'command'
  /** The math could not be read as arithmetic: `detail` is where, when known. */
  | 'unreadable'
  /** The sides use different symbols that nothing earlier ties together. */
  | 'symbols'
  /** It has `i` where it may be an index as well as the imaginary unit. */
  | 'complex'

/** A step that was not checked, and why. */
export interface Skipped {
  from: number
  to: number
  reason: SkipReason
  detail?: string
}

/** What the working of a section knows. */
interface Knowledge {
  facts: Map<string, Fact>
  ranges: Map<string, Range>
  /** Equations written so far, oldest first, as `\frac{T}{m} = \frac59 g`. */
  equations: Equation[]
  /** Symbols that had a number worked out long ago: what they are now is not known. */
  forgotten: Set<string>
  /** A hash of the math all this was read from, for caching what steps are found to be. */
  context: number
  /** Whether the section works with complex numbers: it has the imaginary unit or `\\mathbb{C}`. */
  complex: boolean
  /** The branch of `\\log`, `\\arg` and powers the section chose, as with `0 < \\arg z \\le 2\\pi`. */
  branch: Branch | null
}

interface Equation {
  left: Expr
  right: Expr
}

/** An equation that must hold, solved for `unknown`. */
interface Constraint extends Equation {
  unknown: string
}

/** How a claim is tried: with the facts of the section put in or not, and with an equation holding. */
interface Mode {
  facts: boolean
  constraint?: Constraint
}

/** A mode in which only whether the claim holds matters: two points where it fails settle it. */
const QUICK = { quick: true }

/** `x = expr`, or `F(t) = expr` for a function. */
interface Fact {
  expr: Expr
  param?: string
  /**
   * Given as `x \approx 9.8`: how closely the number holds, relative to it.
   * Steps that use it hold only as closely.
   */
  approx?: number
  /** Given in the note's Given, as `> [!given]`: a number there stays when an equation to solve names it. */
  given?: boolean
}

const SAMPLES = 8
const IMPLICATION_SAMPLES = 48
/** Complex steps get more: a wrong one may hold in most of the plane. */
const COMPLEX_SAMPLES = 16
/** How many of the latest equations a step may lean on, and how many ways of solving them are tried. */
const EQUATIONS = 12
const MAX_CONSTRAINTS = 24

/** Sides that hold what numbers cannot stand in for: series cut short, limits and the like. */
/** A permutation in cycle notation, as `(1\\,2\\,3)` or `(1~2)`: numbers apart without commas. */
const CYCLE = /\(\s*\d+(?:\s*(?:\\[,;: ]|~|\s)\s*\d+)+\s*\)/
/** Arithmetic modulo n or in a finite field, said anywhere in the math. */
const MODULAR = /\\[pb]?mod(?![a-zA-Z])|\\(?:mathrm|text|operatorname)\s*\{\s*\(?\s*mod\b|\\mathbb\s*\{\s*[ZF]\s*\}\s*(?:\/|_\s*\{?\s*(?:\d|[a-z](?![a-zA-Z])))/
const OUT_OF_REACH = /\\(cdots|ldots|dots|vdots|ddots|lim|limsup|liminf|sup|inf|max|min|det|mathcal|mathbb|mathfrak|mathsf|infty|prod|cancelto|langle|rangle|lVert|rVert|Vert|top|otimes|oplus|wedge|nabla|prime|binom|pmod|bmod|mid|circ|dagger|ast|star|bar|tilde|check|mathring|dddot|lvert|rvert)\b|\\begin\{[pbvBV]?matrix\}|\\\||\^\{?\*|\^\{?T\}?(?![a-zA-Z])/

/** An operator written with its limits under it, as `\\operatorname*{argmax}`. */
const STARRED_OPERATOR = /\\operatorname\s*\*/

/**
 * Derivatives written with primes, as `y''` or `f'(0)`, and partial
 * derivatives as subscripts of a bracket, as `(u_x)_y`: what they stand for
 * is not known. A prime on a symbol alone, as `v'`, names a symbol.
 */
const DERIVATIVE = /''|'\s*\(|\)\s*'|\}\s*'|\)\s*_/

/** A derivative written as a fraction, as `\frac{dx}{dt}` or `\frac{\partial^2 f}{\partial x^2}`: its d's are not differentials. */
const DERIVATIVE_FRACTION = /\\[dt]?frac\s*\{\s*(?:d|\\partial|\\mathrm\s*\{\s*d\s*\})[^{}]*(?:\{[^{}]*\}[^{}]*)*\}\s*\{\s*(?:d|\\partial|\\mathrm\s*\{\s*d\s*\})[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g

/** A differential written out, as `dm` or `d\theta`, outside an integral: a step with one is first order only. */
const DIFFERENTIAL = /(?<![\\a-zA-Z])d\s*(?:\\(?:alpha|beta|gamma|theta|phi|varphi|psi|omega|tau|mu|lambda|rho|sigma|vec|mathbf)|[a-zA-Z])/

/** A square bracket that is not a size of brackets: classes as `[x]`, rows as `[1\ \ 0]`. */
const BRACKET = /(?<!\\(?:left|right|big|Big|bigg|Bigg|bigl|Bigl|biggl|Biggl|bigr|Bigr|biggr|Biggr)\s*)[[\]]/

/** The zero vector, as `\vec{0}` or `\mathbf 0`: a vector space of its own. */
const ZERO_VECTOR = /\\(?:vec|mathbf|boldsymbol)\s*\{?\s*0/

/** `\times` with something other than a number on a side: a cross product of points or vectors. */
const CROSS = /(?<![\d.}]\s*)\\times|\\times(?!\s*[\d.])/

/** Names that count, as n in `\frac{1}{2n+1}`: a step that only holds for positive ones is fine. */
const INDEX = new Set(['n', 'k', 'j', 'N', '\\ell'])

/**
 * A slash before a product, as `L^2/m\\alpha` or `L/2m`: books mean `L^2/(m\\alpha)`,
 * which is not how it reads. Which is meant cannot be told.
 */
export const AMBIGUOUS_SLASH = /\/\s*(?:\d+|[a-zA-Z]|\\[a-zA-Z]+(?![a-zA-Z]))(?:_(?:\{[^}]*\}|\w))?(?:\^(?:\{[^}]*\}|\w))?\s*(?:[a-zA-Z(]|\\(?!right|cdot|times|quad|qquad|text|mathrm\b|Big|big)[a-zA-Z]+)/

/** How many pieces of math a number worked out in the working is kept for. */
const NUMBER_LIFE = 10

/** A capital letter raised to a power before brackets, as `D^n\\bigl(e^{-x} f\\bigr)`, or before sized ones: an operator. */
const OPERATOR = /(?<!\\[a-zA-Z]*)[A-Z]\s*(?:\^(?:\{[^}]*\}|\w)\s*(?:\\(?:big|Big|bigg|Bigg)l?|\\left)?|\\(?:big|Big|bigg|Bigg)l?)\s*\(/

/** A capital letter, or the identity `I` closing brackets, right before a vector: a matrix acting on it. */
const MATRIX = /(?<!\\[a-zA-Z]*)(?:[A-Z](?:_(?:\{[^}]*\}|\w))?(?:\^(?:\{[^}]*\}|\w))?|I\s*\))\s*\\(?:vec|mathbf|boldsymbol)\b/

/** A polynomial of a matrix, as `p(C)`: not a product. */
const MATRIX_POLYNOMIAL = /(?<![\\a-zA-Z])[a-z]\s*\(\s*[A-Z]\s*\)/

/** `\\log` with no base: e or 10, which the note does not say. */
const LOG = /\\log\b(?!\s*_)/

/** Words written in math. */
const TEXT = /\\(?:text|textrm|textnormal|mbox)\b/

class Unreadable extends Error {}

/** The work a step may take ran out: what it is cannot be told. */
class Exhausted extends Unreadable {}

/** How many times a step's sides may be worked out, counting the tries of solving equations. */
const BUDGET = 40000

/** One side, read with `functions` as functions; null when it cannot be read as one expression. */
function readSide(text: string, functions: ReadonlySet<string>, applicable?: (name: string) => void): Expr | null {
  try {
    const { sides, relations } = parseRelation(text, [], { functions, applicable })
    return relations.length === 0 && sides.length === 1 ? sides[0] : null
  } catch (error) {
    if (error instanceof ParseError) return null
    throw error
  }
}

/** Every subset of `names`, or only none and all when there are many. */
function readings(names: readonly string[]): Set<string>[] {
  if (names.length > 3) return [new Set(), new Set(names)]
  const all: Set<string>[] = []
  for (let mask = 0; mask < 1 << names.length; mask++) {
    all.push(new Set(names.filter((_, i) => mask & (1 << i))))
  }
  return all
}

/** The smallest number of significant digits among the decimals written, or null for none. */
function writtenDigits(texts: readonly string[]): number | null {
  let fewest: number | null = null
  for (const text of texts) {
    for (const match of text.matchAll(/\d*\.\d+/g)) {
      const digits = match[0].replace('.', '').replace(/^0+/, '').length
      if (digits > 0) fewest = fewest === null ? digits : Math.min(fewest, digits)
    }
  }
  return fewest
}

/**
 * How closely a step holds: as its numbers are written, or as an
 * approximation, or as the approximate values it uses (`carried`, the
 * loosest of them), which a power such as x^2 or x^3 makes looser.
 */
function tolerance(texts: readonly string[], approx: boolean, carried = 0): number {
  const digits = writtenDigits(texts)
  const written = digits === null ? 0 : 0.6 * 10 ** (1 - digits)
  if (carried > 0) return Math.max(5e-3, 2 * written, 3 * carried)
  return approx ? Math.max(5e-3, 2 * written) : Math.max(1e-7, written)
}

/**
 * How closely a number written as `9.8` or `300` holds, relative to it:
 * half its last digit, with the zeros that end a whole number not counted.
 * Of `9.8 \times 10^{3}`, the 9.8 tells.
 */
function precisionOf(text: string): number {
  const match = /\d*\.\d+|\d+/.exec(text)
  const value = match ? Number(match[0]) : 0
  if (!match || !(value > 0)) return 5e-3
  const [whole, decimals] = match[0].split('.')
  const step = decimals !== undefined ? 10 ** -decimals.length : 10 ** (/0*$/.exec(whole)?.[0].length ?? 0)
  return (0.5 * step) / value
}

function size(value: Value): number {
  return isVector(value) ? Math.hypot(...value) : Math.abs(value)
}

function finite(value: Value): boolean {
  return isVector(value) ? value.every(Number.isFinite) : Number.isFinite(value)
}

/** Whether two values are equal within a relative tolerance; null when they cannot be compared. */
function equal(left: Value, right: Value, tol: number): boolean | null {
  if (!finite(left) || !finite(right)) return null
  if (isVector(left) !== isVector(right)) return null
  let distance: number
  if (isVector(left) && isVector(right)) {
    const length = Math.max(left.length, right.length)
    distance = Math.hypot(...Array.from({ length }, (_, i) => (left[i] ?? 0) - (right[i] ?? 0)))
  } else {
    distance = Math.abs((left as number) - (right as number))
  }
  const scale = Math.max(size(left), size(right))
  if (scale > 1e12) return null
  return distance <= tol * scale + 1e-10
}

/** A claim about the values of some symbols: true, false, or null when it cannot be told at these values. */
type Claim = (values: Map<string, Value>, functions: Functions) => boolean | null

interface Trial {
  /** The symbols to give values to. */
  symbols: readonly string[]
  /** The functions the claim applies, by name. */
  functions: ReadonlySet<string>
  claim: Claim
  /** How many sample points, and how many must fail for the claim to be wrong. */
  samples: number
  failures: (failed: number, valid: number) => boolean
  /** A sample to show, from the values at a point where the claim failed. */
  describe?: (values: Map<string, Value>, functions: Functions) => Sample | null
}

type Verdict = { kind: 'holds' } | { kind: 'fails'; sample: Sample | null } | { kind: 'unknown' }

class Checker {
  private next: () => number

  constructor(seed: number) {
    this.next = random(seed)
  }

  private work = 0
  private exhausted = false

  /** Starts the random values and the work allowed afresh, so that a step is checked the same way wherever it is. */
  reseed(seed: number): void {
    this.next = random(seed)
    this.work = 0
    this.exhausted = false
  }

  /** A random number in [0, 1), from the same sequence as the checks'. */
  random(): number {
    return this.next()
  }

  /** Counts a working out against the budget; throws when it is spent. */
  spend(): void {
    if (++this.work > BUDGET) {
      this.exhausted = true
      throw new Exhausted()
    }
  }

  /** The symbols facts bring in, and the facts to work out, in order. */
  private closure(
    symbols: readonly string[],
    knowledge: Knowledge,
    useFacts: boolean,
    functions: ReadonlySet<string> = new Set()
  ): { base: string[]; derived: string[] } {
    const base = new Set<string>()
    const derived: string[] = []
    const visiting = new Set<string>()
    const visit = (name: string): void => {
      if (derived.includes(name) || base.has(name)) return
      const fact = useFacts ? knowledge.facts.get(name) : undefined
      if (!fact || fact.param !== undefined || visiting.has(name)) {
        base.add(name)
        return
      }
      visiting.add(name)
      for (const inner of symbolsIn(fact.expr)) visit(inner)
      visiting.delete(name)
      derived.push(name)
    }
    for (const name of symbols) visit(name)
    // Functions defined by facts bring their symbols too.
    if (useFacts) {
      // Those of a function the step calls, as V_0 of `V(x) = V_0 x^2`, take the values the section gives them:
      // first, so that another function with the same letter does not leave it to be sampled.
      const params = [...knowledge.facts].filter(([, fact]) => fact.param !== undefined)
      for (const [name, fact] of params) {
        if (functions.has(name)) for (const inner of symbolsIn(fact.expr)) if (inner !== fact.param) visit(inner)
      }
      for (const [name, fact] of params) {
        if (functions.has(name)) continue
        for (const inner of symbolsIn(fact.expr)) if (inner !== fact.param && !derived.includes(inner)) base.add(inner)
      }
    }
    return { base: [...base], derived }
  }

  private run(trial: Trial, knowledge: Knowledge, mode: Mode, signs: Signs, { quick = false } = {}): Verdict {
    const { facts: useFacts, constraint } = mode
    const symbols = constraint
      ? [...new Set([...trial.symbols, ...symbolsIn(constraint.left), ...symbolsIn(constraint.right)])]
      : trial.symbols
    const { base, derived } = this.closure(symbols, knowledge, useFacts, trial.functions)
    const sampled = constraint ? base.filter((name) => name !== constraint.unknown) : base
    let valid = 0
    let failed = 0
    let sample: Sample | null = null
    // Points where the claim cannot be told, as where a logarithm is of a
    // negative number, are made up for with more, up to three times as many.
    for (let i = 0; i < trial.samples * 3 && valid < trial.samples; i++) {
      const values = sampleValues(sampled, this.next, knowledge.ranges, signs, i)
      const functions = new Map<string, (x: number) => number>()
      for (const name of trial.functions) {
        const fact = useFacts ? knowledge.facts.get(name) : undefined
        if (fact?.param !== undefined) {
          const { expr, param } = fact
          functions.set(name, (x) => evaluate(expr, new Map(values).set(param, x), functions))
        } else {
          functions.set(name, randomFunction(this.next))
        }
      }
      const derive = (): void => {
        for (const name of derived) {
          values.set(name, evaluateValue((knowledge.facts.get(name) as Fact).expr, values, functions))
        }
      }
      // The values of the unknown that make the constraint hold, or one pass without.
      let roots: (number | null)[] = [null]
      try {
        if (constraint) {
          roots = this.roots(constraint, values, functions, derive, knowledge.ranges.get(constraint.unknown))
          if (roots.length === 0) continue
        }
      } catch (error) {
        if (error instanceof Unreadable) return { kind: 'unknown' }
        throw error
      }
      let result: boolean | null = null
      let failedAt: Map<string, Value> | null = null
      try {
        for (const root of roots) {
          if (constraint && root !== null) values.set(constraint.unknown, root)
          derive()
          this.spend()
          const at = trial.claim(values, functions)
          if (at === true) {
            result = true
            break
          }
          if (at === false && result === null) {
            result = false
            failedAt = new Map(values)
          }
        }
      } catch (error) {
        if (error instanceof EvalError || error instanceof Unreadable) return { kind: 'unknown' }
        throw error
      }
      if (result === null) continue
      valid++
      if (!result) {
        failed++
        if (quick && failed >= 2) return { kind: 'fails', sample: null }
        if (sample === null && trial.describe && failedAt) {
          try {
            sample = trial.describe(failedAt, functions)
          } catch (error) {
            if (!(error instanceof EvalError || error instanceof Unreadable)) throw error
          }
        }
      }
    }
    if (valid < 2) return { kind: 'unknown' }
    if (failed === 0) return { kind: 'holds' }
    return trial.failures(failed, valid) ? { kind: 'fails', sample } : { kind: 'holds' }
  }

  /** The values of the constraint's unknown that make it hold, near 1 and near -1, within its range. */
  private roots(
    constraint: Constraint,
    values: Map<string, Value>,
    functions: Functions,
    derive: () => void,
    range: Range | undefined
  ): number[] {
    const residual = (x: number): Residual => {
      this.spend()
      try {
        values.set(constraint.unknown, x)
        derive()
        const left = evaluateValue(constraint.left, values, functions)
        const right = evaluateValue(constraint.right, values, functions)
        if (isVector(left) || isVector(right)) throw new Unreadable()
        return { y: left - right, scale: Math.max(Math.abs(left), Math.abs(right)) }
      } catch (error) {
        if (error instanceof EvalError) return { y: NaN, scale: 1 }
        throw error
      }
    }
    // An equation that holds whatever the unknown is, as one the facts already
    // make true, says nothing about it.
    const loose = [0.37, 2.9, -1.7].every((x) => {
      const { y, scale } = residual(x)
      return Number.isFinite(y) && Math.abs(y) <= 1e-9 * Math.max(scale, 1e-12)
    })
    if (loose) return []
    const roots: number[] = []
    for (const guess of [1, -1]) {
      let root: number
      try {
        root = findRoot(residual, guess)
      } catch (error) {
        if (error instanceof EvalError) continue
        throw error
      }
      if (range?.min !== undefined && root <= range.min) continue
      if (range?.max !== undefined && root >= range.max) continue
      if (!roots.some((other) => Math.abs(other - root) <= 1e-9 * Math.max(1, Math.abs(root)))) roots.push(root)
    }
    return roots
  }

  /**
   * Ways to read a claim with an equation written earlier in the section
   * holding, as `\frac{T}{m} = \frac59 g` or `v_0^2 = \frac{GM}{R}`: the
   * equation solved for each symbol it shares with the claim.
   */
  private constrained(trial: Trial, knowledge: Knowledge): Mode[] {
    const reach = new Set(this.closure(trial.symbols, knowledge, true, trial.functions).base)
    const modes: Mode[] = []
    for (const equation of knowledge.equations.slice(-EQUATIONS).reverse()) {
      const own = this.closure([...symbolsIn(equation.left), ...symbolsIn(equation.right)], knowledge, true).base
      for (const unknown of own) {
        if (!reach.has(unknown) || isVectorName(unknown) || trial.functions.has(unknown)) continue
        modes.push({ facts: true, constraint: { left: equation.left, right: equation.right, unknown } })
      }
    }
    return modes.slice(0, MAX_CONSTRAINTS)
  }

  /**
   * Whether a claim holds: for any values, or else with the facts of the
   * section put in, or else with an earlier equation holding. When it only
   * holds for positive values, the symbols whose being negative breaks it.
   */
  judge(trial: Trial, knowledge: Knowledge, deep = true): Verdict | { kind: 'negative'; names: string[] } {
    const verdict = this.weigh(trial, knowledge, deep)
    return this.exhausted ? { kind: 'unknown' } : verdict
  }

  private weigh(trial: Trial, knowledge: Knowledge, deep: boolean): Verdict | { kind: 'negative'; names: string[] } {
    const withFacts = this.closure(trial.symbols, knowledge, true, trial.functions).derived.length > 0 ||
      [...trial.functions].some((name) => knowledge.facts.get(name)?.param !== undefined)
    const modes: Mode[] = withFacts ? [{ facts: false }, { facts: true }] : [{ facts: false }]
    // The example shown comes from the mode that knows most: with the facts put in.
    let failure: Verdict | null = null
    for (const mode of modes) {
      const verdict = this.run(trial, knowledge, mode, { kind: 'mixed' })
      if (verdict.kind === 'holds') return verdict
      if (verdict.kind === 'fails') failure = verdict
    }
    if (failure === null || !deep) return failure ?? { kind: 'unknown' }
    const constrained = this.constrained(trial, knowledge)
    for (const mode of constrained) {
      if (this.run(trial, knowledge, mode, { kind: 'mixed' }, QUICK).kind === 'holds') return { kind: 'holds' }
    }
    // An example with positive values reads more naturally, when there is one.
    let positive: Sample | null = null
    for (const mode of [...modes, ...constrained]) {
      const verdict = this.run(trial, knowledge, mode, { kind: 'positive' }, mode.constraint ? QUICK : {})
      if (verdict.kind === 'fails' && verdict.sample && !mode.constraint) positive = verdict.sample
      if (verdict.kind !== 'holds') continue
      const { base } = this.closure(trial.symbols, knowledge, mode.facts, trial.functions)
      const free = base.filter((name) => !knowledge.ranges.has(name) && !isVectorName(name) && name !== mode.constraint?.unknown)
      const names = free.filter(
        (name) => this.run(trial, knowledge, mode, { kind: 'negative', names: new Set([name]) }).kind === 'fails'
      )
      return { kind: 'negative', names: names.length > 0 ? names : free }
    }
    return positive ? { kind: 'fails', sample: positive } : failure
  }
}

/** A previously defined f(5) can be arithmetic. Leave f(x) and calls
 * with unknown parameters alone: the equality may define the function or
 * constrain a boundary value. Only substitute a numerical argument into
 * a formula in that single parameter. */
function calculationLeft(text: string, knowledge: Knowledge): Expr | null {
  const functions = new Set<string>()
  if (text.includes('(')) {
    for (const [name, fact] of knowledge.facts) {
      if (fact.param !== undefined) functions.add(name)
    }
  }
  const expr = readSide(text, functions)
  if (expr?.kind !== 'apply') return expr
  const fact = knowledge.facts.get(expr.fn)
  if (fact?.param === undefined || !exactNumber(expr.argument)) return null
  if (symbolsIn(fact.expr).some((name) => name !== fact.param)) return null
  const result = substitute(fact.expr, fact.param, expr.argument)
  return exactNumber(result) ? result : null
}

/** An equality between numbers cannot define a symbol. Conversions
 * with explicitly written units still use the measurement tolerance. */
function calculation(left: Side, right: Side, knowledge: Knowledge): boolean {
  if (!/\d/.test(left.text) || !/\d/.test(right.text)) return false
  const a = calculationLeft(left.text, knowledge)
  if (!a || symbolsIn(a).length) return false
  const b = readSide(right.text, new Set())
  if (!b || symbolsIn(b).length) return false
  if (exactNumber(a) && exactNumber(b)) return true
  return writesUnits(a, knowledge, new Set()) && writesUnits(b, knowledge, new Set()) && compatibleDimensions([a, b], [])
}

/** Treat both finite decimals and fractions as exact in bare arithmetic. */
function arithmetic(left: Side, right: Side, knowledge: Knowledge) {
  if (!/\d/.test(left.text) || !/\d/.test(right.text)) return null
  const lExpr = calculationLeft(left.text, knowledge)
  const a = lExpr && exactNumber(lExpr)
  const rExpr = a && readSide(right.text, new Set())
  const b = rExpr && exactNumber(rExpr)
  if (!a || !b) return null
  if (a.num === b.num && a.den === b.den) return { kind: 'holds' as const }
  const l = toNumber(a)
  const r = toNumber(b)
  const values: [string, string] = l === r ? [rationalText(a), rationalText(b)] : [String(l), String(r)]
  return { kind: 'arithmetic' as const, values }
}

function sideTexts(...sides: Side[]): string[] {
  return sides.map((side) => side.text)
}

/**
 * What in a side cannot be checked with numbers, as the text written, or
 * null when nothing is. The user's own commands are written out first.
 */
function outOfReachIn(written: string, complexMath = false): string | null {
  // In complex math, a bar is a conjugate and \\log the natural logarithm.
  // A degree superscript is a scale factor. A standalone circle may be composition.
  const text = (complexMath ? withConjugates(expandMacros(written)) : expandMacros(written))
    .replace(/\^\s*(?:\{\s*\\circ\s*\}|\\circ\b)/g, '')
    .replace(/\\bar(?=\s*\{?\d)/g, (bar, offset: number, source: string) => endsInDecimal(source.slice(0, offset)) ? '' : bar)
    .replace(/(\d)\s*\\%/g, '$1')
  for (const pattern of [OUT_OF_REACH, STARRED_OPERATOR, DERIVATIVE, ZERO_VECTOR, CROSS, AMBIGUOUS_SLASH, ...(complexMath ? [] : [LOG]), OPERATOR, MATRIX]) {
    const match = pattern.exec(text)
    if (!match) continue
    // Primes with what they are of, as `y''`, not `''` alone.
    if (pattern === DERIVATIVE && match[0].includes("'")) {
      const of = /(?:\\[a-zA-Z]+|[a-zA-Z])(?:_\{[^{}]*\}|_[a-zA-Z0-9])?\s*$/.exec(text.slice(0, match.index))?.[0] ?? ''
      const more = /^'*/.exec(text.slice(match.index + match[0].length))?.[0] ?? ''
      return `${of}${match[0]}${more}`.replace(/\s+/g, '').replace(/\($/, '')
    }
    return match[0].trim()
  }
  const bracket = BRACKET.exec(text.replace(/\\sqrt\s*\[[^\]]*\]/g, ''))
  if (bracket) return bracket[0]
  if (text.includes('\\int')) return null
  return DIFFERENTIAL.exec(text.replace(DERIVATIVE_FRACTION, ' '))?.[0] ?? null
}

/** Whether a side holds what cannot be checked with numbers. */
function outOfReach(text: string): boolean {
  return outOfReachIn(text) !== null
}

function plainValue(value: Value): number | number[] {
  return isVector(value) ? [...value] : value
}

/** `values` for showing, the symbols of a step only. */
function shown(values: Map<string, Value>, names: readonly string[]): [string, number | number[]][] {
  return names.filter((name) => values.has(name)).map((name) => [name, plainValue(values.get(name) as Value)])
}

/** Whether `constant` is a number and `other` holds symbols that neither facts nor ranges give values to. */
function isCondition(constant: Expr, other: Expr, knowledge: Knowledge): boolean {
  if (symbolsIn(constant).length > 0) return false
  // `r^2 + 2r + 5 = 0` asks for the r that makes it so, whatever r was before.
  if (constant.kind === 'number' && constant.value === 0 && symbolsIn(other).length > 0) return true
  const pending = [...symbolsIn(other)]
  const seen = new Set<string>()
  while (pending.length > 0) {
    const name = pending.pop() as string
    if (seen.has(name)) continue
    seen.add(name)
    const fact = knowledge.facts.get(name)
    if (fact && fact.param === undefined) pending.push(...symbolsIn(fact.expr))
    else return true
  }
  return false
}

/** The symbols `exprs` stand on once what facts say is put in: those nothing gives a value to. */
function freeSymbols(knowledge: Knowledge, ...exprs: Expr[]): Set<string> {
  const free = new Set<string>()
  const seen = new Set<string>()
  const pending = exprs.flatMap((expr) => symbolsIn(expr))
  while (pending.length > 0) {
    const name = pending.pop() as string
    if (seen.has(name)) continue
    seen.add(name)
    const fact = knowledge.facts.get(name)
    if (fact && fact.param === undefined) pending.push(...symbolsIn(fact.expr))
    else free.add(name)
  }
  return free
}

/**
 * How closely the values given as `x \approx 9.8` that `exprs` use hold,
 * themselves or through the facts they use: the loosest of them, or 0.
 */
function approximated(knowledge: Knowledge, ...exprs: Expr[]): number {
  const seen = new Set<string>()
  const pending = exprs.flatMap((expr) => symbolsIn(expr))
  let loosest = 0
  while (pending.length > 0) {
    const name = pending.pop() as string
    if (seen.has(name)) continue
    seen.add(name)
    const fact = knowledge.facts.get(name)
    if (!fact) continue
    if (fact.approx) loosest = Math.max(loosest, fact.approx)
    // A function, as f of `f(x) = c x^2` with `c \approx 0.33`: as approximate as what it is made of, but its variable.
    pending.push(...symbolsIn(fact.expr).filter((inner) => inner !== fact.param))
  }
  return loosest
}

/**
 * Whether going from `before` to `after` brings in or drops symbols that no
 * earlier equation ties to the rest, as `z = br = r/a`: the step leans on
 * something the note says in words, and cannot be checked.
 */
function swapsSymbols(knowledge: Knowledge, before: Set<string>, after: Set<string>): boolean {
  const inPlay = new Set([...before, ...after])
  /** Whether an equation ties `name` to the symbols in play, and to nothing else. */
  const tied = (name: string): boolean =>
    !INDEX.has(name) &&
    !knowledge.forgotten.has(name) &&
    knowledge.equations.some((equation) => {
      // An equation that only gives a symbol its value, as `y' = \\frac{2c - s}{x^2}`, ties nothing.
      if (equation.left.kind === 'symbol') {
        const fact = knowledge.facts.get(equation.left.name)
        if (fact && fact.param === undefined && JSON.stringify(fact.expr) === JSON.stringify(equation.right)) return false
      }
      const symbols = freeSymbols(knowledge, equation.left, equation.right)
      return symbols.has(name) && [...symbols].every((other) => inPlay.has(other))
    })
  for (const [from, to] of [
    [before, after],
    [after, before]
  ]) {
    for (const name of from) if (!to.has(name) && !tied(name)) return true
  }
  return false
}

function inEquations(name: string, knowledge: Knowledge): boolean {
  return knowledge.equations.some((equation) => symbolsIn(equation.left).includes(name) || symbolsIn(equation.right).includes(name))
}

/**
 * Whether an expression has units: a unit written in it, or in the facts it
 * stands on, as `E_2 = -3.40\ \text{eV}`, that does not cancel, as it does in
 * `\frac{1\,\mathrm{m}}{1\,\mathrm{cm}}`.
 */
function carriesUnits(expr: Expr, knowledge: Knowledge): boolean {
  if (!writesUnits(expr, knowledge, new Set())) return false
  const dimension = dimensionOf(expr, knowledge, new Set())
  return dimension === null || !sameDimension(dimension, DIMENSIONLESS)
}

function writesUnits(expr: Expr, knowledge: Knowledge, seen: Set<string>): boolean {
  if (JSON.stringify(expr).includes('"kind":"unit"')) return true
  return symbolsIn(expr).some((name) => {
    const fact = knowledge.facts.get(name)
    if (!fact || seen.has(name)) return false
    seen.add(name)
    return writesUnits(fact.expr, knowledge, seen)
  })
}

/** The dimension of what is written, a symbol without units being a number; null when it cannot be told. */
function dimensionOf(expr: Expr, knowledge: Knowledge, seen: ReadonlySet<string>): Dimension | null {
  const of = (e: Expr): Dimension | null => dimensionOf(e, knowledge, seen)
  switch (expr.kind) {
    case 'unit':
      return expr.dimension
    case 'number':
    case 'constant':
      return DIMENSIONLESS
    case 'symbol': {
      const fact = knowledge.facts.get(expr.name)
      if (!fact) return DIMENSIONLESS
      if (seen.has(expr.name)) return null
      return dimensionOf(fact.expr, knowledge, new Set([...seen, expr.name]))
    }
    case 'negate':
      return of(expr.operand)
    case 'add':
    case 'subtract': {
      const [left, right] = [of(expr.left), of(expr.right)]
      return left && right && sameDimension(left, right) ? left : null
    }
    case 'multiply':
    case 'divide': {
      const [left, right] = [of(expr.left), of(expr.right)]
      return left && right ? times(left, right, expr.kind === 'divide' ? -1 : 1) : null
    }
    case 'power': {
      const base = of(expr.base)
      if (!base) return null
      if (sameDimension(base, DIMENSIONLESS)) return of(expr.exponent) && DIMENSIONLESS
      return expr.exponent.kind === 'number' ? scale(base, expr.exponent.value) : null
    }
    default:
      return null
  }
}

/** A variable written in brackets after a symbol, as `t` in `x(t)`: what the symbol is a function of. */
const VARIABLE = /(?:[a-zA-Z}]|\\[a-zA-Z]+)\s*(?:\\left\s*)?\(\s*([a-zA-Z]|\\[a-zA-Z]+)\s*(?:\\right\s*)?\)/g

/** What working out the derivatives of a step needs to know: the facts, and the symbols written. */
function derivativeContext(knowledge: Knowledge, sides: Expr[], text: string): DerivativeContext {
  const names = namesIn(...sides)
  // What the section defined counts as written, as `\ddot x` after `\ddot x = -\omega^2 x`.
  for (const [name, fact] of knowledge.facts) {
    names.add(name)
    for (const each of symbolsIn(fact.expr)) names.add(each)
  }
  const variables = new Set([...text.matchAll(VARIABLE)].map((match) => match[1]))
  return { facts: knowledge.facts, names, variables }
}

/** Checks one step: whether `left` and `right` are equal. */
function checkStep(checker: Checker, knowledge: Knowledge, left: Side, right: Side, relation: Relation, whole: string, significant: boolean) {
  if (relation !== '=' && relation !== ':=' && relation !== '\\approx') return null
  if (relation === '=' && !significant) {
    const exact = arithmetic(left, right, knowledge)
    if (exact) return exact
  }
  // `\pm \frac{\sqrt{6}}{2} \approx \pm 1.225`: both sides with the same sign hold with each sign, read as written,
  // so that `\pm 1 + 2 = \pm 3` is wrong for the minus.
  const [leftSign, rightSign] = [signOf(left.text), signOf(right.text)]
  if (leftSign.sign === null || leftSign.sign !== rightSign.sign) return checkPlainStep(checker, knowledge, left, right, relation, whole)
  const plus = checkPlainStep(checker, knowledge, { ...left, text: leftSign.text }, { ...right, text: rightSign.text }, relation, whole)
  const minus = checkPlainStep(checker, knowledge, { ...left, text: withMinus(left.text) }, { ...right, text: withMinus(right.text) }, relation, whole)
  if (plus?.kind === 'fails') return plus
  if (minus?.kind === 'fails') return minus
  return plus?.kind === 'holds' ? minus : plus
}

/**
 * Derivatives written with primes of functions the section defines, as `V''(r_c)` after `V(r) = c r^4`: each as a
 * function of its own, worked out from the definition, by the names they are read as. Null when there are none.
 */
function primedFunctions(texts: readonly string[], knowledge: Knowledge): Map<string, Fact> | null {
  const noted = new Set<string>()
  for (const text of texts) readSide(text, new Set(), (name) => noted.add(name))
  const found = new Map<string, Fact>()
  for (const name of noted) {
    const primes = /^(.*?)((?:\s*')+)$/.exec(name)
    if (!primes) continue
    const base = primes[1].trim()
    const order = (primes[2].match(/'/g) ?? []).length
    const fact = knowledge.facts.get(base)
    // One that cannot be read so, as y' of `y'(0) = 1` with y not given, leaves them all as they were.
    if (order > 3 || fact?.param === undefined || !knownFunction(base, knowledge)) return null
    const by: Expr = { kind: 'symbol', name: fact.param }
    try {
      const expr = resolveDerivatives({ kind: 'derivative', of: fact.expr, by, order, partial: true }, derivativeContext(knowledge, [fact.expr], ''))
      // As approximate as the function, whose given values the derivative has put in: `c \approx 0.33` of `f(x) = c x^2`.
      const approx = Math.max(fact.approx ?? 0, approximated(knowledge, fact.expr))
      found.set(name, { ...fact, expr, ...(approx > 0 ? { approx } : {}) })
    } catch (error) {
      if (!(error instanceof UnknownDerivative)) throw error
      return null
    }
  }
  return found.size > 0 ? found : null
}

/** `text` without the primes before brackets, as of `V''(r_c)`, once primedFunctions has read them all. */
function unprimed(text: string): string {
  return text.replace(/'+(?=\s*\()/g, '')
}

/** Checks one step without a sign before both sides: whether `left` and `right` are equal. */
function checkPlainStep(checker: Checker, knowledge: Knowledge, left: Side, right: Side, relation: Relation, whole: string) {
  const complexMath = isComplexMath(`${left.text} ${right.text}`, knowledge, whole)
  // `V''(r_c)` of a function the section defines is its derivative there: read so, the primes before its brackets are no bar.
  const primedFacts = DERIVATIVE.test(`${left.text} ${right.text}`) ? primedFunctions([left.text, right.text], knowledge) : null
  if (primedFacts) knowledge = { ...knowledge, facts: new Map([...knowledge.facts, ...primedFacts]) }
  const reachable = (text: string): string => (primedFacts ? unprimed(text) : text)
  const reach = outOfReachIn(reachable(left.text), complexMath) ?? outOfReachIn(reachable(right.text), complexMath)
  if (reach !== null) return skip('command', reach)
  // A symbol on its own that nothing gives a value to names what is on the other side, as `K_{max}`.
  // Such a step could only hold by chance.
  for (const [side, other] of [
    [left, right],
    [right, left]
  ]) {
    const alone = readSide(side.text, new Set())
    if (alone?.kind !== 'symbol' || knowledge.facts.has(alone.name) || inEquations(alone.name, knowledge)) continue
    const rest = readSide(other.text, new Set(), () => {})
    if (!rest || !symbolsIn(rest).includes(alone.name)) return null
  }
  if (complexMath) return checkComplexStep(checker, knowledge, left, right, relation)
  const applicable = new Set<string>()
  const note = (name: string): void => void applicable.add(name)
  if (readSide(left.text, new Set(), note) === null || readSide(right.text, new Set(), note) === null) {
    // It may still read with some symbols as functions.
    applicable.clear()
  }
  // The sides as they read without functions: what each stands on.
  let plainLeft = readSide(left.text, new Set(), () => {})
  let plainRight = readSide(right.text, new Set(), () => {})
  // As closely as its numbers are written, and the approximate values it uses hold.
  const plain = [plainLeft, plainRight].filter((side): side is Expr => side !== null)
  const tol = tolerance(sideTexts(left, right), relation === '\\approx', approximated(knowledge, ...plain))
  // Derivatives are worked out first: a step stands on what is left once they are.
  let resolve = (expr: Expr): Expr => expr
  if ((plainLeft && hasDerivative(plainLeft)) || (plainRight && hasDerivative(plainRight))) {
    if (!plainLeft || !plainRight) return null
    const context = derivativeContext(knowledge, [plainLeft, plainRight], `${left.text} ${right.text}`)
    const functions = functionsIn(plainRight, functionsIn(plainLeft))
    resolve = (expr) => resolveDerivatives(expr, context, functions)
    try {
      plainLeft = resolve(plainLeft)
      plainRight = resolve(plainRight)
    } catch (error) {
      if (error instanceof UnknownDerivative) return null
      throw error
    }
  }
  if (plainLeft && plainRight) {
    // `-\frac{13.6}{4} = -3.40\ \text{eV}`: a side without units has them in the head of the writer.
    if (carriesUnits(plainLeft, knowledge) !== carriesUnits(plainRight, knowledge)) return null
    // Functions the section defines, as V of `V(x) = V_0 x^2`, called: what the sides stand on once read as calls.
    const defined = new Set([...applicable].filter((name) => knownFunction(name, knowledge)))
    const called = defined.size > 0 ? [readSide(left.text, defined), readSide(right.text, defined)] : []
    const [standLeft, standRight] = called[0] && called[1] ? [called[0], called[1]] : [plainLeft, plainRight]
    const before = freeSymbols(knowledge, standLeft)
    const after = freeSymbols(knowledge, standRight)
    if (swapsSymbols(knowledge, before, after)) return skip('symbols')
    // `A'` where A is given, as `A = x`: its derivative, which is not worked out.
    // Not one worked out above, as `V''(r_c)`.
    const primed = (name: string): boolean => name.endsWith("'") && !primedFacts?.has(name) && knowledge.facts.has(name.replace(/[\s']+$/, ''))
    if ([...symbolsIn(plainLeft), ...symbolsIn(plainRight)].some(primed)) return null
    // `\approx` between expressions is an approximation that holds when something is small:
    // only an approximate number is checked.
    if (relation === '\\approx' && before.size > 0 && after.size > 0) return null
  }
  let result: ReturnType<Checker['judge']> = { kind: 'unknown' }
  /** Whether some way of reading the step could not be told: then it is not marked. */
  let undecided = false
  let read = false
  // A function the section defines in full, called, is read as that function: not as a product, which has no value.
  const definedFunctions = [...applicable].filter((name) => knownFunction(name, knowledge))
  for (const functions of readings([...applicable])) {
    if (definedFunctions.some((name) => !functions.has(name))) continue
    let l = readSide(left.text, functions)
    let r = readSide(right.text, functions)
    if (!l || !r) continue
    read = true
    try {
      l = resolve(l)
      r = resolve(r)
    } catch (error) {
      if (!(error instanceof UnknownDerivative)) throw error
      undecided = true
      continue
    }
    const symbols = [...new Set([...symbolsIn(l), ...symbolsIn(r)])]
    // A name cannot be a function and a number at once, as m in `m(u \ln\frac{M}{m})`.
    if (symbols.some((name) => functions.has(name))) {
      // `(q + r)(f) = q(f) + r(f)` adds functions: whether that holds cannot be told.
      // `mg(\\sin\\theta + 1)` is only a product.
      const texts = left.text + ' ' + right.text
      // `D\\bigl(e^{-x} f\\bigr)`: a capital letter before brackets is an operator.
      if ([...functions].some((name) => /^[A-Z]$/.test(name))) undecided = true
      if ([...functions].some((name) => /^[a-zA-Z]$/.test(name) && new RegExp(`(?<![\\\\a-zA-Z])${name}\\s*\\(\\s*[a-zA-Z]\\s*\\)`).test(texts))) undecided = true
      continue
    }
    // The imaginary unit: complex values are not checked yet.
    if (symbols.includes('i')) return skip('complex')
    const trial: Trial = {
      symbols,
      functions,
      samples: SAMPLES,
      failures: (failed, valid) => failed >= 2 && failed * 2 >= valid,
      claim: (values, fns) => equal(evaluateValue(l, values, fns), evaluateValue(r, values, fns), tol),
      describe: (values, fns) => ({
        values: shown(values, symbols),
        left: plainValue(evaluateValue(l, values, fns)),
        right: plainValue(evaluateValue(r, values, fns))
      })
    }
    // A function the note names but does not define, and a condition such as
    // `y(0) = 0`, can only be found to hold as they are: see below.
    const madeUp = [...functions].some((name) => knowledge.facts.get(name)?.param === undefined)
    const condition = isCondition(l, r, knowledge) || isCondition(r, l, knowledge)
    const verdict = checker.judge(trial, knowledge, !madeUp && !condition)
    if (verdict.kind === 'holds') return verdict
    // A function the note names but does not define, as L in `L_3(53) = L_6(18)`,
    // is a made-up one here: that it does not come out equal says nothing.
    if (verdict.kind === 'unknown' || madeUp) {
      undecided = true
      continue
    }
    // `y(0) = 0` or `2C_2 = 0`: a number on one side, and on the other symbols
    // nothing gives values to. That is a condition the note states, not a step.
    if (condition) {
      undecided = true
      continue
    }
    if (result.kind === 'unknown' || (result.kind === 'fails' && verdict.kind === 'negative')) result = verdict
  }
  if (!read) return skip('unreadable', unreadablePart(left.text) ?? unreadablePart(right.text))
  return undecided ? null : result
}

// ------------------------------------------------------------ Complex numbers

/** `i` as a symbol of its own, as in `2i`, `iy` or `i\\sin`: the imaginary unit, unless it is an index. */
const IMAGINARY = /(?<![\\a-zA-Z])i/
/** Words in math, whose letters are not symbols. */
const WORDS_IN_MATH = /\\(?:text|textrm|textnormal|mbox|mathrm|operatorname|label|tag)\s*\{[^{}]*\}/g
/** `i` as an index: under a sum, in a subscript, or counted from a number. */
const INDEX_I = /\\(?:sum|prod)\b|_\s*(?:i(?![a-zA-Z])|\{[^{}]*(?<![\\a-zA-Z])i(?![a-zA-Z])[^{}]*\})|(?<![\\a-zA-Z])i\s*=\s*\d/
/** The letters complex numbers are named by: z, w, ζ, with a subscript or not. */
const COMPLEX_NAME = /^(?:z|w|\\zeta)(?: _ .*)?$/
const COMPLEX_LETTER = /(?<![\\a-zA-Z])[zw](?![a-zA-Z])|\\zeta\b/
/** A bar or line over a complex number: its conjugate. */
const CONJUGATE = /\\(?:overline|bar)\s*\{?\s*(?:[zw](?![a-zA-Z])|\\zeta\b)/
/** `\operatorname{Log}`, `\operatorname{Arg}` and `\arg`, which are only written of complex numbers. */
const PRINCIPAL_FUNCTION = /\\operatorname\s*\{\s*(?:Log|Arg)\s*\}|\\arg\b/
/** `\mathbb{C}`, named in a section that works with complex numbers. */
const COMPLEX_PLANE = /\\mathbb\s*\{?\s*C\b/

/** Whether `text` has the imaginary unit, and not `i` as an index. */
function imaginaryIn(text: string, knowledge: Knowledge): boolean {
  const math = text.replace(WORDS_IN_MATH, ' ')
  return IMAGINARY.test(math) && !INDEX_I.test(math) && !knowledge.facts.has('i')
}

/** Whether math is about complex numbers: it has `i`, a conjugate, or `z` in a section that works with complex numbers. */
function isComplexMath(text: string, knowledge: Knowledge, whole = text): boolean {
  const written = expandMacros(text)
  const imaginary = imaginaryIn(written, knowledge) && !INDEX_I.test(expandMacros(whole))
  const letter = COMPLEX_LETTER.test(written)
  return imaginary || CONJUGATE.test(written) || (letter && (knowledge.complex || PRINCIPAL_FUNCTION.test(written)))
}

/**
 * Whether math says it is about complex numbers: it names ℂ, has the
 * imaginary unit, a conjugate, a residue, or a function only written of
 * complex numbers. Symbolic math takes z, w and ζ as complex then.
 */
export function aboutComplexNumbers(latex: string): boolean {
  const written = expandMacros(latex)
  const math = written.replace(WORDS_IN_MATH, ' ')
  return (
    COMPLEX_PLANE.test(written) ||
    (IMAGINARY.test(math) && !INDEX_I.test(written)) ||
    CONJUGATE.test(written) ||
    PRINCIPAL_FUNCTION.test(written) ||
    /\\(?:operatorname|mathrm)\s*\{\s*Res\s*\}/.test(written)
  )
}

/** `\bar z` written as `\overline{z}`, which the parser keeps as one name. */
function withConjugates(text: string): string {
  return text.replace(/\\bar(?![a-zA-Z])/g, '\\overline')
}

/** The symbol a name stands on: `z` for `\overline { z }`. */
function underBar(name: string): string {
  return conjugated(name) ?? name
}

/**
 * The branch an assumption chooses, as where `\arg z` starts in
 * `0 < \arg z \le 2\pi` or `\arg z \in (0, 2\pi]`; null when the math is not one.
 */
export function branchIn(latex: string): Branch | null {
  const text = latex.trim().replace(/\\operatorname\s*\{\s*arg\s*\}/g, '\\arg')
  const ARG = String.raw`\\arg\s*(?:\(\s*[a-z](?:_\{?\w+\}?)?\s*\)|\{?\s*[a-z](?:_\{?\w+\}?)?\s*\}?)?`
  const LESS = String.raw`(?:<|\\le|\\leq|\\leqslant)`
  const between = new RegExp(String.raw`^(.+?)${LESS}\s*${ARG}\s*${LESS}(.+)$`, 's').exec(text)
  const interval = new RegExp(String.raw`^${ARG}\s*\\in\s*(?:\\left)?\s*[([](.*),(.*?)(?:\\right)?\s*[)\]]$`, 's').exec(text)
  const bounds = between ?? interval
  if (!bounds) return null
  const [low, high] = [constant(bounds[1]), constant(bounds[2])]
  if (low === null || high === null || Math.abs(high - low - 2 * Math.PI) > 1e-9) return null
  return low
}

/** Steps that spread the angles of several complex numbers evenly over the ways they can combine. */
const SPREAD = [0.7548776662, 0.569840291, 0.430159709, 0.3247179572]

/**
 * A complex number of size 0.4 to 2.6, kept away from the cut of the branch
 * in use. The angle of the `k`-th number at the `index`-th point follows an
 * even spread from `offset`, so that a few points meet each way the angles
 * can add up, as past π.
 */
function complexSample(random: () => number, branch: Branch, index: number, k: number, offset: number): Complex {
  const size = 0.4 + 2.2 * random()
  const turn = (offset + index * SPREAD[k % SPREAD.length]) % 1
  const angle = branch + 0.15 + (2 * Math.PI - 0.3) * turn
  return complex(size * Math.cos(angle), size * Math.sin(angle))
}

/** Whether two complex values are equal within a relative tolerance; null when they cannot be compared. */
function equalComplex(left: Complex, right: Complex, tol: number): boolean | null {
  const scale = Math.max(modulus(left), modulus(right))
  if (!Number.isFinite(scale) || scale > 1e12) return null
  return modulus(subtract(left, right)) <= tol * scale + 1e-10
}

const showComplex = (value: Complex): SampleValue => (Math.abs(value.im) <= 1e-12 * Math.max(1, Math.abs(value.re)) ? value.re : { ...value })

/**
 * Checks a step of complex math: the sides worked out at random complex
 * values of z, w and ζ, and real ones of the other symbols. Functions with
 * many values are taken on one branch; sides that differ only by a choice
 * of branch are told apart from wrong ones.
 */
function checkComplexStep(checker: Checker, knowledge: Knowledge, left: Side, right: Side, relation: Relation) {
  const [leftText, rightText] = [withConjugates(left.text), withConjugates(right.text)]
  // Names applied to brackets must be functions the section defines, as `f(z) = z^2`.
  const applied = new Set<string>()
  const note = (name: string): void => void applied.add(name)
  if (readSide(leftText, new Set(), note) === null || readSide(rightText, new Set(), note) === null) applied.clear()
  for (const name of applied) {
    const fact = knowledge.facts.get(name)
    if (fact?.param === undefined || imaginaryIn(name, knowledge)) return null
    // A function defined by another, as `g(z) = f(z) + 1`, was read with f as a number: leave it alone.
    const usesFunction = [...symbolsIn(fact.expr)].some((symbol) => symbol !== fact.param && knowledge.facts.get(underBar(symbol))?.param !== undefined)
    if (usesFunction) return null
  }
  const l = readSide(leftText, applied)
  const r = readSide(rightText, applied)
  if (!l || !r) return skip('unreadable', unreadablePart(leftText) ?? unreadablePart(rightText))
  const free = (expr: Expr): Set<string> => new Set([...freeSymbols(knowledge, expr)].map(underBar).filter((name) => name !== 'i'))
  if (swapsSymbols(knowledge, free(l), free(r))) return skip('symbols')
  if (relation === '\\approx' && free(l).size > 0 && free(r).size > 0) return null
  const tol = tolerance([left.text, right.text], relation === '\\approx')
  const branch = knowledge.branch ?? PRINCIPAL

  /** The symbols to give values to, and the facts to work out from them, in order. */
  const plan = (useFacts: boolean): { base: string[]; derived: string[] } => {
    const base = new Set<string>()
    const derived: string[] = []
    const visiting = new Set<string>()
    const visit = (written: string): void => {
      const name = underBar(written)
      if (name === 'i' || derived.includes(name) || base.has(name) || applied.has(name)) return
      const fact = useFacts ? knowledge.facts.get(name) : undefined
      if (!fact || fact.param !== undefined || visiting.has(name)) {
        base.add(name)
        return
      }
      visiting.add(name)
      for (const inner of symbolsIn(fact.expr)) visit(inner)
      visiting.delete(name)
      derived.push(name)
    }
    for (const name of [...symbolsIn(l), ...symbolsIn(r)]) visit(name)
    for (const name of applied) {
      const fact = knowledge.facts.get(name) as Fact
      for (const inner of symbolsIn(fact.expr)) if (inner !== fact.param) visit(inner)
    }
    return { base: [...base], derived }
  }
  const conjugatedNames = new Set([...symbolsIn(l), ...symbolsIn(r)].map(conjugated).filter((name): name is string => name !== null))
  const isComplexName = (name: string): boolean => COMPLEX_NAME.test(name) || conjugatedNames.has(name)

  type Outcome = { kind: 'holds' } | { kind: 'fails'; sample: Sample | null; branch: boolean } | { kind: 'unknown' }
  const run = (useFacts: boolean): Outcome => {
    const { base, derived } = plan(useFacts)
    if (base.some(isVectorName)) return { kind: 'unknown' }
    // A name the note gives a real range, as `z \in [1, 2]`, is real there, whatever its letter.
    const isComplexHere = (name: string): boolean => isComplexName(name) && !knowledge.ranges.has(name)
    const realNames = base.filter((name) => !isComplexHere(name))
    const complexNames = base.filter(isComplexHere)
    const offsets = complexNames.map(() => checker.random())
    let valid = 0
    let failed = 0
    let byBranch = true
    let sample: Sample | null = null
    for (let index = 0; index < COMPLEX_SAMPLES * 3 && valid < COMPLEX_SAMPLES; index++) {
      const values = new Map<string, Complex>()
      const real = sampleValues(realNames, () => checker.random(), knowledge.ranges, { kind: 'mixed' }, index)
      for (const [name, value] of real) values.set(name, complex(value as number))
      for (const [k, name] of complexNames.entries()) values.set(name, complexSample(() => checker.random(), branch, index, k, offsets[k]))
      const context: ComplexContext = { branch, multivalued: false }
      let at: [Complex, Complex]
      try {
        checker.spend()
        for (const name of derived) values.set(name, evaluateComplex((knowledge.facts.get(name) as Fact).expr, values, context))
        // Functions the section defines, as `f(z) = z^2`, are worked out when applied.
        const withFunctions = (expr: Expr): Complex => evaluateComplex(applyFunctions(expr), values, context)
        at = [withFunctions(l), withFunctions(r)]
      } catch (error) {
        if (error instanceof EvalError) continue
        if (error instanceof Exhausted) return { kind: 'unknown' }
        throw error
      }
      const same = equalComplex(at[0], at[1], tol)
      if (same === null) continue
      valid++
      if (same) continue
      failed++
      if (!context.multivalued || !differByBranch(at[0], at[1], tol, context)) byBranch = false
      sample ??= {
        values: [...values].filter(([name]) => base.includes(name)).map(([name, value]) => [name, showComplex(value)]),
        left: showComplex(at[0]),
        right: showComplex(at[1])
      }
    }
    if (valid < 2) return { kind: 'unknown' }
    if (failed === 0) return { kind: 'holds' }
    // Principal values go wrong in part of the plane only, as Log(zw) where the arguments add past π.
    return failed >= 2 && failed * 8 >= valid ? { kind: 'fails', sample, branch: byBranch } : { kind: 'holds' }
  }
  /** `f(w)` for a function the section defines: its formula with `w` put in. */
  const applyFunctions = (expr: Expr): Expr => {
    if (expr.kind === 'apply') {
      const fact = knowledge.facts.get(expr.fn) as Fact
      return substitute(fact.expr, fact.param as string, applyFunctions(expr.argument))
    }
    return mapChildren(expr, applyFunctions)
  }

  const withFacts = plan(true).derived.length > 0 || applied.size > 0
  let outcome: Outcome = { kind: 'unknown' }
  for (const useFacts of withFacts ? [false, true] : [false]) {
    if (!useFacts && applied.size > 0) continue
    outcome = run(useFacts)
    if (outcome.kind === 'holds') return outcome
  }
  if (outcome.kind !== 'fails') return null
  // An equation written earlier, as `|z| = 1`, may be what the step leans on.
  const inPlay = new Set([...plan(true).base, ...plan(false).base])
  const leansOn = knowledge.equations.some((equation) => {
    // An equation that only gives a symbol its value is a fact, already put in.
    if (equation.left.kind === 'symbol') {
      const fact = knowledge.facts.get(equation.left.name)
      if (fact && fact.param === undefined && JSON.stringify(fact.expr) === JSON.stringify(equation.right)) return false
    }
    return [...symbolsIn(equation.left), ...symbolsIn(equation.right)].some((name) => inPlay.has(underBar(name)))
  })
  if (leansOn) return null
  // A condition such as `f(0) = 0`, not working.
  if (isCondition(l, r, knowledge) || isCondition(r, l, knowledge)) return null
  // Complex: SymPy's exact check, which takes symbols as real, is not asked to overrule it.
  return outcome.branch ? { kind: 'branch' as const } : { kind: 'fails' as const, sample: outcome.sample, complex: true }
}

/** `expr` with `value` put in for the symbol `name`. */
function substitute(expr: Expr, name: string, value: Expr): Expr {
  if (expr.kind === 'symbol') return expr.name === name ? value : expr
  return mapChildren(expr, (inner) => substitute(inner, name, value))
}

/** `expr` with `change` made to each expression directly in it. */
function mapChildren(expr: Expr, change: (inner: Expr) => Expr): Expr {
  switch (expr.kind) {
    case 'add':
    case 'subtract':
    case 'divide':
    case 'multiply':
      return { ...expr, left: change(expr.left), right: change(expr.right) }
    case 'power':
      return { ...expr, base: change(expr.base), exponent: change(expr.exponent) }
    case 'negate':
    case 'factorial':
      return { ...expr, operand: change(expr.operand) }
    case 'call':
    case 'apply':
      return { ...expr, argument: change(expr.argument) }
    case 'root':
      return { ...expr, index: change(expr.index), radicand: change(expr.radicand) }
    default:
      return expr
  }
}

function skip(reason: SkipReason, detail?: string): { kind: 'skipped'; reason: SkipReason; detail?: string } {
  return detail === undefined ? { kind: 'skipped', reason } : { kind: 'skipped', reason, detail }
}

/** The part of a side that stops it from being read, as the parser says, or undefined. */
function unreadablePart(text: string): string | undefined {
  try {
    parseRelation(text, [], { functions: new Set() })
    return undefined
  } catch (error) {
    if (error instanceof ParseError) return error.near?.trim() || undefined
    throw error
  }
}

/** The two ends of a statement that is an equation, `first = last`, or an inequality, with the relation. */
function ends(statement: Statement): { left: Side; right: Side; relation: Relation } | null {
  if (statement.continues || statement.sides.length < 2) return null
  const relations = new Set(statement.relations)
  const left = statement.sides[0]
  const right = statement.sides[statement.sides.length - 1]
  if ([...relations].every((relation) => relation === '=' || relation === ':=')) return { left, right, relation: '=' }
  // `x = \pm\frac{\sqrt{6}}{2} \approx \pm 1.225`: what is exact is what is led to; what comes after, a step.
  const approx = statement.relations.indexOf('\\approx')
  if (approx >= 1 && statement.relations.every((relation) => relation === '=' || relation === ':=' || relation === '\\approx')) {
    return { left, right: statement.sides[approx], relation: '=' }
  }
  if (statement.relations.length === 1 && ['<', '>', '\\le', '\\ge'].includes(statement.relations[0])) {
    return { left, right, relation: statement.relations[0] }
  }
  return null
}

function holdsRelation(left: number, right: number, relation: Relation, margin: number): boolean | null {
  const gap = margin * Math.max(Math.abs(left), Math.abs(right), 1e-9)
  switch (relation) {
    case '<':
    case '\\le':
      if (Math.abs(left - right) <= gap) return null
      return left < right
    case '>':
    case '\\ge':
      if (Math.abs(left - right) <= gap) return null
      return left > right
    default:
      return null
  }
}

function number(value: Value): number {
  if (isVector(value)) throw new Unreadable()
  return value
}

/** Checks that `then` follows from `given`: an equation from an equation, or an inequality from an inequality. */
function checkImplication(checker: Checker, knowledge: Knowledge, given: Statement, then: Statement, equivalent: boolean) {
  const a = ends(given)
  const b = ends(then)
  if (!a || !b) return null
  // `x = \pm 2`: x is 2 or -2. A sign before what was led from is not read.
  if (signOf(a.left.text).sign || signOf(a.right.text).sign) return null
  let [thenLeft, thenRight] = [signOf(b.left.text), signOf(b.right.text)]
  // Both signed, as `\pm x = \pm 1 + 2`: which sign goes with which is not read.
  if (thenLeft.sign && thenRight.sign) return null
  // A sign led to with `<` or `\le`, as `x^2 < 1 \Rightarrow \pm x < 1`: moved to the right, the relation would turn.
  if ((thenLeft.sign || thenRight.sign) && b.relation !== '=') return null
  /** As written, the side with the sign. */
  const signedText = thenLeft.sign ? b.left.text : b.right.text
  if (thenLeft.sign) [thenLeft, thenRight] = [thenRight, thenLeft]
  const texts = [a.left.text, a.right.text, thenLeft.text, thenRight.text]
  if (texts.some(outOfReach)) return null
  const none = new Set<string>()
  let applied = false
  const note = (): void => {
    applied = true
  }
  const [al, ar, bl, br] = texts.map((text) => readSide(text, none, note))
  // Functions are not read in implications: `y(x)` would be a product.
  if (!al || !ar || !bl || !br || applied) return null
  /** The right side of what is led to, with each sign `\pm` gives it, read as written: `\pm 1 + 2` is 3 or 1. */
  const minus = thenRight.sign ? readSide(withMinus(signedText), none, note) : null
  if (thenRight.sign && (!minus || applied)) return null
  const rights: Expr[] = minus ? [br, minus] : [br]
  const symbols = [...new Set([al, ar, bl, br].flatMap((expr) => symbolsIn(expr)))]
  if (symbols.includes('i')) return null
  // `m = 2 \Rightarrow m = 3`: a case supposed, and where it leads, in words.
  if ((al.kind === 'symbol' && symbolsIn(ar).length === 0) || (ar.kind === 'symbol' && symbolsIn(al).length === 0)) return null
  const before = freeSymbols(knowledge, al, ar)
  const after = freeSymbols(knowledge, bl, br)
  // What it leads to brings in a symbol, as k in `\sin x = 0 \iff x = k\pi`: that leans on words.
  if ([...after].some((name) => !before.has(name))) return null
  // `m = 2 \Rightarrow m = 3` sets out a contradiction; `(1 + \lambda^2) v = 0 \Rightarrow \lambda^2 = -1`
  // drops what is taken to be nonzero. Either way a condition comes out, and leans on words.
  // Unless it is what the first is solved for, as `8 = \frac{1}{2} M v^2 \Rightarrow v = 2.309`: the same unknowns, a value found.
  // Not from `… = 0`, which may hold whatever the unknown is, as `(1 + \lambda^2) v = 0` with v = 0.
  const zero = [al, ar].some((side) => symbolsIn(side).length === 0 && constant(texts[side === al ? 0 : 1]) === 0)
  const solved = !zero && before.size > 0 && before.size === after.size && [...before].every((name) => after.has(name))
  if (
    !solved &&
    (isCondition(bl, br, knowledge) || isCondition(br, bl, knowledge)) &&
    ([...before].some((name) => !after.has(name)) || isCondition(al, ar, knowledge) || isCondition(ar, al, knowledge))
  )
    return null
  const tol = tolerance(texts, false)
  const equation = a.relation === '=' && b.relation === '='
  const inequality = a.relation !== '=' && b.relation !== '='
  if (equation) {
    // `… \Rightarrow x = expr`: the x found must make the first equation hold.
    if (bl.kind === 'symbol' && !symbolsIn(br).includes(bl.name) && symbolsIn(al).concat(symbolsIn(ar)).includes(bl.name)) {
      const unknown = bl.name
      // Substitution alone cannot refute x^2 = 4 iff x = 2. Try the
      // opposite sign as an exact witness only for an explicit equivalence
      // with no earlier restrictions on the unknown.
      if (equivalent && !minus && !knowledge.ranges.has(unknown) && !knowledge.facts.has(unknown) &&
          !knowledge.equations.slice(0, -1).some(eq => symbolsIn(eq.left).includes(unknown) || symbolsIn(eq.right).includes(unknown))) {
        const value = exactNumber(br)
        if (value && value.num !== 0n) {
          const opposite: Expr = { kind: 'negate', operand: br }
          const left = exactNumber(substitute(al, unknown, opposite))
          const right = exactNumber(substitute(ar, unknown, opposite))
          if (left && right && left.num === right.num && left.den === right.den) {
            const x = toNumber(value)
            const sample: Sample = { values: [[unknown, -x]], left: -x, right: x }
            return { kind: 'fails' as const, sample }
          }
        }
      }
      const holdsAt = (values: Map<string, Value>, fns: Functions, right: Expr): boolean | null => {
        const at = new Map(values).set(unknown, evaluateValue(right, values, fns))
        return equal(evaluateValue(al, at, fns), evaluateValue(ar, at, fns), tol)
      }
      const trial: Trial = {
        symbols: symbols.filter((name) => name !== unknown),
        functions: none,
        samples: SAMPLES,
        failures: (failed, valid) => failed >= 2 && failed * 2 >= valid,
        // With `\pm`, each value found must.
        claim: (values, fns) => {
          const each = rights.map((right) => holdsAt(values, fns, right))
          return each.includes(false) ? false : each.includes(null) ? null : true
        },
        describe: (values, fns) => {
          const wrong = rights.find((right) => holdsAt(values, fns, right) === false) ?? br
          const at = new Map(values).set(unknown, evaluateValue(wrong, values, fns))
          return { values: shown(at, symbols), left: plainValue(evaluateValue(al, at, fns)), right: plainValue(evaluateValue(ar, at, fns)) }
        }
      }
      return checker.judge(trial, knowledge)
    }
    // Otherwise: solve the first equation for a symbol both share, and see that the second then holds.
    const shared = symbols.filter((name) => (symbolsIn(al).includes(name) || symbolsIn(ar).includes(name)) && (symbolsIn(bl).includes(name) || symbolsIn(br).includes(name)) && !isVectorName(name))
    for (const unknown of shared) {
      const trial: Trial = {
        symbols: symbols.filter((name) => name !== unknown),
        functions: none,
        samples: SAMPLES,
        failures: (failed, valid) => failed >= 3 && failed === valid,
        claim: (values, fns) => {
          let solved = false
          for (const guess of [1, -1, 0.3, -0.3, 3, -3]) {
            let root: Value
            try {
              root = solveFor([al, ar], unknown, values, guess)
            } catch (error) {
              if (error instanceof EvalError) continue
              throw error
            }
            solved = true
            const at = new Map(values).set(unknown, root)
            // With `\pm`, one of its signs.
            if (rights.some((right) => equal(evaluateValue(bl, at, fns), evaluateValue(right, at, fns), Math.max(tol, 1e-6)))) return true
          }
          return solved ? false : null
        }
      }
      const verdict = checker.judge(trial, knowledge)
      if (verdict.kind !== 'unknown') return verdict.kind === 'fails' ? { kind: 'fails' as const, sample: null } : verdict
    }
    return null
  }
  if (inequality) {
    const trial: Trial = {
      symbols,
      functions: none,
      samples: IMPLICATION_SAMPLES,
      failures: (failed) => failed >= 2,
      claim: (values, fns) => {
        const first = holdsRelation(number(evaluateValue(al, values, fns)), number(evaluateValue(ar, values, fns)), a.relation, 1e-9)
        const second = holdsRelation(number(evaluateValue(bl, values, fns)), number(evaluateValue(br, values, fns)), b.relation, 1e-9)
        if (first === null || second === null) return null
        return !first || second
      },
      describe: (values, fns) => ({
        values: shown(values, symbols),
        left: number(evaluateValue(bl, values, fns)),
        right: number(evaluateValue(br, values, fns))
      })
    }
    return checker.judge(trial, knowledge)
  }
  return null
}

/** A side that starts with `\pm` or `\mp`, as `\pm 2`: what follows it, spaced as it was, and which sign; else as it is. */
function signOf(text: string): { text: string; sign: 'pm' | 'mp' | null } {
  const found = /^(\s*)\\(pm|mp)(?![a-zA-Z])/.exec(text)
  if (!found) return { text, sign: null }
  return { text: found[1] + ' '.repeat(found[0].length - found[1].length) + text.slice(found[0].length), sign: found[2] as 'pm' | 'mp' }
}

/** `text`, which starts with `\pm` or `\mp`, with a minus sign in its place, spaced as it was. */
function withMinus(text: string): string {
  return text.replace(/^(\s*)\\(?:pm|mp)(?![a-zA-Z])/, (found, space: string) => space + '-' + ' '.repeat(found.length - space.length - 1))
}

/** A number written with only numbers and constants, as `0`, `1` or `\frac{\pi}{2}`; null otherwise. */
function constant(text: string): number | null {
  const expr = readSide(text, new Set())
  if (!expr || symbolsIn(expr).length > 0) return null
  try {
    return evaluate(expr, new Map())
  } catch {
    return null
  }
}

const BOUND = /^(.*?)(<|>|\\(?:le|ge)(?:q(?:slant)?)?(?![a-zA-Z]))(.*?)(?:(<|>|\\(?:le|ge)(?:q(?:slant)?)?(?![a-zA-Z]))(.*))?$/s

/**
 * The ranges an assumption gives: `x > 0`, `m, M > 0`, `0 < \theta < \pi/2`,
 * `\mu \ge 1` or `\theta \in (0, \pi)`. Null when the math is not one.
 */
export function rangesIn(latex: string): Map<string, Range> | null {
  const text = latex.trim().replace(/≥/g, '\\ge ').replace(/≤/g, '\\le ')
  const interval = /^(.*?)\\in\s*(?:\\left)?\s*([([])(.*),(.*?)(?:\\right)?\s*([)\]])$/s.exec(text)
  if (interval) {
    const names = symbolNames(interval[1])
    const [min, max] = [constant(interval[3]), constant(interval[4])]
    if (!names || min === null || max === null) return null
    return new Map(names.map((name) => [name, {
      min, max, ...(interval[2] === '[' ? { minClosed: true } : {}), ...(interval[5] === ']' ? { maxClosed: true } : {})
    }]))
  }
  const match = BOUND.exec(text)
  if (!match) return null
  const [, first, op1, second, op2, third] = match
  const below = (op: string): boolean => op === '<' || op.startsWith('\\le')
  const boundOf = (key: 'min' | 'max', bound: number, op: string): Range =>
    op.startsWith('\\') ? { [key]: bound, [key + 'Closed']: true } : { [key]: bound }
  if (op2 === undefined) {
    // `names > c` or `c < names`.
    const leftNames = symbolNames(first)
    const rightNames = symbolNames(second)
    if (leftNames) {
      const bound = constant(second)
      if (bound === null) return null
      return new Map(leftNames.map((name) => [name, boundOf(below(op1) ? 'max' : 'min', bound, op1)]))
    }
    if (rightNames) {
      const bound = constant(first)
      if (bound === null) return null
      return new Map(rightNames.map((name) => [name, boundOf(below(op1) ? 'min' : 'max', bound, op1)]))
    }
    return null
  }
  // `a < names < b`.
  const names = symbolNames(second)
  const [low, high] = [constant(first), constant(third)]
  if (!names || low === null || high === null || below(op1) !== below(op2)) return null
  const range = { ...boundOf(below(op1) ? 'min' : 'max', low, op1), ...boundOf(below(op1) ? 'max' : 'min', high, op2) }
  return new Map(names.map((name) => [name, range]))
}

/** The symbols of `a, b, c`, or null when that is not a list of symbols. */
function symbolNames(text: string): string[] | null {
  const names: string[] = []
  for (const part of text.split(',')) {
    const expr = readSide(part.trim(), new Set())
    if (!expr || expr.kind !== 'symbol') return null
    names.push(expr.name)
  }
  return names.length > 0 ? names : null
}

/**
 * Whether `name` is a function the section defines with nothing else unknown in it, as V of `V(x) = V_0 x^2`
 * with V_0 given; not y of `y(x) = \\alpha \\operatorname{Ai}(x)`, where `y(0) = y(1)` is a condition on alpha.
 */
function knownFunction(name: string, knowledge: Knowledge): boolean {
  const fact = knowledge.facts.get(name)
  if (fact?.param === undefined) return false
  return [...freeSymbols(knowledge, fact.expr)].every((inner) => inner === fact.param)
}

/** Whether `text` is a function the section defines, called at a value: `V(x_0)` after `V(x) = …` and `x_0 = 2`. */
function definedAtValue(text: string, knowledge: Knowledge): boolean {
  const functions = new Set([...knowledge.facts.keys()].filter((name) => knownFunction(name, knowledge)))
  if (functions.size === 0) return false
  const read = readSide(text, functions)
  if (read?.kind !== 'apply' || !functions.has(read.fn) || freeSymbols(knowledge, read.argument).size > 0) return false
  // At a quantity with a unit, as x_0 of `x_0 = 2.00\,\mathrm{m}`: `f(0) = 1` or `L(n) = …` more often says what f is.
  return carriesUnits(read.argument, knowledge)
}

/** A fact a statement states: `x = …` or `F(t) = …`, with the last side that can be read. */
function factOf(statement: Statement): { name: string; fact: Fact; definition: boolean } | null {
  if (statement.continues || statement.sides.length < 2) return null
  const relation = statement.relations[0]
  if (relation !== '=' && relation !== ':=' && relation !== '\\approx') return null
  const approx = relation === '\\approx'
  let candidate: string | null = null
  const lhs = readSide(statement.sides[0].text, new Set(), (name) => {
    candidate = name
  })
  if (!lhs) return null
  let name: string
  let param: string | undefined
  if (lhs.kind === 'symbol' && candidate === null) {
    name = lhs.name
  } else if (candidate !== null) {
    // `F(t) = …`, a function of one symbol.
    const applied = readSide(statement.sides[0].text, new Set([candidate]))
    if (!applied || applied.kind !== 'apply' || applied.argument.kind !== 'symbol') return null
    name = applied.fn
    param = applied.argument.name
  } else {
    return null
  }
  for (let i = statement.sides.length - 1; i >= 1; i--) {
    if (outOfReach(statement.sides[i].text) || MATRIX_POLYNOMIAL.test(statement.sides[i].text)) continue
    const expr = readSide(statement.sides[i].text, new Set(param !== undefined ? [name] : []))
    if (!expr) continue
    if (param === undefined && symbolsIn(expr).includes(name)) continue
    if (param !== undefined && JSON.stringify(expr).includes(`"fn":${JSON.stringify(name)}`)) continue
    // Only a number is taken from `\approx`: `\sin\theta \approx \theta` holds when something is small.
    if (approx) {
      if (param !== undefined || symbolsIn(expr).length > 0) return null
      return { name, fact: { expr, approx: precisionOf(statement.sides[i].text) }, definition: false }
    }
    return { name, fact: { expr, param }, definition: relation === ':=' }
  }
  return null
}

/** The equation a statement states, `first = last`, when both read without functions. */
function equationOf(statement: Statement): Equation | null {
  const both = ends(statement)
  if (!both || both.relation !== '=') return null
  if (outOfReach(both.left.text) || outOfReach(both.right.text)) return null
  let applied = false
  const note = (): void => {
    applied = true
  }
  const left = readSide(both.left.text, new Set(), note)
  const right = readSide(both.right.text, new Set(), note)
  if (!left || !right || applied) return null
  if (symbolsIn(left).length + symbolsIn(right).length === 0) return null
  // An equation with a derivative, as `F = -\frac{dV}{dx}`, has no value to solve for.
  if (hasDerivative(left) || hasDerivative(right)) return null
  return { left, right }
}

/** Whether `what`, a symbol by name or an expression, comes to a number by the facts known, as values do in calculations. */
function numeric(what: string | Expr, facts: ReadonlyMap<string, Fact>, depth = 0): boolean {
  if (depth > 8) return false
  if (typeof what === 'string') {
    const fact = facts.get(what)
    return fact !== undefined && fact.param === undefined && numeric(fact.expr, facts, depth + 1)
  }
  return symbolsIn(what).every((name) => numeric(name, facts, depth + 1))
}

/** Whether the symbol `name` is written in any of `later`. */
function usedIn(name: string, later: readonly string[]): boolean {
  const needle = ` ${name} `
  return later.some((latex) => ` ${canonicalText(latex)} `.includes(needle))
}

/** A 32-bit FNV-1a hash of `text`, carried on from `seed`. */
function hashOf(text: string, seed = 0x811c9dc5): number {
  let hash = seed >>> 0
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash
}

/**
 * Read a complete equality for a self-contained exercise. A letter before
 * parentheses is a factor. Keep vector accents and conjugates, which the
 * more permissive reader of note layout can treat as decoration.
 */
export function readEquality(latex: string): Expr[] {
  const source = withConjugates(expandMacros(latex)).replace(/\\boxed(?=\s*\{)/g, '')
  // Exercises run on each edit. Leave expensive sums and integrals out.
  if (/\\(?:sum|prod|o?i{1,3}nt)(?![a-zA-Z])|:\s*=/.test(source)) throw new Error('expected simple arithmetic')
  const { sides, relations } = parseRelation(source, [], { functions: new Set() })
  if (!relations.length || relations.some((relation) => relation !== '=')) throw new Error('expected an equality')
  return sides
}

/** Conjugation preserves units and the imaginary unit is dimensionless. */
function forDimensions(expr: Expr): Expr {
  if (expr.kind !== 'symbol') return mapChildren(expr, forDimensions)
  const name = underBar(expr.name)
  return name === 'i' ? { kind: 'number', value: 1 } : { kind: 'symbol', name }
}

/**
 * Grade new steps independently of other exercises. Use the step checker's
 * evaluators and samples. Require agreement at every reliable point in the
 * original domain, without rounding to the precision of a typed decimal.
 */
export function stepsHold(chain: readonly Expr[], firstNewSide: number, givens: readonly string[] = []): boolean {
  const ranges = new Map<string, Range>()
  const constants = new Map<string, Expr>()
  const excluded = new Map<string, Set<number>>()
  for (const latex of givens) {
    const bounds = rangesIn(latex)
    if (bounds) {
      for (const [name, bound] of bounds) {
        const range = ranges.get(name) ?? {}
        if (bound.min !== undefined && (range.min === undefined || bound.min > range.min || (bound.min === range.min && !bound.minClosed))) {
          range.min = bound.min
          range.minClosed = bound.minClosed
        }
        if (bound.max !== undefined && (range.max === undefined || bound.max < range.max || (bound.max === range.max && !bound.maxClosed))) {
          range.max = bound.max
          range.maxClosed = bound.maxClosed
        }
        if (range.min !== undefined && range.max !== undefined) {
          if (range.min > range.max) return false
          if (range.min === range.max && !(range.minClosed && range.maxClosed)) return false
        }
        ranges.set(name, range)
      }
    } else {
      const except = /^(.*?)(?:\\neq?(?![a-zA-Z])|≠)(.+)$/.exec(latex)
      if (except) {
        const name = readSide(except[1], new Set())
        const value = constant(except[2])
        if (name?.kind === 'symbol' && value !== null) {
          const points = excluded.get(name.name) ?? new Set<number>()
          points.add(value)
          excluded.set(name.name, points)
        }
        continue
      }
      const assignment = /^([^=]+)=([^=]+)$/.exec(latex)
      if (!assignment) continue
      const name = readSide(assignment[1], new Set())
      const value = readSide(assignment[2], new Set())
      if (name?.kind !== 'symbol' || !value) continue
      const assigned = exactNumber(value)
      if (!assigned) continue
      const previous = constants.get(name.name)
      const prior = previous && exactNumber(previous)
      if (prior && (prior.num !== assigned.num || prior.den !== assigned.den)) return false
      constants.set(name.name, value)
    }
  }
  // A closed interval [c,c] is the assignment x = c. Use the same
  // exclusion checks and substitution as an explicit assignment.
  for (const [name, range] of ranges) {
    if (range.min !== undefined && range.min === range.max && !constants.has(name)) {
      constants.set(name, { kind: 'number', value: range.min })
    }
  }
  if (constants.size) {
    for (const [name, expr] of constants) {
      const number = exactNumber(expr)
      if (!number) return false
      const value = toNumber(number)
      const range = ranges.get(name)
      if (excluded.get(name)?.has(value)) return false
      if (range?.min !== undefined && (value < range.min || (value === range.min && !range.minClosed))) return false
      if (range?.max !== undefined && (value > range.max || (value === range.max && !range.maxClosed))) return false
    }
    const replace = (expr: Expr): Expr => expr.kind === 'symbol' ? constants.get(expr.name) ?? expr : mapChildren(expr, replace)
    chain = chain.map(replace)
  }
  const [start, ...answers] = chain.slice(firstNewSide - 1)
  if (!start || !answers.length) return false
  const symbols = [...new Set(chain.flatMap((side) => symbolsIn(side)))]
  const next = random(hashOf(JSON.stringify(start)))
  const conjugates = new Set(symbols.map(conjugated).filter((name): name is string => name !== null))
  // Inspect the entire chain, including the givens. A principal function
  // can establish the complex domain even without an explicit i.
  let complexMath = symbols.includes('i') || conjugates.size > 0
  let hasUnits = false
  let largest = 4096
  let smallest = 1 / 4096
  function inspect(expr: Expr): void {
    if (expr.kind === 'unit') hasUnits = true
    if (expr.kind === 'call' && ['arg', 'Arg', 'Log', 're', 'im'].includes(expr.fn)) complexMath = true
    if (expr.kind === 'number' && expr.value > 0) {
      // The sampler varies a scale by 1/4 to 4. Go past written offsets in
      // both directions, even for a large shift such as |x - 100000|.
      largest = Math.max(largest, 8 * expr.value)
      smallest = Math.min(smallest, expr.value / 8)
    }
    for (const part of Object.values(expr)) {
      if (part && typeof part === 'object' && 'kind' in part) inspect(part as Expr)
    }
  }
  chain.forEach(inspect)
  const names = [...new Set(symbols.map(underBar))].filter((name) => name !== 'i')
  if (hasUnits && !compatibleDimensions(chain.map(forDimensions), names)) return false
  const vectors = names.some(isVectorName)
  if (complexMath && vectors) return false
  const complexNames = complexMath ? names.filter((name) => COMPLEX_NAME.test(name) || conjugates.has(name)) : []
  const real = names.filter((name) => !complexNames.includes(name))
  const offsets = complexNames.map(() => next())
  if (!complexMath && !vectors) {
    for (const [name, point] of denominatorProbes(answers, ranges)) {
      if (excluded.get(name)?.has(point)) continue
      const values = sampleValues(real, next, ranges, { kind: 'mixed' })
      values.set(name, point)
      const at = (expr: Expr) => complex(evaluate(expr, values))
      let expected
      try {
        expected = scalarSample(start, at)
      } catch (error) {
        if (error instanceof EvalError) continue
        throw error
      }
      if (!expected) continue // The original expression already excludes this point.
      for (const side of answers) {
        const actual = scalarSample(side, at)
        if (!actual || !sameSample(expected, actual)) return false
      }
    }
  }
  // Try both signs at different scales. The usual range around 1 misses
  // domains such as x > 10 for ln(x-10), or 0 < x < 0.1.
  let valid = 0
  for (const factor of [1, 64, 1 / 64, largest, smallest]) {
    // Choose short decimals for the inputs only. A 16-digit denominator
    // raised to the 30th power would exhaust the exact arithmetic budget.
    // Keep the full precision of the written numbers and all operations.
    const sample = (value: number): number => Number((value * factor).toPrecision(3))
    for (let i = 0; i < (complexMath ? COMPLEX_SAMPLES : SAMPLES); i++) {
      const values = sampleValues(real, next, ranges, { kind: 'mixed' }, i)
      for (const [name, value] of values) {
        // Rescaling or rounding a bounded sample can take it outside its Given.
        if (ranges.has(name)) continue
        if (typeof value === 'number') values.set(name, vectors ? value * factor : sample(value))
        else if (!name.includes('\\hat')) values.set(name, value.map((component) => component * factor))
      }
      if (excluded.size && [...excluded].some(([name, points]) => points.has(values.get(name) as number))) continue
      if (vectors) {
        const expected = evaluateValue(start, values)
        if (!finite(expected) || size(expected) > 1e12) continue
        if (!answers.every((side) => equal(expected, evaluateValue(side, values), 1e-9) === true)) return false
        valid++
        continue
      }
      let value = (expr: Expr): Complex => complex(evaluate(expr, values))
      if (complexMath) {
        const inputs = new Map<string, Complex>()
        for (const [name, value] of values) inputs.set(name, complex(value as number))
        for (const [k, name] of complexNames.entries()) {
          const z = complexSample(next, PRINCIPAL, i, k, offsets[k])
          inputs.set(name, complex(sample(z.re), sample(z.im)))
        }
        const context = { branch: PRINCIPAL, multivalued: false }
        value = (expr) => evaluateComplex(expr, inputs, context)
      }
      const expected = scalarSample(start, value)
      if (!expected || (!expected.exact && modulus(expected) > 1e12)) continue
      for (const side of answers) {
        const actual = scalarSample(side, value)
        if (!actual || !sameSample(expected, actual)) return false
      }
      valid++
    }
  }
  return valid >= 2
}

/**
 * What steps were found to be, by the math they were checked with, so that
 * checking a note again after an edit only checks what the edit changed.
 */
export type StepCache = Map<string, unknown>

/** Checks the working of a note's math, in order. */
export function checkMath(items: readonly MathItem[], cache: StepCache = new Map(), skipped?: Skipped[], significant = false): Finding[] {
  // Math that cannot be worked out at a point throws, often many thousand
  // times; without stack traces that costs next to nothing.
  const errors = Error as ErrorConstructor & { stackTraceLimit?: number }
  const limit = errors.stackTraceLimit
  errors.stackTraceLimit = 0
  try {
    return checkItems(items, cache, skipped, significant)
  } finally {
    errors.stackTraceLimit = limit
  }
}

function checkItems(items: readonly MathItem[], cache: StepCache, skipped?: Skipped[], significant = false): Finding[] {
  const checker = new Checker(1)
  const findings: Finding[] = []
  const fresh = (): Knowledge => ({ facts: new Map(), ranges: new Map(), equations: [], forgotten: new Set(), context: 0x811c9dc5, complex: false, branch: null })
  /** Works out `compute` with random values of its own, or takes it from the cache. */
  const cached = <T>(key: string, compute: () => T): T => {
    if (cache.has(key)) return cache.get(key) as T
    checker.reseed(hashOf(key))
    const value = compute()
    cache.set(key, value)
    return value
  }
  /** What each section knew when the next began. */
  const known = new Map<number, Knowledge>()
  let knowledge = fresh()
  let section = 0
  let last: { side: Side; item: MathItem } | null = null
  // Work in an exercise cannot age or replace temporary results in the
  // shared note. Each exercise starts with the same public history.
  const shared = { count: 0, expiring: new Map<string, { fact: Fact; until: number }>() }
  let history = shared
  let exercise: number | undefined

  for (let index = 0; index < items.length; index++) {
    const item = items[index]
    if (item.exercise !== exercise) {
      exercise = item.exercise
      history = exercise === undefined ? shared : { count: shared.count, expiring: new Map(shared.expiring) }
    }
    const { expiring } = history
    const age = history.count++
    if (item.section !== section) {
      known.set(section, knowledge)
      section = item.section
      const from = inherited(known, item)
      knowledge = from
        ? { ...from, facts: new Map(from.facts), ranges: new Map(from.ranges), equations: [...from.equations], forgotten: new Set(from.forgotten) }
        : fresh()
      last = null
    }
    for (const [name, { fact, until }] of expiring) {
      if (age < until) continue
      if (knowledge.facts.get(name) === fact) {
        knowledge.facts.delete(name)
        knowledge.forgotten.add(name)
      }
      expiring.delete(name)
    }
    const at = (side: Side): { from: number; to: number } => ({ from: item.from + side.from, to: item.from + side.to })

    const context = (significant ? 'measured:' : '') + `${knowledge.context}\u0001${item.latex}\u0001`
    knowledge.context = hashOf((item.given ? 'given:' : '') + item.latex, knowledge.context)
    const written = expandMacros(item.latex)
    if (COMPLEX_PLANE.test(written) || (imaginaryIn(written, knowledge) && !INDEX_I.test(written))) knowledge.complex = true
    // `0 < \\arg z \\le 2\\pi` chooses the branch of the logarithm and of powers.
    const branch = branchIn(expandMacros(item.latex))
    if (branch !== null) {
      knowledge.branch = branch
      knowledge.complex = true
      last = null
      continue
    }
    const ranges = rangesIn(item.latex)
    if (ranges) {
      for (const [name, range] of ranges) {
        // `x > 10` and then `x < 11` mean `10 < x < 11`: bounds written apart add up.
        const before = knowledge.ranges.get(name)
        const tighter = (a: number | undefined, b: number | undefined, pick: (...values: number[]) => number): number | undefined =>
          a === undefined ? b : b === undefined ? a : pick(a, b)
        const min = tighter(before?.min, range.min, Math.max)
        const max = tighter(before?.max, range.max, Math.min)
        // Bounds that cannot both hold start over with the new ones.
        knowledge.ranges.set(name, min !== undefined && max !== undefined && min >= max ? range : { min, max })
      }
      last = null
      continue
    }
    // In complex math a line over a number is its conjugate, which `splitMath` would see through as
    // it does `\\underline`: it is written as a bar, which takes the same room.
    const source = isComplexMath(item.latex, knowledge) ? item.latex.replace(/\\overline(?![a-zA-Z])/g, '\\bar     ') : item.latex
    const { statements, links } = splitMath(source)
    const report = !item.given && !item.ignored
    for (let s = 0; s < statements.length; s++) {
      const statement = statements[s]
      // What each relation is said to be: a definition, as `\overset{def}{=}` or `:=`, a check, an equation.
      const intents = statement.relations.map((relation, at) => relationIntent(source, statement.relationRanges[at], relation))
      // Steps in the statement.
      if (report) {
        if (statement.relations.includes('=') && !MODULAR.test(item.latex) && !CYCLE.test(item.latex)) {
          for (const side of statement.sides) {
            if (!/(?:\\[dt]?frac|\\div|[÷/])/.test(side.text)) continue
            const expr = readSide(side.text, new Set())
            if (expr?.kind === 'divide' && exactNumber(expr.right)?.num === 0n && exactNumber(expr.left)) {
              findings.push({ kind: 'divide-zero', ...at(side) })
            }
          }
        }
        const pairs: { left: Side; right: Side; relation: Relation }[] = []
        if (statement.continues) {
          const previous = s > 0 ? statements[s - 1].sides.at(-1) : last && last.item.display && item.display ? last.side : null
          // A side from an earlier piece of math is read from its own text.
          if (previous) pairs.push({ left: previous, right: statement.sides[0], relation: statement.relations[0] })
          for (let i = 1; i < statement.sides.length; i++) {
            pairs.push({ left: statement.sides[i - 1], right: statement.sides[i], relation: statement.relations[i] })
          }
        } else {
          // The first `=` states something; the working comes after it.
          const first = statement.relations.findIndex((relation) => relation === '=' || relation === ':=' || relation === '\\approx')
          // A derivative worked out, as `\frac{\partial L}{\partial \theta} = -mgl\sin\theta`, is working from the start.
          const derived = first >= 0 && statement.relations[first] === '=' && readSide(statement.sides[first].text, new Set())?.kind === 'derivative'
          // So is a function the section defines at a value, as `V(x_0) = 0\,\mathrm{J}` after `V(x) = …` and `x_0 = 2`.
          // Not one said to define it anew, as `f(t) \overset{def}{=} 3t`.
          const numeric = !significant && first === 0 && statement.relations[0] === '=' && statement.sides.length >= 2 &&
            intents[0] !== 'define' && intents[0] !== 'equation' && calculation(statement.sides[0], statement.sides[1], knowledge)
          if (!numeric && first === 0 && statement.relations[0] === '=' && statement.sides.length >= 2 && skipped) {
            const ambiguous = statement.sides.slice(0, 2).find(side =>
              /\d\s*(?:\\[dt]?frac|\d+\s*\/)/.test(side.text) && unreadablePart(side.text) === 'ambiguousMixedNumber')
            if (ambiguous && statement.relations.length === 1) {
              skipped.push({ ...at(ambiguous), reason: 'unreadable', detail: 'ambiguousMixedNumber' })
            }
          }
          const worked =
            numeric || derived ||
            (first >= 0 && statement.relations[first] === '=' && intents[first] !== 'define' && intents[first] !== 'equation' &&
              definedAtValue(statement.sides[first].text, knowledge))
          for (let i = worked ? first : first + 1; i < statement.relations.length; i++) {
            // `q_1 = q_2 = q` lists what is equal: a symbol nothing gives a value to starts no step.
            const alone = readSide(statement.sides[i].text, new Set())
            if (alone?.kind === 'symbol') continue
            pairs.push({ left: statement.sides[i], right: statement.sides[i + 1], relation: statement.relations[i] })
          }
        }
        // Permutations in cycle notation are worked out as permutations, composed right to left.
        if (pairs.length > 0 && statement.sides.some((side) => CYCLE.test(side.text))) {
          for (const { left, right, relation } of pairs) {
            const [a, b] = [permutationValue(left.text), permutationValue(right.text)]
            if (relation !== '=' || !a || !b) {
              skipped?.push({ from: item.from + left.from, to: item.from + right.to, reason: 'command', detail: CYCLE.exec(statement.sides.map((side) => side.text).join(' '))?.[0] ?? '' })
            } else if (!samePermutationValue(a, b)) {
              findings.push({ kind: 'unequal', ...at(right), sample: null, approx: false, sides: [left.text, right.text], worked: [permutationValueLatex(a), permutationValueLatex(b)] })
            }
          }
          pairs.length = 0
        }
        // Arithmetic modulo n, as `3 + 5 = 1 \text{ in } \mathbb{Z}/7`, is not that of numbers.
        const modular = pairs.length === 0 ? null : MODULAR.exec(item.latex)
        if (modular) {
          skipped?.push({ from: item.from + statement.sides[0].from, to: item.from + (statement.sides.at(-1) as Side).to, reason: 'command', detail: modular[0] })
          pairs.length = 0
        }
        // A side that cannot be read with numbers, as `v^{\mathsf T} v = 1 + 1 = 0`, may change what the rest means.
        const complexMath = isComplexMath(statement.sides.map((side) => side.text).join(' '), knowledge, item.latex)
        const texts = statement.sides.map((side) => side.text)
        const primed = pairs.length > 0 && DERIVATIVE.test(texts.join(' ')) ? primedFunctions(texts, knowledge) : null
        const reach = pairs.length === 0 ? null : texts.map((text) => outOfReachIn(primed ? unprimed(text) : text, complexMath)).find((found) => found !== null)
        if (reach) {
          skipped?.push({ from: item.from + statement.sides[0].from, to: item.from + (statement.sides.at(-1) as Side).to, reason: 'command', detail: reach })
          pairs.length = 0
        }
        for (const [p, { left, right, relation }] of pairs.entries()) {
          // The sides are in the key: whether a line goes on from the one before changes what is compared.
          const verdict = cached(`${context}${s}:${p}\u0001${left.text}\u0001${relation}\u0001${right.text}`, () =>
            checkStep(checker, knowledge, left, right, relation, item.latex, significant)
          )
          if (!verdict) continue
          if (verdict.kind === 'skipped') {
            // A side carried over from the math before is not in this one: the mark goes on the right side.
            const range = left.from <= right.from && statement.sides.includes(left) ? { from: item.from + left.from, to: item.from + right.to } : at(right)
            skipped?.push({ ...range, reason: verdict.reason, ...(verdict.detail === undefined ? {} : { detail: verdict.detail }) })
            continue
          }
          if (verdict.kind === 'branch') {
            findings.push({ kind: 'branch', ...at(right) })
          } else if (verdict.kind === 'arithmetic') {
            findings.push({ kind: 'unequal', ...at(right), sample: null, approx: false, arithmetic: verdict.values })
          } else if (verdict.kind === 'fails') {
            const sides: [string, string] | undefined = 'complex' in verdict && verdict.complex ? undefined : [left.text, right.text]
            findings.push({ kind: 'unequal', ...at(right), sample: verdict.sample, approx: relation === '\\approx', ...(sides ? { sides } : {}) })
          } else if (verdict.kind === 'negative' && !verdict.names.every((name) => INDEX.has(name))) {
            findings.push({ kind: 'negative', ...at(right), names: verdict.names, section: item.section })
          }
        }
        // What `\Rightarrow` leads to.
        // Words in the math, as `\text{ and }`, may say what the implication leans on.
        if (s > 0 && links[s - 1] !== 'none' && !TEXT.test(item.latex)) {
          const given = statements[s - 1]
          const span = { from: item.from + statement.sides[0].from, to: item.from + (statement.sides.at(-1) as Side).to }
          const forward = cached(`${context}${s}:then`, () => checkImplication(checker, knowledge, given, statement, links[s - 1] === 'iff'))
          const backward =
            links[s - 1] === 'iff' ? cached(`${context}${s}:back`, () => checkImplication(checker, knowledge, statement, given, true)) : null
          for (const verdict of [forward, backward]) {
            if (!verdict) continue
            if (verdict.kind === 'fails') {
              findings.push({ kind: 'not-implied', ...span, sample: verdict.sample })
              break
            }
            if (verdict.kind === 'negative' && !verdict.names.every((name) => INDEX.has(name))) {
              findings.push({ kind: 'negative', ...span, names: verdict.names, section: item.section })
              break
            }
          }
        }
      }
      // What the statement tells the rest of the section. A check, `x \overset{?}{=} 2`, tells it nothing; an
      // equation marked `\overset{!}{=}` gives no value, as the Variables panel reads them.
      const checking = intents.includes('check')
      // Nor `V(x_0) = 4\,\mathrm{J}`, a function the section defines worked out at a value, which leaves V as it was.
      // A definition written as one, with `:=` or `\overset{def}{=}`, still replaces it.
      const evaluated =
        !statement.continues &&
        statement.sides.length >= 2 &&
        statement.relations[0] === '=' &&
        intents[0] !== 'define' &&
        definedAtValue(statement.sides[0].text, knowledge)
      let found = evaluated || checking || intents[0] === 'equation' ? null : factOf(statement)
      // `E = V(x)` after E is given a number, with x unknown, is an equation to solve, as calculations read it: E
      // stays. A number worked out is not kept so: math reuses its letters, as `y = (t/3)^3` after the solution
      // `y = 0`, and the letter is named anew.
      if (found && !found.definition && intents[0] !== 'define' && knowledge.facts.get(found.name)?.given && numeric(found.name, knowledge.facts) && !numeric(found.fact.expr, knowledge.facts)) {
        found = null
      }
      if (found) {
        const leadsTo = s > 0 && links[s - 1] !== 'none'
        if (
          report &&
          !found.definition &&
          found.fact.param === undefined &&
          !leadsTo &&
          !knowledge.facts.has(found.name) &&
          symbolsIn(found.fact.expr).length > 0 &&
          usedIn(
            found.name,
            items.slice(index + 1).filter((later) => later.section === item.section).map((later) => later.latex)
          )
        ) {
          const range = statement.relationRanges[0]
          findings.push({ kind: 'definition', from: item.from + range.from, to: item.from + range.to, symbol: found.name })
        }
        if (item.given) found.fact.given = true
        knowledge.facts.set(found.name, found.fact)
        knowledge.forgotten.delete(found.name)
        // A number worked out, as `n = 2` in an example, is soon a name for something else.
        if (!item.given && !found.definition && symbolsIn(found.fact.expr).length === 0) expiring.set(found.name, { fact: found.fact, until: age + NUMBER_LIFE })
        else expiring.delete(found.name)
      }
      const equation = checking ? null : equationOf(statement)
      if (equation) knowledge.equations.push(equation)
    }
    const lastStatement = statements.at(-1)
    last = lastStatement ? { side: lastStatement.sides.at(-1) as Side, item } : null
  }
  return findings
}
