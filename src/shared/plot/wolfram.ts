import { CONJUGATE, conjugated } from '../check/complex'
import type { Expr, FunctionName } from '../formulas/expression'
import { FAMILIES } from '../stats/distributions'
import type { Family } from '../stats/distributions'
import { fraction } from './compile'
import type { CasePiece, Condition, Item, PlotSpec, Range, Relation, Style } from './read'
import { buildScene, itemColors } from './scene'
import type { Scene } from './scene'
import { histogramBins } from './stats'
import { plainName } from './svg'
import { buildSolidScene, curveRange, parameterRange, solidColors } from './solid'
import { CLEAR } from './solidDraw'
import { environment } from './scene'

/**
 * A plot block as Wolfram Language code, for Mathematica: each line by the
 * function Mathematica draws it with (Plot, ParametricPlot, PolarPlot,
 * ContourPlot, RegionPlot, VectorPlot, StreamPlot, ComplexPlot; in three
 * dimensions Plot3D, ParametricPlot3D, ContourPlot3D, VectorPlot3D), put
 * together with Show over the block's ranges, and with sliders in a
 * Manipulate. Functions of the block that use no slider are defined first,
 * as `f[x_] := …`, so that `f'[a]` reads as in Mathematica; the others are
 * written out where they are used, since Manipulate keeps its sliders to
 * itself.
 */

const GREEK: Record<string, string> = {
  alpha: 'Alpha',
  beta: 'Beta',
  gamma: 'Gamma',
  delta: 'Delta',
  epsilon: 'Epsilon',
  varepsilon: 'CurlyEpsilon',
  zeta: 'Zeta',
  eta: 'Eta',
  theta: 'Theta',
  vartheta: 'CurlyTheta',
  iota: 'Iota',
  kappa: 'Kappa',
  lambda: 'Lambda',
  mu: 'Mu',
  nu: 'Nu',
  xi: 'Xi',
  omicron: 'Omicron',
  rho: 'Rho',
  varrho: 'CurlyRho',
  sigma: 'Sigma',
  tau: 'Tau',
  upsilon: 'Upsilon',
  phi: 'Phi',
  varphi: 'CurlyPhi',
  chi: 'Chi',
  psi: 'Psi',
  omega: 'Omega',
  Gamma: 'CapitalGamma',
  Delta: 'CapitalDelta',
  Theta: 'CapitalTheta',
  Lambda: 'CapitalLambda',
  Xi: 'CapitalXi',
  Pi: 'CapitalPi',
  Sigma: 'CapitalSigma',
  Upsilon: 'CapitalUpsilon',
  Phi: 'CapitalPhi',
  Psi: 'CapitalPsi',
  Omega: 'CapitalOmega',
  ell: 'ScriptL',
  hbar: 'HBar'
}

/** Single capitals that Mathematica keeps for itself: E is e, I is i, D differentiates, N works out numbers. */
const PROTECTED = new Set(['C', 'D', 'E', 'I', 'K', 'N', 'O'])

/** A symbol of the block as a name Mathematica takes: `\omega_0` as `\[Omega]0`, `\dot\theta` as `\[Theta]dot`, E as EE. */
export function wolframName(name: string): string {
  const plain = plainWolframName(name)
  if (!naming) return plain
  const known = naming.names.get(name)
  if (known !== undefined) return known
  // Two symbols of the block that come out the same, as a_{-1} and a_1, or E and E_E: the later one is numbered.
  let pick = plain
  for (let k = 2; naming.taken.has(pick); k++) pick = `${plain}$${k}`
  naming.names.set(name, pick)
  naming.taken.add(pick)
  return pick
}

/**
 * Names Mathematica keeps for itself that a symbol of the block can come out as, as P_i does as Pi: given to no
 * symbol, which is numbered instead (Pi$2). Single capitals are in PROTECTED.
 */
const BUILT_IN = new Set(
  (
    'Pi Re Im Arg Abs Log Exp Sin Cos Tan Sec Csc Cot Sinh Cosh Tanh Sqrt Surd Power Plus Times Max Min Mod Sum Det Tr Dot ' +
    'Cross Norm Gamma Beta Zeta Erf Sign Floor Ceiling Round Plot Show Point Line Text Table Range Root List Map Set Join ' +
    'First Last Rest Part Length Head Hold Do If For Which Not And Or Xor Equal Less Greater Solve Limit Series Integrate ' +
    'Function Slot Out In Print Return Break Throw Catch Check Off On Get Put Save Dt ND NDSolve Cases Count Total Mean ' +
    'Median Variance Normal Chop Clip Interval Disk Circle Arrow Style Red Blue Green Black White Gray Orange Purple Pink ' +
    'Brown Cyan Magenta Yellow True False Null All None Automatic Infinity Degree Catalan Glaisher Khinchin EulerGamma ' +
    'GoldenRatio Indeterminate Conjugate RealAbs Piecewise Manipulate With Module Block Evaluate Rationalize Element ' +
    'Reals Integers Complexes Factorial Binomial Fibonacci Prime Mean Total Area Volume Det Inverse Transpose Eigenvalues'
  ).split(' ')
)

/** The names given while one block is written, so that two symbols never share one. */
let naming: { names: Map<string, string>; taken: Set<string> } | null = null

function plainWolframName(name: string): string {
  const dotted = /^\\(d?dot)\s*\{\s*(.*?)\s*\}\s*$/.exec(name)
  if (dotted) return plainWolframName(dotted[2]) + dotted[1]
  const word = (text: string): string =>
    text
      .replace(/\\vec\s*/g, '')
      .replace(/\\([A-Za-z]+)/g, (_, command: string) => (GREEK[command] ? `\\[${GREEK[command]}]` : command))
      .replace(/[^A-Za-z0-9\\[\]]/g, '')
  const [base, ...rest] = name.split('_')
  const written = word(base) + rest.map(word).join('')
  if (written === '') return 'v'
  return PROTECTED.has(written) ? written + written : written
}

const CALL: Record<FunctionName, string> = {
  sin: 'Sin',
  cos: 'Cos',
  tan: 'Tan',
  sec: 'Sec',
  csc: 'Csc',
  cot: 'Cot',
  arcsin: 'ArcSin',
  arccos: 'ArcCos',
  arctan: 'ArcTan',
  sinh: 'Sinh',
  cosh: 'Cosh',
  tanh: 'Tanh',
  ln: 'Log',
  log: 'Log10',
  exp: 'Exp',
  abs: 'Abs',
  re: 'Re',
  im: 'Im',
  arg: 'Arg',
  Arg: 'Arg',
  Log: 'Log',
  sgn: 'Sign'
}

const RELATION: Record<Relation, string> = { '<': '<', '<=': '<=', '>': '>', '>=': '>=', '=': '==', '!=': '!=' }

/** A number as Mathematica reads it: 1.5*^-7 for 1.5e-7. */
function number(value: number): string {
  if (!Number.isFinite(value)) return value > 0 ? 'Infinity' : value < 0 ? '-Infinity' : 'Indeterminate'
  const text = String(Number(value.toPrecision(12)))
  return text.replace(/e\+?/, '*^')
}

/** Text put inside a comment: (* and *) in it would open or close one, as Mathematica nests them. */
export function commentText(text: string): string {
  return text.replace(/\(\*/g, '( *').replace(/\*\)/g, '* )')
}

/** What a line of the block cannot be written as, as `\sum`. */
class Unwritable extends Error {}

/** A distribution of stats.ts as Mathematica's, and its density or probabilities at a point. */
function wolframDistribution(family: Family, p: string[]): { pdf: (at: string) => string } {
  const law = (text: string, shift = ''): { pdf: (at: string) => string } => ({ pdf: (at) => `PDF[${text}, ${at}${shift}]` })
  switch (family) {
    case 'normal':
      return law(`NormalDistribution[${p[0]}, Sqrt[${p[1]}]]`)
    case 'lognormal':
      return law(`LogNormalDistribution[${p[0]}, Sqrt[${p[1]}]]`)
    case 'binomial':
      return law(`BinomialDistribution[${p[0]}, ${p[1]}]`)
    case 'bernoulli':
      return law(`BernoulliDistribution[${p[0]}]`)
    case 'geometric':
      // Mathematica's counts the failures before the first success; the course's, the trials.
      return law(`GeometricDistribution[${p[0]}]`, ' - 1')
    case 'negbinomial':
      return law(`PascalDistribution[${p[0]}, ${p[1]}]`)
    case 'hypergeometric':
      return law(`HypergeometricDistribution[${p[2]}, ${p[1]}, ${p[0]}]`)
    case 'poisson':
      return law(`PoissonDistribution[${p[0]}]`)
    case 'duniform':
      return law(`DiscreteUniformDistribution[{${p[0]}, ${p[1]}}]`)
    case 'uniform':
      return law(`UniformDistribution[{${p[0]}, ${p[1]}}]`)
    case 'exponential':
      return law(`ExponentialDistribution[${p[0]}]`)
    case 'gamma':
      // By its rate here, by its scale there.
      return law(`GammaDistribution[${p[0]}, 1/(${p[1]})]`)
    case 'chisq':
      return law(`ChiSquareDistribution[${p[0]}]`)
    case 'beta':
      return law(`BetaDistribution[${p[0]}, ${p[1]}]`)
    case 't':
      return law(`StudentTDistribution[${p[0]}]`)
    case 'f':
      return law(`FRatioDistribution[${p[0]}, ${p[1]}]`)
    case 'weibull':
      return law(`WeibullDistribution[${p[0]}, ${p[1]}]`)
    case 'cauchy':
      return law(`CauchyDistribution[${p[0]}, ${p[1]}]`)
    case 'laplace':
      return law(`LaplaceDistribution[${p[0]}, ${p[1]}]`)
  }
}

/** Binding strengths, as Mathematica's: a part weaker than its place is put in brackets. */
const COMPARE = 30
const PLUS = 40
const TIMES = 50
const POWER = 60
const ATOM = 70

interface Writer {
  /** Symbols written as something else: a slider's derived value, `x[t]` inside NDSolve, `I` in a complex function. */
  instead: Map<string, string>
  /** Functions defined at the top, called by name. */
  defined: Set<string>
  spec: PlotSpec
  /** The own variable of the function being written out, under a name no slider has. */
  params?: ReadonlyMap<string, string>
  /** The variables an item is drawn over, under names of their own: what no call takes away. */
  scope?: ReadonlyMap<string, string>
  /** In a complex plot: powers and roots are complex, not real odd roots. */
  complex?: boolean
}

/** Whether a symbol is a value of the block's own: a slider, a worked-out value or one from the note. */
function isValue(name: string, spec: PlotSpec): boolean {
  return spec.constants.has(name) || spec.params.some((param) => param.name === name) || spec.fromNote.some((value) => value.name === name)
}

function write(expr: Expr, w: Writer, depth = 0): [string, number] {
  if (depth > 30) throw new Unwritable()
  const part = (e: Expr, least: number): string => {
    const [text, strength] = write(e, w, depth + 1)
    return strength < least ? `(${text})` : text
  }
  switch (expr.kind) {
    case 'number':
      return [number(expr.value), expr.value < 0 ? TIMES : ATOM]
    case 'unit':
      return [number(expr.factor), ATOM]
    case 'constant':
      return [expr.name === 'pi' ? 'Pi' : 'E', ATOM]
    case 'symbol': {
      const param = w.params?.get(expr.name) ?? w.scope?.get(expr.name)
      if (param !== undefined) return [param, ATOM]
      const cases = w.spec.functions.get(expr.name)?.cases
      if (cases) return [piecewise(cases, w, depth), ATOM]
      const instead = w.instead.get(expr.name)
      if (instead !== undefined) return [instead, instead.startsWith('(') || /^[\w\\[\]$]+(?:\[[^\]]*\])?$/.test(instead) ? ATOM : PLUS]
      // \overline{z} in a complex function, when it is no value of its own.
      const conjugate = conjugated(expr.name)
      if (conjugate !== null && !isValue(expr.name, w.spec)) return [`Conjugate[${write({ kind: 'symbol', name: conjugate }, w, depth + 1)[0]}]`, ATOM]
      return [wolframName(expr.name), ATOM]
    }
    case 'add': {
      // x^2 - 1, not x^2 + -1.
      const right = expr.right
      if (right.kind === 'negate') return [`${part(expr.left, PLUS)} - ${part(right.operand, PLUS + 1)}`, PLUS]
      if (right.kind === 'number' && right.value < 0) return [`${part(expr.left, PLUS)} - ${number(-right.value)}`, PLUS]
      return [`${part(expr.left, PLUS)} + ${part(expr.right, PLUS)}`, PLUS]
    }
    case 'subtract':
      return [`${part(expr.left, PLUS)} - ${part(expr.right, PLUS + 1)}`, PLUS]
    case 'multiply':
      return [`${part(expr.left, TIMES)}*${part(expr.right, TIMES + 1)}`, TIMES]
    case 'divide':
      return [`${part(expr.left, TIMES)}/${part(expr.right, TIMES + 1)}`, TIMES]
    case 'negate': {
      // Not --x, which is a decrement.
      const operand = part(expr.operand, TIMES)
      return [`-${operand.startsWith('-') ? `(${operand})` : operand}`, TIMES]
    }
    case 'power': {
      // An odd root of a negative number is real, as the block draws it: Surd.
      // In lowest terms and with its sign, as the block reads it: x^{2/6}, x^{-1/3}.
      const exponent = w.complex ? null : fraction(expr.exponent)
      if (exponent && exponent[1] % 2 === 1 && exponent[1] !== 1) {
        const [p, q] = exponent
        const surd = `Surd[${write(expr.base, w, depth + 1)[0]}, ${q}]`
        return p === 1 ? [surd, ATOM] : [`${surd}^${p < 0 ? `(${number(p)})` : number(p)}`, POWER]
      }
      return [`${part(expr.base, POWER + 1)}^${part(expr.exponent, POWER)}`, POWER]
    }
    case 'root': {
      const radicand = write(expr.radicand, w, depth + 1)[0]
      if (expr.index.kind === 'number' && expr.index.value === 2) return [`Sqrt[${radicand}]`, ATOM]
      if (!w.complex && expr.index.kind === 'number' && Number.isInteger(expr.index.value) && expr.index.value % 2 === 1) return [`Surd[${radicand}, ${expr.index.value}]`, ATOM]
      if (!w.complex && expr.index.kind !== 'number') {
        // An index that is a slider: a real odd root when it is an odd whole number, as the block draws it.
        const index = write(expr.index, w, depth + 1)[0]
        // Mod and > stay as they are while the index is a symbol, as the variable of a function written out before
        // its argument goes in, so the test waits for a number; OddQ would answer False at once.
        const odd = `Mod[Rationalize[${index}], 2] == 1 && ${index} > 0`
        return [`If[${odd}, Surd[${radicand}, Rationalize[${index}]], ${part(expr.radicand, POWER + 1)}^(1/(${index}))]`, ATOM]
      }
      return [`${part(expr.radicand, POWER + 1)}^(1/${part(expr.index, TIMES + 1)})`, POWER]
    }
    case 'factorial':
      return [`Factorial[${write(expr.operand, w, depth + 1)[0]}]`, ATOM]
    case 'call': {
      // Outside complex plots the block takes these as real: Re[x] and Im[x] would have no derivative there.
      if (!w.complex && expr.fn === 're') return write(expr.argument, w, depth + 1)
      if (!w.complex && expr.fn === 'im') return ['0', ATOM]
      if (!w.complex && (expr.fn === 'arg' || expr.fn === 'Arg')) {
        const x = write(expr.argument, w, depth + 1)[0]
        return [`Piecewise[{{0, ${x} > 0}, {Pi, ${x} < 0}}, Indeterminate]`, ATOM]
      }
      // In a complex plot log is the natural logarithm, as the block works it out there.
      const name =
        expr.fn === CONJUGATE
          ? 'Conjugate'
          : w.complex && expr.fn === 'log'
            ? 'Log'
            : // A real |x| has a derivative, as the block takes it; Abs is complex and has none.
              !w.complex && expr.fn === 'abs'
              ? 'RealAbs'
              : CALL[expr.fn]
      if (!name) throw new Unwritable()
      return [`${name}[${write(expr.argument, w, depth + 1)[0]}]`, ATOM]
    }
    case 'apply':
      return [apply(expr.fn, expr.argument, w, depth), ATOM]
    case 'derivative': {
      if (expr.by.kind !== 'symbol') throw new Unwritable()
      const name = expr.by.name
      const bound = w.params?.get(name) ?? w.scope?.get(name)
      const order = (by: string): string => (expr.order === 1 ? by : `{${by}, ${expr.order}}`)
      if (bound === undefined && (w.instead.has(name) || isValue(name, w.spec))) {
        // By a slider or a value: by a symbol of its own, and the value put in after, as the block works it out.
        const fresh = `${wolframName(name)}$d`
        const inner: Writer = { ...w, params: new Map([...(w.params ?? []), [name, fresh]]) }
        return [`(D[${write(expr.of, inner, depth + 1)[0]}, ${order(fresh)}] /. ${fresh} -> ${write(expr.by, w, depth + 1)[0]})`, ATOM]
      }
      return [`D[${write(expr.of, w, depth + 1)[0]}, ${order(bound ?? wolframName(name))}]`, ATOM]
    }
    case 'integral': {
      const { lower, upper, over } = expr
      if (!lower || !upper || over.length !== 1) throw new Unwritable()
      if (over[0].kind !== 'symbol') throw new Unwritable()
      const name = over[0].name
      // The integral's own variable, under a name of its own when the block gives that name a value: t in
      // \int_0^x t \, dt is not the slider t. The bounds are outside it.
      const taken = w.instead.has(name) || w.params?.has(name) || w.scope?.has(name) || isValue(name, w.spec)
      const variable = taken ? `${wolframName(name)}$int` : wolframName(name)
      const inner: Writer = taken ? { ...w, params: new Map([...(w.params ?? []), [name, variable]]) } : w
      return [`Integrate[${write(expr.integrand, inner, depth + 1)[0]}, {${variable}, ${write(lower, w, depth + 1)[0]}, ${write(upper, w, depth + 1)[0]}}]`, ATOM]
    }
    default:
      throw new Unwritable()
  }
}

/** `f(…)`: by name when it is defined at the top, else its body with the argument put in. */
function apply(name: string, argument: Expr, w: Writer, depth: number): string {
  const arg = write(argument, w, depth + 1)[0]
  const prime = /^(.*?) ((?:' ?)+)$/.exec(name)
  const base = prime ? prime[1] : name
  const order = prime ? prime[2].replace(/ /g, '').length : 0
  if (w.defined.has(base)) return `${wolframName(base)}${"'".repeat(order)}[${arg}]`
  const definition = w.spec.functions.get(name)
  if (!definition) throw new Unwritable()
  // The function's own variable, under a name no slider has: t in f(t) = a t^2 is not the slider t. As the block
  // works out a call, the variables of the calls it is inside stay bound too: in f(t) = g(t), g(u) = t u, the t
  // in g is f's.
  const variable = `${wolframName(definition.variable)}$arg`
  // In a complex plot the block puts the argument in where the function is written, so the names in a function it
  // calls are that function's own, and only the variables the item is drawn over stay.
  const outer = w.complex ? [] : [...(w.params ?? [])]
  const inner: Writer = { ...w, params: new Map([...outer, [definition.variable, variable]]) }
  const body = write(definition.body, inner, depth + 1)[0]
  return `(${body} /. ${variable} -> ${arg})`
}

function piecewise(cases: CasePiece[], w: Writer, depth: number): string {
  const pieces = cases.filter((piece) => piece.when !== null).map((piece) => `{${write(piece.value, w, depth + 1)[0]}, ${condition(piece.when!, w, depth)}}`)
  const otherwise = cases.find((piece) => piece.when === null)
  // Where no piece holds there is no value, and nothing is drawn.
  return `Piecewise[{${pieces.join(', ')}}, ${otherwise ? write(otherwise.value, w, depth + 1)[0] : 'Indeterminate'}]`
}

function condition(given: Condition, w: Writer, depth = 0): string {
  const parts: string[] = []
  given.sides.forEach((side, index) => {
    const [text, strength] = write(side, w, depth + 1)
    parts.push(strength <= COMPARE ? `(${text})` : text)
    if (index < given.relations.length) parts.push(RELATION[given.relations[index]])
  })
  return parts.join(' ')
}

function rgb(hex: string): string {
  const value = (at: number): string => String(Math.round((parseInt(hex.slice(at, at + 2), 16) / 255) * 1000) / 1000)
  return `RGBColor[${value(1)}, ${value(3)}, ${value(5)}]`
}

/** The look of a line: its color, dashes and thickness. */
function directive(color: string, look: Style | undefined): string {
  const parts = [rgb(color)]
  if (look?.dash === 'dashed') parts.push('Dashed')
  if (look?.dash === 'dotted') parts.push('Dotted')
  if (look?.width === 'thick') parts.push('Thick')
  if (look?.width === 'thin') parts.push('Thin')
  return parts.length === 1 ? parts[0] : `Directive[${parts.join(', ')}]`
}

/**
 * A bound of the view, with four digits of its span: 1000000 + \sin x keeps 999998.9 and 1000001, which four
 * digits of the bound alone would make the same.
 */
const round = (value: number, span = Math.abs(value)): string => {
  const scale = Math.max(Math.abs(value), span)
  const digits = scale === 0 || span === 0 ? 4 : Math.min(15, 4 + Math.max(0, Math.ceil(Math.log10(scale / span))))
  return number(Number(value.toPrecision(digits)))
}

/** A corner of the z-plane, as -2 - 2*I, with four digits of the spans of the view. */
const corner = (re: number, im: number, spanRe: number, spanIm: number): string =>
  `${round(re, spanRe)} ${im < 0 ? '-' : '+'} ${round(Math.abs(im), spanIm)}*I`

/** Symbols an expression uses, other than those bound in it. */
function uses(expr: Expr, spec: PlotSpec, out = new Set<string>(), depth = 0): Set<string> {
  if (depth > 30) return out
  const go = (e: Expr): void => void uses(e, spec, out, depth + 1)
  switch (expr.kind) {
    case 'symbol': {
      const cases = spec.functions.get(expr.name)?.cases
      if (cases) {
        for (const piece of cases) {
          go(piece.value)
          piece.when?.sides.forEach(go)
        }
      } else out.add(expr.name)
      break
    }
    case 'add':
    case 'subtract':
    case 'multiply':
    case 'divide':
      go(expr.left)
      go(expr.right)
      break
    case 'negate':
    case 'factorial':
      go(expr.operand)
      break
    case 'power':
      go(expr.base)
      go(expr.exponent)
      break
    case 'root':
      go(expr.index)
      go(expr.radicand)
      break
    case 'call':
      go(expr.argument)
      break
    case 'apply': {
      go(expr.argument)
      const definition = spec.functions.get(expr.fn)
      if (definition) {
        const inner = uses(definition.body, spec, new Set(), depth + 1)
        inner.delete(definition.variable)
        for (const name of inner) out.add(name)
      }
      break
    }
    case 'derivative':
      go(expr.of)
      break
    case 'integral': {
      const inner = uses(expr.integrand, spec, new Set(), depth + 1)
      for (const variable of expr.over) if (variable.kind === 'symbol') inner.delete(variable.name)
      for (const name of inner) out.add(name)
      if (expr.lower) go(expr.lower)
      if (expr.upper) go(expr.upper)
      break
    }
    default:
      break
  }
  return out
}

export interface WolframOptions {
  /** The scene the block is drawn as, for its ranges; built when not given. */
  scene?: Scene
  /**
   * Put after the names of the functions defined at the top, as f$2: in a notebook, each block's cell defines
   * its own, and evaluating one cell does not change the plots of another.
   */
  suffix?: string
}

/** The block as Wolfram Language code; a line that cannot be written is left as a comment. */
export function plotWolfram(spec: PlotSpec, options: WolframOptions = {}): string {
  naming = { names: new Map(), taken: new Set(BUILT_IN) }
  if (options.suffix) {
    for (const name of spec.functions.keys()) {
      const own = plainWolframName(name) + options.suffix
      naming.names.set(name, own)
      naming.taken.add(own)
    }
  }
  try {
    return writePlot(spec, options)
  } finally {
    naming = null
  }
}

function writePlot(spec: PlotSpec, options: WolframOptions): string {
  const scene = options.scene ?? buildScene(spec)
  const solid = spec.three ? buildSolidScene(spec) : null
  const colors = itemColors(spec.items)
  const noted = new Set(spec.fromNote.map((value) => value.name))
  const top: string[] = []
  const notes: string[] = []

  // Values from the note, fixed: put in by With around the whole, so that another cell giving the name
  // another value does not change this one's plots.
  const fixed = spec.fromNote.map(({ name, value }) => `${wolframName(name)} = ${number(value)}`)
  // Functions that use nothing but their own variable, defined once; the others are written out where they are
  // used. A slider, a value from the note or any other name in a function may be bound by a call or an integral
  // it is made in, as the block works these out, so only there is it known what the name stands for.
  const defined = new Set<string>()
  const complex = spec.items.some((item) => item.kind === 'complex')
  // i is the imaginary unit in a complex block, unless it is given a value. Powers are complex only in complex plots.
  const w: Writer = { instead: new Map(complex && !isValue('i', spec) ? [['i', 'I']] : []), defined, spec }
  for (const [name, definition] of spec.functions) {
    // In a block with complex plots, functions are written out where they are used, as real or complex there,
    // and with their own variables apart from i.
    if (complex || definition.cases || name.includes(' ') || !/^[A-Za-z\\]/.test(name)) continue
    const used = uses(definition.body, spec)
    used.delete(definition.variable)
    if (used.size > 0) continue
    try {
      const body = write(definition.body, w)[0]
      top.push(`${wolframName(name)}[${wolframName(definition.variable)}_] := ${body};`)
      defined.add(name)
    } catch {
      // Written out where it is used, or not at all.
    }
  }
  // A value worked out from the sliders, as k = 2a, written out where it is used:
  // the values it uses first, whatever their order in the block.
  const done = new Set<string>()
  const resolve = (name: string, trail: Set<string>): void => {
    if (done.has(name) || trail.has(name) || noted.has(name)) return
    const expr = spec.constants.get(name)
    if (!expr) return
    trail.add(name)
    for (const symbol of uses(expr, spec)) resolve(symbol, trail)
    trail.delete(name)
    done.add(name)
    try {
      w.instead.set(name, `(${write(expr, w)[0]})`)
    } catch {
      notes.push(`(* ${commentText(name)} could not be written. *)`)
    }
  }
  for (const name of spec.constants.keys()) resolve(name, new Set())

  const x = (e: Expr): string => write(e, w)[0]
  const restricted = (expr: string, variable: string, range?: Range): string => {
    if (!range || !(range.openFrom || range.openTo)) return expr
    const domain = `${x(range.from)} ${range.openFrom ? '<' : '<='} ${variable} ${range.openTo ? '<' : '<='} ${x(range.to)}`
    return `ConditionalExpression[${expr}, ${domain}]`
  }
  const view = scene.view
  const span = (name: string, axis: 'x' | 'y'): string => {
    const range = spec.ranges.get(name) ?? spec.ranges.get(axis)
    if (range) {
      try {
        return `${x(range.from)}, ${x(range.to)}`
      } catch {
        // By the numbers instead.
      }
    }
    const [w, h] = [view.x1 - view.x0, view.y1 - view.y0]
    return axis === 'x' ? `${round(view.x0, w)}, ${round(view.x1, w)}` : `${round(view.y0, h)}, ${round(view.y1, h)}`
  }
  const across = (variable: string): string => `{${variable}, ${span(scene.horizontal, 'x')}}`
  const up = (variable: string): string => `{${variable}, ${span(scene.vertical, 'y')}}`
  /**
   * The variables an item is drawn over, under names of their own where the block gives those names values:
   * t in f(t) = t^2 is not the slider t. Ranges and bounds are outside them, and keep the values.
   */
  const scope = (names: string[]): [Writer, (name: string) => string] => {
    const renamed = new Map<string, string>()
    for (const name of names) if (w.instead.has(name) || isValue(name, spec)) renamed.set(name, `${wolframName(name)}$v`)
    const inner: Writer = renamed.size > 0 ? { ...w, scope: new Map([...(w.scope ?? []), ...renamed]) } : w
    return [inner, (name) => renamed.get(name) ?? wolframName(name)]
  }

  const flow = spec.items.find((item): item is Extract<Item, { kind: 'flow' }> => item.kind === 'flow')
  const plots: string[] = []
  if (solid) {
    const box = solid.box
    // A side of the box as the block writes it, else as it was worked out.
    const side = (name: 'x' | 'y' | 'z'): string => {
      const range = spec.ranges.get(name)
      if (range) {
        try {
          return `${x(range.from)}, ${x(range.to)}`
        } catch {
          // By the numbers instead.
        }
      }
      const [from, to] = name === 'x' ? [box.x0, box.x1] : name === 'y' ? [box.y0, box.y1] : [box.z0, box.z1]
      return `${round(from, to - from)}, ${round(to, to - from)}`
    }
    const env = environment(spec)
    const colors = solidColors(spec.solids)
    /** A parameter's range: as written, else as the picture takes it. */
    const over = (written: { from: Expr; to: Expr } | undefined, numbers: [number, number], as: string): string => {
      if (written) {
        try {
          return `{${as}, ${x(written.from)}, ${x(written.to)}}`
        } catch {
          // By the numbers instead.
        }
      }
      return `{${as}, ${round(numbers[0], numbers[1] - numbers[0])}, ${round(numbers[1], numbers[1] - numbers[0])}}`
    }
    spec.solids.forEach((each, index) => {
      const color = colors[index]
      // A surface seen through, as a region's sides are.
      const clear = each.look?.clear === true || (each.kind === 'level' && each.region === true)
      const fill = clear ? `Directive[${rgb(color)}, Opacity[${CLEAR}]]` : rgb(color)
      try {
        switch (each.kind) {
          case 'surface': {
            const [inner, name] = scope(['x', 'y', 'z'])
            const where = each.conditions.map((one) => condition(one, inner)).join(' && ')
            const region = where ? `, RegionFunction -> Function[{${name('x')}, ${name('y')}, ${name('z')}}, ${where}]` : ''
            plots.push(`Plot3D[Evaluate[${write(each.expr, inner)[0]}], {${name('x')}, ${side('x')}}, {${name('y')}, ${side('y')}}${region}, PlotStyle -> ${fill}]`)
            break
          }
          case 'patch': {
            const [inner, name] = scope(each.variables)
            const ranges = each.variables.map((variable) =>
              over(each.ranges[variable] ?? spec.ranges.get(variable), parameterRange(spec, each, variable, env, box), name(variable))
            )
            plots.push(`ParametricPlot3D[Evaluate[{${[each.x, each.y, each.z].map((e) => write(e, inner)[0]).join(', ')}}], ${ranges.join(', ')}, PlotStyle -> ${fill}]`)
            break
          }
          case 'curve': {
            const [inner, name] = scope([each.variable])
            const range = over(each.restrict ?? spec.ranges.get(each.variable), curveRange(spec, each, env), name(each.variable))
            plots.push(`ParametricPlot3D[Evaluate[{${[each.x, each.y, each.z].map((e) => write(e, inner)[0]).join(', ')}}], ${range}, PlotStyle -> ${directive(color, each.look)}]`)
            break
          }
          case 'point': {
            const at = [each.x, each.y, each.z].map(x).join(', ')
            const label = each.label ? `, Text[Style["${plainName(each.label)}", Italic], {${at}}, {-1.5, -1.5}]` : ''
            plots.push(`Graphics3D[{${rgb(color)}, PointSize[Large], Point[{${at}}]${label}}]`)
            break
          }
          case 'level': {
            const [inner, name] = scope(['x', 'y', 'z'])
            const where = each.conditions.map((one) => condition(one, inner)).join(' && ')
            const region = where ? `, RegionFunction -> Function[{${name('x')}, ${name('y')}, ${name('z')}}, ${where}]` : ''
            plots.push(
              `ContourPlot3D[Evaluate[${write(each.expr, inner)[0]} == 0], {${name('x')}, ${side('x')}}, {${name('y')}, ${side('y')}}, {${name('z')}, ${side('z')}}${region}, ContourStyle -> ${fill}, Mesh -> None]`
            )
            break
          }
          case 'field': {
            const [inner, name] = scope(['x', 'y', 'z'])
            plots.push(
              `VectorPlot3D[Evaluate[{${[each.x, each.y, each.z].map((e) => write(e, inner)[0]).join(', ')}}], {${name('x')}, ${side('x')}}, {${name('y')}, ${side('y')}}, {${name('z')}, ${side('z')}}, VectorStyle -> ${rgb(color)}]`
            )
            break
          }
        }
      } catch {
        notes.push(`(* Line ${each.line + 1} could not be written: ${commentText(each.latex)} *)`)
      }
    })
    const cube = solid.scale.every((s) => s === 1)
    const show =
      plots.length === 0
        ? 'Graphics3D[{}]'
        : `Show[{\n    ${plots.join(',\n    ')}\n  }, PlotRange -> {{${side('x')}}, {${side('y')}}, {${side('z')}}}, AxesLabel -> {"x", "y", "z"}, BoxRatios -> ${cube ? '{1, 1, 1}' : 'Automatic'}]`
    return finish(show)
  }
  spec.items.forEach((item, index) => {
    const color = colors[index]
    const style = directive(color, item.look)
    try {
      switch (item.kind) {
        case 'graph': {
          const [inner, name] = scope([item.variable])
          const variable = name(item.variable)
          const range = item.restrict ? `{${variable}, ${x(item.restrict.from)}, ${x(item.restrict.to)}}` : item.axis === 'x' ? across(variable) : up(variable)
          const expr = restricted(write(item.expr, inner)[0], variable, item.restrict)
          if (item.axis === 'x') plots.push(`Plot[Evaluate[${expr}], ${range}, PlotStyle -> ${style}]`)
          else plots.push(`ParametricPlot[Evaluate[{${expr}, ${variable}}], ${range}, PlotStyle -> ${style}]`)
          break
        }
        case 'curve': {
          const [inner, name] = scope([item.variable])
          const variable = name(item.variable)
          const y = (e: Expr): string => restricted(write(e, inner)[0], variable, item.restrict)
          const range = item.restrict ?? spec.ranges.get(item.variable)
          const over = range ? `{${variable}, ${x(range.from)}, ${x(range.to)}}` : `{${variable}, 0, 2*Pi}`
          if (item.polar) {
            // The block reads r = f(θ) as the point (r cos θ, r sin θ).
            const r = item.x.kind === 'multiply' && item.x.right.kind === 'call' && item.x.right.fn === 'cos' ? y(item.x.left) : null
            if (r) plots.push(`PolarPlot[Evaluate[${r}], ${over}, PlotStyle -> ${style}]`)
            else plots.push(`ParametricPlot[Evaluate[{${y(item.x)}, ${y(item.y)}}], ${over}, PlotStyle -> ${style}]`)
          } else plots.push(`ParametricPlot[Evaluate[{${y(item.x)}, ${y(item.y)}}], ${over}, PlotStyle -> ${style}]`)
          break
        }
        case 'implicit': {
          const [inner, name] = scope(['x', 'y'])
          plots.push(`ContourPlot[Evaluate[${write(item.expr, inner)[0]} == 0], ${across(name('x'))}, ${up(name('y'))}, ContourStyle -> ${style}]`)
          break
        }
        case 'region': {
          const [inner, name] = scope(['x', 'y'])
          const where = item.conditions.map((each) => condition(each, inner)).join(' && ')
          plots.push(`RegionPlot[${where}, ${across(name('x'))}, ${up(name('y'))}, PlotStyle -> Directive[${rgb(color)}, Opacity[0.2]], BoundaryStyle -> ${style}]`)
          break
        }
        case 'field': {
          const [inner, name] = scope(['x', 'y'])
          plots.push(`VectorPlot[Evaluate[{${write(item.x, inner)[0]}, ${write(item.y, inner)[0]}}], ${across(name('x'))}, ${up(name('y'))}, VectorStyle -> ${rgb(color)}]`)
          break
        }
        case 'area': {
          const [inner, name] = scope([item.variable])
          plots.push(`Plot[Evaluate[${write(item.integrand, inner)[0]}], {${name(item.variable)}, ${x(item.lower)}, ${x(item.upper)}}, Filling -> Axis, PlotStyle -> ${style}]`)
          break
        }
        case 'point': {
          const [px, py] = [x(item.x), x(item.y)]
          const name = item.label ? plainName(item.label) : null
          const label = item.look?.coordinates
            ? `Row[{${name ? `"${name} ", ` : ''}"(", NumberForm[N[${px}], 4], ", ", NumberForm[N[${py}], 4], ")"}]`
            : name
              ? `Style["${name}", Italic]`
              : null
          const text = label ? `, Text[${label}, {${px}, ${py}}, {-1.5, -1.5}]` : ''
          plots.push(`Graphics[{${rgb(color)}, PointSize[Large], Point[{${px}, ${py}}]${text}}]`)
          break
        }
        case 'flow': {
          const [u, v] = item.variables.map(wolframName)
          const rates = item.rates.map(x)
          const timed = item.rates.some((rate) => uses(rate, spec).has('t'))
          // The arrows of the flow, faint, unless the rates change with time.
          if (!timed) plots.push(`StreamPlot[Evaluate[{${rates.join(', ')}}], {${u}, ${span(scene.horizontal, 'x')}}, {${v}, ${span(scene.vertical, 'y')}}, StreamStyle -> GrayLevel[0.6]]`)
          break
        }
        case 'orbit': {
          if (!flow) break
          // The path through the point, by NDSolve: forward and back, or over t as the block says.
          const [u, v] = flow.variables.map(wolframName)
          // The time of the path is its own, as the block takes it, even when t is a slider too.
          const [timed, name] = scope(['t'])
          const t = name('t')
          const inner: Writer = { ...timed, instead: new Map([...timed.instead, [flow.variables[0], `${u}[${t}]`], [flow.variables[1], `${v}[${t}]`]]) }
          const rates = flow.rates.map((rate) => write(rate, inner)[0])
          const time = spec.ranges.get('t')
          const [from, to] = time ? [x(time.from), x(time.to)] : ['-20', '20']
          const start = time ? from : '0'
          const solved = `NDSolve[{${u}'[${t}] == ${rates[0]}, ${v}'[${t}] == ${rates[1]}, ${u}[${start}] == ${x(item.x)}, ${v}[${start}] == ${x(item.y)}}, {${u}, ${v}}, {${t}, ${from}, ${to}}]`
          plots.push(`ParametricPlot[Evaluate[{${u}[${t}], ${v}[${t}]} /. First[${solved}]], {${t}, ${from}, ${to}}, PlotStyle -> ${style}]`)
          break
        }
        case 'distribution': {
          const law = wolframDistribution(item.family, item.params.map(x))
          const [, name] = scope(['x'])
          const k = name('x')
          if (FAMILIES[item.family].discrete) plots.push(`DiscretePlot[Evaluate[${law.pdf(k)}], {${k}, Floor[${view.x0}], Ceiling[${view.x1}]}, PlotStyle -> ${style}, ExtentSize -> None]`)
          else plots.push(`Plot[Evaluate[${law.pdf(k)}], ${across(k)}, PlotStyle -> ${style}, PlotRange -> All]`)
          break
        }
        case 'data': {
          if (item.chart === 'histogram') {
            // The bins the plot draws, edge by edge, not Mathematica's own; densities beside a continuous distribution, as drawn.
            const edges = [...histogramBins(item.values, item.bins, item.width).edges]
            // Mathematica's bins leave out their right edge; the plot's last one takes it, as the largest value there.
            const last = edges.length - 1
            if (Math.max(...item.values) >= edges[last] - 1e-12 * Math.max(1, Math.abs(edges[last]))) edges[last] += (edges[last] - edges[last - 1]) * 1e-6
            plots.push(`Histogram[{${item.values.map(number).join(', ')}}, {{${edges.map(number).join(', ')}}}, ${spec.items.some((other) => other.kind === 'distribution' && !FAMILIES[other.family].discrete) || item.density ? '"PDF"' : '"Count"'}, ChartStyle -> ${rgb(color)}]`)
          } else if (item.chart === 'scatter') {
            const points = `{${item.pairs.map(([a, b]) => `{${number(a)}, ${number(b)}}`).join(', ')}}`
            plots.push(`ListPlot[${points}, PlotStyle -> ${style}]`)
            if (item.fit) plots.push(`Plot[Evaluate[Fit[${points}, {1, xx}, xx]], {xx, ${span(scene.horizontal, 'x')}}, PlotStyle -> ${style}]`)
          } else throw new Unwritable()
          break
        }
        case 'probability':
          // Its shading is left out; what it is, is said.
          throw new Unwritable()
        case 'complex': {
          if (item.style === 'grid') throw new Unwritable()
          const [scoped, name] = scope([item.variable])
          const inner: Writer = { ...scoped, complex: true }
          plots.push(`ComplexPlot[Evaluate[${write(item.expr, inner)[0]}], {${name(item.variable)}, ${corner(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0)}, ${corner(view.x1, view.y1, view.x1 - view.x0, view.y1 - view.y0)}}]`)
          break
        }
      }
    } catch {
      notes.push(`(* Line ${item.line + 1} could not be written: ${commentText(item.latex)} *)`)
    }
  })

  const axes = `AxesLabel -> {"${plainName(scene.horizontal)}", "${plainName(scene.vertical)}"}`
  const range = `PlotRange -> {{${span(scene.horizontal, 'x')}}, {${span(scene.vertical, 'y')}}}`
  const ratio = `AspectRatio -> ${round(scene.height / scene.width)}`
  return finish(plots.length === 0 ? 'Graphics[{}]' : `Show[{\n    ${plots.join(',\n    ')}\n  }, ${range}, ${axes}, Axes -> True, Frame -> False, ${ratio}]`)

  /** The picture, in a Manipulate with the sliders, after the functions, and in With for the note's values. */
  function finish(show: string): string {
    const params = spec.params.filter((param) => !spec.constants.has(param.name))
    const body =
      params.length === 0
        ? show.replace(/\n {2}/g, '\n')
        : `Manipulate[\n  ${show},\n  ${params.map((param) => `{{${wolframName(param.name)}, ${number(param.value)}}, ${number(param.min)}, ${number(param.max)}}`).join(',\n  ')}\n]`
    const code = [...top, body].join('\n')
    return [...notes, fixed.length > 0 ? `With[{${fixed.join(', ')}},\n${code}\n]` : code].join('\n')
  }
}
