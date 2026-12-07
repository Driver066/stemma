import type { Expr } from '../formulas/expression'
import type { SymbolicRequest } from '../symbolic'
import type { Env } from './compile'
import type { ExactQuery } from './inspect'
import type { PlotSpec } from './read'

/**
 * What SymPy is asked for the exact value of a point a plot marks, as
 * x = π/4 where two graphs meet: the graphs with the values of the block's
 * sliders and constants put in, and its functions written out. Null when
 * something in them has no value.
 */
export function exactRequest(query: ExactQuery, spec: PlotSpec, env: Env): SymbolicRequest | null {
  const f = filled(query.f, query.variable, spec, env)
  const g = query.g ? filled(query.g, query.variable, spec, env) : null
  if (!f || (query.g && !g)) return null
  return {
    op: 'plotPoint',
    exprs: g ? [f, g] : [f],
    vars: [{ kind: 'symbol', name: query.variable }],
    pointKind: query.kind,
    near: query.near
  }
}

/** A value as SymPy reads it: what the sliders write, without the noise of sums of decimals. */
function number(value: number): Expr {
  const clean = Number(value.toPrecision(12))
  return clean < 0 ? { kind: 'negate', operand: { kind: 'number', value: -clean } } : { kind: 'number', value: clean }
}

function filled(expr: Expr, variable: string, spec: PlotSpec, env: Env, depth = 0): Expr | null {
  if (depth > 20) return null
  const inner = (e: Expr): Expr | null => filled(e, variable, spec, env, depth)
  switch (expr.kind) {
    case 'number':
    case 'constant':
      return expr
    case 'symbol': {
      if (expr.name === variable) return expr
      const value = env[expr.name]
      return value === undefined || !Number.isFinite(value) ? null : number(value)
    }
    case 'unit':
      return number(expr.factor)
    case 'add':
    case 'subtract':
    case 'divide':
    case 'multiply': {
      const [left, right] = [inner(expr.left), inner(expr.right)]
      return left && right ? { ...expr, left, right } : null
    }
    case 'power': {
      const [base, exponent] = [inner(expr.base), inner(expr.exponent)]
      return base && exponent ? { kind: 'power', base, exponent } : null
    }
    case 'negate':
    case 'factorial': {
      const operand = inner(expr.operand)
      return operand ? { ...expr, operand } : null
    }
    case 'call': {
      const argument = inner(expr.argument)
      return argument ? { ...expr, argument } : null
    }
    case 'root': {
      const [index, radicand] = [inner(expr.index), inner(expr.radicand)]
      return index && radicand ? { kind: 'root', index, radicand } : null
    }
    case 'apply': {
      // f(x - 1), with f defined in the block: its body, with x - 1 for its variable.
      const definition = spec.functions.get(expr.fn)
      const argument = inner(expr.argument)
      if (!definition || !argument) return null
      const body = replaced(definition.body, definition.variable, argument)
      return filled(body, variable, spec, env, depth + 1)
    }
    default:
      return null
  }
}

/** `expr` with `by` for each `name`. */
function replaced(expr: Expr, name: string, by: Expr): Expr {
  const walk = (e: Expr): Expr => {
    switch (e.kind) {
      case 'symbol':
        return e.name === name ? by : e
      case 'add':
      case 'subtract':
      case 'divide':
      case 'multiply':
        return { ...e, left: walk(e.left), right: walk(e.right) }
      case 'power':
        return { kind: 'power', base: walk(e.base), exponent: walk(e.exponent) }
      case 'negate':
      case 'factorial':
        return { ...e, operand: walk(e.operand) }
      case 'call':
      case 'apply':
        return { ...e, argument: walk(e.argument) }
      case 'root':
        return { kind: 'root', index: walk(e.index), radicand: walk(e.radicand) }
      default:
        return e
    }
  }
  return walk(expr)
}

/** A coordinate as written into the block: six significant figures, and a power of ten as the block reads it, not as `1e-7`. */
export function written(value: number): string {
  if (Math.abs(value) < 1e-12) return '0'
  const text = String(Number(value.toPrecision(6)))
  const power = /^(-?[\d.]+)e([+-]\d+)$/.exec(text)
  return power ? `${power[1]} \\cdot 10^{${Number(power[2])}}` : text
}
