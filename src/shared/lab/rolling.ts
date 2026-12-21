import type { Translate } from '../i18n'
import { fixedReading } from './readings'

export const racers = ['hoop', 'disk', 'sphere'] as const
type Racer = typeof racers[number]
const inertia = { hoop: 1, disk: 1 / 2, sphere: 2 / 5 }
export const rollingRadius = 0.1

export interface Rolling {
  kind: 'rolling'
  angle: number
  distance: number
  mass: number
  muS: number
  muK: number
  marker: number
  selected: Racer
  time: number
}

export const rolling: Rolling = {
  kind: 'rolling', angle: 30, distance: 2, mass: 1, muS: 0.4, muK: 0.12, marker: 0, selected: 'hoop', time: 0
}

/** I = k m R² about the center. Starting from rest on a uniform slope,
 * insufficient static friction means slipping persists throughout the run. */
export function rollingMotion(s: Rolling, shape: Racer) {
  const k = inertia[shape]
  const theta = s.angle * Math.PI / 180
  const downhill = 9.81 * Math.sin(theta), normal = 9.81 * Math.cos(theta)
  const critical = k / (1 + k) * Math.tan(theta)
  const slips = s.muS + 1e-12 < critical
  const acceleration = slips ? downhill - s.muK * normal : downhill / (1 + k)
  const rimAcceleration = slips ? s.muK * normal / k : acceleration
  const finish = Math.sqrt(2 * s.distance / acceleration)

  function at(seconds: number) {
    // Retain each body's final readings as the others cross the line.
    const time = Math.min(finish, Math.max(0, seconds))
    const speed = acceleration * time, rim = rimAcceleration * time
    const x = time === finish ? s.distance : speed * time / 2
    const rotation = rim * time / (2 * rollingRadius)
    const translational = s.mass * speed ** 2 / 2
    const rotational = k * s.mass * rim ** 2 / 2
    const heat = slips ? s.mass * s.muK * normal * (speed - rim) * time / 2 : 0
    return { time, x, speed, rim, rotation, translational, rotational, heat, arrived: time === finish }
  }
  return { shape, k, critical, slips, acceleration, finish, at }
}

export function rollingRace(s: Rolling) {
  const lanes = racers.map(shape => rollingMotion(s, shape))
  return { lanes, duration: Math.max(...lanes.map(m => m.finish)) }
}

export function validRolling(s: Rolling): boolean {
  return s.angle >= 5 && s.angle <= 45 && s.distance >= 1 && s.distance <= 3 &&
    s.mass >= 0.1 && s.mass <= 5 && s.muK >= 0 && s.muK <= s.muS && s.muS <= 1 &&
    s.marker >= 0 && s.marker <= 360 && racers.includes(s.selected) &&
    s.time >= 0 && s.time <= rollingRace(s).duration + 1e-9
}

export function measureRolling(s: Rolling, t: Translate) {
  const m = rollingMotion(s, s.selected)
  const row = m.at(s.time)
  return {
    headers: [t('lab.rolling.shape'), 'θ (°)', 'μₛ', 'μₖ', 't (s)', 'v (m/s)', 'ωR (m/s)', 'Kₜ (J)', 'Kᵣ (J)', 'Q (J)'],
    values: [t(`lab.rolling.${s.selected}`), String(s.angle), String(s.muS), String(s.muK), fixedReading(row.time, 4),
      ...[row.speed, row.rim, row.translational, row.rotational, row.heat].map(n => fixedReading(n))]
  }
}
