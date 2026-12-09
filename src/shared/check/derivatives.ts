import type { Expr } from '../formulas/expression'
import { symbolsIn } from '../formulas/expression'
import { isVectorName } from './sampling'

/**
 * Derivatives in the working, as `\frac{\partial L}{\partial \dot\theta}`
 * or `\frac{d}{dt}(m r^2 \dot\theta)`, worked out by the rules of calculus
 * so that a step with them can be checked with numbers like any other.
 *
 * What a derivative of a symbol is depends on what the symbol stands for,
 * which the note mostly says in words. So only what can be told from the
 * math is worked out, and the rest is left unchecked:
 *
 * - With respect to time, `t`, a symbol whose dot is written, as `\dot x`
 *   beside `x`, changes with time and has that dot as its derivative. A
 *   symbol written without one is a constant, as `m` or `g`, except a
 *   vector, whose direction may turn.
 * - A partial derivative, as in Lagrangian mechanics, holds the other
 *   symbols fixed, a symbol and its dot being two of them.
 * - Any other derivative, as `\frac{d}{dx}`, holds the other symbols fixed,
 *   unless one has a dot, which may then mean a derivative by `x`.
 * - A symbol the working takes the derivative of on its own, as `y` in
 *   `\frac{dy}{dx}`, is a function, which nothing says.
 * - Capital letters, as `V` or `T`, are taken for functions too, as
 *   energies are: but for those that are mostly constants, as `M` or `I`.
 * - The facts of the section, as `L = T - V`, are put in first.
 */

/** The working cannot be told: the step is left unchecked. */
export class UnknownDerivative extends Error {}

/** What a derivative is taken with: a symbol and how. */
interface By {
  name: string
  /** `\partial`: every other symbol is held fixed. */
  partial: boolean
}

/** What the resolving knows: the facts of the section and the symbols of the step. */
export interface DerivativeContext {
  /** `x = expr`, the facts of the section, by symbol. */
  facts: ReadonlyMap<string, { expr: Expr; param?: string }>
  /** Every symbol written in the step, which tells which have dots. */
  names: ReadonlySet<string>
  /** The variables something in the step is written as a function of, as `t` in `x(t)`. */
  variables?: ReadonlySet<string>
}

/** Capital letters that mostly stand for constants: mass, moment of inertia, radius, G, amplitude, charge, a number. */
const CONSTANT_CAPITALS = new Set(['M', 'I', 'R', 'G', 'A', 'Q', 'N'])

/** The parts of a symbol's name: its head, as `x` or `\vec { r }`, and the rest, as `_ { 1 }`. */
function split(name: string): { head: string[]; tail: string[] } {
  const tokens = name.split(' ')
  if (tokens[0].startsWith('\\') && tokens[1] === '{') {
    let depth = 0
    for (let i = 1; i < tokens.length; i++) {
      if (tokens[i] === '{') depth++
      else if (tokens[i] === '}' && --depth === 0) return { head: tokens.slice(0, i + 1), tail: tokens.slice(i + 1) }
    }
  }
  return { head: tokens.slice(0, 1), tail: tokens.slice(1) }
}

const ACCENTS = new Set(['\\vec', '\\mathbf', '\\boldsymbol', '\\bm', '\\hat'])

/** The names the time derivative of `name` may be written with: `\dot { x }`, and `\vec { \dot { r } }` for a vector. */
export function dottedNames(name: string): string[] {
  const { head, tail } = split(name)
  const join = (parts: string[]): string => [...parts, ...tail].join(' ')
  const inner = head.slice(2, -1)
  if (head[0] === '\\ddot') return []
  if (head[0] === '\\dot') return [join(['\\ddot', '{', ...inner, '}'])]
  const names = [join(['\\dot', '{', ...head, '}'])]
  if (ACCENTS.has(head[0]) && inner.length > 0) {
    const within = split(inner.join(' '))
    if (within.head[0] === '\\dot') names.push(join([head[0], '{', '\\ddot', ...within.head.slice(1), ...within.tail, '}']))
    else if (within.head[0] !== '\\ddot') names.push(join([head[0], '{', '\\dot', '{', ...inner, '}', '}']))
  }
  return names
}

/** The symbol a name with one dot is the time derivative of, as `x _ { 1 }` of `\\dot { x } _ { 1 }`; null for any other name. */
export function undotted(name: string): string | null {
  const { head, tail } = split(name)
  if (head[0] !== '\\dot' || head.length < 4) return null
  return [...head.slice(2, -1), ...tail].join(' ')
}

/** A symbol written with one dot or two, as `\\dot{x}` or `\\ddot{\\theta}`: what is dotted, and how many dots. */
export function dotsOf(name: string): { base: string; order: 1 | 2 } | null {
  const { head, tail } = split(name)
  if ((head[0] !== '\\dot' && head[0] !== '\\ddot') || head.length < 4) return null
  return { base: [...head.slice(2, -1), ...tail].join(' '), order: head[0] === '\\dot' ? 1 : 2 }
}

/** Whether a symbol is written with a dot. */
function dotted(name: string): boolean {
  const { head } = split(name)
  if (head[0] === '\\dot' || head[0] === '\\ddot') return true
  if (ACCENTS.has(head[0])) return dotted(head.slice(2, -1).join(' '))
  return false
}

/** Whether a symbol's name is a capital letter, as `V`, `T_1` or `\Phi`, that may stand for a function. */
function capital(name: string): boolean {
  const { head } = split(name)
  const letter = head[0]
  if (CONSTANT_CAPITALS.has(letter)) return false
  return /^[A-Z]$/.test(letter) || /^\\[A-Z][a-z]+$/.test(letter)
}

const ZERO = null

/** `a`, `b` or their sum, with null for zero. */
function add(a: Expr | null, b: Expr | null): Expr | null {
  if (a === ZERO) return b
  if (b === ZERO) return a
  return { kind: 'add', left: a, right: b }
}

function times(a: Expr, b: Expr, op?: 'dot' | 'cross'): Expr {
  return op ? { kind: 'multiply', left: a, right: b, op } : { kind: 'multiply', left: a, right: b }
}

const number = (value: number): Expr => ({ kind: 'number', value })

/** The facts of the section put into `expr`, but not into the symbol derivatives are taken by. */
function expand(expr: Expr, context: DerivativeContext, by: By, seen: ReadonlySet<string> = new Set()): Expr {
  const inner = (e: Expr): Expr => expand(e, context, by, seen)
  switch (expr.kind) {
    case 'symbol': {
      const fact = context.facts.get(expr.name)
      if (!fact) return expr
      // A function of the section, as `F(t) = …`, is not put in.
      if (fact.param !== undefined) throw new UnknownDerivative()
      // `x = l\sin\theta` and then a derivative by x: what is held fixed is not said.
      if (expr.name === by.name) throw new UnknownDerivative()
      // A partial derivative holds a coordinate and its velocity apart: `\dot x = \omega x` must not join them.
      if (by.partial && (dotted(expr.name) || dottedNames(expr.name).some((name) => context.names.has(name)))) throw new UnknownDerivative()
      if (seen.has(expr.name)) throw new UnknownDerivative()
      return expand(fact.expr, context, by, new Set([...seen, expr.name]))
    }
    case 'add':
    case 'subtract':
    case 'divide':
      return { ...expr, left: inner(expr.left), right: inner(expr.right) }
    case 'multiply':
      return { ...expr, left: inner(expr.left), right: inner(expr.right) }
    case 'power':
      return { ...expr, base: inner(expr.base), exponent: inner(expr.exponent) }
    case 'negate':
      return { ...expr, operand: inner(expr.operand) }
    case 'factorial':
      return { ...expr, operand: inner(expr.operand) }
    case 'call':
      return { ...expr, argument: inner(expr.argument) }
    case 'root':
      return { ...expr, index: inner(expr.index), radicand: inner(expr.radicand) }
    case 'derivative':
    case 'integral':
    case 'sum':
    case 'nabla':
    case 'apply':
      throw new UnknownDerivative()
    default:
      return expr
  }
}

/** The derivative of `expr` with respect to `by`, null when it is zero. Throws UnknownDerivative when it cannot be told. */
function derive(expr: Expr, by: By, context: DerivativeContext, functions: ReadonlySet<string>): Expr | null {
  const d = (e: Expr): Expr | null => derive(e, by, context, functions)
  switch (expr.kind) {
    case 'number':
    case 'constant':
    case 'unit':
      return ZERO
    case 'symbol':
      return symbolDerivative(expr.name, by, context, functions)
    case 'add':
    case 'subtract': {
      const left = d(expr.left)
      const right = d(expr.right)
      if (expr.kind === 'add') return add(left, right)
      if (right === ZERO) return left
      return { kind: 'subtract', left: left ?? number(0), right }
    }
    case 'negate': {
      const inner = d(expr.operand)
      return inner === ZERO ? ZERO : { kind: 'negate', operand: inner }
    }
    case 'multiply': {
      const left = d(expr.left)
      const right = d(expr.right)
      return add(left === ZERO ? ZERO : times(left, expr.right, expr.op), right === ZERO ? ZERO : times(expr.left, right, expr.op))
    }
    case 'divide': {
      const top = d(expr.left)
      const bottom = d(expr.right)
      const first: Expr | null = top === ZERO ? ZERO : { kind: 'divide', left: top, right: expr.right }
      if (bottom === ZERO) return first
      const second: Expr = {
        kind: 'divide',
        left: times(expr.left, bottom),
        right: { kind: 'power', base: expr.right, exponent: number(2) }
      }
      return first === ZERO ? { kind: 'negate', operand: second } : { kind: 'subtract', left: first, right: second }
    }
    case 'power': {
      const base = d(expr.base)
      const exponent = d(expr.exponent)
      if (exponent === ZERO) {
        if (base === ZERO) return ZERO
        // v^2 is v · v, whose derivative is 2 v · v'.
        if (expr.exponent.kind === 'number' && expr.exponent.value === 2) return times(number(2), times(expr.base, base, 'dot'))
        const lowered: Expr = { kind: 'power', base: expr.base, exponent: { kind: 'subtract', left: expr.exponent, right: number(1) } }
        return times(times(expr.exponent, lowered), base)
      }
      // a^b = e^{b ln a}.
      const log: Expr = { kind: 'call', fn: 'ln', argument: expr.base }
      const inner = add(
        times(exponent, log),
        base === ZERO ? ZERO : { kind: 'divide', left: times(expr.exponent, base), right: expr.base }
      ) as Expr
      return times(expr, inner)
    }
    case 'call': {
      const inner = d(expr.argument)
      if (inner === ZERO) return ZERO
      return times(outer(expr.fn, expr.argument), inner, expr.fn === 'abs' ? 'dot' : undefined)
    }
    case 'root': {
      if (d(expr.index) !== ZERO) throw new UnknownDerivative()
      const inner = d(expr.radicand)
      if (inner === ZERO) return ZERO
      // (r^{1/n})' = r^{1/n} r' / (n r), which also holds for odd roots of negative numbers.
      return { kind: 'divide', left: times(expr, inner), right: times(expr.index, expr.radicand) }
    }
    case 'factorial':
      if (d(expr.operand) === ZERO) return ZERO
      throw new UnknownDerivative()
    default:
      throw new UnknownDerivative()
  }
}

/** The derivative of a function at its argument, f'(x), to be multiplied by the argument's. */
function outer(fn: string, x: Expr): Expr {
  const call = (name: string, argument = x): Expr => ({ kind: 'call', fn: name as never, argument })
  const one = number(1)
  const square = (e: Expr): Expr => ({ kind: 'power', base: e, exponent: number(2) })
  const over = (a: Expr, b: Expr): Expr => ({ kind: 'divide', left: a, right: b })
  const minus = (e: Expr): Expr => ({ kind: 'negate', operand: e })
  const sqrt = (e: Expr): Expr => ({ kind: 'root', index: number(2), radicand: e })
  const oneMinus = (e: Expr): Expr => ({ kind: 'subtract', left: one, right: square(e) })
  switch (fn) {
    case 'sin': return call('cos')
    case 'cos': return minus(call('sin'))
    case 'tan': return over(one, square(call('cos')))
    case 'sec': return times(call('sec'), call('tan'))
    case 'csc': return minus(times(call('csc'), call('cot')))
    case 'cot': return minus(over(one, square(call('sin'))))
    case 'arcsin': return over(one, sqrt(oneMinus(x)))
    case 'arccos': return minus(over(one, sqrt(oneMinus(x))))
    case 'arctan': return over(one, { kind: 'add', left: one, right: square(x) })
    case 'sinh': return call('cosh')
    case 'cosh': return call('sinh')
    case 'tanh': return over(one, square(call('cosh')))
    case 'ln': return over(one, x)
    case 'log': return over(one, times(x, call('ln', number(10))))
    case 'exp': return call('exp')
    // |x|' = x / |x|, and |v|' = v · v' / |v|: multiplied by the inner derivative with a dot.
    case 'abs': return over(x, call('abs'))
  }
  throw new UnknownDerivative()
}

/** The derivative of one symbol. */
function symbolDerivative(name: string, by: By, context: DerivativeContext, functions: ReadonlySet<string>): Expr | null {
  if (name === by.name) return number(1)
  if (functions.has(name)) throw new UnknownDerivative()
  if (capital(name)) throw new UnknownDerivative()
  if (by.partial) return ZERO
  if (by.name === 't') {
    const written = dottedNames(name).filter((candidate) => context.names.has(candidate))
    if (written.length > 0) return { kind: 'symbol', name: written[0] }
    // A vector, as \hat{r}, may turn as time goes on.
    if (isVectorName(name)) throw new UnknownDerivative()
    return ZERO
  }
  // A dot may mean a derivative by this very variable.
  if (dotted(name) || dottedNames(name).some((candidate) => context.names.has(candidate))) throw new UnknownDerivative()
  return ZERO
}

/** The symbols whose derivatives a step takes on their own, as `y` in `\frac{dy}{dx}`: functions it does not give. */
export function functionsIn(expr: Expr, found: Set<string> = new Set()): Set<string> {
  switch (expr.kind) {
    case 'derivative':
      if (expr.of.kind === 'symbol') found.add(expr.of.name)
      functionsIn(expr.of, found)
      return found
    case 'add':
    case 'subtract':
    case 'divide':
    case 'multiply':
      functionsIn(expr.left, found)
      functionsIn(expr.right, found)
      return found
    case 'power':
      functionsIn(expr.base, found)
      functionsIn(expr.exponent, found)
      return found
    case 'negate':
    case 'factorial':
      functionsIn(expr.operand, found)
      return found
    case 'call':
      functionsIn(expr.argument, found)
      return found
    case 'root':
      functionsIn(expr.index, found)
      functionsIn(expr.radicand, found)
      return found
    default:
      return found
  }
}

/** Whether `expr` holds a derivative. */
export function hasDerivative(expr: Expr): boolean {
  return JSON.stringify(expr).includes('"kind":"derivative"')
}

/**
 * `expr` with its derivatives worked out, innermost first. Throws
 * UnknownDerivative when one cannot be told from the math.
 */
export function resolveDerivatives(expr: Expr, context: DerivativeContext, functions: ReadonlySet<string> = functionsIn(expr)): Expr {
  const r = (e: Expr): Expr => resolveDerivatives(e, context, functions)
  switch (expr.kind) {
    case 'derivative': {
      if (expr.by.kind !== 'symbol') throw new UnknownDerivative()
      const by: By = { name: expr.by.name, partial: expr.partial === true }
      // `\frac{d}{dt} x(t)^2`: x is a function of t, though written without a dot.
      if (context.variables?.has(by.name)) throw new UnknownDerivative()
      if (!Number.isInteger(expr.order) || expr.order < 1 || expr.order > 3) throw new UnknownDerivative()
      const written = r(expr.of)
      // `\frac{d}{dx}(2\dot y)`: a dot may mean a derivative by x itself, as in the calculus of variations.
      if (!by.partial && by.name !== 't' && symbolsIn(written).some((name) => name !== by.name && (dotted(name) || dottedNames(name).some((n) => context.names.has(n))))) {
        throw new UnknownDerivative()
      }
      let result = expand(written, context, by)
      // A symbol whose derivative is taken on its own and has no dot written is a function nothing gives.
      if (result.kind === 'symbol' && result.name !== by.name && (by.partial || by.name !== 't' || dottedNames(result.name).every((n) => !context.names.has(n)))) {
        throw new UnknownDerivative()
      }
      const bare = new Set([...functions].filter((name) => !(by.name === 't' && !by.partial && dottedNames(name).some((n) => context.names.has(n)))))
      for (let i = 0; i < expr.order; i++) result = derive(result, by, context, bare) ?? number(0)
      return result
    }
    case 'add':
    case 'subtract':
    case 'divide':
    case 'multiply':
      return { ...expr, left: r(expr.left), right: r(expr.right) }
    case 'power':
      return { ...expr, base: r(expr.base), exponent: r(expr.exponent) }
    case 'negate':
    case 'factorial':
      return { ...expr, operand: r(expr.operand) }
    case 'call':
      return { ...expr, argument: r(expr.argument) }
    case 'root':
      return { ...expr, index: r(expr.index), radicand: r(expr.radicand) }
    case 'integral':
    case 'sum':
    case 'nabla':
    case 'apply':
      if (hasDerivative(expr)) throw new UnknownDerivative()
      return expr
    default:
      return expr
  }
}

/** Every symbol written in `exprs`, those a derivative is taken by among them. */
export function namesIn(...exprs: Expr[]): Set<string> {
  return new Set(exprs.flatMap((expr) => symbolsIn(expr)))
}
