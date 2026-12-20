import { symbolsIn } from '../formulas/expression'
import type { Expr } from '../formulas/expression'
import type { SymbolicRequest } from '../symbolic'
import { compile } from './compile'
import type { PlotSpec } from './read'
import type { SolidScene } from './solid'

const AXES = ['x', 'y', 'z']
const MAX_SURFACES = 5
const MAX_SIZE = 128

interface Polynomial {
  expr: Expr
  degree: number
  size: number
}

/** Expand a surface into a small polynomial in the three axes. Preserve the
 * expression defining each constant (e.g. 1/3) rather than its rounded value:
 * a tiny rounding error can turn tangency into two crossings or none. */
function polynomial(expr: Expr, spec: PlotSpec, sliders: Map<string, number>): Expr | null {
  let budget = MAX_SIZE
  // A function argument is evaluated in its caller's scope. Charge each
  // occurrence to the budget, including nested calls and repeated constants.
  const globals = new Map<string, () => Polynomial | null>()
  const valueOf = (e: Expr): number => compile(e, spec.functions)({})
  const term = (expr: Expr, degree: number, size = 1): Polynomial | null => {
    if (degree > 4 || size > MAX_SIZE) return null
    if (!degree && !Number.isFinite(valueOf(expr))) return null
    return { expr, degree, size }
  }
  const visit = (e: Expr, scope = globals): Polynomial | null => {
    if (--budget < 0) return null
    switch (e.kind) {
      case 'number': {
        const size = Math.abs(e.value)
        if (size > 1e15 || (size > 0 && size < 1e-15)) return null
        return term({ kind: 'number', value: e.value }, 0)
      }
      case 'constant':
        return term(e, 0)
      case 'symbol': {
        const arg = scope.get(e.name)
        if (arg) return arg()
        if (AXES.includes(e.name)) return term(e, 1)
        const definition = spec.constants.get(e.name)
        if (definition) {
          const expanded = visit(definition)
          return expanded?.degree === 0 ? expanded : null
        }
        const value = sliders.get(e.name)
        return value === undefined ? null : visit({ kind: 'number', value })
      }
      case 'apply': {
        const fn = spec.functions.get(e.fn)
        if (!fn || fn.cases) return null
        return visit(fn.body, new Map(scope).set(fn.variable, () => visit(e.argument, scope)))
      }
      case 'negate': {
        const a = visit(e.operand, scope)
        return a && term({ kind: 'negate', operand: a.expr }, a.degree, a.size + 1)
      }
      case 'add':
      case 'subtract':
      case 'divide':
      case 'multiply': {
        const a = visit(e.left, scope)
        const b = visit(e.right, scope)
        if (!a || !b) return null
        // SymPy can cancel e.g. x/x, silently filling a hole in the surface.
        if (e.kind === 'divide' && (b.degree || valueOf(b.expr) === 0)) return null
        const degree = e.kind === 'multiply' ? a.degree + b.degree : Math.max(a.degree, b.degree)
        return term({ kind: e.kind, left: a.expr, right: b.expr }, degree, a.size + b.size + 1)
      }
      case 'power': {
        const base = visit(e.base, scope)
        const exponent = visit(e.exponent, scope)?.expr
        if (!base || exponent?.kind !== 'number' || !Number.isInteger(exponent.value) || exponent.value < 0 || exponent.value > 4) return null
        const n = exponent.value
        return term({ kind: 'power', base: base.expr, exponent }, n * base.degree, Math.max(1, n) * base.size + 2)
      }
      case 'root': {
        const index = visit(e.index, scope)?.expr
        const radicand = visit(e.radicand, scope)?.expr
        if (index?.kind !== 'number' || index.value !== 2 || !radicand) return null
        if (radicand.kind === 'number') return term({ kind: 'root', index, radicand }, 0, 3)
        if (radicand.kind !== 'divide' || radicand.left.kind !== 'number' || radicand.right.kind !== 'number') return null
        return term({ kind: 'root', index, radicand }, 0, 5)
      }
      default:
        return null
    }
  }
  return visit(expr)?.expr ?? null
}

// A horizontal plane can also cut a graph like the upper hemisphere or
// sin(x) exactly. Keep the outer function and expand just its argument.
function height(expr: Expr, spec: PlotSpec, sliders: Map<string, number>): Expr | null {
  if (expr.kind === 'call' && ['sin', 'cos', 'abs'].includes(expr.fn)) {
    const argument = polynomial(expr.argument, spec, sliders)
    return argument && { ...expr, argument }
  }
  if (expr.kind === 'root' && expr.index.kind === 'number' && expr.index.value === 2) {
    const radicand = polynomial(expr.radicand, spec, sliders)
    return radicand && { ...expr, radicand }
  }
  return polynomial(expr, spec, sliders)
}

/** Build equations F(x,y,z) = 0 independently of mesh hits, including when the
 * only real contact lies between samples. items maps answer indices to solids.
 * Leave restricted surfaces and unsupported expressions to the mesh. */
export function solidExactRequest(
  spec: PlotSpec,
  values: Record<string, number>,
  scene: SolidScene
): { request: SymbolicRequest; items: number[] } | null {
  const { x0, x1, y0, y1, z0, z1 } = scene.box
  const bounds: NonNullable<SymbolicRequest['bounds']> = [x0, x1, y0, y1, z0, z1]
  if (!bounds.every(Number.isFinite) || x0 >= x1 || y0 >= y1 || z0 >= z1) return null
  const sliders = new Map(spec.params.map(({ name, value }) => [name, values[name] ?? value]))
  const vars = AXES.map(name => ({ kind: 'symbol' as const, name }))
  const items: number[] = []
  const exprs: Expr[] = []
  const seen = new Set<number>()
  for (const [index, s] of spec.solids.entries()) {
    if (s.kind !== 'surface' && s.kind !== 'level') continue
    if (s.conditions.length || (s.kind === 'level' && s.region)) continue
    const group = scene.surfaceGroup[index] ?? index
    if (seen.has(group)) continue
    seen.add(group)
    const expr = s.kind === 'level' ? polynomial(s.expr, spec, sliders) : height(s.expr, spec, sliders)
    if (!expr || (s.kind === 'surface' && symbolsIn(expr).includes('z'))) continue
    items.push(index)
    exprs.push(s.kind === 'level' ? expr : { kind: 'subtract', left: vars[2], right: expr })
    if (items.length === MAX_SURFACES) break
  }
  return items.length < 2 ? null : { items, request: { op: 'plotIntersections', exprs, vars, bounds } }
}
