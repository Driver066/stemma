import { dotsOf, dottedNames, undotted } from './check/derivatives'
import { splitMath, writtenAsCall } from './check/structure'
import { ParseError, parseRelation, symbolName } from './formulas/expression'
import { formatNumber, quantitiesIn, roundedForDisplay } from './formulas/calculate'
import type { Known } from './formulas/calculate'
import {
  capturedBySum,
  derivativesAt,
  freeSymbols,
  hasMatrix,
  inlineFunctions,
  isMatrixName,
  isMatrixValued,
  likelyVariable,
  mapTrees,
  matrixNames,
  boundWithin,
  readSymbolic,
  symbolLatex,
  symbolTree,
  tidyLatex,
  withValues
} from './symbolic'
import type { FunctionDefinition, MatrixNames, SymbolicAnswer, SymbolicOp, SymbolicRequest, Tree } from './symbolic'

/**
 * The symbolic commands of the Edit menu: what each asks SymPy about the
 * math at the cursor, and how the answer is written into the note.
 *
 * - Simplify, Expand and Factor work on the expression before the cursor,
 *   the last side of what is written there, and write `= answer` after it.
 * - Differentiate and Integrate do so too, by a variable that is chosen,
 *   and write `\frac{d}{dx}(…) = answer` or `\int … dx = answer + C`.
 *   Definite Integral asks for the bounds too and writes `\int_a^b … dx = answer`,
 *   `\approx` a decimal when SymPy finds no closed form. What is written as a
 *   derivative or an integral already is worked out, not taken again:
 *   `\int_0^1 x^2\,dx = \frac{1}{3}`; Definite Integral of `\int f\,dx` asks
 *   for the bounds of that integral.
 * - Series does so too, by a variable and about a point that are chosen,
 *   and writes `= ` the Taylor or Laurent series, `+ \cdots`. Limits and
 *   residues need no command of their own: Simplify works out a
 *   `\lim_{z \to a}` or `\operatorname{Res}_{z = a}` that is written.
 * - Analyze Rational Function takes a single expression on its natural real
 *   domain, keeping any points excluded before cancellation.
 * - Solve takes every equation of the formula, for the unknowns chosen.
 * - Series Expansion writes `= ` the Taylor series about 0 in a chosen
 *   variable, to the third term that is not zero.
 * - Eigenvalues and Characteristic Polynomial take the matrix of the formula.
 * - The matrix commands (Inverse, Transpose, Determinant, Rank, Trace,
 *   Reduced Row Echelon Form, Kernel, Image, Diagonalize, e^{tA}) take the
 *   matrix before the cursor, written out or named before, as A of
 *   `A = \begin{pmatrix}…\end{pmatrix}`, and write `,\quad A^{-1} = answer`
 *   after it; else the matrix of the formula, and write after the formula.
 *   Eigenvalues and Characteristic Polynomial find their matrix so too.
 * - A matrix named before stands for its name everywhere: Simplify of
 *   `A^{-1}`, `A^T B` or `\det A` works out that matrix's.
 * - Modulo n: Simplify, Expand and Factor of an expression followed by
 *   `\pmod{n}` work modulo n and write `\equiv answer` before it; of one
 *   `\in \mathbb{F}_p[x]`, in F_p. Solve of congruences `… \equiv … \pmod{n}`
 *   gives the residues that make them all hold, by the Chinese remainder theorem.
 * - Minimal Polynomial takes an algebraic number, Galois Group a polynomial
 *   over ℚ of degree at most 6.
 * - Equations of Motion and Hamiltonian take the Lagrangian of the formula,
 *   the last side with a dot, the coordinates being the symbols whose dots are written:
 *   Lagrange's equations solved for the accelerations, or the momenta, the
 *   Hamiltonian and Hamilton's equations.
 *
 * What does not go after the cursor goes after the formula: in it after
 * `\Rightarrow` when it is in a line, in a formula of its own below it when
 * it is shown on its own.
 */

export type SymbolicCommand =
  | 'simplify'
  | 'expand'
  | 'factor'
  | 'diff'
  | 'integrate'
  | 'definite'
  | 'series'
  | 'solve'
  | 'analyze'
  | 'eigen'
  | 'charpoly'
  | 'minpoly'
  | 'galois'
  | 'lagrange'
  | 'hamilton'
  /** Work Out Result, when its numbers cannot: see `planEvaluate`. In no menu of its own. */
  | 'evaluate'
  | MatrixCommand

/** The commands that work on a matrix. */
export const MATRIX_COMMANDS = [
  'eigen',
  'charpoly',
  'inverse',
  'transpose',
  'det',
  'rank',
  'trace',
  'rref',
  'nullspace',
  'columnspace',
  'diagonalize',
  'exp'
] as const
export type MatrixCommand = (typeof MATRIX_COMMANDS)[number]

const isMatrixCommand = (command: SymbolicCommand): command is MatrixCommand => (MATRIX_COMMANDS as readonly string[]).includes(command)

export const SYMBOLIC_COMMANDS: readonly SymbolicCommand[] = [
  'simplify',
  'expand',
  'factor',
  'diff',
  'integrate',
  'definite',
  'series',
  'solve',
  'analyze',
  ...MATRIX_COMMANDS,
  'minpoly',
  'galois',
  'lagrange',
  'hamilton'
]

/** Why a command cannot be done: the key of its message, and what could not be read. */
export interface PlanError {
  error: 'unreadable' | 'nothing' | 'noEquation' | 'noMatrix' | 'noVelocity' | 'units' | 'notNumber' | 'notPolynomial' | 'notRationalFunction' | 'undefinedDerivative'
  near?: string
}

/** What is written: at the cursor, or after the formula. */
export interface Writing {
  text: string
  where: 'cursor' | 'after'
  /** Written this many characters before the cursor, as before a `\pmod{n}` the line ends with. */
  back?: number
  /** This many characters before where it is written are taken out first, as an `=` the line ends with. */
  remove?: number
  /** More to write after the formula, each a formula of its own. */
  more?: string[]
}

export interface Plan {
  op: SymbolicOp
  exprs: Tree[]
  /** The symbols to choose from, and those chosen at first; null when nothing is to be chosen. */
  choose: { symbols: string[]; chosen: string[]; multiple: boolean } | null
  /** Whether a point is asked for too, as the one a series is about. */
  asksPoint?: boolean
  /** Whether the bounds of a definite integral are asked for too. */
  asksBounds?: boolean
  /** The symbols of the math. */
  symbols: string[]
  /** All the symbols written, bound ones too, as z of `\frac{d}{dz}`, when `symbols` leaves some out: for their assumptions. */
  written?: string[]
  /** The number to work modulo. */
  modulus?: number
  /** The variables sent, from those chosen. */
  vars(chosen: readonly string[]): Tree[]
  /** The coordinates sent, those chosen first, each with its dot and two dots; equations are wanted for the chosen. */
  coordinates?(chosen: readonly string[]): { all: Tree[][]; wanted: number; values?: Tree[][] }
  /** Solved only for the vars left once the derivatives by t are taken: see SymbolicRequest's `present`. */
  present?: boolean
  /** How the answer is written, with the bounds given as written; a key of the message when there is nothing to write. */
  write(answer: Extract<SymbolicAnswer, { ok: true }>, chosen: readonly string[], bounds?: readonly [string, string]): Writing | { error: 'noSolution' | 'unchanged' }
}

/**
 * Plans `command` on math: `before`, what is written before the cursor on its
 * line, and `whole`, all of the formula. `names` are the matrices named in
 * the math before it (see `matrixNames`), the formula's own before the cursor too.
 */
export function planSymbolic(
  command: SymbolicCommand,
  before: string,
  whole: string,
  names?: MatrixNames,
  given?: Given
): Plan | PlanError {
  try {
    if (command === 'evaluate') return planEvaluate(before, names, given)
    if (command === 'solve') return planSolve(whole, names)
    if (isMatrixCommand(command)) return planMatrix(command, before, whole, names)
    if (command === 'lagrange' || command === 'hamilton') return planMechanics(command, whole)
    return planExpression(command, before, names)
  } catch (error) {
    if (error instanceof ParseError) return { error: error.unknownUnit || /^unit/.test(error.message) ? 'units' : 'unreadable', near: error.near }
    throw error
  }
}

/** `\pmod{n}`, `(\mathrm{mod}\ n)` or `\mod n`, as a pattern to put in others: n is the first group that is there. */
const MOD = String.raw`(?:\\pmod\s*\{?\s*(\d+)\s*\}?|\(\s*(?:\\(?:mathrm|operatorname|text)\s*\{\s*mod\s*\}|\\bmod|\\mod)\s*(?:\\[,;: ]|~|\s)*\{?\s*(\d+)\s*\}?\s*\)|\\mod\s*\{?\s*(\d+)\s*\}?)`
/** A line that ends with what it is taken modulo. */
const MOD_AT_END = new RegExp(String.raw`(?:\\[,;:! ]|~|\s)*${MOD}\s*$`)
/** A ring of polynomials over F_p, as `\mathbb{F}_2[x]` or `(\mathbb{Z}/3\mathbb{Z})[x]`. */
const POLYNOMIAL_RING =
  /^(?:\\mathbb\s*\{\s*[FZ]\s*\}\s*_\s*\{?\s*(\d+)\s*\}?|\(?\s*\\mathbb\s*\{\s*Z\s*\}\s*\/\s*(\d+)\s*(?:\\mathbb\s*\{\s*Z\s*\})?\s*\)?)\s*\[\s*[a-zA-Z]\s*\]\s*[.,]?$/

const modulusOf = (match: RegExpExecArray): number => Number(match.slice(1).find((group) => group !== undefined))

/** The expression before the cursor: the last side, or the one before a relation the line ends with. */
function lastExpression(before: string): { text: string; open: boolean; statement: string[]; ring?: number } | null {
  const trailing = /(?:=|\\approx)\s*$/.test(before)
  const { statements } = splitMath(trailing ? before.replace(/(?:=|\\approx)\s*$/, '') : before)
  const statement = statements.at(-1)
  const side = statement?.sides.at(-1)
  if (!statement || !side || side.text.trim() === '') return null
  // `x^4 + 1 \in \mathbb{F}_2[x]`: the polynomial, in F_2.
  const ring = POLYNOMIAL_RING.exec(side.text.trim())
  if (ring && statement.sides.length > 1 && !trailing) {
    const sides = statement.sides.slice(0, -1)
    return { text: (sides.at(-1) as { text: string }).text.trim(), open: false, statement: sides.map((each) => each.text.trim()), ring: modulusOf(ring) }
  }
  return { text: side.text.trim(), open: trailing, statement: statement.sides.map((each) => each.text.trim()) }
}

/** The congruences of a formula, as `x \equiv 2 \pmod{3}`, one a line or between commas. */
function readCongruences(whole: string): { left: string; right: string; modulus: number }[] {
  const lines = whole
    .replace(/\\text\s*\{(?!\s*mod\s*\})[^{}]*\}|\\begin\{\w+\*?\}|\\end\{\w+\*?\}|\\\\|\\q?quad|&|;/g, '\n')
    .split(/\n|,(?![^(]*\))/)
  const found: { left: string; right: string; modulus: number }[] = []
  for (const line of lines) {
    const match = new RegExp(String.raw`^(.*?)\\equiv(.*?)(?:\\[,;:! ]|~|\s)*${MOD}\s*[.,]?\s*$`).exec(line.trim())
    if (!match) continue
    found.push({ left: match[1].trim(), right: match[2].trim(), modulus: Number(match.slice(3).find((group) => group !== undefined)) })
  }
  return found
}

function planExpression(command: Exclude<SymbolicCommand, 'solve' | 'evaluate' | MatrixCommand | 'lagrange' | 'hamilton'>, before: string, names?: MatrixNames): Plan | PlanError {
  const found = lastExpression(before)
  if (!found) return { error: 'nothing' }
  // `2^{100} \pmod{13}`: the expression, worked out modulo 13.
  const modular = command === 'simplify' || command === 'expand' || command === 'factor' ? MOD_AT_END.exec(found.text) : null
  const text = modular ? found.text.slice(0, modular.index).trim() : found.text
  if (text === '') return { error: 'nothing' }
  const read = readSymbolic(text, names)
  if (read.sides.length !== 1) return { error: 'unreadable', near: text }
  if (hasUnit(read.sides[0])) return { error: 'units' }
  // After an `=` the line ends with, an answer worked out numerically takes its place with `\approx`.
  // After `= ` with its space, the answer goes straight after it.
  const trailingEquals = /\s*=\s*$/.exec(before)
  const equals = (answer: string, approx = false): Writing =>
    found.open && approx && trailingEquals
      ? { text: ` \\approx ${answer}`, where: 'cursor', remove: trailingEquals[0].length }
      : { text: (found.open ? (/\s$/.test(before) ? '' : ' ') : approx ? ' \\approx ' : ' = ') + answer, where: 'cursor' }
  if (modular) {
    const modulus = modulusOf(modular)
    const tail = MOD_AT_END.exec(before)
    return {
      op: command as 'simplify' | 'expand' | 'factor',
      exprs: read.sides,
      choose: null,
      symbols: read.symbols,
      modulus,
      vars: () => [],
      write: (answer) => ({ text: ` \\equiv ${tidyLatex(answer.latex ?? '')}`, where: 'cursor', back: tail ? before.length - tail.index : 0 })
    }
  }
  if (found.ring !== undefined && (command === 'simplify' || command === 'expand' || command === 'factor')) {
    return {
      op: command,
      exprs: read.sides,
      choose: null,
      symbols: read.symbols,
      modulus: found.ring,
      vars: () => [],
      write: (answer) => ({ text: `,\\quad ${found.text} = ${tidyLatex(answer.latex ?? '')}`, where: 'cursor' })
    }
  }
  if (command === 'analyze') {
    // In f(t) = 3 the argument names the independent variable. In f(t) = a
    // the free parameter a cannot stand in for t.
    const named = found.statement.length > 1 && /^[A-Za-z]\(([^()]+)\)$/.exec(found.statement[0])
    const parameter = named && readSymbolic(named[1]).sides[0]
    const variable = parameter && parameter.kind === 'symbol' ? parameter.name as string : read.symbols[0]
    if (!variable || variable === 'i' || read.symbols.some((name) => name !== variable) || hasMatrix(read.sides[0]) || found.ring !== undefined) {
      return { error: 'notRationalFunction' }
    }
    return {
      op: command,
      exprs: read.sides,
      choose: null,
      symbols: read.symbols,
      vars: () => [symbolTree(variable)],
      write: ({ analysis }) => {
        if (!analysis) return { error: 'noSolution' }
        const x = symbolLatex(variable)
        const y = x === 'y' ? 'z' : 'y'
        const set = (items: string[]) => items.length ? '\\left\\{' + items.join(',\\; ') + '\\right\\}' : '\\emptyset'
        const lines = analysis.poles.map((pole) => x + ' = ' + pole)
        if (analysis.line !== null) lines.push(y + ' = ' + analysis.line)
        // Keep a selection identifiable when the analysis follows a larger
        // formula, and preserve the original denominator in this mapping.
        const rows = [
          x + ' &\\longmapsto ' + text,
          '\\operatorname{Dom}_{\\mathbb{R}} &= ' + analysis.domain,
          '\\operatorname{Range} &= ' + (analysis.range ?? '?'),
          '\\operatorname{Zeros} &= ' + (analysis.zeros ?? '?'),
          '\\operatorname{Holes} &= ' + set(analysis.holes.map(([a, b]) => '(' + a + ', ' + b + ')')),
          '\\operatorname{Asymptotes} &= ' + set(lines)
        ]
        return { where: 'after', text: '\\begin{aligned} ' + rows.join(' \\\\ ') + ' \\end{aligned}' }
      }
    }
  }
  if (command === 'minpoly') {
    // i is the imaginary unit here, as SymPy takes it.
    if (read.symbols.some((name) => name !== 'i')) return { error: 'notNumber' }
    const name = found.statement.length > 1 && !found.open && /^(?:[a-zA-Z]|\\[a-zA-Z]+)$/.test(found.statement[0]) ? found.statement[0] : null
    return {
      op: 'minpoly',
      exprs: read.sides,
      choose: null,
      symbols: [],
      vars: () => [symbolTree('x')],
      write: (answer) => ({ text: `,\\quad m${name ? `_{${name}}` : ''}(x) = ${tidyLatex(answer.latex ?? '')}`, where: 'cursor' })
    }
  }
  if (command === 'galois') {
    if (read.symbols.length !== 1) return { error: 'notPolynomial' }
    const named = found.statement.length > 1 && !found.open ? /^([a-zA-Z])(?:\([a-zA-Z]\))?$/.exec(found.statement[0]) : null
    const group = named ? `\\operatorname{Gal}(${named[1]})` : `\\operatorname{Gal}\\left(${text}\\right)`
    return {
      op: 'galois',
      exprs: read.sides,
      choose: null,
      symbols: read.symbols,
      vars: () => [symbolTree(read.symbols[0])],
      write: (answer) => ({
        text: `,\\quad ${group} \\cong ${answer.latex ?? ''},\\quad \\left|${group}\\right| = ${answer.order ?? '?'}`,
        where: 'cursor'
      })
    }
  }
  if (command === 'simplify' || command === 'expand' || command === 'factor') {
    return {
      op: command,
      exprs: read.sides,
      choose: null,
      symbols: read.symbols,
      vars: () => [],
      write: (answer) => equals(tidyLatex(answer.latex ?? ''))
    }
  }
  const tree = read.sides[0]
  if (command === 'definite' && !found.open) {
    // `\int f\,dx`, with the bounds asked for: the integral of f by x, between them.
    const integral = indefiniteIntegral(text, tree)
    if (integral) return planDefinite(integral.integrand, integral.variable, integral.integrand, names)
  }
  // What is written as an integral or a derivative already is worked out, not integrated or differentiated again.
  // Only that: `x + \int_0^1 t\,dt` is still integrated by x.
  if ((command === 'integrate' || command === 'definite') && tree.kind === 'integral') {
    const constant = hasIndefinite(tree)
    return {
      op: 'integrate',
      exprs: read.sides,
      choose: null,
      symbols: read.symbols,
      vars: () => [],
      write: (answer) => equals(tidyLatex(answer.latex ?? '') + (constant && !answer.approx ? ' + C' : ''), answer.approx)
    }
  }
  if (command === 'diff' && tree.kind === 'derivative') {
    return { op: 'simplify', exprs: read.sides, choose: null, symbols: read.symbols, vars: () => [], write: (answer) => equals(tidyLatex(answer.latex ?? '')) }
  }
  const variable = likelyVariable(read.symbols)
  if (command === 'series') {
    return {
      op: command,
      exprs: read.sides,
      choose: { symbols: read.symbols, chosen: variable ? [variable] : [], multiple: false },
      asksPoint: true,
      symbols: read.symbols,
      vars: (chosen) => [symbolTree(chosen[0] ?? variable ?? 'x')],
      write: (answer) => equals(tidyLatex(answer.latex ?? ''))
    }
  }
  // `f = …` or `f(x) = …`: the derivative is written of `f`.
  const named = found.statement.length > 1 && !found.open ? /^([a-zA-Z]|\\[a-zA-Z]+)(?:_\{[^{}]*\}|_\w)?(\([^()]*\))?$/.exec(found.statement[0]) : null
  // A sum is integrated in brackets: `\int (x^2 + 1)\,dx`.
  const integrand = named ? found.statement[0] : tree.kind === 'add' || tree.kind === 'subtract' ? `\\left(${found.text}\\right)` : found.text
  if (command === 'definite') return planDefinite(found.text, variable, integrand, names)
  return {
    op: command,
    exprs: read.sides,
    choose: read.symbols.length === 0 ? null : { symbols: read.symbols, chosen: variable ? [variable] : [], multiple: false },
    symbols: read.symbols,
    vars: (chosen) => [symbolTree(chosen[0] ?? variable ?? 'x')],
    write: (answer, chosen) => {
      const by = symbolLatex(chosen[0] ?? variable ?? 'x')
      const result = tidyLatex(answer.latex ?? '')
      if (command === 'diff') {
        let lead: string
        if (named && named[2]) lead = `${found.statement[0].replace(/\(/, "'(")}`
        else if (named) lead = `\\frac{d${found.statement[0]}}{d${by}}`
        else lead = `\\frac{d}{d${by}}\\left(${found.text}\\right)`
        return { text: `,\\quad ${lead} = ${result}`, where: 'cursor' }
      }
      return { text: `,\\quad \\int ${integrand}\\,d${by} = ${result} + C`, where: 'cursor' }
    }
  }
}

/**
 * Definite Integral of `text`, by `variable` when it is one of its symbols, written as
 * `\int_a^b integrand\,dx`, with the bounds that are given.
 */
function planDefinite(text: string, variable: string | null, integrand: string, names?: MatrixNames): Plan | PlanError {
  const read = readSymbolic(text, names)
  if (read.sides.length !== 1) return { error: 'unreadable', near: text }
  if (hasUnit(read.sides[0])) return { error: 'units' }
  // The variable written, as t of `\int a\,dt`, though the integrand has no t; a constant is integrated by x, as it is usually meant.
  const named = variable !== null && !read.symbols.includes(variable) ? [variable, ...read.symbols] : read.symbols
  const symbols = named.length > 0 ? named : ['x']
  const first = variable !== null && symbols.includes(variable) ? variable : likelyVariable(symbols)
  return {
    op: 'integrate',
    exprs: read.sides,
    choose: { symbols, chosen: first ? [first] : [], multiple: false },
    asksBounds: true,
    symbols: read.symbols,
    vars: (chosen) => [symbolTree(chosen[0] ?? first ?? 'x')],
    write: (answer, chosen, bounds) => {
      const by = symbolLatex(chosen[0] ?? first ?? 'x')
      const [lower, upper] = bounds ?? ['', '']
      const result = tidyLatex(answer.latex ?? '')
      return { text: `,\\quad \\int_{${lower.trim()}}^{${upper.trim()}} ${integrand}\\,d${by} ${answer.approx ? '\\approx' : '='} ${result}`, where: 'cursor' }
    }
  }
}

/** `\int f\,dx` with no bounds: f, as written, and x. */
function indefiniteIntegral(text: string, tree: Tree): { integrand: string; variable: string } | null {
  if (tree.kind !== 'integral' || tree.lower !== undefined) return null
  const over = tree.over as Tree[]
  if (over.length !== 1 || over[0].kind !== 'symbol') return null
  const match = /^\\int(?![a-zA-Z])\s*([\s\S]*?)\s*(?:\\[,;:!]\s*|\\cdot\s*)?(?:\\mathrm\s*\{\s*d\s*\}|d)\s*(?:[a-zA-Z]|\\[a-zA-Z]+|\{[^{}]*\})\s*$/.exec(text.trim())
  if (!match || match[1].trim() === '') return null
  return { integrand: match[1].trim(), variable: over[0].name as string }
}

/** Whether there is an integral with no bounds in tree. */
function hasIndefinite(tree: Tree): boolean {
  if (tree.kind === 'integral' && tree.lower === undefined) return true
  return children(tree).some(hasIndefinite)
}

function planMechanics(command: 'lagrange' | 'hamilton', whole: string): Plan | PlanError {
  // The Lagrangian: the last side of the last statement with a dot written, as in `L = T - V = \frac12 m\dot x^2 - …`.
  const statements = splitMath(whole).statements.filter((statement) => /\\d?dot(?![a-zA-Z])/.test(statement.sides.at(-1)?.text ?? ''))
  const text = statements.at(-1)?.sides.at(-1)?.text.trim()
  if (!text) return /\S/.test(whole) ? { error: 'noVelocity' } : { error: 'nothing' }
  const read = readSymbolic(text)
  if (read.sides.length !== 1) return { error: 'unreadable', near: text }
  if (hasUnit(read.sides[0])) return { error: 'units' }
  // The coordinates: what has a dot written, as `\theta` of `\dot\theta`, in the order they appear, each with
  // its dot as written: `\dot{x_1}` and `\dot x_1` are both the velocity of `x_1`.
  const velocities = new Map<string, string[]>()
  for (const name of read.symbols) {
    const coordinate = undotted(name)
    if (coordinate === null || undotted(coordinate) !== null) continue
    velocities.set(coordinate, [...(velocities.get(coordinate) ?? []), name])
  }
  const coordinates = [...velocities.keys()]
  if (coordinates.length === 0) return { error: 'noVelocity' }
  const moving = (name: string): Tree[] => {
    const [velocity, ...others] = velocities.get(name)!
    return [name, velocity, dottedNames(velocity)[0], ...others].map(symbolTree)
  }
  return {
    op: command,
    exprs: read.sides,
    choose: { symbols: coordinates, chosen: [...coordinates], multiple: true },
    symbols: read.symbols,
    vars: () => [],
    // Those not chosen still move: their equations are left out, not their motion.
    coordinates: (chosen) => ({
      all: [...chosen, ...coordinates.filter((name) => !chosen.includes(name))].map(moving),
      wanted: chosen.length
    }),
    write: (answer, chosen) => {
      const pairs = answer.equations ?? []
      if (pairs.length === 0) return { error: 'noSolution' }
      const shown = ([left, right]: [string, string]): string => `${tidyLatex(left)} = ${tidyLatex(right)}`
      if (command === 'lagrange') return { text: pairs.map(shown).join(',\\quad '), where: 'after' }
      const momenta = answer.momenta ?? []
      // Hamilton's equations, with the derivatives of H they come from: q dot = ∂H/∂p, p dot = -∂H/∂q.
      const half = pairs.length / 2
      const hamilton = pairs.map(([left, right], index) => {
        const of =
          index < half
            ? `\\frac{\\partial H}{\\partial ${tidyLatex(momenta[index]?.[0] ?? '')}}`
            : `-\\frac{\\partial H}{\\partial ${symbolLatex(chosen[index - half] ?? '')}}`
        return `${tidyLatex(left)} = ${of} = ${tidyLatex(right)}`
      })
      return {
        text: [...momenta.map(shown), `H = ${tidyLatex(answer.latex ?? '')}`].join(',\\quad '),
        where: 'after',
        more: [hamilton.join(',\\quad ')]
      }
    }
  }
}

/** What the note says about symbols, for Work Out Result: their values, and those that have a unit. */
export interface Given {
  /** Each symbol's value, as a tree: 2 for m of `m = 2`. */
  values: ReadonlyMap<string, Tree>
  /**
   * Symbols with a unit or an uncertainty, which SymPy is not given, for it keeps neither: math that
   * uses them is worked out with numbers or not at all.
   */
  numbersOnly: ReadonlySet<string>
  /** Functions the note defines, as `f(x) = x^2 + 1`: put in where they are called, as `f(3)`. */
  functions?: ReadonlyMap<string, FunctionDefinition>
  /**
   * What symbols with no value are defined as, as 3t^2 for x after `x = 3t^2`: put in before the values, so
   * that `x + 1 =` is 3t^2 + 1 and `\\dot x =` is 6t. See `symbolDefinitions`.
   */
  definitions?: ReadonlyMap<string, Tree>
  /** Symbols that change with time, t: written with a dot, or as `r(t)`, in the note. See `timeDependent`. */
  moving?: ReadonlySet<string>
}

/**
 * What the math in `texts`, in the order it is written, defines symbols as, as `x = r\\cos\\theta`: a
 * symbol alone on the left of `=`, and math with symbols on the right, no unit nor matrix. Those defined
 * before are put in; a symbol given a number later is no longer defined. With `exceptLast`, not the last
 * statement of the last text, the one being worked on.
 */
export function symbolDefinitions(
  texts: readonly string[],
  exceptLast = false,
  functions?: ReadonlyMap<string, FunctionDefinition>,
  valued?: ReadonlySet<string>
): Map<string, Tree> {
  const found = new Map<string, Tree>()
  // Matrices named in the note, as A of d = \\det A: a definition with one is no definition of a number.
  const names = matrixNames(texts, exceptLast)
  // Equations, which define nothing, as E = V(x) after E = 1\\,\\mathrm{J}, x unknown: as numbers read them.
  const equations = new Set((quantitiesIn(texts).equations ?? []).map(({ index, occurrence, name }) => `${index} ${occurrence} ${name}`))
  for (const [index, text] of texts.entries()) {
    if (!text.includes('=') && !/\\coloneqq(?![a-zA-Z])/.test(text)) continue
    const statements = splitMath(text).statements
    if (exceptLast && index === texts.length - 1) statements.pop()
    const occurrences = new Map<string, number>()
    for (const statement of statements) {
      // Counted as numbers count what gives symbols values.
      const giving = equations.size > 0 && !statement.continues && statement.sides.length >= 2 && ['=', ':=', '\\approx'].includes(statement.relations[0])
      const counted = giving && !writtenAsCall(statement.sides[0].text) ? numbersName(statement.sides[0].text) : null
      if (counted !== null) {
        const occurrence = (occurrences.get(counted) ?? 0) + 1
        occurrences.set(counted, occurrence)
        if (equations.has(`${index} ${occurrence} ${counted}`)) continue
      }
      // `:=` written as such defines too, as `E := V_0 x^2` after E had a value; not `\\equiv`, a congruence as often.
      const relation = statement.relationRanges[0] ? text.slice(statement.relationRanges[0].from, statement.relationRanges[0].to).trim() : ''
      const defines = statement.relations[0] === '=' || (statement.relations[0] === ':=' && (relation === ':=' || relation === '\\coloneqq'))
      if (statement.sides.length < 2 || !defines) continue
      let name: string
      try {
        const left = readSymbolic(statement.sides[0].text.trim())
        if (left.sides.length !== 1 || left.sides[0].kind !== 'symbol') continue
        name = left.sides[0].name as string
      } catch (error) {
        if (!(error instanceof ParseError)) throw error
        continue
      }
      // Time, t, is what things change with: not defined, so that `\\dot x` of x = 3t^2 is 6t.
      if (name === TIME) continue
      found.delete(name)
      try {
        // A function the note defines is put in first, as f(t) after `f(u) = u^2`.
        const right = readSymbolic(inlineFunctions(statement.sides[1].text.trim(), functions), names)
        if (right.sides.length !== 1 || right.relations.length > 0) continue
        // `x = y = 2` gives x a value, 2, not y.
        if (statement.sides.length > 2 && numberAtEnd(statement.sides.at(-1)?.text ?? '')) continue
        const tree = right.sides[0]
        const symbols = freeSymbols([tree])
        // A derivative depends on its variable too, as t of `v = \\frac{d}{dt}(3t^2)`.
        const depends = symbols.length > 0 || derivativeVariables(tree).length > 0
        if (!depends || symbols.includes(name) || hasUnit(tree) || hasMatrix(tree)) continue
        // Kept as written, as x^2 of y = x^2 after x = r^2, for \\frac{dy}{dx}: putGiven puts in what x is where it may.
        // Not when it comes back to the symbol, as y = 3x after x = 2y.
        // Followed all the way, as z = x + 1 after x = y + 1, y = z + 1.
        const others = new Map([...found].filter(([each]) => !valued?.has(each) && dotsOf(each) === null))
        let defined = tree
        for (let round = 0; round <= others.size; round++) {
          const next = withValues(defined, others)
          if (JSON.stringify(next) === JSON.stringify(defined)) break
          defined = next
        }
        if (!freeSymbols([defined]).includes(name) && !capturedBySum(tree, found)) found.set(name, tree)
      } catch (error) {
        if (!(error instanceof ParseError)) throw error
      }
    }
  }
  return found
}

/** The name numbers read a symbol alone by, as `v _ { 0 }` of `v_0`; null when the math is not one symbol. */
function numbersName(text: string): string | null {
  try {
    const { sides, relations } = parseRelation(text)
    return relations.length === 0 && sides.length === 1 && sides[0].kind === 'symbol' ? sides[0].name : null
  } catch {
    return null
  }
}

/** Whether math is a number, as 2 of `x = y = 2`, with no symbol in it. */
function numberAtEnd(text: string): boolean {
  try {
    const read = readSymbolic(text.trim())
    return read.sides.length === 1 && freeSymbols(read.sides).length === 0
  } catch (error) {
    if (!(error instanceof ParseError)) throw error
    return false
  }
}

/** The symbols that `texts` write with a dot, as r of `\\dot r`, or as a function of time, as r of `r(t)`. */
export function timeDependent(texts: readonly string[]): Set<string> {
  const found = new Set<string>()
  const SYMBOL = String.raw`(?:\\[a-zA-Z]+|[A-Za-z])(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?`
  // With a subscript after the dot's braces too, as `\\dot{A}_1`, read as the parser names it.
  const dotted = new RegExp(String.raw`\\d?dot\s*(?:\{\s*${SYMBOL}\s*\}|${SYMBOL})(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?`, 'g')
  const ofTime = new RegExp(String.raw`(?<![A-Za-z\\])(${SYMBOL})\s*(?:\\left\s*)?\(\s*t\s*(?:\\right\s*)?\)`, 'g')
  for (const text of texts) {
    for (const match of text.matchAll(dotted)) {
      try {
        const read = readSymbolic(match[0])
        const tree = read.sides[0]
        const base = read.sides.length === 1 && tree.kind === 'symbol' ? dotsOf(tree.name as string)?.base : undefined
        if (base) found.add(base)
      } catch (error) {
        if (!(error instanceof ParseError)) throw error
      }
    }
    for (const match of text.matchAll(ofTime)) found.add(symbolName(match[1]))
  }
  return found
}

/** Time, what `\\dot x` is the derivative of x by. */
const TIME = 't'

/** Math with what the note says of its symbols put in (see `putGiven`), and the symbols that change with time in it. */
interface Put {
  tree: Tree
  /** Symbols that change with time where a derivative by t is taken, as r and θ of `\\frac{d}{dt}(r\\cos\\theta)`. */
  moving: string[]
  /** Those of them with a value, and their dots given values or defined, put in once the derivatives are taken (see `timeWork`): not unknowns. */
  held: string[]
  /** The dots the derivatives by t bring that nothing gives, as \\dot r of \\frac{d}{dt}(r^2): unknowns of an equation. */
  brought: string[]
}

/**
 * Tree with what `given` says of its symbols put in: first what they are defined as, as r\\cos\\theta for x,
 * `\\dot x` and `\\ddot x` of a symbol defined being its derivatives by t; then their values, a derivative by a
 * symbol with a value being worked out there.
 *
 * A derivative by t holds fixed the symbols in it but those the note writes with a dot or as r(t), as in
 * A\\cos(\\omega t); of math without t, as \\alpha r\\cos\\theta, coordinates change with time too (see
 * `isCoordinate`), as r and θ, and the rest, as α, are constants. A derivative of a symbol alone, as `\\frac{dy}{dx}`, that nothing defines is not taken: it would be 0.
 */
function putGiven(tree: Tree, given: Given | undefined): Put | PlanError {
  const definitions = byCanonicalDots(given?.definitions)
  const values = byCanonicalDots(given?.values)
  // `\\dot x` of a symbol defined is its derivative by t, but where it is bound, as by `\\frac{\\partial}{\\partial \\dot x}`;
  // `\\dot x = …` written is taken as it is written.
  // Null where a sum's index would take a symbol of what is put in, as r of \\sum_{r=1}^{3} \\dot x after x = r^2.
  const dotted = (node: Tree): Tree | null => {
    const derivatives = new Map<string, Tree>()
    for (const name of freeSymbols([node])) {
      const dots = dotsOf(name)
      if (dots && !definitions.has(name) && !values.has(name) && definitions.has(dots.base)) {
        // Of what it is defined as, as a value given the symbol is not what its dots are of.
        derivatives.set(name, { kind: 'derivative', of: definitions.get(dots.base) as Tree, by: symbolTree(TIME), order: dots.order })
      }
    }
    return capturedBySum(node, derivatives) ? null : withValues(node, derivatives)
  }
  // Spelled as the dots given are, when any are; else as written.
  // As they are sent when a derivative by t is taken, as \\ddot{r}_1 for \\ddot{r_1}.
  const dotsGiven = definitions.size > 0 || [...values.keys()].some((name) => dotsOf(name) !== null) || timeTaken(tree)
  let put = dotsGiven ? canonicalDots(tree) : tree
  // A definition may use another, defined later: put in again, a few times.
  const expand = (from: Tree, using: ReadonlyMap<string, Tree>): Tree | null => {
    let done = from
    for (let round = 0; round < 6 && definitions.size > 0; round++) {
      const next = dotted(done)
      if (next === null || capturedBySum(next, using)) return null
      const after = withValues(next, using)
      if (JSON.stringify(after) === JSON.stringify(done)) break
      done = after
    }
    return done
  }
  const movingBase = (name: string): boolean => given?.moving?.has(dotsOf(name)?.base ?? name) ?? false
  // What a dot of a symbol that changes with time is defined as, as v of \\dot r = v, waits inside a derivative by t,
  // as of x = r\\dot r, until it is taken: see `held`. Elsewhere it is put in.
  const waiting = new Set([...definitions.keys()].filter((name) => dotsOf(name) !== null && movingBase(name)))
  // A symbol the note has worked out a value of, as x of r = 2, x = r^2, keeps it, as the numbers do: but its dots.
  // So does one whose value has a unit or an uncertainty, as x of r = 2 m, x = r^2: SymPy does not take it.
  const valued = new Set([...definitions.keys()].filter((name) => values.has(name) || given?.numbersOnly.has(name)))
  const first = expand(put, new Map([...definitions].filter(([name]) => !waiting.has(name) && !valued.has(name))))
  if (first === null) return { error: 'unreadable' }
  const kept = new Set(inTimeDerivatives(first).filter((name) => waiting.has(name)))
  const second = expand(first, new Map([...definitions].filter(([name]) => !kept.has(name) && !valued.has(name))))
  if (second === null) return { error: 'unreadable' }
  put = second
  // Inside a derivative by t what a symbol is defined as is put in, a value worked out for it or not, as r = t^2 of
  // x = r^2 after t = 2: its value would be held fixed. Not the dots that wait (see `kept`), nor one whose value has
  // a unit or an uncertainty, which is refused (see `units`).
  const inside = new Map([...definitions].filter(([name]) => !waiting.has(name) && !given?.numbersOnly.has(name)))
  let insideFailed = false
  // Not a symbol bound around it, as k of \\sum_k \\frac{d}{dt}(k^2) after k = t^2.
  const throughTime = (node: Tree, bound: ReadonlySet<string>): Tree => {
    const own = node.kind === 'integral' ? ((node.over as Tree[] | undefined) ?? []) : node.kind in BINDING ? [node[BINDING[node.kind]] as Tree | undefined] : []
    const names = own.flatMap((each) => (each ? freeSymbols([each]) : []))
    const inner = names.length > 0 ? new Set([...bound, ...names]) : bound
    const mapped = mapTrees(node, (child, key) => throughTime(child, boundWithin(node.kind).includes(key) ? inner : bound))
    if (mapped.kind !== 'derivative' || (mapped.by as Tree).name !== TIME || mapped.partial) return mapped
    const of = expand(mapped.of as Tree, new Map([...inside].filter(([name]) => !bound.has(name))))
    if (of === null) insideFailed = true
    return of === null ? mapped : { ...mapped, of }
  }
  if (inside.size > 0 && valued.size > 0) put = throughTime(put, new Set())
  if (insideFailed) return { error: 'unreadable' }
  // A symbol written with a dot and given a value, as r with \\dot r = 7 and r = 2, keeps its value until the
  // derivatives by t are taken: see `held`.
  // The dots of such a symbol written with their values, as \\dot r = 7 in x = r\\dot r, are kept too.
  const marked = new Set([...values.keys()].filter(movingBase))
  const unmarked = new Map([...values].filter(([name]) => !marked.has(name)))
  put = derivativesAt(withValues(put, unmarked), unmarked)
  const moving: string[] = []
  const brought: string[] = []
  let alone: string | null = null
  // Each derivative by t is marked with the symbols that change with time in it, sent with it: see `in_time`.
  // `within` a derivative by t, one by t brings two dots too, as \\ddot r of \\frac{d}{dt}(\\frac{d}{dt}(r^2)).
  const mark = (node: Tree, indexes: ReadonlySet<string>, within: boolean): Tree => {
    let marked = node
    if (node.kind === 'derivative') {
      const of = node.of as Tree
      const by = (node.by as Tree).name
      // Not a variable bound around it, as k of \\sum_k \\frac{d}{dt}(k^2) or r of \\int … dr, which is no coordinate.
      // With the variables of derivatives inside it, as r of \\frac{\\partial}{\\partial r}(r^2), which the answer keeps.
      const symbols = [...new Set([...freeSymbols([of]), ...innerVariables(of)])].filter((name) => name !== by && !indexes.has(name))
      const base = (name: string): string => dotsOf(name)?.base ?? name
      const own: string[] = []
      if (by === TIME && !node.partial) {
        // What the note writes with a dot or as r(t) changes with time; in math without t, coordinates do too.
        const coordinates = !hasTime(of) && of.kind !== 'symbol'
        for (const name of symbols.map(base)) {
          if ((given?.moving?.has(name) || (coordinates && isCoordinate(name))) && !own.includes(name)) own.push(name)
        }
        for (const name of own) if (!moving.includes(name)) moving.push(name)
        // Each symbol taken one or two orders further, as \\ddot r of \\dot r: beyond two the answer has none to write.
        const order = (typeof node.order === 'number' ? node.order : 1) + (within ? 1 : 0)
        for (const name of symbols) {
          const coordinate = base(name)
          if (!own.includes(coordinate)) continue
          const velocity = dottedNames(coordinate)[0]
          const names = [velocity, dottedNames(velocity)[0]]
          const from = dotsOf(name)?.order ?? 0
          // Those given or defined too: what is put in for them is, once the derivatives are taken, and SymPy keeps those left.
          for (const dot of names.slice(from, from + order)) if (dot && !brought.includes(dot)) brought.push(dot)
        }
        marked = { ...node, moving: own }
      }
      const lone = of.kind === 'symbol' ? (of.name as string) : null
      if (lone !== null && lone !== by && !indexes.has(lone) && !(by === TIME && own.includes(base(lone)))) alone ??= lone
    }
    // The variables bound around a derivative: sum indexes, integration variables, those of limits.
    // Not that of a value at a point, as r of \\left.\\frac{d}{dt}(r^2)\\right|_{r=2}, nor of a derivative around it, as r
    // of \\frac{\\partial}{\\partial r}(\\frac{d}{dt}(r^2)): those are taken once the derivative by t is.
    const binds = node.kind === 'integral' ? ((node.over as Tree[] | undefined) ?? []) : ['sum', 'limit', 'residue'].includes(node.kind) ? [node.index ?? node.by] : []
    const bound = binds.map((each) => (each as Tree | undefined)?.name).filter((name): name is string => typeof name === 'string' && name !== TIME)
    const inner = bound.length > 0 ? new Set([...indexes, ...bound]) : indexes
    const inTime = within || (node.kind === 'derivative' && (node.by as Tree).name === TIME && !node.partial)
    // Bound only where they bind, as in the integrand of an integral and not its bounds.
    return mapTrees(marked, (child, key) => mark(child, boundWithin(node.kind).includes(key) ? inner : indexes, inTime))
  }
  put = mark(put, new Set(), false)
  if (alone !== null) return { error: 'undefinedDerivative', near: symbolLatex(alone) }
  const held = [...marked, ...kept].filter((name) => moving.includes(dotsOf(name)?.base ?? name))
  put = withValues(put, new Map([...definitions].filter(([name]) => kept.has(name) && !held.includes(name))))
  put = withValues(put, new Map([...values].filter(([name]) => marked.has(name) && !held.includes(name))))
  return { tree: put, moving, held, brought }
}

/** The part of a node that names the variable it binds, but an integral's: see `boundWithin`. */
const BINDING: Record<string, string> = { sum: 'index', limit: 'by', residue: 'by', at: 'by', derivative: 'by' }

/** Whether tree takes a derivative by t, as \\frac{d}{dt}(\\ddot r). */
function timeTaken(tree: Tree): boolean {
  return (tree.kind === 'derivative' && (tree.by as Tree).name === TIME) || children(tree).some(timeTaken)
}

/** Every symbol in tree, bound ones too, as z of \\frac{d}{dz}(z^3): for their assumptions. */
function allSymbols(tree: Tree): string[] {
  return [...freeSymbols([tree]), ...boundVariables(tree)]
}

/** The variables things in tree bind, as z of \\frac{d}{dz}, k of \\sum_k, x of \\int … dx. */
function boundVariables(tree: Tree): string[] {
  const binds = tree.kind === 'integral' ? ((tree.over as Tree[] | undefined) ?? []) : ['sum', 'limit', 'residue', 'at', 'derivative'].includes(tree.kind) ? [tree.index ?? tree.by] : []
  const own = binds.flatMap((each) => (each && typeof each === 'object' && 'kind' in (each as object) ? freeSymbols([each as Tree]) : []))
  return [...own, ...children(tree).flatMap(boundVariables)]
}

/** The symbols inside the derivatives by t in tree, but partial ones, as \\dot r of \\frac{d}{dt}(r\\dot r). */
function inTimeDerivatives(tree: Tree): string[] {
  const own = tree.kind === 'derivative' && (tree.by as Tree).name === TIME && !tree.partial ? freeSymbols([tree.of as Tree]) : []
  return [...own, ...children(tree).flatMap(inTimeDerivatives)]
}

/** Whether tree has a derivative by t in it that moves symbols with time: see `putGiven`. */
function movesInTime(tree: Tree): boolean {
  return (tree.kind === 'derivative' && Array.isArray(tree.moving) && tree.moving.length > 0) || children(tree).some(movesInTime)
}

/** The variables of the derivatives in tree, as r of \\frac{\\partial}{\\partial r}: but t. */
function innerVariables(tree: Tree): string[] {
  const own = tree.kind === 'derivative' ? [(tree.by as Tree).name].filter((name): name is string => typeof name === 'string' && name !== TIME) : []
  return [...own, ...children(tree).flatMap(innerVariables)]
}

/** The variables of the derivatives in tree, t too, as t of \\frac{d}{dt}(3t^2). */
function derivativeVariables(tree: Tree): string[] {
  const own = tree.kind === 'derivative' ? [(tree.by as Tree).name].filter((name): name is string => typeof name === 'string') : []
  return [...own, ...children(tree).flatMap(derivativeVariables)]
}

/** A dotted symbol spelled one way, as `\\dot{A}_1` for `\\dot{A_1}` too: as the dots of its coordinate are sent. */
function canonicalDot(name: string): string {
  const dots = dotsOf(name)
  if (!dots) return name
  const velocity = dottedNames(dots.base)[0] ?? name
  return dots.order === 1 ? velocity : (dottedNames(velocity)[0] ?? name)
}

/** Tree with each dotted symbol spelled one way: see `canonicalDot`. */
function canonicalDots(tree: Tree): Tree {
  if (tree.kind === 'symbol' && typeof tree.name === 'string') return { ...tree, name: canonicalDot(tree.name) }
  return mapTrees(tree, canonicalDots)
}

/** What a map gives symbols, its dotted symbols spelled one way and its trees too. */
function byCanonicalDots(map: ReadonlyMap<string, Tree> | undefined): Map<string, Tree> {
  return new Map([...(map ?? [])].map(([name, tree]) => [canonicalDot(name), canonicalDots(tree)]))
}

/** Letters coordinates are written with, as textbooks do: x, y, z, r, ρ, θ, φ, s, q, with a subscript too, as x_1. */
const COORDINATES = new Set(['x', 'y', 'z', 'r', '\\rho', '\\theta', '\\vartheta', '\\phi', '\\varphi', 's', 'q'])

/** Whether a symbol is written as a coordinate is: see COORDINATES. */
function isCoordinate(name: string): boolean {
  return COORDINATES.has(name.split(' _ ')[0])
}

/**
 * Whether tree has t in it, where something binds it too, as of `\\int_0^1 \\cos t\\,dt`: but as what a derivative
 * is by, as of `\\frac{d}{dt}(r^2)`, which says nothing of what changes with time.
 */
function hasTime(tree: Tree): boolean {
  if (tree.kind === 'symbol') return tree.name === TIME
  if (tree.kind === 'derivative') return hasTime(tree.of as Tree)
  return children(tree).some(hasTime)
}

/** The coordinates the symbols that change with time are sent as: each with its dot, two dots, and the other spellings of its dot in trees. */
/**
 * What the coordinates are sent as, for Work Out Result: see `timeCoordinates`; with the values the note gives
 * their dots, or what it defines them as, as 7 for \\dot r, put in once the derivatives are taken.
 */
function timeWork(
  moving: readonly string[],
  trees: readonly Tree[],
  given: Given | undefined
): { plan: Pick<Plan, 'coordinates'>; symbols: string[]; units?: boolean } {
  if (moving.length === 0) return { plan: {}, symbols: [] }
  const all = timeCoordinates(moving, trees)
  const values = byCanonicalDots(given?.values)
  const definitions = byCanonicalDots(given?.definitions)
  // A dot whose value has a unit or an uncertainty, as \\dot r = a^2 after a = 2 m: SymPy does not take it.
  const numbersOnly = new Set([...(given?.numbersOnly ?? [])].map(canonicalDot))
  const units = all.some((row) => row.some((each) => numbersOnly.has(each.name as string)))
  const put = all.flatMap((row) =>
    row.flatMap((each) => {
      const name = each.name as string
      let defined = definitions.get(name)
      // What it is defined as may use what is defined after it, as v = u^2 after \\dot r = v.
      // Not those with a value worked out, as v of v = a^2 when a = 2: putGiven puts their values in.
      // Nor dots, as \\dot s in \\dot r = \\frac{d}{dt}(t\\dot s): putGiven keeps them for the derivatives by t.
      const expanding = new Map([...definitions].filter(([other]) => !values.has(other) && !given?.numbersOnly.has(other) && dotsOf(other) === null))
      for (let round = 0; defined && round < 6; round++) {
        // Not where a sum's index would take a symbol of it, as k of v = k in \\dot r = \\sum_k v: left as it is.
        if (capturedBySum(defined, expanding)) return []
        const next = withValues(defined, expanding)
        if (JSON.stringify(next) === JSON.stringify(defined)) break
        defined = next
      }
      // Through what putGiven does too, as for \\dot s of s = t^2 in what \\dot r is defined as.
      const through = defined ? putGiven(defined, given) : undefined
      // A value the note worked out wins, as 4 of \\dot r = a^2 when a = 2, as the numbers do.
      if (values.has(name)) return [[each, values.get(name) as Tree]]
      // Not one that takes a derivative by t itself, as \\dot s of s = q^2: the dot is kept as it is.
      if (through && !('error' in through) && movesInTime(through.tree)) return []
      const value = through && !('error' in through) ? through.tree : undefined
      return value ? [[each, value]] : []
    })
  )
  return {
    ...(units ? { units } : {}),
    plan: { coordinates: () => ({ all, wanted: 0, ...(put.length > 0 ? { values: put } : {}) }) },
    // The symbols put in, for their assumptions and as unknowns, as w of \\dot z = w; t of \\frac{d}{dt}(3t^2) too.
    symbols: [...new Set(put.flatMap(([, value]) => allSymbols(value)))]
  }
}

function timeCoordinates(moving: readonly string[], trees: readonly Tree[]): Tree[][] {
  const written = freeSymbols(trees)
  return moving.map((name) => {
    const velocity = dottedNames(name)[0]
    const others = written.filter((each) => each !== velocity && dotsOf(each)?.order === 1 && dotsOf(each)?.base === name)
    return [name, velocity, dottedNames(velocity)[0], ...others].map(symbolTree)
  })
}

/** The values the note gives, for SymPy: as written when that is exact, as `\frac{1}{3}`; those with units are not given. */
export function givenBy(known: Known): Given {
  const values = new Map<string, Tree>()
  const numbersOnly = new Set([...known.units.keys(), ...[...(known.uncertainty ?? new Map<string, number>())].filter(([, spread]) => spread > 0).map(([name]) => name)])
  for (const [name, value] of known.values) {
    if (numbersOnly.has(name) || !Number.isFinite(value)) continue
    values.set(name, (known.exact?.get(name) as Tree | undefined) ?? { kind: 'number', value, text: String(value) })
  }
  return { values, numbersOnly }
}

/**
 * Work Out Result, when its numbers cannot do it, as for `\det A =`, `\lim_{x \to 0} \frac{\sin x}{x} =`,
 * `(x + 1)^2 - x^2 =` or `x^2 - 5x + 6 = 0`. The symbols `given` has a value for take it.
 *
 * - The expression before the cursor, after an `=` the line ends with or alone, is simplified and
 *   its answer written after it as Simplify writes it: exactly, as `\frac{\pi}{4}`; a number in
 *   decimals after `\approx`, or when decimals were written, or when it has no closed form, the `=`
 *   then becoming `\approx`. An answer with symbols that is what was written comes back `unchanged`.
 * - An equation the line ends with is solved for the symbols without a value, when there are no more
 *   of them than equations: `\quad\Rightarrow\quad x = 2 \quad\text{or}\quad x = 3` is written after it.
 */
function planEvaluate(before: string, names?: MatrixNames, given?: Given): Plan | PlanError {
  const found = lastExpression(before)
  if (!found) return { error: 'nothing' }
  // `x + \quad y =` is one sum, spaced out: not y alone. Only after statements with a relation is the last one alone.
  const statements = splitMath(before.replace(/(?:=|\\approx)\s*$/, '')).statements
  if (statements.slice(0, -1).some((statement) => statement.sides.length < 2)) return { error: 'unreadable' }
  const values = given?.values ?? new Map<string, Tree>()
  const units = (symbols: readonly string[]): boolean => symbols.some((name) => given?.numbersOnly.has(name))
  if (!found.open && found.statement.length >= 2 && found.ring === undefined) {
    const statement = splitMath(before).statements.at(-1)
    if (!statement || statement.relations.some((relation) => relation !== '=')) return { error: 'noEquation' }
    return planEquation(found.statement, names, given)
  }
  // A symbol alone after an equation that holds it, as v of `E = \\frac{1}{2} m v^2 \\implies v =`: the
  // equation solved for it, whatever the note gave it before, its solutions written after the `=`.
  const led = found.open && found.statement.length === 1 && found.ring === undefined ? statements.at(-2) : undefined
  if (led && led.sides.length >= 2 && led.relations.every((relation) => relation === '=')) {
    // Functions the note defines put in, as planEquation does; what cannot be read so, as `f(2)` that may be f of 2
    // or f times 2, is worked out as before.
    const read = (text: string): ReturnType<typeof readSymbolic> | null => {
      try {
        return readSymbolic(inlineFunctions(text, given?.functions), names)
      } catch {
        return null
      }
    }
    const wanted = read(found.text)
    const only = wanted && wanted.sides.length === 1 && wanted.sides[0].kind === 'symbol' ? wanted.symbols[0] : undefined
    const sides = led.sides.map((side) => side.text.trim())
    const readSides = only !== undefined && sides.every((side) => side !== '') ? sides.map(read) : []
    if (only !== undefined && readSides.length > 0 && readSides.every((each) => each !== null) && readSides.some((each) => each?.symbols.includes(only))) {
      const others = <T>(map: ReadonlyMap<string, T> | undefined, left: readonly string[] = [only]): Map<string, T> | undefined =>
        map && new Map([...map].filter(([name]) => !left.some((each) => each === name || canonicalDot(each) === canonicalDot(name))))
      // Nor what the equation itself defines, as E of `E = \\frac{1}{2} m v^2`, which would leave nothing to solve.
      // A symbol alone on a side, whose definition is what another side says: not one written before, as b of `a = b` after `b = t^2`.
      const alone = readSides.flatMap((each, index) => {
        if (!each || each.sides.length !== 1 || each.sides[0].kind !== 'symbol') return []
        const defined = given?.definitions?.get(each.symbols[0])
        const said = (other: (typeof readSides)[number]): boolean => JSON.stringify(other?.sides[0]) === JSON.stringify(defined)
        return defined && readSides.some((other, at) => at !== index && said(other)) ? each.symbols : []
      })
      const without: Given = {
        ...(given ?? { values: new Map(), numbersOnly: new Set() }),
        values: others(given?.values) ?? new Map(),
        numbersOnly: new Set([...(given?.numbersOnly ?? [])].filter((name) => name !== only && canonicalDot(name) !== canonicalDot(only))),
        definitions: others(given?.definitions, [only, ...alone])
      }
      const plan = planEquation(sides, names, without, { name: only, spaced: /\s$/.test(before) })
      if (!('error' in plan) || plan.error === 'units') return plan
    }
  }
  // Modulo n and over F_p, as Simplify does them, with the values given put in.
  if (found.ring !== undefined || MOD_AT_END.test(found.text)) {
    const plan = planExpression('simplify', inlineFunctions(before, given?.functions), names)
    if ('error' in plan) return plan
    const exprs = plan.exprs.map((expr) => withValues(expr, values))
    const symbols = freeSymbols(exprs)
    if (units(symbols)) return { error: 'units' }
    return { ...plan, exprs, symbols }
  }
  const read = readSymbolic(inlineFunctions(found.text, given?.functions), names)
  if (read.sides.length !== 1) return { error: 'unreadable', near: found.text }
  if (hasUnit(read.sides[0])) return { error: 'units' }
  const withGiven = putGiven(read.sides[0], given)
  if ('error' in withGiven) return withGiven
  const { tree, moving, held } = withGiven
  const symbols = freeSymbols([tree]).filter((name) => !held.includes(name))
  const work = timeWork(moving, [tree], given)
  if (work.units) return { error: 'units' }
  const written = [...new Set([...read.symbols, ...symbols, ...allSymbols(tree), ...work.symbols])]
  if (units(symbols)) return { error: 'units' }
  const trailingEquals = /\s*=\s*$/.exec(before)
  const approxWritten = /\\approx\s*$/.test(before)
  const put = (answer: string, approx: boolean): Writing =>
    found.open && approx && trailingEquals
      ? { text: ` \\approx ${answer}`, where: 'cursor', remove: trailingEquals[0].length }
      : { text: (found.open ? (/\s$/.test(before) ? '' : ' ') : approx ? ' \\approx ' : ' = ') + answer, where: 'cursor' }
  // An integral, worked out numerically when it has no closed form; with no bounds, + C. One with no bounds in
  // a larger expression, as `2\int x\,dx`, is not worked out: its constant would be lost.
  const timed = work.plan
  if (tree.kind === 'integral') {
    const constant = tree.lower === undefined
    return {
      op: 'integrate',
      exprs: [tree],
      choose: null,
      symbols,
      written,
      vars: () => [],
      ...timed,
      write: (answer) => {
        if (answer.approx) return put(answer.latex ?? '', true)
        if (approxWritten && answer.number) return put(complexLatex(answer.number), true)
        return put(tidyLatex(answer.latex ?? '') + (constant ? ' + C' : ''), approxWritten)
      }
    }
  }
  if (hasIndefinite(tree)) return { error: 'unreadable', near: found.text }
  return {
    op: 'simplify',
    exprs: [tree],
    choose: null,
    symbols,
    written,
    vars: () => [],
    ...timed,
    write: (answer) => {
      const number = answer.number
      if (number && (approxWritten || answer.decimals || answer.closed === false)) return put(complexLatex(number), !answer.decimals || number.some(roundedForDisplay))
      const latex = tidyLatex(answer.latex ?? '')
      if (sameMath(latex, found.text)) {
        // A number that is what was written, as √2 + i, in decimals; math with symbols, not again.
        if (number) return put(complexLatex(number), !answer.decimals || number.some(roundedForDisplay))
        return { error: 'unchanged' }
      }
      return put(latex, false)
    }
  }
}

/** Two closed scalar expressions SymPy can check when a numeric parser can't read the notation. */
export function planEquality(before: string, names?: MatrixNames, given?: Given): SymbolicRequest | null {
  const statement = splitMath(before).statements.at(-1)
  if (!statement || statement.sides.length !== 2 || statement.relations[0] !== '=') return null
  const exprs: Tree[] = []
  for (const side of statement.sides) {
    const plan = planSymbolic('evaluate', `${side.text} =`, side.text, names, given)
    if ('error' in plan || plan.op !== 'simplify' || plan.symbols.length || plan.modulus || plan.coordinates || plan.exprs.length !== 1) return null
    exprs.push(plan.exprs[0])
  }
  return { op: 'equal', exprs, vars: [] }
}

/**
 * An equation of `sides`, solved: for the symbols without a value, when there are no more of them than
 * equations, `\\quad\\Rightarrow\\quad x = 2 \\quad\\text{or}\\quad x = 3` written after it; or, with
 * `wanted`, for that symbol alone, its solutions written at the cursor after its `=`, as `2 \\quad\\text{or}\\quad v = -2`.
 */
function planEquation(
  sides: readonly string[],
  names: MatrixNames | undefined,
  given: Given | undefined,
  wanted?: { name: string; spaced: boolean }
): Plan | PlanError {
  const units = (symbols: readonly string[]): boolean => symbols.some((name) => given?.numbersOnly.has(name))
  const trees: Tree[] = []
  const moving: string[] = []
  const held: string[] = []
  const brought: string[] = []
  for (const side of sides) {
    const read = readSymbolic(inlineFunctions(side, given?.functions), names)
    if (read.sides.length !== 1) return { error: 'unreadable', near: side }
    if (hasUnit(read.sides[0])) return { error: 'units' }
    // Equations of matrices, as `A = \begin{pmatrix}…`, name them; they are not solved.
    if (isMatrixValued(read.sides[0])) return { error: 'noEquation' }
    const put = putGiven(read.sides[0], given)
    if ('error' in put) return put
    trees.push(put.tree)
    for (const name of put.moving) if (!moving.includes(name)) moving.push(name)
    held.push(...put.held)
    brought.push(...put.brought)
  }
  const equations = trees.slice(1).map((right, index): Tree => ({ kind: 'equation', left: trees[index], right }))
  // With those what the dots a derivative brings are defined as bring, as v of \\dot r = v.
  const work = timeWork(moving, trees, given)
  if (work.units) return { error: 'units' }
  // With the dots the derivatives bring, as \\dot r of \\frac{d}{dt}(r^2) = 4r: unknowns too.
  // With derivatives by t, those of their variables left too, as t of \\frac{d}{dt}(t^3 r): SymPy keeps those still there.
  // With any derivative, as t of \\dot x after x = 3t^2, which is left once it is taken.
  const present = moving.length > 0 || trees.some((tree) => derivativeVariables(tree).length > 0)
  const bound = present ? trees.flatMap(boundVariables) : []
  const symbols = [...new Set([...freeSymbols(trees), ...work.symbols, ...brought, ...bound])].filter((name) => !held.includes(name))
  if (units(symbols)) return { error: 'units' }
  // Spelled as the equation's dotted symbols are once put in, as \\dot{x}_1 for \\dot{x_1}.
  const target = wanted === undefined ? undefined : symbols.includes(wanted.name) ? wanted.name : canonicalDot(wanted.name)
  if (target !== undefined && !symbols.includes(target)) return { error: 'noEquation' }
  // With derivatives, which symbols are left is known once they are taken: SymPy counts them.
  if (symbols.length === 0 || (wanted === undefined && !present && symbols.length > equations.length)) return { error: 'noEquation' }
  return {
    op: 'solve',
    exprs: equations,
    choose: null,
    symbols,
    written: [...new Set([...symbols, ...trees.flatMap(allSymbols), ...work.symbols])],
    ...(present ? { present } : {}),
    vars: () => (wanted !== undefined ? [symbolTree(target as string)] : symbols.map(symbolTree)),
    ...work.plan,
    write: (answer) => {
      const text = solutionsLatex(answer)
      if (text === null) return { error: 'noSolution' }
      // After `v =`, the first solution's value, the others named.
      if (wanted !== undefined) {
        const named = `${tidyLatex((answer.solutions ?? [])[0]?.[0]?.[0] ?? '')} = `
        return { text: (wanted.spaced ? '' : ' ') + (text.startsWith(named) ? text.slice(named.length) : text), where: 'cursor' }
      }
      return { text: ` \\quad\\Rightarrow\\quad ${text}`, where: 'cursor' }
    }
  }
}

/** A number SymPy worked out, its real and imaginary parts, in decimals: `0.5`, `1.5 + 2i`, `-i`. */
export function complexLatex([real, imaginary]: readonly [number, number]): string {
  const scale = Math.max(Math.abs(real), Math.abs(imaginary))
  const tiny = (value: number): boolean => Math.abs(value) <= 1e-12 * scale
  if (tiny(imaginary)) return formatNumber(tiny(real) ? 0 : real)
  const size = Math.abs(imaginary)
  const part = size === 1 ? 'i' : `${formatNumber(size)}i`
  if (tiny(real)) return imaginary < 0 ? `-${part}` : part
  return `${formatNumber(real)} ${imaginary < 0 ? '-' : '+'} ${part}`
}

/** Whether two pieces of LaTeX write the same math, but for spaces, braces, brackets and the signs of products. */
export function sameMath(a: string, b: string): boolean {
  const plain = (text: string): string =>
    text
      .replace(/\\(?:left|right|[,;:! ]|cdot|times)(?![a-zA-Z])|\\(?:mathrm|operatorname)(?=\s*\{)/g, '')
      .replace(/[\s{}*]/g, '')
  return plain(a) === plain(b)
}

function planSolve(whole: string, names?: MatrixNames): Plan | PlanError {
  const congruences = readCongruences(whole)
  if (congruences.length > 0) return planCongruences(congruences)
  const equations: Tree[] = []
  const symbols: string[] = []
  for (const statement of splitMath(whole).statements) {
    if (statement.relations.some((relation) => relation !== '=')) continue
    const sides = statement.sides.map((side) => side.text.trim())
    if (sides.length < 2 || sides.some((side) => side === '')) continue
    // `A = \begin{pmatrix}…\end{pmatrix}` names a matrix: it is not an equation to solve.
    if (names?.has(symbolName(sides[0])) && isMatrixName(sides[0])) continue
    const read = sides.map((side) => readSymbolic(side, names))
    for (let index = 0; index + 1 < read.length; index++) {
      const [left, right] = [read[index].sides[0], read[index + 1].sides[0]]
      if (!left || !right || read[index].sides.length > 1 || read[index + 1].sides.length > 1) return { error: 'unreadable', near: sides[index] }
      if (hasUnit(left) || hasUnit(right)) return { error: 'units' }
      equations.push({ kind: 'equation', left, right })
    }
    for (const each of read) for (const name of each.symbols) if (!symbols.includes(name)) symbols.push(name)
  }
  if (equations.length === 0) return { error: 'noEquation' }
  // As many unknowns as equations is what is usually meant; else they are chosen.
  const chosen = symbols.length <= equations.length ? [...symbols] : equations.length === 1 && symbols.length === 1 ? [...symbols] : []
  return {
    op: 'solve',
    exprs: equations,
    choose: { symbols, chosen, multiple: true },
    symbols,
    vars: (names) => names.map(symbolTree),
    write: (answer) => {
      const text = solutionsLatex(answer)
      return text === null ? { error: 'noSolution' } : { text, where: 'after' }
    }
  }
}

/** The solutions SymPy found, as `x = 2 \quad\text{or}\quad x = 3`; null when there are none. */
function solutionsLatex(answer: Extract<SymbolicAnswer, { ok: true }>): string | null {
  const solutions = answer.solutions ?? []
  if (solutions.length === 0 || solutions.every((solution) => solution.length === 0)) return null
  return solutions
    .map((solution) => solution.map(([name, value]) => `${tidyLatex(name)} = ${tidyLatex(value)}`).join(',\\quad '))
    .join('\\quad\\text{or}\\quad ')
}

function planCongruences(congruences: { left: string; right: string; modulus: number }[]): Plan | PlanError {
  const exprs: Tree[] = []
  const symbols: string[] = []
  for (const { left, right, modulus } of congruences) {
    const [a, b] = [readSymbolic(left), readSymbolic(right)]
    if (a.sides.length !== 1 || b.sides.length !== 1) return { error: 'unreadable', near: a.sides.length !== 1 ? left : right }
    if (!Number.isInteger(modulus) || modulus < 1) return { error: 'unreadable', near: String(modulus) }
    exprs.push({ kind: 'congruence', left: a.sides[0], right: b.sides[0], modulus })
    for (const name of [...a.symbols, ...b.symbols]) if (!symbols.includes(name)) symbols.push(name)
  }
  if (symbols.length === 0) return { error: 'noEquation' }
  const variable = likelyVariable(symbols)
  return {
    op: 'congruence',
    exprs,
    choose: { symbols, chosen: symbols.length === 1 ? [...symbols] : variable ? [variable] : [], multiple: false },
    symbols,
    vars: (names) => names.slice(0, 1).map(symbolTree),
    write: (answer) => (answer.latex ? { text: tidyLatex(answer.latex), where: 'after' } : { error: 'noSolution' })
  }
}

/** The matrix a matrix command works on: as it is read, and how it is written in the answer. */
interface FoundMatrix {
  tree: Tree
  symbols: string[]
  /** Its name, as A, when it has one. */
  name: string | null
  /** How it is written as an operand: its name, the matrix written out, or what it is in brackets. */
  shown: string
  /** Whether it is the expression before the cursor, and the answer goes after it. */
  atCursor: boolean
  /** The relation the line ends with, which is taken out. */
  remove?: number
}

/** Whether `latex` is one matrix written out, as `\begin{pmatrix}…\end{pmatrix}`. */
const ONE_MATRIX = {
  /** Whether `latex` is one matrix written out, not a product of them: its first matrix ends where it does. */
  test(latex: string): boolean {
    const begin = /^\\begin\{([pbBvV]?matrix)\}/.exec(latex)
    if (!begin) return false
    const end = `\\end{${begin[1]}}`
    return latex.indexOf(end) === latex.length - end.length
  }
}

/**
 * The matrix of a matrix command: the expression before the cursor when it is
 * a matrix, written out or named before (see `matrixNames`); else the first
 * written out in the formula.
 */
function findMatrix(before: string, whole: string, names?: MatrixNames): FoundMatrix | PlanError {
  const found = lastExpression(before)
  if (found) {
    try {
      const read = readSymbolic(found.text, names)
      if (read.sides.length === 1 && isMatrixValued(read.sides[0])) {
        const own = names?.has(symbolName(found.text)) ? found.text : null
        const named = !own && found.statement.length > 1 && !found.open && isMatrixName(found.statement[0]) ? found.statement[0] : null
        const name = own ?? named
        const trailing = found.open ? /(?:=|\\approx)\s*$/.exec(before) : null
        return {
          tree: read.sides[0],
          symbols: read.symbols,
          name,
          shown: name ?? (ONE_MATRIX.test(found.text) ? found.text : `\\left(${found.text}\\right)`),
          atCursor: true,
          ...(trailing ? { remove: trailing[0].length } : {})
        }
      }
    } catch (error) {
      if (!(error instanceof ParseError)) throw error
    }
  }
  const statement = splitMath(whole).statements.find((each) => each.sides.some((side) => /\\begin\{[pbB]?matrix\}/.test(side.text)))
  if (!statement) return { error: 'noMatrix' }
  const index = statement.sides.findIndex((side) => /\\begin\{[pbB]?matrix\}/.test(side.text))
  const text = statement.sides[index].text.trim()
  const read = readSymbolic(text, names)
  if (read.sides.length !== 1 || !isMatrixValued(read.sides[0])) return { error: 'noMatrix' }
  const first = statement.sides[0].text.trim()
  const name = index > 0 && isMatrixName(first) ? first : null
  return {
    tree: read.sides[0],
    symbols: read.symbols,
    name,
    shown: name ?? (ONE_MATRIX.test(text) ? text : `\\left(${text}\\right)`),
    atCursor: false
  }
}

/** How a function of a matrix is written: `\ker A`, `\operatorname{rank}(A)`, `\ker\begin{pmatrix}…\end{pmatrix}`. */
function applied(fn: string, matrix: FoundMatrix, brackets = false): string {
  if (matrix.name) return brackets ? `${fn}(${matrix.name})` : `${fn} ${matrix.name}`
  return `${fn}${matrix.shown}`
}

function planMatrix(command: MatrixCommand, before: string, whole: string, names?: MatrixNames): Plan | PlanError {
  const matrix = findMatrix(before, whole, names)
  if ('error' in matrix) return matrix
  const written = (lead: string): Writing =>
    command !== 'eigen' && command !== 'charpoly' && matrix.atCursor
      ? { text: `,\\quad ${lead}`, where: 'cursor', ...(matrix.remove ? { remove: matrix.remove } : {}) }
      : { text: lead, where: 'after' }
  return {
    op: command,
    exprs: [matrix.tree],
    choose: null,
    symbols: matrix.symbols,
    vars: () => (command === 'eigen' || command === 'charpoly' ? [symbolTree('\\lambda')] : []),
    write: (answer) => {
      const result = tidyLatex(answer.latex ?? '')
      const { name, shown } = matrix
      switch (command) {
        case 'charpoly': {
          const of = name && /^[A-Z]$/.test(name) ? `\\det(\\lambda I - ${name})` : 'p(\\lambda)'
          return written(`${of} = ${result}`)
        }
        case 'eigen': {
          const eigen = answer.eigen ?? []
          return written(
            eigen
              .map(([value, multiplicity, vectors], at) => {
                const number = eigen.length > 1 ? `_{${at + 1}}` : ''
                const times = multiplicity > 1 ? `\\ (\\times ${multiplicity})` : ''
                const listed = vectors.map((vector) => tidyLatex(vector)).join(',\\ ')
                return `\\lambda${number} = ${tidyLatex(value)}${times}:\\ ${listed}`
              })
              .join(';\\quad ')
          )
        }
        case 'inverse':
          return written(`${shown}^{-1} = ${result}`)
        case 'transpose':
          return written(`${shown}^{T} = ${result}`)
        case 'det': {
          const one = !name && ONE_MATRIX.test(shown)
          const lead = one ? shown.replace(/^\\begin\{[pbBvV]?matrix\}/, '\\begin{vmatrix}').replace(/\\end\{[pbBvV]?matrix\}$/, '\\end{vmatrix}') : applied('\\det', matrix)
          return written(`${lead} = ${result}`)
        }
        case 'rank':
          return written(`${applied('\\operatorname{rank}', matrix, true)} = ${result}`)
        case 'trace':
          return written(`${applied('\\operatorname{tr}', matrix)} = ${result}`)
        case 'rref':
          return written(`${applied('\\operatorname{rref}', matrix, true)} = ${result}`)
        case 'nullspace':
        case 'columnspace': {
          const vectors = answer.vectors ?? []
          const space = vectors.length === 0 ? '\\left\\{\\mathbf{0}\\right\\}' : `\\operatorname{span}\\left\\{${vectors.map(tidyLatex).join(',\\ ')}\\right\\}`
          return written(`${applied(command === 'nullspace' ? '\\ker' : '\\operatorname{im}', matrix)} = ${space}`)
        }
        case 'diagonalize': {
          const similar = answer.similar
          if (!similar) return { error: 'noSolution' }
          const middle = similar.jordan ? 'J' : 'D'
          return written(`${shown} = P${middle}P^{-1},\\quad P = ${tidyLatex(similar.p)},\\quad ${middle} = ${tidyLatex(similar.d)}`)
        }
        case 'exp':
          return written(`e^{t${name ?? shown}} = ${result}`)
      }
    }
  }
}

function hasUnit(tree: Tree): boolean {
  return hasKind(tree, 'unit')
}

function hasKind(tree: Tree, kind: string): boolean {
  return tree.kind === kind || children(tree).some((child) => hasKind(child, kind))
}

/** The trees in tree, as the operands of a sum and the cells of a matrix. */
function children(tree: Tree): Tree[] {
  return Object.values(tree).flatMap((value) =>
    Array.isArray(value) ? value.flatMap((each) => (Array.isArray(each) ? each.filter(isTree) : isTree(each) ? [each] : [])) : isTree(value) ? [value] : []
  )
}

function isTree(value: unknown): value is Tree {
  return typeof value === 'object' && value !== null && 'kind' in value
}

/**
 * The math before the cursor up to the equation it ends by solving, as `a = b` of `a = b \\implies b =`:
 * there a symbol alone follows an equation that holds it. Else all of it, whose last statement is what is worked out.
 */
export function beforeSolved(before: string, functions?: ReadonlyMap<string, FunctionDefinition>): string {
  const statements = splitMath(before.replace(/(?:=|\\approx)\s*$/, '')).statements
  const [led, last] = [statements.at(-2), statements.at(-1)]
  if (!led || !last || led.sides.length < 2 || last.sides.length !== 1) return before
  // Read as symbols, so that v is in `m v^2` written `mv^2` too; what cannot be read so is all kept.
  const read = (text: string): ReturnType<typeof readSymbolic> | null => {
    try {
      return readSymbolic(text)
    } catch {
      return null
    }
  }
  const alone = read(last.sides[0].text)
  const wanted = alone && alone.sides.length === 1 && alone.sides[0].kind === 'symbol' ? alone.symbols[0] : undefined
  if (wanted === undefined) return before
  // With the functions the note defines put in, as v of `E = f(v)`.
  const holds = led.sides.some((side) => read(inlineFunctions(side.text, functions))?.symbols.some((name) => name === wanted || canonicalDot(name) === canonicalDot(wanted)))
  return holds ? before.slice(0, led.sides[0].from) : before
}
