import type { Translate } from '../i18n'

export interface Spring {
  kind: 'spring'
  vertical: boolean
  mass: number
  stiffness: number
  gravity: number
  /** Initial displacement from equilibrium and velocity, positive down or right. */
  displacement: number
  velocity: number
  time: number
}

export const spring: Spring = {
  kind: 'spring', vertical: true, mass: 0.5, stiffness: 20, gravity: 9.81,
  displacement: 0.1, velocity: 0, time: 0
}

export const springLimits = {
  mass: [0.1, 2, 0.1], stiffness: [5, 80, 1], gravity: [0, 20, 0.01],
  displacement: [-0.3, 0.3, 0.01], velocity: [-1.5, 1.5, 0.1]
} as const

export function oscillator(s: Spring) {
  const omega = Math.sqrt(s.stiffness / s.mass)
  const period = 2 * Math.PI / omega
  const stretch = s.vertical ? s.mass * s.gravity / s.stiffness : 0
  const amplitude = Math.hypot(s.displacement, s.velocity / omega)
  const vmax = amplitude * omega
  const energy = 0.5 * s.stiffness * amplitude ** 2
  function at(time: number) {
    const c = Math.cos(omega * time), d = Math.sin(omega * time)
    const x = s.displacement * c + s.velocity / omega * d
    const v = s.velocity * c - s.displacement * omega * d
    // The linear terms in gravitational and elastic energy cancel about equilibrium.
    return { x, v, potential: 0.5 * s.stiffness * x ** 2, kinetic: 0.5 * s.mass * v ** 2 }
  }
  return { period, stretch, amplitude, vmax, energy, omega, at, duration: 3 * period }
}

export function validSpring(s: Spring): boolean {
  for (const key of Object.keys(springLimits) as (keyof typeof springLimits)[]) {
    const [min, max] = springLimits[key]
    if (!(s[key] >= min && s[key] <= max)) return false
  }
  return typeof s.vertical === 'boolean' && s.time >= 0 && s.time <= oscillator(s).duration
}

export function measureSpring(s: Spring, t: Translate) {
  const { stretch, period, at } = oscillator(s)
  const { x, v } = at(s.time)
  return {
    headers: [t('lab.springOrientation'), 'm (kg)', 'k (N/m)', 'Δℓ (cm)', 'T (s)', 't (s)', 'x (m)', 'v (m/s)'],
    values: [t(s.vertical ? 'lab.springVertical' : 'lab.springHorizontal'), String(s.mass), String(s.stiffness),
      (stretch * 100).toFixed(2), period.toFixed(4), s.time.toFixed(4), String(+x.toFixed(5)), String(+v.toFixed(5))]
  }
}
