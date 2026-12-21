import type { Translate } from '../i18n'

export const sequences = ['geometric', 'power', 'alternating', 'affine'] as const
export interface Series {
  kind: 'series'
  model: (typeof sequences)[number]
  n: number
  end: number
  a: number
  r: number
  b: number
  p: number
}

export const series: Series = { kind: 'series', model: 'geometric', n: 4, end: 20, a: 1, r: 0.5, b: 1, p: 1 }
export const ranges = [20, 50, 100, 200]
export const maxIndex = ranges[ranges.length - 1]

// Field commits at most five decimal places. Keep that precision in the
// recurrence: a rounding error at an unstable fixed point grows like rⁿ.
const placesPerStep = 5
const scale = 10n ** BigInt(placesPerStep)
const scaled = (x: number) => BigInt(Math.round(x * Number(scale)))
export function validSeries(s: Series) {
  return sequences.includes(s.model) && Number.isInteger(s.n) && s.n >= 0 && s.n <= s.end && ranges.includes(s.end) &&
    Math.abs(s.a) <= 100 && Math.abs(s.r) <= 2 && Math.abs(s.b) <= 100 && s.p >= -2 && s.p <= 5 &&
    [s.a, s.r, s.b, s.p].every(x => +x.toFixed(placesPerStep) === x)
}

const seriesNumber = (value: number) => String(Number(value.toPrecision(8)))
function reading(value: number) {
  return { value, text: seriesNumber(value) }
}

// A small nonzero value may fall below the chart's floating-point precision.
// Retain a scientific-notation readout even for e.g. 0.001²⁰⁰.
function decimal(v: bigint, places: number, divisor = 1) {
  const value = Number(`${v}e-${places}`) / divisor
  if (!v || Math.abs(value) >= 1e-300) return reading(value)
  const digits = String(v < 0n ? -v : v)
  const head = digits.slice(0, 14)
  const [mantissa, exponent] = (Number(head) / divisor).toExponential(7).split('e')
  return { value, text: `${v < 0n ? '-' : ''}${Number(mantissa)}e${+exponent + digits.length - head.length - places}` }
}

export function seriesPoints(s: Series, last = s.n, first = 0) {
  const points: { term: ReturnType<typeof reading>; sum: ReturnType<typeof reading> }[] = []
  if (s.model === 'power' || s.model === 'alternating') {
    let sum = 0
    for (let i = 0; i <= last; i++) {
      const term = (s.model === 'alternating' && i % 2 ? -1 : 1) * (i + 1) ** -s.p
      sum += term
      if (i >= first) points.push({ term: reading(term), sum: reading(sum) })
    }
  } else {
    const r = scaled(s.r)
    let term = scaled(s.a), sum = 0n, offset = s.model === 'affine' ? scaled(s.b) : 0n
    for (let i = 0; i <= last; i++) {
      sum = sum * scale + term
      const places = placesPerStep * (i + 1)
      if (i >= first) points.push({ term: decimal(term, places), sum: decimal(sum, places) })
      offset *= scale
      term = r * term + offset
    }
  }
  return points
}

interface Limits {
  term: number | null
  convergence: 'absolute' | 'conditional' | 'divergent'
  sum?: number
  symbol?: string
  reason: 'zero' | 'geometric' | 'power' | 'harmonic' | 'alternating' | 'nonzero' | 'stationary' | 'attractor'
  error?: { formula: string; text: string }
}

/** Deduce limits from parameters, independently of the plotted prefix. */
export function seriesLimits(s: Series): Limits {
  if (s.model === 'power' || s.model === 'alternating') {
    if (s.p <= 0) return {
      term: s.p === 0 && s.model === 'power' ? 1 : null, convergence: 'divergent', reason: 'nonzero'
    }
    if (s.model === 'alternating') return {
      term: 0, convergence: s.p > 1 ? 'absolute' : 'conditional', reason: 'alternating',
      symbol: s.p === 1 ? 'ln 2' : s.p === 2 ? 'π²/12' : `η(${s.p})`,
      sum: s.p === 1 ? Math.LN2 : s.p === 2 ? Math.PI ** 2 / 12 : undefined,
      error: { formula: '|Rₙ| ≤ (n + 2)⁻ᵖ', text: seriesNumber((s.n + 2) ** -s.p) }
    }
    if (s.p <= 1) return { term: 0, convergence: 'divergent', reason: 'harmonic' }
    return {
      term: 0, convergence: 'absolute', reason: 'power',
      symbol: s.p === 2 ? 'π²/6' : `ζ(${s.p})`, sum: s.p === 2 ? Math.PI ** 2 / 6 : undefined,
      error: { formula: '|Rₙ| ≤ (n + 1)¹⁻ᵖ/(p − 1)', text: seriesNumber((s.n + 1) ** (1 - s.p) / (s.p - 1)) }
    }
  }

  const a = scaled(s.a), r = scaled(s.r), b = s.model === 'affine' ? scaled(s.b) : 0n
  if (a === 0n && b === 0n) return {
    term: 0, convergence: 'absolute', sum: 0, reason: 'zero', error: { formula: '|Rₙ|', text: '0' }
  }
  if ((scale - r) * a === scale * b) return { term: s.a, convergence: 'divergent', reason: 'stationary' }
  if (Math.abs(s.r) >= 1) return { term: null, convergence: 'divergent', reason: 'nonzero' }
  const denominator = Number(scale - r)
  if (b !== 0n) return { term: Number(b) / denominator, convergence: 'divergent', reason: 'attractor' }
  const remainder = a * r ** BigInt(s.n + 1)
  return {
    term: 0, convergence: 'absolute', sum: Number(a) / denominator, reason: 'geometric',
    error: { formula: '|Rₙ|', text: decimal(remainder < 0n ? -remainder : remainder, placesPerStep * (s.n + 1), denominator).text }
  }
}

export function seriesLimitText(limits: Limits, t: Translate) {
  return {
    term: limits.term === null ? t('lab.series.divergent') : seriesNumber(limits.term),
    sum: limits.symbol ?? (limits.sum === undefined ? '—' : seriesNumber(limits.sum)),
    convergence: t(`lab.series.${limits.convergence}`)
  }
}

export function measureSeries(s: Series, t: Translate) {
  const point = seriesPoints(s, s.n, s.n)[0]
  const limits = seriesLimits(s)
  const labels = seriesLimitText(limits, t)
  // Table cells also serve as plain-text input for pdfLaTeX exports.
  const sum = limits.sum === undefined ? labels.sum.replace('η', 'eta').replace('ζ', 'zeta') : seriesNumber(limits.sum)
  const power = s.model === 'power' || s.model === 'alternating'
  return {
    headers: [t('lab.series.model'), 'a₀', 'r', 'b', 'p', 'n', 'a(n)', 'S(n)', 'lim a(n)', t('lab.series.test'), 'lim S(n)'],
    values: [t(`lab.series.${s.model}`), power ? '1' : String(s.a), power ? '—' : String(s.r),
      s.model === 'affine' ? String(s.b) : '—', power ? String(s.p) : '—', String(s.n), point.term.text, point.sum.text,
      labels.term, labels.convergence, sum]
  }
}
