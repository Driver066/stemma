import { EvalError, evaluate } from '../formulas/evaluate'
import { symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import type { Range } from './sampling'

/**
 * Random samples almost never hit an isolated point removed by a new
 * denominator. For a one-symbol denominator, the values at -1, 0 and 1
 * give the coefficients of its quadratic interpolant. Use its roots as
 * extra probes only. No polynomial assumption is made about the formula:
 * both expressions are evaluated again at each candidate.
 */
export function denominatorProbes(answers: readonly Expr[], ranges: ReadonlyMap<string, Range>): [string, number][] {
  const probes: [string, number][] = []
  let remaining = 24
  function denominator(expr: Expr): void {
    if (--remaining < 0 || expr.kind === 'number') return
    if (expr.kind === 'multiply') {
      denominator(expr.left)
      denominator(expr.right)
      return
    }
    if (expr.kind === 'power' && expr.exponent.kind === 'number' && expr.exponent.value > 0) {
      denominator(expr.base)
      return
    }
    const names = symbolsIn(expr)
    if (names.length !== 1) return
    const name = names[0]
    const range = ranges.get(name)
    const add = (x: number): void => {
      if (!Number.isFinite(x)) return
      if (range?.min !== undefined && (x < range.min || (x === range.min && !range.minClosed))) return
      if (range?.max !== undefined && (x > range.max || (x === range.max && !range.maxClosed))) return
      if (!probes.some(([key, value]) => key === name && value === x)) probes.push([name, x])
    }
    const at = (x: number) => evaluate(expr, new Map([[name, x]]))
    try {
      const c = at(0)
      const positive = at(1)
      const negative = at(-1)
      const a = (positive + negative) / 2 - c
      const b = (positive - negative) / 2
      if (c === 0) add(0)
      if (a === 0) add(-c / b)
      else {
        const root = Math.sqrt(b * b - 4 * a * c)
        add((-b - root) / (2 * a))
        add((-b + root) / (2 * a))
      }
    } catch (error) {
      if (!(error instanceof EvalError)) throw error
    }
  }
  function visit(expr: Expr): void {
    if (remaining < 0) return
    if (expr.kind === 'divide') denominator(expr.right)
    if (expr.kind === 'power' && expr.exponent.kind === 'negate') denominator(expr.base)
    for (const part of Object.values(expr)) {
      if (part && typeof part === 'object' && 'kind' in part) visit(part as Expr)
    }
  }
  answers.forEach(visit)
  return probes
}
