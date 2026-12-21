import type { Translate } from '../i18n'
import { fixedReading } from './readings'

// Illustrative clean-surface work functions (eV).
export const workFunctions = { Cs: 1.90, Na: 2.28, Zn: 4.31, Cu: 4.70 } as const
export const animationDuration = 10
const charge = 1.602176634e-19
const h = 6.62607015e-34
export const eVPerTHz = h * 1e12 / charge

export interface Photoelectric {
  kind: 'photoelectric'
  metal: keyof typeof workFunctions
  frequency: number // THz
  power: number // µW incident on the cathode
  reverse: number // V, positive magnitude of the retarding bias
  plot: 'energy' | 'current'
  time: number // animation time, not physical transit time
}

export const photoelectric: Photoelectric = {
  kind: 'photoelectric', metal: 'Na', frequency: 800, power: 10, reverse: 0, plot: 'energy', time: 0
}

export function validPhotoelectric(s: Photoelectric): boolean {
  return Object.hasOwn(workFunctions, s.metal) && s.frequency >= 300 && s.frequency <= 1800 &&
    s.power >= 0 && s.power <= 100 && s.reverse >= 0 && s.reverse <= 6 &&
    (s.plot === 'energy' || s.plot === 'current') && s.time >= 0 && s.time <= animationDuration
}

/** Monochromatic illumination, 1% quantum yield above threshold. Uniform
 * normal energies from 0 to Kmax give a linear decline in collected current.
 * No electron spectrum or stopping measurement is available in darkness. */
export function photocell(s: Photoelectric) {
  const work = workFunctions[s.metal]
  const threshold = work / eVPerTHz
  const photons = s.power * 1e-6 / (h * s.frequency * 1e12)
  const kinetic = !s.power || s.frequency < threshold ? null : (s.frequency - threshold) * eVPerTHz
  const stopping = kinetic // Kmax in eV gives the same numerical voltage
  const saturation = kinetic ? photons * 0.01 * charge * 1e9 : 0
  const current = stopping ? saturation * Math.max(0, 1 - s.reverse / stopping) : 0
  return { work, threshold, photons, kinetic, stopping, saturation, current }
}

/** A small sample for the animation. When only part of the spectrum is
 * collected, show both outcomes even at low light or just below cutoff. */
export function sampleEnergies(max: number | null, reverse: number, count: number) {
  if (!max) return []
  const partial = reverse > 0 && reverse < max
  const n = partial ? Math.max(2, count) : count
  const energies = Array.from({ length: n }, (_, i) => max * (i + 0.5) / n)
  if (partial) {
    energies[0] = Math.min(energies[0], reverse / 2)
    energies[n - 1] = max
  }
  return energies
}

/** First electrode hit in a uniform retarding field, in scaled time. */
export function flightTime(energy: number, reverse: number) {
  if (energy <= 0) return 0
  const speed = Math.sqrt(energy)
  return energy > reverse ? 1 / (speed + Math.sqrt(energy - reverse)) : 2 * speed / reverse
}

export function electronPosition(energy: number, reverse: number, time: number) {
  if (time < 0 || time >= flightTime(energy, reverse)) return null
  return time * (2 * Math.sqrt(energy) - reverse * time)
}

export function measurePhotoelectric(s: Photoelectric, t: Translate) {
  const { photons, kinetic, stopping, current } = photocell(s)
  const show = (v: number | null) => v === null ? '—' : fixedReading(v)
  return {
    headers: [t('lab.photoelectricMetal'), 'f (THz)', 'P (µW)', 'Uᵣ (V)', 'Ṅ (s⁻¹)', 'I (nA)', 'Kₘₐₓ (eV)', 'U₀ (V)'],
    values: [s.metal, String(s.frequency), String(s.power), String(s.reverse),
      photons ? photons.toExponential(4) : '0', show(current), show(kinetic), show(stopping)]
  }
}
