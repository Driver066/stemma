import { ParseError, parseRelation, symbolName, symbolsIn } from './formulas/expression'
import { aboutComplexNumbers } from './check/steps'
import type { MathItem } from './check/steps'
import { visibleBefore } from './check/scope'
import type { Place } from './check/scope'
import type { Expr } from './formulas/expression'

/**
 * Symbolic math with SymPy: what is asked of the Python program in
 * main/symbolicBridge.ts, and the reading of LaTeX into the trees it is
 * sent. The trees are those of formulas/expression.ts, with matrices
 * (`pmatrix`, `bmatrix`, …) and determinants (`vmatrix`, `\det`) added.
 */

export type SymbolicOp =
  | 'simplify'
  | 'expand'
  | 'factor'
  | 'diff'
  | 'integrate'
  | 'series'
  | 'solve'
  | 'eigen'
  | 'charpoly'
  | 'lagrange'
  | 'hamilton'
  | 'equal'
  | 'congruence'
  | 'minpoly'
  | 'galois'

/** A formula as sent: an Expr, or a matrix, a determinant or an equation made of them. */
export type Tree = { kind: string; [key: string]: unknown }

export interface SymbolicRequest {
  op: SymbolicOp
  exprs: Tree[]
  /** The variable to differentiate or integrate by, the unknowns to solve for, the variable of a characteristic polynomial. */
  vars?: Tree[]
  order?: number
  /** Symbols known to be positive; the others are real, but for those in `complex`. */
  positive?: string[]
  /** Symbols that are complex numbers, as z in complex analysis. */
  complex?: string[]
  /** The point a series is taken about. */
  point?: Tree
  /** The bounds of a definite integral. */
  lower?: Tree
  upper?: Tree
  /** Work modulo this number: in F_p for a prime p. */
  modulus?: number
  /**
   * The generalized coordinates of a Lagrangian: each with its dot, its two dots, and any other spelling of its dot
   * written in it, as `\dot{x_1}` beside `\dot x_1`. All of them move in time.
   */
  coordinates?: Tree[][]
  /** How many of the coordinates, from the first, the equations are wanted for. */
  wanted?: number
}

export type SymbolicAnswer =
  | {
      ok: true
      latex?: string
      /** Each solution: the unknowns and their values, in LaTeX. */
      solutions?: [string, string][][]
      /** Each eigenvalue, its multiplicity and its eigenvectors, in LaTeX. */
      eigen?: [string, number, string[]][]
      /** Whether two expressions are equal; null when SymPy cannot tell. */
      equal?: boolean | null
      /** Whether `latex` is a decimal worked out numerically, as of an integral with no closed form. */
      approx?: boolean
      /** The order of a Galois group, whose name is `latex`. */
      order?: number
      /** Equations of motion, each its two sides in LaTeX: Lagrange's, or Hamilton's. */
      equations?: [string, string][]
      /** The momentum of each coordinate, and what it is, in LaTeX. */
      momenta?: [string, string][]
    }
  | {
      ok: false
      /** SymPy is not installed in `python`. */
      missing?: boolean
      /** No Python was found: the command looked for. */
      noPython?: string
      python?: string
      /** It took too long. */
      timeout?: boolean
      /** What SymPy was given that it cannot work with, as `integral` for one it cannot do. */
      unsupported?: string
      error?: string
    }

/** A formula read for SymPy: its sides and the relations between them. */
export interface SymbolicMath {
  sides: Tree[]
  relations: string[]
  /** The symbols, in the order they first appear, as the parser names them. */
  symbols: string[]
}

const MATRIX = /\\begin\{([pbBvV]?matrix)\}([\s\S]*?)\\end\{\1\}/g
/** What stands in for a matrix while the rest is read; no note writes it. */
const PLACEHOLDER = (index: number): string => `\\Xi_{${9900 + index}}`
const isPlaceholder = (name: string): boolean => /^\\Xi_\{99\d\d\}$/.test(name.replace(/\s+/g, ''))

/** Reads LaTeX math, matrices too. Throws a ParseError for what it does not understand. */
export function readSymbolic(latex: string): SymbolicMath {
  const around = limitOrResidue(latex)
  if (around) return around
  const matrices: Tree[] = []
  let text = latex.replace(MATRIX, (_, kind: string, body: string) => {
    const rows = body
      .split(/\\\\/)
      .map((row) => row.trim())
      .filter((row) => row.length > 0)
      .map((row) => row.split('&').map(cell))
    if (rows.length === 0 || rows.some((row) => row.length !== rows[0].length)) throw new ParseError('matrix', '\\begin{' + kind + '}')
    const matrix: Tree = { kind: 'matrix', rows }
    matrices.push(kind === 'vmatrix' || kind === 'Vmatrix' ? { kind: 'det', operand: matrix } : matrix)
    return ` ${PLACEHOLDER(matrices.length - 1)} `
  })
  text = numberTheory(text, matrices)
  // `\infty`, as the limit of an improper integral `\int_0^\infty`: the parser does not read it.
  text = text.replace(/\\infty(?![a-zA-Z])/g, () => {
    matrices.push({ kind: 'infinity', sign: 1 })
    return ` {${PLACEHOLDER(matrices.length - 1)}} `
  })
  // `\det A` and `\det(A)` of a matrix written out.
  const determinants = new Set<number>()
  text = text.replace(/\\det\s*(?:\\left\s*)?\(?\s*\\Xi_\{(99\d\d)\}\s*(?:\\right\s*)?\)?/g, (_, number: string) => {
    determinants.add(Number(number) - 9900)
    return PLACEHOLDER(Number(number) - 9900)
  })
  if (/\\det(?![a-zA-Z])/.test(text)) throw new ParseError('det', '\\det')
  const { sides, relations } = parseRelation(text)
  // `f(x)` is f of x, or f times x: what the two readings disagree on is not sent.
  const asProducts = parseRelation(text, [], { functions: new Set() })
  if (JSON.stringify(asProducts.sides) !== JSON.stringify(sides)) throw new ParseError('function', text.trim())
  const swap = (expr: Expr): Tree => {
    if (expr.kind === 'symbol' && isPlaceholder(expr.name)) {
      const index = Number(/99\d\d/.exec(expr.name.replace(/\s+/g, ''))![0]) - 9900
      const matrix = matrices[index]
      // One from math around this, as an operand of \bmod: whoever read that puts it back.
      if (matrix === undefined) return expr as Tree
      return determinants.has(index) ? { kind: 'det', operand: matrix } : matrix
    }
    const copy: Tree = { ...expr }
    for (const [key, value] of Object.entries(expr)) {
      if (Array.isArray(value)) copy[key] = value.map((each) => (isExpr(each) ? swap(each) : each))
      else if (isExpr(value)) copy[key] = swap(value)
    }
    return copy
  }
  const swapped = sides.map(swap)
  const symbols: string[] = []
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(walk)
    else if (isTree(value)) {
      if (value.kind === 'matrix' || value.kind === 'det') {
        Object.values(value).forEach(walk)
        return
      }
      if (value.kind === 'mod' || value.kind === 'numberTheory') {
        Object.values(value).forEach(walk)
        return
      }
      for (const name of symbolsIn(value as Expr)) if (!symbols.includes(name)) symbols.push(name)
      // What symbolsIn does not see: matrices and the like inside.
      if (hasMatrix(value) || hasKind(value, PLACED)) Object.values(value).forEach(walk)
    }
  }
  swapped.forEach(walk)
  // `\operatorname{foo}(x)` is a symbol to the step check, but SymPy would lose that it depends on x.
  const opaque = symbols.find((name) => name.startsWith('\\operatorname'))
  if (opaque) throw new ParseError('unknown function', opaque.replace(/\s+/g, ' ').split(' ')[0])
  return { sides: swapped, relations, symbols }
}

/** What is read apart and stands in the math as a placeholder, as matrices do. */
const PLACED = new Set(['mod', 'numberTheory'])

function hasKind(tree: Tree, kinds: ReadonlySet<string>): boolean {
  if (kinds.has(tree.kind)) return true
  return Object.values(tree).some((value) =>
    Array.isArray(value) ? value.some((each) => isTree(each) && hasKind(each, kinds)) : isTree(value) && hasKind(value, kinds)
  )
}

/** The functions of number theory, and what each is called in SymPy. */
const NUMBER_THEORY: [RegExp, string][] = [
  [/^\\gcd(?![a-zA-Z])/, 'gcd'],
  [/^\\(?:operatorname|mathrm)\s*\{\s*(?:lcm|lcd)\s*\}/, 'lcm'],
  [/^\\(?:operatorname|mathrm)\s*\{\s*gcd\s*\}/, 'gcd']
]
/** Euler's φ: only of a number, for φ is as often an angle. */
const TOTIENT = /^\\(?:varphi|phi)\s*(?:\\left\s*)?\(\s*(\d+)\s*(?:\\right\s*)?\)/
/** Where a relation, or something that ends an expression, is at the top level. */
const BOUNDARY = /^(?:=|<|>|,|;|\\(?:le|ge|leq|geq|ne|neq|equiv|approx|quad|qquad|pmod)(?![a-zA-Z]))/

/** Where the bracket that opens at `open` closes, or -1; `\right)` closes `\left(`. */
function closingParen(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const char = text[i]
    if (char === '(' || char === '{' || char === '[') depth++
    else if ((char === ')' || char === '}' || char === ']') && --depth === 0) return i
  }
  return -1
}

/** Splits at commas outside brackets. */
function topLevelParts(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '(' || char === '{' || char === '[') depth++
    else if (char === ')' || char === '}' || char === ']') depth--
    else if (char === ',' && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  parts.push(text.slice(start))
  return parts
}

/** One expression, with what `placed` holds put back for its placeholders, as a \gcd before \bmod. */
function oneSide(text: string, placed: readonly Tree[] = []): Tree {
  const read = readSymbolic(text)
  if (read.sides.length !== 1 || read.relations.length > 0) throw new ParseError('expression', text.trim())
  const restore = (tree: Tree): Tree => {
    if (tree.kind === 'symbol' && typeof tree.name === 'string' && isPlaceholder(tree.name)) {
      const found = placed[Number(/99\d\d/.exec(tree.name.replace(/\s+/g, ''))![0]) - 9900]
      if (!found) throw new ParseError('expression', text.trim())
      return found
    }
    const copy: Tree = { ...tree }
    for (const [key, value] of Object.entries(tree)) {
      if (Array.isArray(value)) copy[key] = value.map((each) => (isTree(each) ? restore(each) : each))
      else if (isTree(value)) copy[key] = restore(value)
    }
    return copy
  }
  return restore(read.sides[0])
}

/**
 * `\gcd(a, b)`, `\operatorname{lcm}(a, b)`, `\varphi(12)` and `a \bmod n`
 * in `text` put in `placed` and replaced by placeholders, as matrices are.
 */
function numberTheory(text: string, placed: Tree[]): string {
  let out = ''
  let i = 0
  while (i < text.length) {
    const rest = text.slice(i)
    const totient = TOTIENT.exec(rest)
    if (totient) {
      placed.push({ kind: 'numberTheory', fn: 'totient', args: [{ kind: 'number', value: Number(totient[1]) }] })
      out += ` ${PLACEHOLDER(placed.length - 1)} `
      i += totient[0].length
      continue
    }
    const named = NUMBER_THEORY.map(([pattern, fn]) => [pattern.exec(rest), fn] as const).find(([match]) => match)
    if (named) {
      const [match, fn] = named
      let at = i + (match as RegExpExecArray)[0].length
      const left = /^\s*(?:\\left\s*)?/.exec(text.slice(at))![0]
      at += left.length
      if (text[at] !== '(') throw new ParseError(fn, (match as RegExpExecArray)[0])
      const close = closingParen(text, at)
      if (close === -1) throw new ParseError(fn, (match as RegExpExecArray)[0])
      const inside = text.slice(at + 1, close).replace(/\\right\s*$/, '')
      const args = topLevelParts(inside).map((part) => oneSide(part))
      if (args.length < 2) throw new ParseError(fn, text.slice(i, close + 1))
      placed.push({ kind: 'numberTheory', fn, args })
      out += ` ${PLACEHOLDER(placed.length - 1)} `
      i = close + 1
      continue
    }
    out += text[i]
    i++
  }
  return modulo(out, placed)
}

/** `a \bmod n`, each at the top level, put in `placed`: `a` back to a relation, `n` on to one. */
function modulo(text: string, placed: Tree[]): string {
  for (;;) {
    const at = topLevelIndex(text, /^\\bmod(?![a-zA-Z])/)
    if (at === -1) return text
    const start = boundaryBefore(text, at)
    const end = boundaryAfter(text, at + '\\bmod'.length)
    const of = text.slice(start, at)
    const by = text.slice(at + '\\bmod'.length, end)
    if (of.trim() === '' || by.trim() === '') throw new ParseError('mod', '\\bmod')
    placed.push({ kind: 'mod', of: oneSide(of, placed), by: oneSide(by, placed) })
    text = `${text.slice(0, start)} ${PLACEHOLDER(placed.length - 1)} ${text.slice(end)}`
  }
}

/** Where `pattern` first matches at the top level of `text`, or -1. */
function topLevelIndex(text: string, pattern: RegExp): number {
  let depth = 0
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === '(' || char === '{' || char === '[') depth++
    else if (char === ')' || char === '}' || char === ']') depth--
    else if (depth === 0 && pattern.test(text.slice(i))) return i
  }
  return -1
}

function boundaryBefore(text: string, at: number): number {
  let depth = 0
  for (let i = at - 1; i >= 0; i--) {
    const char = text[i]
    if (char === ')' || char === '}' || char === ']') depth++
    else if (char === '(' || char === '{' || char === '[') {
      if (depth === 0) return i + 1
      depth--
    } else if (depth === 0 && BOUNDARY.test(text.slice(i))) return i + (BOUNDARY.exec(text.slice(i)) as RegExpExecArray)[0].length
  }
  return 0
}

function boundaryAfter(text: string, from: number): number {
  let depth = 0
  for (let i = from; i < text.length; i++) {
    const char = text[i]
    if (char === '(' || char === '{' || char === '[') depth++
    else if (char === ')' || char === '}' || char === ']') {
      if (depth === 0) return i
      depth--
    } else if (depth === 0 && BOUNDARY.test(text.slice(i))) return i
  }
  return text.length
}

/** `\lim_{` before `z \to a}` and what it is the limit of; `a` may be `0^{+}` or `\infty`. */
const LIMIT = /^\s*\\lim\s*(?:\\limits\s*)?_\s*\{/
/** `\operatorname{Res}_{` before `z = a}` and what it is the residue of. */
const RESIDUE = /^\s*\\(?:operatorname\s*\*?|mathrm)\s*\{\s*Res\s*\}\s*(?:\\limits\s*)?_\s*\{/

/** Where the group that opens at `open` closes, or -1. */
function closing(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return i
  }
  return -1
}

/** A point to take a limit or a series at: a number or expression, or ±∞; a side for one-sided limits. */
export function readPoint(text: string): { point: Tree; side?: '+' | '-' } {
  let written = text.trim()
  let side: '+' | '-' | undefined
  const sided = /\^\s*\{?\s*([+-])\s*\}?\s*$/.exec(written)
  if (sided) {
    side = sided[1] as '+' | '-'
    written = written.slice(0, sided.index).trim()
  }
  const infinity = /^([+-]?)\s*\\infty$/.exec(written)
  if (infinity) return { point: { kind: 'infinity', sign: infinity[1] === '-' ? -1 : 1 }, ...(side ? { side } : {}) }
  const read = readSymbolic(written)
  if (read.sides.length !== 1) throw new ParseError('point', written)
  return { point: read.sides[0], ...(side ? { side } : {}) }
}

/** `\lim_{z \to a} f` or `\operatorname{Res}_{z = a} f` read as one tree, or null when the math is neither. */
function limitOrResidue(latex: string): SymbolicMath | null {
  const limit = LIMIT.exec(latex)
  const residue = limit ? null : RESIDUE.exec(latex)
  const match = limit ?? residue
  if (!match) return null
  const open = match[0].length - 1
  const close = closing(latex, open)
  if (close === -1) throw new ParseError('limit', latex.trim())
  const under = latex.slice(open + 1, close)
  const split = limit ? /\\to(?![a-zA-Z])|\\rightarrow(?![a-zA-Z])/.exec(under) : /=/.exec(under)
  if (!split) throw new ParseError('limit', under.trim())
  const variable = parseRelation(under.slice(0, split.index).trim()).sides
  if (variable.length !== 1 || variable[0].kind !== 'symbol') throw new ParseError('variable', under.slice(0, split.index).trim())
  const { point, side } = readPoint(under.slice(split.index + split[0].length))
  const rest = latex.slice(close + 1)
  const of = readSymbolic(rest)
  if (of.sides.length !== 1 || of.relations.length > 0) throw new ParseError('limit', rest.trim())
  const name = variable[0].name
  const by: Tree = { kind: 'symbol', name }
  const tree: Tree = limit
    ? { kind: 'limit', of: of.sides[0], by, to: point, ...(side ? { side } : {}) }
    : { kind: 'residue', of: of.sides[0], by, at: point }
  const symbols = of.symbols.filter((each) => each !== name)
  return { sides: [tree], relations: [], symbols }
}

/** The symbols that are complex numbers in complex analysis: z, w and ζ, with a subscript or not. */
export function complexSymbols(symbols: readonly string[]): string[] {
  return symbols.filter((name) => /^(?:z|w|\\zeta)(?: _ .*)?$/.test(name))
}

/**
 * Whether the math at `pos`, `whole`, works with complex numbers: it, or
 * math it can use (see `visibleBefore`), names ℂ, has i, a conjugate, a
 * residue, `\operatorname{Log}` or `\arg`.
 */
export function complexAt(items: readonly MathItem[], pos: number, whole: string, place?: Place): boolean {
  return aboutComplexNumbers(whole) || visibleBefore(items, pos, place).some((item) => aboutComplexNumbers(item.latex))
}

function isExpr(value: unknown): value is Expr {
  return typeof value === 'object' && value !== null && 'kind' in value
}

/** A cell of a matrix: one expression. */
function cell(text: string): Tree {
  const { sides, relations } = parseRelation(text.trim())
  if (sides.length !== 1 || relations.length > 0) throw new ParseError('matrix cell', text.trim())
  return sides[0]
}

/** A symbol's name as the parser gives it, `x _ { 1 }`, as LaTeX to show: `x_{1}`. */
export function symbolLatex(name: string): string {
  return name.replace(/\s*([_^{}])\s*/g, '$1').trim()
}

/** The tree of a symbol named as the parser names it. */
export function symbolTree(name: string): Tree {
  return { kind: 'symbol', name }
}

/** Whether a tree has a matrix in it. */
export function hasMatrix(tree: Tree): boolean {
  if (tree.kind === 'matrix') return true
  return Object.values(tree).some((value) =>
    Array.isArray(value) ? value.some((each) => isTree(each) && hasMatrix(each)) : isTree(value) && hasMatrix(value)
  )
}

function isTree(value: unknown): value is Tree {
  return typeof value === 'object' && value !== null && 'kind' in value
}

/** The symbol to differentiate or integrate by first, of those an expression has. */
export function likelyVariable(symbols: readonly string[]): string | null {
  for (const name of ['x', 't', '\\theta', 's', 'u', 'r', 'z', 'y']) if (symbols.includes(name)) return name
  return symbols.length === 1 ? symbols[0] : null
}

const SINGLE = /^(?:[a-zA-Z0-9]|\\[a-zA-Z]+)(?:_\{[^{}]*\}|_[a-zA-Z0-9])?$/

/**
 * SymPy's LaTeX as a person writes it: `\sin{\left(x \right)}` as `\sin x`,
 * and `\cos{\left(2 x \right)}` as `\cos\left(2 x \right)`.
 */
export function tidyLatex(latex: string): string {
  let out = ''
  let index = 0
  const call = /\\(?:sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp)(?:\^\{[^{}]*\})?\{/g
  for (let match = call.exec(latex); match; match = call.exec(latex)) {
    const open = match.index + match[0].length - 1
    let depth = 0
    let close = -1
    for (let i = open; i < latex.length; i++) {
      if (latex[i] === '{') depth++
      else if (latex[i] === '}' && --depth === 0) {
        close = i
        break
      }
    }
    if (close === -1) break
    const inner = latex.slice(open + 1, close)
    const bracketed = /^\\left\((.*)\\right\)$/s.exec(inner.trim())
    // A power after it goes on the function: `\cos^{2} x`, not `\cos x^{2}`.
    const power = /^\^(?:\{[^{}]*\}|[0-9a-zA-Z])/.exec(latex.slice(close + 1))
    let end = close + 1
    out += latex.slice(index, open)
    if (bracketed) {
      if (power) {
        out += power[0]
        end += power[0].length
      }
      out += SINGLE.test(bracketed[1].trim()) ? ' ' + bracketed[1].trim() : inner.trim()
    } else out += latex.slice(open, close + 1)
    index = end
    call.lastIndex = end
  }
  return (out + latex.slice(index)).replace(/ \\right\)/g, '\\right)')
}

/**
 * The symbols said to be positive, as `$x > 0$`, in the math that the
 * formula at `pos` can use; see `visibleBefore`. Pass the items as the
 * value scope reads them.
 */
export function positiveBefore(items: readonly MathItem[], pos: number, place?: Place): string[] {
  const names: string[] = []
  for (const item of visibleBefore(items, pos, place)) {
    const match = /^\s*([^<>=]+?)\s*>\s*0\s*$/.exec(item.latex)
    const name = match ? symbolName(match[1]) : ''
    if (name && !names.includes(name)) names.push(name)
  }
  return names
}
