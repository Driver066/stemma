import { ParseError, parseRelation, symbolName, symbolsIn } from './formulas/expression'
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

/** A formula as sent: an Expr, or a matrix, a determinant or an equation made of them. */
export type Tree = { kind: string; [key: string]: unknown }

export interface SymbolicRequest {
  op: SymbolicOp
  exprs: Tree[]
  /** The variable to differentiate or integrate by, the unknowns to solve for, the variable of a characteristic polynomial. */
  vars?: Tree[]
  order?: number
  /** Symbols known to be positive; the others are real. */
  positive?: string[]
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
      for (const name of symbolsIn(value as Expr)) if (!symbols.includes(name)) symbols.push(name)
      // What symbolsIn does not see: matrices inside.
      if (hasMatrix(value)) Object.values(value).forEach(walk)
    }
  }
  swapped.forEach(walk)
  // `\operatorname{foo}(x)` is a symbol to the step check, but SymPy would lose that it depends on x.
  const opaque = symbols.find((name) => name.startsWith('\\operatorname'))
  if (opaque) throw new ParseError('unknown function', opaque.replace(/\s+/g, ' ').split(' ')[0])
  return { sides: swapped, relations, symbols }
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
