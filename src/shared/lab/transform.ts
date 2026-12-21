import type { Translate } from '../i18n'

export const families = ['square', 'cube', 'sqrt', 'abs', 'reciprocal', 'exp', 'log', 'sin', 'identity'] as const
export type Family = typeof families[number]
export interface Transform {
  kind: 'transform'
  mode: 'transform' | 'compose' | 'inverse'
  family: Family
  inner: Family
  branch: 'positive' | 'negative'
  a: number
  b: number
  c: number
  d: number
  u: number
}

export const transform: Transform = {
  kind: 'transform', mode: 'transform', family: 'square', inner: 'sqrt', branch: 'positive',
  a: 1, b: 1, c: 2, d: -1, u: 1
}

export function validTransform(s: Transform) {
  return s.kind === 'transform' && families.includes(s.family) && families.includes(s.inner) &&
    ['transform', 'compose', 'inverse'].includes(s.mode) && ['positive', 'negative'].includes(s.branch) &&
    [s.a, s.b].every(x => Math.abs(x) >= 0.1 && Math.abs(x) <= 5) &&
    [s.c, s.d, s.u].every(x => Math.abs(x) <= 10)
}

export function familyValue(family: Family, x: number): number {
  if (!Number.isFinite(x)) return NaN
  switch (family) {
    case 'identity': return x
    case 'square': return x * x
    case 'cube': return x ** 3
    case 'sqrt': return Math.sqrt(x)
    case 'abs': return Math.abs(x)
    case 'reciprocal': return x === 0 ? NaN : 1 / x
    case 'exp': {
      const y = Math.exp(x)
      return y > 0 && Number.isFinite(y) ? y : NaN
    }
    case 'log': return x > 0 ? Math.log(x) : NaN
    // Exact grid multiples of π are outside the domain of 1/sin(x) and ln(sin(x)).
    // Avoid snapping large arguments such as sin(1/x) near the puncture.
    case 'sin': return Math.abs(x) < 1e4 && Math.round(x / Math.PI) * Math.PI === x ? 0 : Math.sin(x)
  }
}

export function familyFormula(family: Family, x = 'x'): string {
  const arg = x === 'x' ? x : '(' + x + ')'
  switch (family) {
    case 'identity': return x
    case 'square': return arg + '²'
    case 'cube': return arg + '³'
    case 'sqrt': return '√' + arg
    case 'abs': return '∣' + x + '∣'
    case 'reciprocal': return '1/' + arg
    case 'exp': return 'exp(' + x + ')'
    case 'log': return 'ln(' + x + ')'
    case 'sin': return 'sin(' + x + ')'
  }
}

const all = 'ℝ', none = '∅', positive = '(0, ∞)', nonnegative = '[0, ∞)', unit = '[−1, 1]'
function num(x: number) { return String(x).replaceAll('-', '−') }
function rounded(x: number) { return num(Number(x.toPrecision(12))) }
function omit(x: number) { return 'ℝ ∖ {' + num(x) + '}' }
function ray(x: number, sign: number, closed: boolean) {
  return sign > 0 ? (closed ? '[' : '(') + num(x) + ', ∞)' : '(−∞, ' + num(x) + (closed ? ']' : ')')
}

function domain(f: Family, b = 1, c = 0) {
  if (f === 'reciprocal') return omit(c)
  if (f === 'log' || f === 'sqrt') return ray(c, b, f === 'sqrt')
  return all
}

function range(f: Family, a = 1, d = 0) {
  if (f === 'reciprocal') return omit(d)
  if (f === 'sin') return '[' + rounded(d - Math.abs(a)) + ', ' + rounded(d + Math.abs(a)) + ']'
  if (['sqrt', 'abs', 'square', 'exp'].includes(f)) return ray(d, a, f !== 'exp')
  return all
}

function plus(x: string, d: number) {
  return d === 0 ? x : x + (d < 0 ? ' − ' : ' + ') + num(Math.abs(d))
}

function scaled(x: string, a: number) {
  return a === 1 ? x : (a === -1 ? '−' : num(a) + '·') + x
}

function transformedFormula({ family, a, b, c, d }: Transform) {
  const shifted = plus('x', -c)
  const input = scaled(c && b !== 1 ? '(' + shifted + ')' : shifted, b)
  const f = familyFormula(family, input)
  return plus(scaled(family === 'identity' && a !== 1 ? '(' + f + ')' : f, a), d)
}

// Solve f(t) = −d/a, then x = c + t/b. Keep radicals and periodic solutions
// symbolic when the answer would not fit in a short terminating decimal.
function zeros({ family, a, b, c, d }: Transform) {
  const z = -d / a
  const simple = (v: number) => Math.abs(v) < 1e6 && Number.isInteger(v * 1e6)
  const rhs = simple(z) ? num(z) : num(-d * Math.sign(a)) + '/' + num(Math.abs(a))
  function shift(term: string, both = false) {
    if (Math.abs(b) !== 1) term = '(' + term + ')/' + num(Math.abs(b))
    else if (b < 0 && !both) term = '(' + term + ')'
    else if (c !== 0 && term.startsWith('−')) return num(c) + ' − ' + term.slice(1)
    const sign = both ? '±' : b < 0 ? '−' : '+'
    return c === 0 ? (sign === '+' ? '' : sign) + term : num(c) + ' ' + sign + ' ' + term
  }
  function roots(v: number, term: string, both = false) {
    if (v === 0 && familyValue(family, 0) === z) return '{' + num(c) + '}'
    const x = c + v / b, other = c - v / b
    if (simple(v) && simple(x) && (!both || simple(other)) && familyValue(family, v) === z) {
      return '{' + (both ? [Math.min(x, other), Math.max(x, other)].map(num).join(', ') : num(x)) + '}'
    }
    return '{' + shift(term, both) + '}'
  }
  switch (family) {
    case 'identity': return roots(z, rhs)
    case 'square': return z < 0 ? none : roots(Math.sqrt(z), '√(' + rhs + ')', true)
    case 'cube': return roots(Math.cbrt(z), '∛(' + rhs + ')')
    case 'abs': return z < 0 ? none : roots(z, rhs, true)
    case 'sqrt': return z < 0 ? none : roots(z * z, '(' + rhs + ')²')
    case 'reciprocal': return z === 0 ? none : roots(1 / z, '1/(' + rhs + ')')
    case 'exp': return z <= 0 ? none : roots(Math.log(z), 'ln(' + rhs + ')')
    case 'log': return roots(Math.exp(z), 'exp(' + rhs + ')')
    case 'sin': {
      if (Math.abs(z) > 1) return none
      const term = z === 0 ? 'kπ' : Math.abs(z) === 1 ? (z < 0 ? '−' : '') + 'π/2 + 2kπ'
        : '(−1)ᵏ arcsin(' + rhs + ') + kπ'
      return shift(term) + ', k ∈ ℤ'
    }
  }
}

function asymptotes(vertical: number[], horizontal: number[], periodic = false) {
  const lines = periodic ? ['x = kπ, k ∈ ℤ'] : vertical.map(v => 'x = ' + num(v))
  return {
    vertical, horizontal, breaks: vertical, holes: [] as {x: number; y: number}[],
    asymptotes: lines.concat(horizontal.map(v => 'y = ' + num(v))).join(', ') || none
  }
}

function inverse({ family, branch }: Transform) {
  const split = family === 'square' || family === 'abs'
  const sign = branch === 'negative' ? -1 : 1
  const restricted = split ? ray(0, sign, true) : family === 'sin' ? '[−π/2, π/2]' : domain(family)
  function f(x: number) {
    if ((split && sign * x < 0) || (family === 'sin' && Math.abs(x) > Math.PI / 2)) return NaN
    return familyValue(family, x)
  }
  function g(x: number) {
    switch (family) {
      case 'square': return sign * Math.sqrt(x)
      case 'cube': return Math.cbrt(x)
      case 'sqrt': return x >= 0 ? x * x : NaN
      case 'abs': return x >= 0 ? sign * x : NaN
      case 'sin': return Math.asin(x)
      case 'exp': return familyValue('log', x)
      case 'log': return familyValue('exp', x)
      default: return familyValue(family, x)
    }
  }
  const formula = {
    square: scaled('√x', sign), cube: '∛x', sqrt: 'x²', abs: scaled('x', sign),
    sin: 'arcsin(x)', exp: 'ln(x)', log: 'exp(x)', reciprocal: '1/x', identity: 'x'
  }[family]
  return {
    f, g, formula, domain: range(family), range: restricted,
    original: familyFormula(family) + (split || family === 'sin' ? ', x ∈ ' + restricted : ''),
    zeros: Number.isFinite(f(0)) ? '{' + num(f(0)) + '}' : none,
    ...asymptotes(['exp', 'reciprocal'].includes(family) ? [0] : [], ['log', 'reciprocal'].includes(family) ? [0] : [])
  }
}

// Intersect D(h) with the preimage of D(f) before simplifying f(h(x)).
function compositeDomain(f: Family, h: Family) {
  if (!['log', 'sqrt', 'reciprocal'].includes(f) || h === 'exp') return domain(h)
  if (h === 'sin') return '{x ∈ ℝ ∣ sin(x) ' + (f === 'sqrt' ? '≥' : f === 'log' ? '>' : '≠') + ' 0}'
  if (h === 'square' || h === 'abs') return f === 'sqrt' ? all : omit(0)
  if (h === 'sqrt') return f === 'sqrt' ? nonnegative : positive
  if (h === 'reciprocal') return f === 'reciprocal' ? omit(0) : positive
  if (h === 'log') return f === 'reciprocal' ? '(0, ∞) ∖ {1}' : ray(1, 1, f === 'sqrt')
  return domain(f)
}

// The only possible inner images are ℝ, ℝ∖{0}, [0,∞), (0,∞) and [−1,1].
function compositeRange(f: Family, h: Family) {
  if (h === 'sin') {
    return {
      square: '[0, 1]', cube: unit, sqrt: '[0, 1]', abs: '[0, 1]', reciprocal: '(−∞, −1] ∪ [1, ∞)',
      exp: '[1/e, e]', log: '(−∞, 0]', sin: '[−sin(1), sin(1)]', identity: unit
    }[f]
  }
  if (range(h) === all || f === 'sin' || f === 'log') return range(f)
  if (h === 'reciprocal') {
    if (f === 'exp') return '(0, ∞) ∖ {1}'
    return ['cube', 'identity', 'reciprocal'].includes(f) ? omit(0) : positive
  }
  if (f === 'exp') return ray(1, 1, h !== 'exp')
  return f === 'reciprocal' || h === 'exp' ? positive : nonnegative
}

function compositeZeros(f: Family, h: Family) {
  if (f === 'exp' || f === 'reciprocal') return none
  if (f === 'log') {
    if (h === 'exp') return '{0}'
    if (h === 'log') return '{e}'
    if (h === 'sin') return 'π/2 + 2kπ, k ∈ ℤ'
    return h === 'square' || h === 'abs' ? '{−1, 1}' : '{1}'
  }
  if (f === 'sin' && h !== 'sin' && h !== 'identity') return '{x ∈ D ∣ ' + familyFormula(h) + ' ∈ πℤ}'
  if (h === 'exp' || h === 'reciprocal') return none
  if (f === 'sin' || h === 'sin') return 'kπ, k ∈ ℤ'
  return h === 'log' ? '{1}' : '{0}'
}

function compose({ family: f, inner: h }: Transform, xLimit: number) {
  const inner = (x: number) => familyValue(h, x)
  const poles: number[] = []
  const periodic = (f === 'reciprocal' || f === 'log') && h === 'sin'
  if (periodic) {
    // A highly zoomed-out view cannot render arbitrarily many separate poles.
    const n = Math.min(2048, Math.floor(xLimit / Math.PI))
    for (let k = -n; k <= n; k++) poles.push(k * Math.PI)
  } else if ((f === 'reciprocal' || f === 'log') && h !== 'exp' && h !== 'reciprocal') {
    poles.push(h === 'log' ? 1 : 0)
  }
  if ((h === 'reciprocal' && f !== 'reciprocal' && f !== 'sin') ||
      (h === 'log' && ['square', 'cube', 'abs', 'identity'].includes(f))) poles.push(0)
  const horizontal: number[] = []
  if ((h === 'exp' || h === 'reciprocal') && Number.isFinite(familyValue(f, 0))) horizontal.push(familyValue(f, 0))
  if ((f === 'reciprocal' && h !== 'reciprocal' && h !== 'sin') ||
      (f === 'exp' && (h === 'cube' || h === 'identity'))) horizontal.push(0)
  const result = asymptotes(poles, horizontal, periodic)
  if (h === 'reciprocal' || h === 'log') {
    if (!poles.includes(0)) result.breaks = [...poles, 0]
    if (f === 'reciprocal' || (f === 'exp' && h === 'log')) result.holes = [{ x: 0, y: 0 }]
  }
  return {
    ...result, f: inner, g: (x: number) => familyValue(f, inner(x)),
    original: familyFormula(h), formula: familyFormula(f, familyFormula(h)),
    domain: compositeDomain(f, h), range: compositeRange(f, h), zeros: compositeZeros(f, h)
  }
}

function transformed(s: Transform) {
  const { family, a, b, c, d } = s
  const f = (x: number) => familyValue(family, x)
  return {
    f, g: (x: number) => a * f(b * (x - c)) + d,
    original: familyFormula(family), formula: transformedFormula(s),
    domain: domain(family, b, c), range: range(family, a, d), zeros: zeros(s),
    ...asymptotes(['log', 'reciprocal'].includes(family) ? [c] : [], ['exp', 'reciprocal'].includes(family) ? [d] : [])
  }
}

export function transformModel(s: Transform, xLimit = 100) {
  const m = s.mode === 'inverse' ? inverse(s) : s.mode === 'compose' ? compose(s, xLimit) : transformed(s)
  const p = { x: s.u, y: m.f(s.u) }
  const q = s.mode === 'inverse' ? { x: p.y, y: p.x } : s.mode === 'compose' ? { x: p.x, y: m.g(p.x) }
    : { x: s.c + p.x / s.b, y: s.a * p.y + s.d }
  return { ...m, p, q }
}

export function measureTransform(s: Transform, t: Translate) {
  const m = transformModel(s)
  function point({ x, y }: typeof m.p) {
    return Number.isFinite(x) && Number.isFinite(y) ? '(' + rounded(x) + ', ' + rounded(y) + ')' : '—'
  }
  return {
    headers: ['P ↦ Q', 'f / h', 'g(x)', 'P', 'Q', 'D(g)', 'g(D)', 'Z(g)', t('lab.transform.asymptotes')],
    values: [s.mode === 'inverse' ? 'g = f⁻¹' : s.mode === 'compose' ? 'g = f ∘ h' : 'g(x) = a f(b(x−c))+d',
      m.original, m.formula, point(m.p), point(m.q), m.domain, m.range, m.zeros, m.asymptotes]
  }
}
