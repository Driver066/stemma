import type { Translate } from '../i18n'

export interface Rc {
  kind: 'rc'
  source: number // V
  resistance: number // kΩ
  capacitance: number // μF
  charging: boolean
  initial: number // capacitor voltage immediately after switching, V
  time: number // elapsed time in this switch position, s
}

export const rc: Rc = {
  kind: 'rc', source: 6, resistance: 10, capacitance: 100, charging: true, initial: 0, time: 0
}

export function timeConstant(s: Rc) {
  return s.resistance * s.capacitance / 1000
}

export function validRc(s: Rc): boolean {
  return s.source >= 1 && s.source <= 24 && s.resistance >= 1 && s.resistance <= 100 &&
    s.capacitance >= 10 && s.capacitance <= 1000 && s.initial >= 0 && s.initial <= s.source &&
    s.time >= 0 && s.time <= 5 * timeConstant(s)
}

/** Positive current enters the upper plate. Evaluate from the voltage
 * difference at the switch, independent of frame rate or time step. */
export function transient(s: Rc, time = s.time) {
  const drive = s.charging ? s.source : 0
  const delta = drive - s.initial
  return {
    voltage: s.initial - delta * Math.expm1(-time / timeConstant(s)),
    current: delta * Math.exp(-time / timeConstant(s)) / s.resistance // mA
  }
}

export function flipSwitch(s: Rc): Rc {
  return { ...s, charging: !s.charging, initial: transient(s).voltage, time: 0 }
}

export function rcText(value: number) {
  return Number(value.toPrecision(5)).toString()
}

export function measureRc(s: Rc, t: Translate) {
  const { voltage, current } = transient(s)
  return {
    headers: [t('lab.rcMode'), 'E (V)', 'R (kΩ)', 'C (μF)', 'U₀ (V)', 't (s)', 'Uᴄ (V)', 'I (mA)'],
    values: [t(s.charging ? 'lab.rcCharge' : 'lab.rcDischarge'),
      ...[s.source, s.resistance, s.capacitance, s.initial, s.time, voltage, current].map(rcText)]
  }
}
