import { parseRelation, type Expr } from '../formulas/expression'
import type { Translate } from '../i18n'
import { expandMacros } from '../mathMacros'
import { compile, type Compiled } from '../plot/compile'

export const secantCurves = {
  square: 'x²',
  sine: 'sin x',
  hole: '(x² − 1)/(x − 1)',
  corner: '∣x∣',
  jump: '0 (x < 0), 1 (x ≥ 0)',
  motion: 's(t) = 12t − 2t²',
  custom: ''
}
type Curve = keyof typeof secantCurves
export interface Secant {
  kind: 'secant'
  curve: Curve
  a: number
  h: number // positive magnitude, shared by the two probes
  formula: string
}

export const secant: Secant = { kind: 'secant', curve: 'square', a: 1, h: 1, formula: 'x^3-x' }
export const minStep = 0.00001
export const maxStep = 4

export function selectCurve(curve: Curve, formula: string): Secant {
  const a = curve === 'motion' ? 2 : curve === 'hole' || curve === 'square' ? 1 : 0
  return { ...secant, curve, a, formula }
}

/** Only pointwise, real expressions in x. Compile using the plot reader's
 * arithmetic, rejecting loops (sum, integral) even in a nested subexpression.
 * Check intermediate results too, so 1/(1/x) does not silently fill in x=0. */
export function sampleFormula(source: string): ((x: number) => number) | null {
  if (!source.trim() || source.length > 120 || /[^a-zA-Z0-9 +*/^().{}|\\−×÷-]/.test(source)) return null
  // A saved record must keep its meaning outside the current workspace.
  if (expandMacros(source) !== source) return null
  const parts: Compiled[] = []
  function allow(e: Expr): boolean {
    switch (e.kind) {
      case 'number': return Number.isFinite(e.value)
      case 'constant': return true
      case 'symbol': return e.name === 'x'
      case 'add': case 'subtract': case 'multiply': case 'divide':
        if (!allow(e.left) || !allow(e.right)) return false
        break
      case 'negate': return allow(e.operand)
      case 'power':
        if (!allow(e.base) || !allow(e.exponent)) return false
        break
      case 'root':
        if (e.index.kind !== 'number' || e.index.value !== 2 || !allow(e.radicand)) return false
        break
      case 'call':
        if (!allow(e.argument)) return false
        break
      default: return false
    }
    parts.push(compile(e, new Map()))
    return true
  }
  try {
    const { sides } = parseRelation(source, [], { functions: new Set() })
    if (sides.length !== 1 || !allow(sides[0])) return null
    const fn = compile(sides[0], new Map())
    return x => {
      const env = { x }
      return parts.every(f => Number.isFinite(f(env))) ? fn(env) : NaN
    }
  } catch { return null }
}

export function validSecant(s: Secant): boolean {
  // Match the precision of the lab number fields, including restored setups.
  return Object.hasOwn(secantCurves, s.curve) && s.a >= -8 && s.a <= 8 && s.h >= minStep && s.h <= maxStep &&
    Number(s.a.toFixed(5)) === s.a && Number(s.h.toFixed(5)) === s.h && !!sampleFormula(s.formula)
}

export function secantFunction(s: Secant): (x: number) => number {
  switch (s.curve) {
    case 'square': return x => x * x
    case 'sine': return Math.sin
    case 'corner': return Math.abs
    case 'hole': return x => x === 1 ? NaN : x + 1
    case 'jump': return x => x < 0 ? 0 : 1
    case 'motion': return t => t * (12 - 2 * t)
    case 'custom': return sampleFormula(s.formula) ?? (() => NaN)
  }
}

type Reading = number | null
const finite = (n: number): Reading => Number.isFinite(n) ? n : null

/** The limit and derivative of a preset come from its definition, never
 * from agreement of two finite samples. Unanalysed and nonexistent differ. */
function analysis({ a, curve }: Secant, value: Reading) {
  if (curve === 'custom') return null
  if (curve === 'jump' && !a) return { left: 0, right: 1, derivative: null }
  const limit = curve === 'hole' ? a + 1 : value!
  let derivative: Reading
  switch (curve) {
    case 'square': derivative = 2 * a; break
    case 'sine': derivative = Math.cos(a); break
    case 'corner': derivative = Math.sign(a) || null; break
    case 'hole': derivative = a === 1 ? null : 1; break
    case 'motion': derivative = 12 - 4 * a; break
    case 'jump': derivative = 0; break
  }
  return { left: limit, right: limit, derivative }
}

export function probeSecant(s: Secant, f = secantFunction(s)) {
  const value = finite(f(s.a))
  function probe(delta: number) {
    // A sample at the hole (e.g. a=1.1, h=0.1) must land exactly on it.
    const x = Number((s.a + delta).toFixed(5))
    const y = finite(f(x))
    let slope: Reading = null
    if (value !== null && y !== null) {
      slope = finite((y - value) / delta)
      // Avoid subtracting nearly equal numbers near a stationary point.
      if (s.curve === 'square') slope = 2 * s.a + delta
      if (s.curve === 'motion') slope = Number((12 - 4 * s.a - 2 * delta).toFixed(5)) || 0
      if (s.curve === 'sine') slope = 2 * Math.cos(s.a + delta / 2) * Math.sin(delta / 2) / delta
      if (s.curve === 'hole') slope = 1
    }
    return { x, y, slope }
  }
  return { value, left: probe(-s.h), right: probe(s.h), limits: analysis(s, value) }
}

export function secantText(n: Reading) {
  if (n === null) return '—'
  const rounded = Number(n.toPrecision(12))
  return String(Number.isFinite(rounded) ? rounded : n)
}

export function measureSecant(s: Secant, t: Translate) {
  const { value, left, right, limits } = probeSecant(s)
  // Keep Markdown cells intact and avoid symbols unsupported by pdfLaTeX.
  const formula = (s.curve === 'custom' ? s.formula : secantCurves[s.curve])
    .replace(/[|∣]/g, '¦').replaceAll('*', '·').replaceAll('−', '-').replaceAll('≥', '>=')
  const label = s.curve === 'motion' ? ' (s, m, m/s)' : ''
  return {
    headers: ['f', 'a', 'h', 'f(a-h)', 'f(a)', 'f(a+h)', 'Δf/Δx (-h)', 'Δf/Δx (+h)', 'lim f(x), x -> a-', 'lim f(x), x -> a+', "f'(a)"],
    values: [formula + label, String(s.a), String(s.h), ...[left.y, value, right.y, left.slope, right.slope].map(secantText),
      ...(limits ? [secantText(limits.left), secantText(limits.right),
        limits.derivative === null ? t('lab.secantDne') : secantText(limits.derivative)] : Array<string>(3).fill(t('lab.secantUnanalysed')))]
  }
}
