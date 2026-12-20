import type { Translate } from '../i18n'

export const processes = ['isobaric', 'isochoric', 'isothermal', 'adiabatic'] as const
type Process = typeof processes[number]
export interface Piston {
  kind: 'piston'
  pressure: number
  volume: number
  temperature: number
  process: Process
  end: number // final volume (L), or pressure (kPa) at fixed volume
  path: string // completed stages, each encoded as process:end
}

export const piston: Piston = {
  kind: 'piston', pressure: 100, volume: 1, temperature: 300, process: 'isobaric', end: 2, path: ''
}
export const exampleCycle: Piston = {
  ...piston, path: 'isobaric:3,isochoric:50,isobaric:1', process: 'isochoric', end: 100
}
export const maxStages = 12
interface State { p: number; v: number }
export const gamma = 5 / 3
const exponent = (process: Process) => process === 'isothermal' ? 1 : process === 'adiabatic' ? gamma : 0

/** Bounds for the adjustable endpoint, respecting both the cylinder and the pressure scale. */
export function limits(a: State, process: Process): [number, number] {
  if (process === 'isochoric') return [20, 500]
  const n = exponent(process)
  if (!n) return [.5, 4]
  return [Math.max(.5, Math.min(a.v, a.v * (a.p / 500) ** (1 / n))),
    Math.min(4, Math.max(a.v, a.v * (a.p / 20) ** (1 / n)))]
}

/** A fixed amount of monatomic ideal gas. 1 kPa L = 1 J. Positive W is work on the gas. */
export function stage(a: State, process: Process, end: number) {
  const v = process === 'isochoric' ? a.v : end
  const p = process === 'isochoric' ? end : a.p * (a.v / v) ** exponent(process)
  const du = process === 'isothermal' ? 0 : 1.5 * (p * v - a.p * a.v)
  const w = process === 'adiabatic' ? du : process === 'isothermal'
    ? -a.p * a.v * Math.log(v / a.v) : -a.p * (v - a.v)
  return { a, b: { p, v }, process, end, du, w, q: du - w }
}

export function pistonPath(s: Piston) {
  const initial = { p: s.pressure, v: s.volume }
  let state = initial, w = 0, q = 0
  const steps = []
  for (const item of [...(s.path ? s.path.split(',') : []), `${s.process}:${s.end}`]) {
    const [process, value] = item.split(':')
    const next = stage(state, process as Process, Number(value))
    steps.push(next)
    state = next.b
    w += next.w
    q += next.q
  }
  const temperature = s.temperature * (state.p * state.v) / (initial.p * initial.v)
  const closed = Math.abs(state.p - initial.p) < 1e-8 && Math.abs(state.v - initial.v) < 1e-8 &&
    steps.some(step => Math.abs(step.w) + Math.abs(step.q) > 1e-8)
  return { steps, current: steps[steps.length - 1], total: { q, w, du: q + w }, temperature, closed }
}

export function validPiston(s: Piston): boolean {
  if (!(s.pressure >= 20 && s.pressure <= 500 && s.volume >= .5 && s.volume <= 4 &&
    s.temperature >= 150 && s.temperature <= 600 && processes.includes(s.process))) return false
  if (s.path && (s.path.length > 512 || s.path.split(',').length >= maxStages ||
    s.path.split(',').some(item => !/^[a-z]+:\d+(\.\d+)?$/.test(item)))) return false
  return pistonPath(s).steps.every(({ process, b: { p, v } }) => processes.includes(process) &&
    p >= 20 - 1e-8 && p <= 500 + 1e-8 && v >= .5 && v <= 4)
}

export function pistonNumber(n: number): string {
  return Math.abs(n) < 1e-9 ? '0' : String(Number(n.toPrecision(6)))
}

export function measurePiston(s: Piston, t: Translate) {
  const { steps, current, total, temperature } = pistonPath(s)
  const sum = t('lab.piston.total')
  return {
    headers: [t('lab.piston.stage'), t('lab.piston.process'), 'V (L)', 'p (kPa)', 'T (K)',
      sum + ' Q (J)', sum + ' W (J)', sum + ' ΔU (J)'],
    values: [String(steps.length), t(`lab.piston.${s.process}`),
      ...[current.b.v, current.b.p, temperature, total.q, total.w, total.du].map(pistonNumber)]
  }
}
