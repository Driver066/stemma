import { ParseError, parseRelation, symbolName, symbolsIn } from './formulas/expression'
import { aboutComplexNumbers } from './check/steps'
import { relationIntent, splitMath } from './check/structure'
import { quantitiesIn } from './formulas/calculate'
import type { MathItem } from './check/steps'
import { visibleBefore } from './check/scope'
import type { Place } from './check/scope'
import type { Expr } from './formulas/expression'
import type { RootBound } from './formulas/rootBounds'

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
  | 'analyze'
  | 'eigen'
  | 'charpoly'
  | 'lagrange'
  | 'hamilton'
  | 'equal'
  | 'congruence'
  | 'minpoly'
  | 'galois'
  | 'inverse'
  | 'transpose'
  | 'det'
  | 'rank'
  | 'trace'
  | 'rref'
  | 'nullspace'
  | 'columnspace'
  | 'diagonalize'
  | 'exp'
  /** The exact value of a point a plot marks: see `pointKind`. */
  | 'plotPoint'
  | 'plotIntersections'

/** One completely solved pair or triple of surfaces. Empty arrays mean a
 * certified empty result. Groups omitted from the answer still need the mesh.
 * Coordinates are in world units, before projection or scaling to the box. */
export interface SymbolicCut {
  items: number[]
  points: { at: [number, number, number]; latex: [string, string, string] }[]
  curves: { latex: string; paths: [number, number, number][][] }[]
}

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
  /** Explicit restrictions on the unknowns of an equation, with open or closed endpoints. */
  rootBounds?: RootBound[]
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
   * written in it, as `\dot{x_1}` beside `\dot x_1`. All of them move in time. For simplify and solve, the
   * symbols that change with time where a derivative by t is taken, so that the derivative of r\cos\theta is
   * \dot r\cos\theta - r\sin\theta\,\dot\theta.
   */
  coordinates?: Tree[][]
  /** How many of the coordinates, from the first, the equations are wanted for. */
  wanted?: number
  /** Values of the coordinates' dots, as [\dot r, 7], put in once the derivatives by t are taken. */
  timeValues?: Tree[][]
  /**
   * For solve: the vars are those it may be solved for; only those still in the equations once the derivatives by t
   * are taken are, as \ddot r of \frac{d}{dt}(\dot r) = 2, and more of them than equations is unsupported, "unknowns".
   */
  present?: boolean
  /**
   * For plotPoint: a zero of exprs[0] in vars[0], a zero of its derivative, where exprs[0] = exprs[1], or the
   * point at `near`; the solution nearest `near`.
   */
  pointKind?: 'zero' | 'extremum' | 'intersection' | 'at'
  near?: number
  /** For plotIntersections, each expression is zero on its surface.
   * The sampling box in axis order, from min to max for x, y and z. */
  bounds?: [number, number, number, number, number, number]
}

export type SymbolicAnswer =
  | {
      ok: true
      latex?: string
      /** Points excluded by a cancelled denominator, for the note only. */
      domain?: string
      /** A rational expression on its natural real domain. A missing set was not determined exactly. */
      analysis?: {
        domain: string
        range: string | null
        zeros: string | null
        holes: [string, string][]
        poles: string[]
        line: string | null
      }
      /** Each solution: the unknowns and their values, in LaTeX. */
      solutions?: [string, string][][]
      /** Each eigenvalue, its multiplicity and its eigenvectors, in LaTeX. */
      eigen?: [string, number, string[]][]
      /** A point of a plot, exactly: x and y in LaTeX, and their values. */
      point?: [string, string]
      /** Surface indices refer to the input expressions. */
      cuts?: SymbolicCut[]
      values?: [number, number]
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
      /** Vectors in LaTeX, as those that span the kernel or the image of a matrix. */
      vectors?: string[]
      /** P and D, or P and J when the matrix cannot be diagonalized, of A = P D P^{-1}, in LaTeX. */
      similar?: { p: string; d: string; jordan: boolean }
      /** Of Simplify, when the answer is a number: its real and imaginary parts. */
      number?: [number, number]
      /** Of Simplify, whether the answer is a closed form, as \frac{\pi}{4} or \sqrt{2}: no function is left in it, as of \sin 1, nor a decimal. */
      closed?: boolean
      /** Whether a number with decimals was written: the answer is wanted in decimals then. */
      decimals?: boolean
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

/**
 * Matrices that math before has named, as `A = \begin{pmatrix}…\end{pmatrix}`,
 * by the name the parser gives: what `A^{-1}`, `A^T` and `\det A` are taken of.
 */
export type MatrixNames = ReadonlyMap<string, Tree>

/** `^T`, `^{\top}`, `^{\intercal}`, `^{\mathsf{T}}`: the transpose, as `^{T}`. */
const TRANSPOSE = /\^\s*(?:\{\s*(?:\\top|\\intercal|\\(?:mathsf|mathrm|rm|sf)\s*\{?\s*T\s*\}?)\s*\}|\\top(?![a-zA-Z])|\\intercal(?![a-zA-Z]))/g
/** `^\dagger`, `^*`, `^{\ast}`: the conjugate transpose of a matrix, the conjugate of a number. */
const ADJOINT = /\^\s*(?:\{\s*(?:\\dagger|\\ast|\*)\s*\}|\\dagger(?![a-zA-Z])|\\ast(?![a-zA-Z])|\*)/g
/** The exponent that `ADJOINT` is read as. */
export const DAGGER = '\\dagger'
/** A name a matrix can have: `A`, `A_1`, `A_{12}`, `\mathbf{A}`. */
const MATRIX_NAME = String.raw`(?:[A-Za-z](?![a-zA-Z])(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?|\\(?:mathbf|boldsymbol|mathrm|mathsf|mathit)\s*\{\s*[A-Za-z]\s*\}|\\(?:mathbf|boldsymbol)\s+[A-Za-z](?![a-zA-Z]))`
/** `\det(`, `\operatorname{tr}\left(` or `\operatorname{rank}(` before what it is of. */
const BRACKETED_FUNCTION = /\\(det|operatorname\s*\{\s*(?:tr|rank)\s*\}|mathrm\s*\{\s*(?:tr|rank)\s*\})\s*(?:\\left\s*)?\(/

/**
 * `\det(\lambda I - A)` and the like, of anything in brackets, in `text` put
 * in `placed` and replaced by placeholders, as matrices are.
 */
function bracketedFunctions(text: string, placed: Tree[], names?: MatrixNames): string {
  for (let match = BRACKETED_FUNCTION.exec(text); match; match = BRACKETED_FUNCTION.exec(text)) {
    const open = match.index + match[0].length - 1
    const close = closingParen(text, open)
    if (close === -1) throw new ParseError('det', match[0])
    const read = readSymbolic(text.slice(open + 1, close).replace(/\\right\s*$/, ''), names)
    if (read.sides.length !== 1 || read.relations.length > 0) throw new ParseError('det', text.slice(match.index, close + 1))
    const fn = match[1]
    placed.push(fn === 'det' ? { kind: 'det', operand: read.sides[0] } : { kind: 'matrixFn', fn: /rank/.test(fn) ? 'rank' : 'trace', operand: read.sides[0] })
    text = `${text.slice(0, match.index)} ${PLACEHOLDER(placed.length - 1)} ${text.slice(close + 1)}`
  }
  return text
}

/**
 * `\left.` before what is evaluated at a point, as `\left. \frac{d}{dx} x^2 \right|_{x = 3}`; at the start,
 * the `.` alone, as the formula's statements give it, without `\left`.
 */
const EVALUATED = /\\left\s*\.|^\s*\.(?![0-9]|\s*\\(?:dot|bar|overline)\s*\{?\s*[0-9])/

/**
 * `\left. f \right|_{x = a}`, f with a put for x, in `text` put in `placed` and replaced by
 * placeholders, as matrices are: what `f'(a)` of a function the note defines is written as.
 */
function evaluatedAt(text: string, placed: Tree[], names?: MatrixNames): string {
  for (let match = EVALUATED.exec(text); match; match = EVALUATED.exec(text)) {
    // The \right| that goes with it: \left and \right in between pair up.
    const pairs = /\\(left|right)(?![a-zA-Z])/g
    pairs.lastIndex = match.index + match[0].length
    let depth = 0
    let close: RegExpExecArray | null = null
    for (let each = pairs.exec(text); each; each = pairs.exec(text)) {
      if (each[1] === 'left') depth++
      else if (depth > 0) depth--
      else {
        close = each
        break
      }
    }
    const bar = close ? /^\\right\s*(?:\||\\vert(?![a-zA-Z]))\s*_\s*\{/.exec(text.slice(close.index)) : null
    if (!close || !bar) throw new ParseError('evaluated at', match[0])
    const open = close.index + bar[0].length - 1
    const end = closing(text, open)
    if (end === -1) throw new ParseError('evaluated at', text.slice(close.index))
    const point = /^([^=]+)=(.+)$/s.exec(text.slice(open + 1, end))
    if (!point) throw new ParseError('evaluated at', text.slice(close.index, end + 1))
    const variable = parseRelation(point[1].trim()).sides
    if (variable.length !== 1 || variable[0].kind !== 'symbol') throw new ParseError('variable', point[1].trim())
    const of = readSymbolic(text.slice(match.index + match[0].length, close.index), names)
    const at = readSymbolic(point[2], names)
    if (of.sides.length !== 1 || of.relations.length > 0 || at.sides.length !== 1 || at.relations.length > 0) {
      throw new ParseError('evaluated at', text.slice(match.index, end + 1))
    }
    placed.push({ kind: 'at', of: of.sides[0], by: { kind: 'symbol', name: variable[0].name }, at: at.sides[0] })
    text = `${text.slice(0, match.index)} {${PLACEHOLDER(placed.length - 1)}} ${text.slice(end + 1)}`
  }
  return text
}

/** `u \cdot v` of two column vectors, which the bridge takes as their dot product. */
function isScalarDot(tree: Tree): boolean {
  return tree.kind === 'multiply' && tree.op === 'dot' && isTree(tree.left) && isTree(tree.right) && shape(tree.left)?.[1] === 1 && shape(tree.right)?.[1] === 1
}

/** Rows and columns of a matrix-valued tree, where they can be told without working it out. */
function shape(tree: Tree): [number, number] | null {
  switch (tree.kind) {
    case 'matrix': {
      const rows = (tree as unknown as { rows: unknown[][] }).rows
      return [rows.length, rows[0]?.length ?? 0]
    }
    case 'negate':
      return isTree(tree.operand) ? shape(tree.operand) : null
    case 'add':
    case 'subtract':
    case 'divide': {
      const left = isTree(tree.left) && isMatrixValued(tree.left) ? shape(tree.left) : null
      return left ?? (tree.kind !== 'divide' && isTree(tree.right) && isMatrixValued(tree.right) ? shape(tree.right) : null)
    }
    case 'multiply': {
      if (isScalarDot(tree) || !isTree(tree.left) || !isTree(tree.right)) return null
      const left = isMatrixValued(tree.left), right = isMatrixValued(tree.right)
      if (left && right) {
        const a = shape(tree.left), b = shape(tree.right)
        return a && b ? [a[0], b[1]] : null
      }
      return left ? shape(tree.left) : right ? shape(tree.right) : null
    }
    case 'power': {
      if (!isTree(tree.base)) return null
      const base = shape(tree.base)
      const exponent = tree.exponent as Tree
      const flips = exponent.kind === 'symbol' && (exponent.name === 'T' || exponent.name === DAGGER)
      return base && flips ? [base[1], base[0]] : base
    }
    default:
      return null
  }
}

/** Whether tree is a matrix, not a number made of one, as a determinant. */
export function isMatrixValued(tree: Tree): boolean {
  if (tree.kind === 'matrix') return true
  if (tree.kind === 'det' || tree.kind === 'matrixFn' || tree.kind === 'symbol' || tree.kind === 'number') return false
  // u \cdot v of two column vectors is a number; 2 \cdot A and A \cdot B are matrices, as the bridge works them out.
  if (isScalarDot(tree)) return false
  return Object.values(tree).some((value) => (Array.isArray(value) ? value.some((each) => isTree(each) && isMatrixValued(each)) : isTree(value) && isMatrixValued(value)))
}

/** Whether `latex` is what a matrix can be called, as `A` or `\mathbf{A}`. */
export function isMatrixName(latex: string): boolean {
  return new RegExp(`^${MATRIX_NAME}$`).test(latex.trim())
}

/** `\det`, `\operatorname{tr}` and `\operatorname{rank}` of a matrix written out, or of one named, with no brackets. */
const MATRIX_FUNCTION = new RegExp(
  String.raw`\\(det|operatorname\s*\{\s*(?:tr|rank)\s*\}|mathrm\s*\{\s*(?:tr|rank)\s*\})\s*(\\Xi_\{99\d\d\}|${MATRIX_NAME})(\s*\^\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?`,
  'g'
)

/** Reads LaTeX math, matrices too, and those `names` has for their names. Throws a ParseError for what it does not understand. */
export function readSymbolic(latex: string, names?: MatrixNames): SymbolicMath {
  const around = limitOrResidue(latex, names)
  if (around) return around
  const matrices: Tree[] = []
  // Transposes and conjugates first, so that those in the cells of a matrix are read too.
  let text = bracketedFunctions(evaluatedAt(latex, matrices, names), matrices, names)
    .replace(TRANSPOSE, '^{T}')
    .replace(ADJOINT, () => {
      matrices.push({ kind: 'symbol', name: DAGGER })
      return `^{${PLACEHOLDER(matrices.length - 1)}}`
    })
  // `\det A`, `\det\begin{pmatrix}…\end{pmatrix}` and `\operatorname{tr} A` of a matrix written out or named; those in brackets are read already.
  const functions = (written: string): string => written.replace(MATRIX_FUNCTION, (_, fn: string, operand: string, power: string | undefined) => {
    const placed = /^\\Xi_\{(99\d\d)\}$/.exec(operand)
    let of: Tree = placed ? (matrices[Number(placed[1]) - 9900] as Tree) : { kind: 'symbol', name: symbolName(operand) }
    // `\operatorname{tr} A^{-1}` is the trace of A^{-1}, not (tr A)^{-1}.
    if (power) {
      const exponent = power.replace(/^\s*\^\s*/, '').replace(/^\{([\s\S]*)\}$/, '$1').trim()
      const at = /^\\Xi_\{(99\d\d)\}$/.exec(exponent)
      const read = at ? null : parseRelation(exponent)
      if (read && (read.sides.length !== 1 || read.relations.length > 0)) throw new ParseError('power', power)
      of = { kind: 'power', base: of, exponent: at ? (matrices[Number(at[1]) - 9900] as Tree) : (read!.sides[0] as Tree) }
    }
    const kind = fn.startsWith('det') ? 'det' : /rank/.test(fn) ? 'rank' : 'trace'
    matrices.push(kind === 'det' ? { kind: 'det', operand: of } : { kind: 'matrixFn', fn: kind, operand: of })
    return ` ${PLACEHOLDER(matrices.length - 1)} `
  })
  // Those of a matrix named, in the cells of a matrix too; those of one written out, once it is read.
  text = functions(text).replace(MATRIX, (_, kind: string, body: string) => {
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
  text = functions(text)
  if (/\\det(?![a-zA-Z])/.test(text)) throw new ParseError('det', '\\det')
  if (/\\(?:operatorname|mathrm)\s*\{\s*(?:tr|rank)\s*\}/.test(text)) throw new ParseError('matrix', 'tr')
  const { sides, relations } = parseRelation(text)
  // `f(x)` is f of x, or f times x: what the two readings disagree on is not sent.
  const asProducts = parseRelation(text, [], { functions: new Set() })
  if (JSON.stringify(asProducts.sides) !== JSON.stringify(sides)) throw new ParseError('function', text.trim())
  // What a placeholder stands for, with those in it put back too, as `\det(A)` in a cell of a matrix.
  const restore = (tree: Tree): Tree => {
    if (tree.kind === 'symbol' && typeof tree.name === 'string' && isPlaceholder(tree.name)) {
      const found = matrices[Number(/99\d\d/.exec(tree.name.replace(/\s+/g, ''))![0]) - 9900]
      return found === undefined ? tree : restore(found)
    }
    return mapTrees(tree, restore)
  }
  const swap = (expr: Expr): Tree => {
    if (expr.kind === 'symbol' && isPlaceholder(expr.name)) {
      const index = Number(/99\d\d/.exec(expr.name.replace(/\s+/g, ''))![0]) - 9900
      const matrix = matrices[index]
      // One from math around this, as an operand of \bmod: whoever read that puts it back.
      if (matrix === undefined) return expr as Tree
      return named(restore(matrix), names)
    }
    if (expr.kind === 'symbol' && names?.has(expr.name)) return names.get(expr.name) as Tree
    // The T of `A^T` is a transpose, though a matrix is named T.
    if (expr.kind === 'power' && isTransposed(expr as Tree)) return { ...expr, base: swap(expr.base) }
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
      if (value.kind === 'matrix' || value.kind === 'det' || value.kind === 'matrixFn') {
        Object.values(value).forEach(walk)
        return
      }
      // Every symbol written, the variable too, for its assumptions: which are free, plans tell apart.
      if (value.kind === 'mod' || value.kind === 'numberTheory' || value.kind === 'at') {
        Object.values(value).forEach(walk)
        return
      }
      for (const name of symbolsIn(value as Expr)) if (!symbols.includes(name)) symbols.push(name)
      // What symbolsIn does not see: matrices and the like inside.
      if (hasMatrix(value) || hasKind(value, PLACED)) Object.values(value).forEach(walk)
    }
  }
  swapped.forEach(walk)
  // The exponent `^\dagger` is read as: no symbol; nor T where it only stands for transposes, as of `A^T`.
  if (symbols.includes(DAGGER)) symbols.splice(symbols.indexOf(DAGGER), 1)
  if (symbols.includes('T') && swapped.every(onlyTransposes)) symbols.splice(symbols.indexOf('T'), 1)
  // `\operatorname{foo}(x)` is a symbol to the step check, but SymPy would lose that it depends on x.
  const opaque = symbols.find((name) => name.startsWith('\\operatorname'))
  if (opaque) throw new ParseError('unknown function', opaque.replace(/\s+/g, ' ').split(' ')[0])
  return { sides: swapped, relations, symbols }
}

/** What is read apart and stands in the math as a placeholder, as matrices do. */
const PLACED = new Set(['mod', 'numberTheory', 'det', 'matrixFn', 'at'])

/** Whether every T in tree is the exponent of a matrix: a transpose. */
function onlyTransposes(tree: Tree): boolean {
  if (tree.kind === 'symbol') return tree.name !== 'T'
  if (tree.kind === 'power' && isTree(tree.exponent) && tree.exponent.kind === 'symbol' && tree.exponent.name === 'T' && isTree(tree.base) && hasMatrix(tree.base)) {
    return onlyTransposes(tree.base)
  }
  return Object.values(tree).every((value) =>
    Array.isArray(value)
      ? value.every((each) => (Array.isArray(each) ? each.every((cell) => !isTree(cell) || onlyTransposes(cell)) : !isTree(each) || onlyTransposes(each)))
      : !isTree(value) || onlyTransposes(value)
  )
}

/** Tree with the matrices `names` has put for their names. */
function named(tree: Tree, names: MatrixNames | undefined): Tree {
  if (!names || names.size === 0) return tree
  if (tree.kind === 'symbol' && typeof tree.name === 'string' && names.has(tree.name)) return names.get(tree.name) as Tree
  if (isTransposed(tree)) return { ...tree, base: named(tree.base as Tree, names) }
  return mapTrees(tree, (child) => named(child, names))
}

/** Whether tree is a power to T or \dagger: a transpose or conjugate transpose, whose exponent no name stands for. */
function isTransposed(tree: Tree): boolean {
  return tree.kind === 'power' && isTree(tree.exponent) && tree.exponent.kind === 'symbol' && (tree.exponent.name === 'T' || tree.exponent.name === DAGGER)
}

/** A copy of tree with `change` done to each tree in it, the cells of a matrix too, told which part of tree it is in. */
export function mapTrees(tree: Tree, change: (child: Tree, key: string) => Tree): Tree {
  const copy: Tree = { ...tree }
  for (const [key, value] of Object.entries(tree)) {
    if (Array.isArray(value)) copy[key] = value.map((each) => (Array.isArray(each) ? each.map((cell) => (isTree(cell) ? change(cell, key) : cell)) : isTree(each) ? change(each, key) : each))
    else if (isTree(value)) copy[key] = change(value, key)
  }
  return copy
}

/** A function a note defines, as `f(x) = x^2 + 1`: its variable and what it is, in LaTeX. */
export interface FunctionDefinition {
  variable: string
  body: string
}

/** `f(x)`, `g(t)`, `\phi(\theta)` or `h_1(x)`: a function of one variable, as a definition's left side writes it. */
const DEFINED = /^\s*((?:[A-Za-z]|\\[a-zA-Z]+)(?:\s*_\s*(?:\{[^{}]*\}|[A-Za-z0-9]))?)\s*(?:\\left\s*)?\(\s*([A-Za-z]|\\[a-zA-Z]+)\s*(?:\\right\s*)?\)\s*$/
/** Commands that are not names of functions a note defines. */
const NOT_DEFINED = /^\\(?:sin|cos|tan|sec|csc|cot|arcsin|arccos|arctan|sinh|cosh|tanh|ln|log|exp|det|gcd|lcm|max|min|left|right|operatorname|mathrm|text|frac|sqrt)$/

/**
 * The functions that `texts`, math in the order it is written, define, as `f(x) = x^2 + 1`, by
 * their names as written: the last that is given for each. With `exceptLast`, not in the last
 * statement of the last text, the one being worked on.
 */
export function definedFunctions(texts: readonly string[], exceptLast = false): Map<string, FunctionDefinition> {
  const found = new Map<string, FunctionDefinition>()
  for (const [index, text] of texts.entries()) addDefinedFunctions(found, text, exceptLast && index === texts.length - 1)
  return found
}

/** Adds to `found` the functions that `text`, written after what `found` came from, defines; see `definedFunctions`. */
export function addDefinedFunctions(found: Map<string, FunctionDefinition>, text: string, exceptLast = false): void {
  if (!text.includes('(')) return
  const statements = splitMath(text).statements
  if (exceptLast) statements.pop()
  for (const statement of statements) {
    if (statement.sides.length < 2 || (statement.relations[0] !== '=' && statement.relations[0] !== ':=')) continue
    // Not a check, anywhere in the statement, nor an equation said outright, as `f(x) = x^3 \\overset{?}{=} 8`.
    const said = statement.relations.map((relation, at) => relationIntent(text, statement.relationRanges[at], relation))
    if (said.includes('check') || said[0] === 'equation') continue
    const match = DEFINED.exec(statement.sides[0].text)
    if (!match || NOT_DEFINED.test(match[1])) continue
    // `h_1` and `h_{1}` are one name, kept as `h_{1}`.
    const name = match[1].replace(/\s+/g, '').replace(/_([A-Za-z0-9])$/, '_{$1}')
    const body = statement.sides[1].text.trim()
    if (body === '' || match[2] === name) continue
    // `f(x) = 10` after f is defined is an equation to solve, not f defined again; `f(x) = x^3` is, and so is
    // `f(x) := 10`, said to be a definition.
    const definition = { variable: match[2], body }
    if (found.has(name) && !usesVariable(definition) && said[0] !== 'define') continue
    found.set(name, definition)
  }
}

/** Whether a letter at `index` of `text` is a letter of its own: not of a command, as the x of `\\exp`, nor a name, as `\\operatorname{f}`. */
function standalone(text: string, index: number): boolean {
  const before = text.slice(0, index)
  if (/\\[A-Za-z]*$/.test(before)) return false
  // Not in the braces of a name, as `\\text{max}`.
  const names = /\\(?:operatorname|mathrm|mathit|mathbf|text|textrm)\s*\{/g
  let last: RegExpExecArray | null = null
  for (let match = names.exec(before); match; match = names.exec(before)) last = match
  if (!last) return true
  const close = closing(text, last.index + last[0].length - 1)
  return close !== -1 && close < index
}

/** Whether `index` of `text` is not in a subscript, as the x of `a_x` or `a_{x1}` is: that is part of another symbol's name. */
function outsideSubscript(text: string, index: number): boolean {
  const before = text.slice(0, index)
  if (/_\s*$/.test(before)) return false
  const open = before.lastIndexOf('_')
  if (open === -1) return true
  const brace = /^_\s*\{/.exec(text.slice(open))
  if (!brace) return true
  const close = closing(text, open + brace[0].length - 1)
  return close !== -1 && close < index
}

/**
 * Where a function's variable is in what it is: a letter on its own, as both letters of `xy` are, the
 * parser reading them as a product, but not one with a subscript or a prime, `x_1` or `x'`; a command, as
 * `\\theta`, not the start of a longer one.
 */
function variablePattern(variable: string): RegExp {
  const escaped = variable.replace(/\\/g, '\\\\')
  return new RegExp(variable.startsWith('\\') ? `${escaped}(?![A-Za-z])(?!\\s*[_'])` : `${escaped}(?!\\s*[_'])`, 'g')
}

/** A name as a pattern that matches its other spellings: `h_1` and `h_{1}`, `h_{12}` and `h_{ 12 }`. */
function namePattern(name: string): string {
  const escape = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')
  const split = /^([^_]+?)\s*_\s*(?:\{\s*([^{}]*?)\s*\}|(.))$/.exec(name)
  if (!split) return escape(name)
  const subscript = (split[2] ?? split[3]).trim()
  const single = /^(?:[A-Za-z0-9]|\\[A-Za-z]+)$/.test(subscript)
  return `${escape(split[1])}\\s*_\\s*(?:\\{\\s*${escape(subscript)}\\s*\\}${single ? `|${escape(subscript)}(?![A-Za-z0-9])` : ''})`
}

/** Where a name a note defines is called in `text`, as `f(` or `f\left(`: the indexes of the name and of its bracket. */
function callsOf(text: string, name: string): { at: number; open: number; order: number }[] {
  const escaped = namePattern(name)
  // With primes, `f'(2)`, its derivative.
  const pattern = new RegExp(`${escaped}\\s*((?:'\\s*)*)(?:\\\\left\\s*)?\\(`, 'g')
  const found: { at: number; open: number; order: number }[] = []
  for (let match = pattern.exec(text); match; match = pattern.exec(text)) {
    // `xf(1)` is x times f(1); the f of a subscript `a_f(` is not called.
    if ((!name.startsWith('\\') && !standalone(text, match.index)) || /[_^]\s*$/.test(text.slice(0, match.index))) continue
    found.push({ at: match.index, open: match.index + match[0].length - 1, order: (match[1].match(/'/g) ?? []).length })
  }
  return found
}

/** Whether a variable the body of a function binds, as k of `\\sum_{k=1}^{3}`, is its own variable or a symbol of the argument. */
function captures(body: string, variable: string, argument: string): boolean {
  let bound: string[]
  let used: string[]
  try {
    bound = boundSymbols(readSymbolic(body).sides)
    used = readSymbolic(argument).symbols
  } catch (error) {
    if (!(error instanceof ParseError)) throw error
    return false
  }
  return bound.some((name) => name === symbolName(variable) || used.includes(name))
}

/** The symbols the trees bind anywhere in them: the variables of integrals, derivatives, limits and sums. */
function boundSymbols(trees: readonly Tree[]): string[] {
  const found: string[] = []
  const walk = (node: Tree): Tree => {
    for (const name of ownBound(node)) if (!found.includes(name)) found.push(name)
    return mapTrees(node, walk)
  }
  trees.forEach(walk)
  return found
}

/** Whether what a function is uses its variable, as `x^2 + 1` does x. */
export function usesVariable({ variable, body }: FunctionDefinition): boolean {
  const own = variablePattern(variable)
  for (let match = own.exec(body); match; match = own.exec(body)) {
    if (outsideSubscript(body, match.index) && (variable.startsWith('\\') || standalone(body, match.index))) return true
  }
  return false
}

/** Whether `text` calls a function that `functions` has, as `f(3)`. */
export function callsDefined(text: string, functions: ReadonlyMap<string, FunctionDefinition>): boolean {
  return [...functions.keys()].some((name) => callsOf(text, name).length > 0)
}

/**
 * Quantities the note writes in terms of one letter nothing gives a value to, as V of `V = -\frac{\kappa}{r}`, called
 * in `text` at that letter marked, as `V(r_0)` or `V(r_1)`: functions of that letter there. A name before brackets is
 * otherwise a product, as m of `m(v_1 + v_2)`. `unknownIn` says which letters of a definition have no value.
 */
export function quantitiesCalled(
  text: string,
  texts: readonly string[],
  unknownIn: (body: string) => readonly string[]
): Map<string, FunctionDefinition> {
  const letter = /^(?:[A-Za-z]|\\[a-zA-Z]+)$/
  const written = new Map<string, string>()
  for (const each of texts) {
    if (!each.includes('=')) continue
    for (const statement of splitMath(each).statements) {
      if (statement.sides.length < 2 || (statement.relations[0] !== '=' && statement.relations[0] !== ':=')) continue
      // Not a check, nor an equation said outright, as `V \overset{?}{=} -2\kappa/r`: as addDefinedFunctions.
      const said = statement.relations.map((relation, at) => relationIntent(each, statement.relationRanges[at], relation))
      if (said.includes('check') || said[0] === 'equation') continue
      const name = statement.sides[0].text.trim()
      const body = statement.sides[1].text.trim()
      if (letter.test(name) && !NOT_DEFINED.test(name) && body !== '') written.set(name, body)
    }
  }
  const found = new Map<string, FunctionDefinition>()
  for (const [name, body] of written) {
    const calls = callsOf(text, name).filter(({ order }) => order === 0)
    if (calls.length === 0) continue
    const unknown = unknownIn(body)
    if (unknown.length !== 1 || !letter.test(unknown[0])) continue
    const variable = unknown[0]
    const mark = new RegExp(`^${variable.replace(/\\/g, '\\\\')}(?![a-zA-Z])\\s*(?:_|')`)
    const marked = calls.every(({ open }) => {
      const close = closingParen(text, open)
      return close !== -1 && mark.test(text.slice(open + 1, close).trim())
    })
    if (marked) found.set(name, { variable, body })
  }
  return found
}

/**
 * `text` with each call of a function `functions` has, as `f(3)` after `f(x) = x^2 + 1`, put in as
 * what it is: `{\left(\left({3}\right)^2 + 1\right)}`. Functions defined by others are put in too.
 */
export function inlineFunctions(text: string, functions: ReadonlyMap<string, FunctionDefinition> | undefined, depth = 0): string {
  if (!functions || functions.size === 0 || depth > 4) return text
  let changed = false
  for (const [name, { variable, body }] of functions) {
    // The last first, so that those before stay where they were found; those put in, at the next depth.
    for (const { at, open, order } of callsOf(text, name).reverse()) {
      const close = closingParen(text, open)
      if (close === -1) return text
      const argument = text.slice(open + 1, close).replace(/\\right\s*$/, '').trim()
      // Put in as text, the argument would be taken by a variable the body binds, as k by
      // `\\sum_{k=1}^{3} xk` in f(k); that call is left as it is, and not worked out.
      if (captures(body, variable, argument)) continue
      const own = variablePattern(variable)
      const put = body.replace(own, (written: string, index: number) => (outsideSubscript(body, index) && (variable.startsWith('\\') || standalone(body, index)) ? `{\\left(${argument}\\right)}` : written))
      // A derivative is taken by the variable, then the argument put in.
      const d = order === 1 ? '\\frac{d}{d' + variable + '}' : `\\frac{d^{${order}}}{d${variable}^{${order}}}`
      const derivative = `\\left. ${d} \\left(${body}\\right) \\right|_{${variable} = ${argument}}`
      text = `${text.slice(0, at)}{${order === 0 ? `\\left(${put}\\right)` : derivative}}${text.slice(close + 1)}`
      changed = true
    }
  }
  return changed ? inlineFunctions(text, functions, depth + 1) : text
}

/**
 * The matrices named in `texts`, math in the order it is written, as
 * `A = \begin{pmatrix}…\end{pmatrix}`, or `C = AB` of matrices named before
 * it: by the parser's name of each, the last that is given for it.
 */
export function matrixNames(texts: readonly string[], exceptLast = false): Map<string, Tree> {
  const found = new Map<string, Tree>()
  for (const [index, text] of texts.entries()) {
    if (!/\\begin\{[pbBvV]?matrix\}/.test(text) && found.size === 0) continue
    const statements = splitMath(text).statements
    // The statement being worked on, whose own definition is not applied to itself again.
    if (exceptLast && index === texts.length - 1) statements.pop()
    for (const statement of statements) {
      if (statement.sides.length < 2 || statement.relations[0] !== '=') continue
      const name = statement.sides[0].text.trim()
      if (!isMatrixName(name)) continue
      // A check, `A \overset{?}{=} …`, or an equation marked `\overset{!}{=}`, names nothing.
      const intents = statement.relations.map((relation, at) => relationIntent(text, statement.relationRanges[at], relation))
      if (intents.includes('check') || intents[0] === 'equation') continue
      for (const side of statement.sides.slice(1)) {
        try {
          const read = readSymbolic(side.text.trim(), found)
          if (read.sides.length !== 1 || read.relations.length > 0) continue
          if (isMatrixValued(read.sides[0])) {
            found.set(symbolName(name), read.sides[0])
            break
          }
          // `A = 3` or `A = \\det B` names a number now; `A = PDP^{-1}` may still be a matrix, of matrices not named here.
          if (!read.symbols.some((each) => /^(?:[A-Z]|\\mathbf)/.test(each))) {
            found.delete(symbolName(name))
            break
          }
        } catch (error) {
          if (!(error instanceof ParseError)) throw error
        }
      }
    }
  }
  return found
}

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
/** A binomial coefficient, `\binom{n}{k}`, `\dbinom` or `\tbinom`: n and k are the two groups that follow. */
const BINOMIAL = /^\\[dt]?binom(?![a-zA-Z])\s*\{/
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
 * `\gcd(a, b)`, `\operatorname{lcm}(a, b)`, `\varphi(12)`, `\binom{n}{k}` and `a \bmod n`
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
    const binomial = BINOMIAL.exec(rest)
    if (binomial) {
      const open = i + binomial[0].length - 1
      const close = closingParen(text, open)
      let second = close + 1
      while (close !== -1 && /\s/.test(text[second] ?? '')) second++
      const end = close !== -1 && text[second] === '{' ? closingParen(text, second) : -1
      if (end === -1) throw new ParseError('binomial', binomial[0])
      placed.push({ kind: 'numberTheory', fn: 'binomial', args: [oneSide(text.slice(open + 1, close)), oneSide(text.slice(second + 1, end))] })
      out += ` ${PLACEHOLDER(placed.length - 1)} `
      i = end + 1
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
function limitOrResidue(latex: string, names?: MatrixNames): SymbolicMath | null {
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
  const of = readSymbolic(rest, names)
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
  // `z^*` and `A^\dagger` take conjugates too.
  const about = (latex: string): boolean => aboutComplexNumbers(latex) || ADJOINT_WRITTEN.test(latex)
  return about(whole) || visibleBefore(items, pos, place).some((item) => about(item.latex))
}

/** A conjugate or conjugate transpose written as `^*`, `^{\ast}` or `^\dagger`. */
const ADJOINT_WRITTEN = new RegExp(ADJOINT.source)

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
  const visible = visibleBefore(items, pos, place)
  for (const [index, item] of visible.entries()) {
    const name = positiveSymbol(item.latex)
    if (!name || names.includes(name)) continue
    // `x > 0` after x is given a number is a check of it, as the Variables panel reads it, which may fail: not
    // something to assume.
    if (quantitiesIn(visible.slice(0, index).map((each) => each.latex)).values.has(name)) continue
    names.push(name)
  }
  return names
}

/** The symbol that math such as `$x > 0$` says is positive, by the parser's name, or null. */
export function positiveSymbol(latex: string): string | null {
  const match = /^\s*([^<>=]+?)\s*>\s*0\s*$/.exec(latex)
  return (match && symbolName(match[1])) || null
}

/** A transpose or conjugate of what it is a power of: `^\\dagger` always, `^T` of a matrix; `2^T` is a power of T. */
function isMatrixTranspose(tree: Tree): boolean {
  if (!isTransposed(tree)) return false
  return (tree.exponent as Tree).name === DAGGER || hasMatrix(tree.base as Tree)
}

/** The parts of a tree in which the variable it binds is bound: the integrand of `\\int … dx`, what `\\frac{d}{dx}` and `\\lim_{x \\to a}` act on, the term of `\\sum_{k=1}^{n}`. */
const BINDS: Record<string, { variable: string[]; within: string[] }> = {
  integral: { variable: ['over'], within: ['integrand', 'over'] },
  derivative: { variable: ['by'], within: ['of', 'by'] },
  limit: { variable: ['by'], within: ['of', 'by'] },
  residue: { variable: ['by'], within: ['of', 'by'] },
  sum: { variable: ['index'], within: ['term', 'index'] },
  at: { variable: ['by'], within: ['of', 'by'] }
}

/** The symbols a tree binds itself, which no value stands for in the parts where they are bound; see BINDS. */
function ownBound(tree: Tree): string[] {
  const binds = BINDS[tree.kind]
  if (!binds) return []
  return binds.variable
    .flatMap((key) => (Array.isArray(tree[key]) ? (tree[key] as unknown[]) : [tree[key]]))
    .filter((each): each is Tree => isTree(each) && each.kind === 'symbol' && typeof each.name === 'string')
    .map((each) => each.name as string)
}

/** Tree with `change` done to each tree in it, told the symbols bound where that tree is. */
/** The parts of a tree where the symbols it binds are bound, as the integrand of an integral but not its bounds; see BINDS. */
export function boundWithin(kind: string): readonly string[] {
  return BINDS[kind]?.within ?? []
}

function mapScoped(tree: Tree, bound: ReadonlySet<string>, change: (child: Tree, bound: ReadonlySet<string>) => Tree): Tree {
  const own = ownBound(tree)
  const inner = own.length === 0 ? bound : new Set([...bound, ...own])
  const within = BINDS[tree.kind]?.within ?? []
  const copy: Tree = { ...tree }
  for (const [key, value] of Object.entries(tree)) {
    const scope = within.includes(key) ? inner : bound
    if (Array.isArray(value)) {
      copy[key] = value.map((each) =>
        Array.isArray(each) ? each.map((cell) => (isTree(cell) ? change(cell, scope) : cell)) : isTree(each) ? change(each, scope) : each
      )
    } else if (isTree(value)) copy[key] = change(value, scope)
  }
  return copy
}

/**
 * Tree with the values that `values` has put for their symbols, as 2 for m after `m = 2`; not
 * where a symbol is bound, as x in `\\int_0^1 x\\,dx` (though in `+ x` after it), nor for the T of a transpose.
 */
export function withValues(tree: Tree, values: ReadonlyMap<string, Tree>): Tree {
  if (values.size === 0) return tree
  const put = (node: Tree, bound: ReadonlySet<string>): Tree => {
    if (node.kind === 'symbol' && typeof node.name === 'string') {
      return !bound.has(node.name) && values.has(node.name) ? (values.get(node.name) as Tree) : node
    }
    if (isMatrixTranspose(node)) return { ...node, base: put(node.base as Tree, bound) }
    return mapScoped(node, bound, put)
  }
  return put(tree, new Set())
}

/**
 * Whether putting in `values` would put a symbol where a sum binds it as its index, as k of `y = k` in
 * `\\sum_{k=1}^{n} y`: the sum's k is another than the k y stands for.
 */
/** The variables of the derivatives in tree, as k of \\frac{d}{dk}(k^2). */
function derivativeBys(tree: Tree | undefined): string[] {
  if (!tree) return []
  const by = tree.kind === 'derivative' && isTree(tree.by) && typeof tree.by.name === 'string' ? [tree.by.name] : []
  const inner: string[] = []
  mapTrees(tree, (child) => {
    inner.push(...derivativeBys(child))
    return child
  })
  return [...by, ...inner]
}

export function capturedBySum(tree: Tree, values: ReadonlyMap<string, Tree>): boolean {
  let captured = false
  const walk =
    (indexes: ReadonlySet<string>) =>
    (node: Tree, bound: ReadonlySet<string>): Tree => {
      if (node.kind === 'symbol' && typeof node.name === 'string') {
        const value = values.get(node.name)
        // The variable of a derivative in it too, as k of \\frac{d}{dk}(k^2), which is left in what it works out to.
        const names = value ? [...freeSymbols([value]), ...derivativeBys(value)] : []
        if (value && !bound.has(node.name) && names.some((name) => indexes.has(name) && bound.has(name))) captured = true
        return node
      }
      return mapScoped(node, bound, walk(node.kind === 'sum' ? new Set([...indexes, ...ownBound(node)]) : indexes))
    }
  walk(new Set())(tree, new Set())
  return captured
}

/**
 * Tree with each derivative by a symbol that has a value in `values` worked out there, as `\\frac{d}{dt}(3t^2)`
 * at t = 2 after `t = 2`: as `\\left. … \\right|_{t=2}` would be.
 */
export function derivativesAt(tree: Tree, values: ReadonlyMap<string, Tree>): Tree {
  if (values.size === 0) return tree
  const put = (node: Tree, bound: ReadonlySet<string>): Tree => {
    const inner = mapScoped(node, bound, put)
    const by = node.kind === 'derivative' && !node.partial ? (node.by as Tree) : null
    if (by?.kind === 'symbol' && typeof by.name === 'string' && values.has(by.name) && !bound.has(by.name)) {
      return { kind: 'at', of: inner, by, at: values.get(by.name) as Tree }
    }
    return inner
  }
  return put(tree, new Set())
}

/** The symbols of trees that are not bound where they are (see `withValues`): not i, the imaginary unit, nor the T of a transpose. */
export function freeSymbols(trees: readonly Tree[]): string[] {
  const found: string[] = []
  const walk = (node: Tree, bound: ReadonlySet<string>): Tree => {
    if (node.kind === 'symbol' && typeof node.name === 'string') {
      if (!bound.has(node.name) && node.name !== 'i' && node.name !== DAGGER && !found.includes(node.name)) found.push(node.name)
      return node
    }
    if (isMatrixTranspose(node)) return walk(node.base as Tree, bound)
    return mapScoped(node, bound, walk)
  }
  trees.forEach((tree) => walk(tree, new Set()))
  return found
}
