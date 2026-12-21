import type { Translate } from '../i18n'

export interface Induction {
  kind: 'induction'
  scene: 'coil' | 'frame'
  x: number // cm, relative to coil centre or field boundary
  speed: number // cm/s
  field: number // T, peak mean field through the coil or uniform field
  turns: number
  resistance: number // total circuit resistance in ohms
  reverse: boolean
  flipped: boolean
  open: boolean
  slotted: boolean
}

export const induction: Induction = {
  kind: 'induction', scene: 'coil', x: -5, speed: 10, field: .5, turns: 5,
  resistance: 1, reverse: false, flipped: false, open: false, slotted: false
}

export function validInduction(s: Induction): boolean {
  return (s.scene === 'coil' || s.scene === 'frame') && (s.scene === 'frame' || !s.slotted) &&
    Math.abs(s.x) <= 20 && s.speed >= 0 && s.speed <= 40 && s.field >= .01 && s.field <= 1 &&
    Number.isInteger(s.turns) && s.turns >= 1 && s.turns <= 100 && s.resistance >= .1 && s.resistance <= 100
}

/** SI units. In the coil view, use the flux of an axial point dipole through
 * a circular loop of radius 5 cm. In the frame view, the uniform field fills
 * x < 0 and the square loop is 10 cm on a side. At exact edge contact use
 * the outside (zero slope) limit. Ignore self-inductance in both circuits. */
export function induced(s: Induction, position = s.x) {
  const x = position / 100
  const velocity = (s.reverse ? -1 : 1) * s.speed / 100
  const field = (s.flipped ? -1 : 1) * s.field
  const radius = .05
  let flux: number, gradient: number
  if (s.scene === 'coil') {
    flux = Math.PI * radius ** 2 * field / (1 + (x / radius) ** 2) ** 1.5
    gradient = -3 * x * flux / (x * x + radius ** 2)
  } else {
    flux = field * .1 * Math.min(.1, Math.max(0, radius - x))
    gradient = Math.abs(x) < radius ? -field * .1 : 0
  }
  const turns = s.scene === 'coil' ? s.turns : 1
  const emf = -velocity * turns * gradient
  // A qualitative equivalent loop for interrupted eddy-current paths.
  const resistance = s.resistance * (s.slotted ? 4 : 1)
  const current = s.open ? 0 : emf / resistance
  const force = current * turns * gradient
  const power = current ** 2 * resistance
  return { velocity, flux, linkage: turns * flux, emf, current, force, power }
}

export function inductionText(n: number): string {
  return Number(n.toPrecision(4)).toString()
}

export function measureInduction(s: Induction, t: Translate) {
  const { velocity, linkage, emf, current, force, power } = induced(s)
  const mode = s.slotted ? t('lab.inductionPlate') : t(s.scene === 'coil' ? 'lab.inductionCoil' : 'lab.inductionFrame')
  return {
    headers: [t('lab.inductionApparatus'), 'x (cm)', 'v (cm/s)', t('lab.inductionLinkage') + ' (mWb)',
      t('lab.inductionEMF') + ' (mV)', 'I (mA)', 'F (mN)', 'P (mW)'],
    values: [s.open ? mode + ' · ' + t('lab.inductionOpen') : mode, inductionText(s.x), inductionText(velocity * 100),
      ...[linkage, emf, current, force, power].map(n => inductionText(1000 * n))]
  }
}
