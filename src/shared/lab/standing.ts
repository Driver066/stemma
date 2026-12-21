import type { Translate } from '../i18n'

export interface Standing {
  kind: 'standing'
  free: boolean
  length: number
  speed: number
  frequency: number
  probe: number
  time: number
}

export const standing: Standing = {
  kind: 'standing', free: false, length: 2, speed: 20, frequency: 10, probe: 0.5, time: 0
}
export const maxFrequency = 45
export const standingDuration = (frequency: number) => 4 / frequency

export function validStanding(s: Standing) {
  return typeof s.free === 'boolean' && s.length >= 1 && s.length <= 3 && s.speed >= 15 && s.speed <= 30 &&
    s.frequency >= 0.5 && s.frequency <= maxFrequency && s.probe >= 0 && s.probe <= s.length &&
    s.time >= 0 && s.time <= standingDuration(s.frequency) && (s.time === 0 || standingWave(s).matched)
}

/** Ideal undriven string. The left end always imposes y(0) = 0.
 * A trial sine is a normal mode only if the right end has either
 * zero displacement (fixed) or zero slope (free) at every phase. */
export function standingWave(s: Standing) {
  const wavelength = s.speed / s.frequency
  const k = 2 * Math.PI / wavelength
  const spacing = s.speed / (2 * s.length)
  const fundamental = spacing * (s.free ? 0.5 : 1)
  const count = Math.floor((maxFrequency - fundamental) / spacing + 1e-12) + 1
  const modes = Array.from({ length: count }, (_, i) => ({
    order: i + 1, harmonic: s.free ? 2 * i + 1 : i + 1,
    frequency: Math.min(maxFrequency, fundamental + i * spacing)
  }))
  const nearest = modes.reduce((a, b) =>
    Math.abs(b.frequency - s.frequency) < Math.abs(a.frequency - s.frequency) ? b : a)
  const matched = Math.abs(nearest.frequency - s.frequency) < 1e-10
  const residual = matched ? 0 : Math.abs(s.free ? Math.cos(k * s.length) : Math.sin(k * s.length))
  const shape = (x: number) => {
    const value = Math.sin(k * x)
    return Math.abs(value) < 1e-12 ? 0 : value
  }
  const phase = (time: number) => Math.cos(2 * Math.PI * s.frequency * time)
  const nodes = matched ? Array.from({ length: nearest.order + (s.free ? 0 : 1) }, (_, i) =>
    s.length * (s.free ? 2 * i : i) / nearest.harmonic) : []
  const antinodes = matched ? Array.from({ length: nearest.order }, (_, i) =>
    s.length * (s.free ? 2 * i + 1 : i + 0.5) / nearest.harmonic) : []
  return { wavelength, fundamental, modes, nearest, matched, residual, shape, phase, nodes, antinodes }
}

export function measureStanding(s: Standing, t: Translate) {
  const m = standingWave(s)
  return {
    headers: [t('lab.standingBoundary'), 'L (m)', 'v (m/s)', 'f (Hz)', 'λ (m)', t('lab.standingHarmonic'), 'x (m)', 'A(x)/A'],
    values: [t(s.free ? 'lab.standingFree' : 'lab.standingFixed'), String(s.length), String(s.speed),
      String(Number(s.frequency.toPrecision(7))), String(Number(m.wavelength.toPrecision(7))),
      m.matched ? String(m.nearest.harmonic) : t('lab.standingOff'), String(Number(s.probe.toPrecision(7))),
      m.matched ? Math.abs(m.shape(s.probe)).toFixed(4) : '—']
  }
}
