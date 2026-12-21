/** All angles are stored in radians. Switching the input units never
 * changes the signal, including a phase spanning more than one turn. */
export interface Phasor {
  kind: 'phasor'
  amplitude: number
  omega: number
  phase: number
  time: number
  degrees: boolean
  multiply: boolean
  scale: number
  rotation: number
}

export const phasor: Phasor = {
  kind: 'phasor', amplitude: 1, omega: Math.PI, phase: Math.PI / 6, time: 0,
  degrees: true, multiply: false, scale: 1, rotation: Math.PI / 2
}
export const turn = 2 * Math.PI
export const phasorDuration = 4

export function validPhasor(s: Phasor) {
  return typeof s.degrees === 'boolean' && typeof s.multiply === 'boolean' &&
    s.amplitude >= 0 && s.amplitude <= 5 && Math.abs(s.omega) <= 10 &&
    Math.abs(s.phase) <= 2 * turn && s.time >= 0 && s.time <= phasorDuration &&
    s.scale >= 0 && s.scale <= 3 && Math.abs(s.rotation) <= turn
}

// Angle fields accept decimal radians and familiar multiples such as
// -π/2 and 3*pi/4, without running expressions from the note.
export function parseRadians(text: string): number | null {
  const input = text.trim().replace('−', '-')
  if (input.length > 80) return null
  const match = /^([+-]?)(?:(\d+(?:\.\d*)?|\.\d+)\s*\*?\s*)?(?:π|pi)(?:\s*\/\s*(\d+))?$/i.exec(input)
  if (match) {
    const rad = (match[1] === '-' ? -1 : 1) * Number(match[2] ?? 1) * Math.PI / Number(match[3] ?? 1)
    return Number.isFinite(rad) ? rad : null
  }
  const n = Number(input)
  return /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(input) && Number.isFinite(n) ? n : null
}

export const phasorNumber = (value: number) => String(Number(value.toPrecision(6)))

export function radiansLabel(angle: number) {
  if (!angle) return '0'
  for (const d of [1, 2, 3, 4, 6, 12]) {
    const n = Math.round(angle * d / Math.PI)
    if (Math.abs(angle - n * Math.PI / d) <= Math.abs(angle) * Number.EPSILON * 2)
      return (n < 0 ? '-' : '') + (Math.abs(n) === 1 ? '' : Math.abs(n)) + 'π' + (d === 1 ? '' : '/' + d)
  }
  return phasorNumber(angle)
}

/** Follow the nearest turn continuously through the atan2 cut. Only
 * wrap the initial phase at the limits of its editable range. */
export function phaseForDirection(s: Phasor, angle: number) {
  const tick = Math.round(angle * 24 / turn) * turn / 24
  const direction = Math.abs(tick - angle) <= turn / 144 ? tick : angle
  const base = direction - s.omega * s.time
  const phase = base + Math.round((s.phase - base) / turn) * turn
  return phase > 2 * turn ? phase - turn : phase < -2 * turn ? phase + turn : phase
}

/** Remove floating-point residues at quarter turns. Keep tiny nonzero
 * angles and projections intact when displaying a small signal. */
function unit(angle: number) {
  const quadrant = Math.round(angle * 4 / turn)
  if (Math.abs(angle - quadrant * turn / 4) <= Math.abs(angle) * Number.EPSILON * 2) {
    const i = (quadrant % 4 + 4) % 4
    return { cosine: [1, 0, -1, 0][i], sine: [0, 1, 0, -1][i] }
  }
  return { cosine: Math.cos(angle), sine: Math.sin(angle) }
}

export function phasorAt(s: Phasor, time = s.time) {
  const theta = s.omega * time + s.phase
  const { cosine, sine } = unit(theta)
  const w = unit(s.rotation), product = unit(theta + s.rotation)
  return {
    theta, cosine, sine, x: s.amplitude * cosine, y: s.amplitude * sine,
    real: s.scale * w.cosine, imag: s.scale * w.sine,
    productX: s.amplitude * s.scale * product.cosine, productY: s.amplitude * s.scale * product.sine
  }
}

export function rectangular(x: number, y: number) {
  return phasorNumber(x) + (y < 0 ? ' - ' : ' + ') + phasorNumber(Math.abs(y)) + 'i'
}

export function measurePhasor(s: Phasor) {
  const m = phasorAt(s)
  return {
    headers: ['A', 'ω (rad/s)', 'φ (rad)', 't (s)', 'θ (rad)', 'cos θ', 'sin θ', 'z', 'w', 'wz'],
    values: [s.amplitude, s.omega, s.phase, s.time, m.theta, m.cosine, m.sine].map(phasorNumber)
      .concat(rectangular(m.x, m.y), s.multiply ? rectangular(m.real, m.imag) : '—',
        s.multiply ? rectangular(m.productX, m.productY) : '—')
  }
}
