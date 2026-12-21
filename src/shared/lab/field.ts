import type { Translate } from '../i18n'

/** Coordinates in metres, source charges qa, qb and non-perturbing probe q in nC. */
export interface Field {
  kind: 'field'
  ax: number; ay: number; qa: number
  bx: number; by: number; qb: number
  px: number; py: number; q: number
  vectors: boolean; contours: boolean
}

export const field: Field = {
  kind: 'field', ax: -1, ay: 0, qa: 1, bx: 1, by: 0, qb: -1,
  px: 0, py: 0, q: 1, vectors: true, contours: false
}

export function validField(s: Field): boolean {
  return [s.ax, s.bx, s.px].every(x => Math.abs(x) <= 3)
    && [s.ay, s.by, s.py].every(y => Math.abs(y) <= 1.5)
    && [s.qa, s.qb, s.q].every(q => Math.abs(q) <= 10)
}

function contribution(dx: number, dy: number, q: number) {
  const r = Math.hypot(dx, dy)
  if (q === 0) return { r, ex: 0, ey: 0, v: 0 }
  if (r < 1e-9) return { r, ex: null, ey: null, v: null }
  const v = 8.99 * q / r // k = 8.99 × 10⁹ N m²/C²
  return { r, ex: v / r * (dx / r), ey: v / r * (dy / r), v }
}

// Cancel roundoff from symmetric configurations without suppressing a weak field.
function sum(a: number, b: number) {
  return Math.abs(a + b) <= 1e-13 * (Math.abs(a) + Math.abs(b)) ? 0 : a + b
}

function direction(x: number, y: number) {
  return x === 0 && y === 0 ? null : Math.atan2(y || 0, x) * 180 / Math.PI
}

export function sampleField(s: Field, x = s.px, y = s.py) {
  const a = contribution(x - s.ax, y - s.ay, s.qa)
  const b = contribution(x - s.bx, y - s.by, s.qb)
  if (a.v == null || b.v == null) {
    return { a, b, ex: null, ey: null, e: null, v: null, f: null, angle: null, forceAngle: null }
  }
  const ex = sum(a.ex, b.ex), ey = sum(a.ey, b.ey)
  const e = Math.hypot(ex, ey)
  return {
    a, b, ex, ey, e, v: sum(a.v, b.v), f: e * Math.abs(s.q),
    angle: direction(ex, ey), forceAngle: direction(ex * s.q, ey * s.q)
  }
}

export function fieldText(n: number | null): string {
  if (n == null) return '—'
  return Math.abs(n) >= 1e6 || (n !== 0 && Math.abs(n) < 1e-4)
    ? n.toExponential(3) : String(Number(n.toPrecision(5)))
}

export function measureField(s: Field, _t: Translate) {
  const { a, b, e, angle, v, f, forceAngle } = sampleField(s)
  return {
    headers: ['rA (m)', 'rB (m)', 'E (N/C)', 'θE (°)', 'V (V)', 'q (nC)', 'F (nN)', 'θF (°)'],
    values: [a.r, b.r, e, angle, v, s.q, f, forceAngle].map(fieldText)
  }
}
