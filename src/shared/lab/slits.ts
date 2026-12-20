import type { Translate } from '../i18n'

export interface Slits {
  kind: 'slits'
  mode: 'single' | 'double'
  wavelength: number // nm
  width: number // mm
  spacing: number // mm, center to center
  distance: number // m
  probe: number // mm
  points: boolean
  count: number
}

export const slits: Slits = {
  kind: 'slits', mode: 'double', wavelength: 500, width: 0.1, spacing: 0.25, distance: 2,
  probe: 0, points: false, count: 0
}
export const maxDetections = 10000

/** Fraunhofer diffraction at small angles. λL in mm², x in mm.
 * The cosine factor has period λL/d even though the envelope shifts
 * the local intensity peaks and can suppress entire orders. */
export function slitPattern(s: Slits) {
  const product = s.wavelength * s.distance / 1000
  const half = product / s.width
  const period = s.mode === 'double' ? product / s.spacing : null
  const span = half <= 25 ? 25 : half <= 50 ? 50 : half <= 100 ? 100 : 200
  function envelope(x: number) {
    const u = Math.PI * x / half
    return u === 0 ? 1 : (Math.sin(u) / u) ** 2
  }
  function intensity(x: number) {
    return envelope(x) * (period === null ? 1 : Math.cos(Math.PI * x / period) ** 2)
  }
  return { width: 2 * half, period, span, envelope, intensity }
}

export function validSlits(s: Slits): boolean {
  return (s.mode === 'single' || s.mode === 'double') && s.wavelength >= 400 && s.wavelength <= 700 &&
    s.width >= 0.02 && s.width <= 0.15 && s.spacing >= 0.16 && s.spacing <= 0.5 &&
    s.distance >= 0.5 && s.distance <= 4 && Math.abs(s.probe) <= slitPattern(s).span &&
    Number.isInteger(s.count) && s.count >= 0 && s.count <= (s.points ? maxDetections : 0)
}

/** Sample the visible part of the intensity curve. A fixed stream lets
 * a larger count extend the same exposure, without storing every hit. */
export function detections(pattern: ReturnType<typeof slitPattern>, count: number) {
  let seed = 17
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32
  const bins = 2000
  let total = 0
  const cumulative = Array.from({ length: bins }, (_, i) =>
    total += pattern.intensity(pattern.span * ((2 * i + 1) / bins - 1)))
  return Array.from({ length: count }, () => {
    const target = random() * total
    let lo = 0, hi = bins - 1
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (cumulative[mid] > target) hi = mid
      else lo = mid + 1
    }
    return { x: (lo + random()) / bins, y: random() }
  })
}

export function measureSlits(s: Slits, t: Translate) {
  const { period, width, intensity } = slitPattern(s)
  return {
    headers: ['λ (nm)', 'a (mm)', 'd (mm)', 'L (m)', 'Δx (mm)', '2λL/a (mm)', 'x (mm)', 'I/I₀', 'N'],
    values: [String(s.wavelength), String(s.width), period === null ? t('lab.slitsSingle') : String(s.spacing),
      String(s.distance), period?.toFixed(2) ?? '—', width.toFixed(2), String(s.probe), intensity(s.probe).toFixed(4),
      s.points ? String(s.count) : '—']
  }
}
