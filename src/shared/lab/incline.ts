import type { Translate } from '../i18n'
import { fixedReading } from './readings'

export interface Incline {
  kind: 'incline'
  angle: number
  mass: number
  muS: number
  muK: number
  distance: number
  time: number
  forces: boolean
}

export const incline: Incline = {
  kind: 'incline', angle: 20, mass: 1, muS: 0.5, muK: 0.3, distance: 2, time: 0, forces: true
}

/** Release from rest. The reference direction is down the ramp. Stop the
 * observation at the finish line, or after two seconds of static equilibrium. */
export function inclineMotion(s: Incline) {
  const radians = Math.PI / 180
  const critical = Math.atan(s.muS) / radians
  const weight = s.mass * 9.81
  const normal = weight * Math.cos(s.angle * radians)
  const downhill = weight * Math.sin(s.angle * radians)
  const limit = normal * s.muS
  // Equality is limiting static friction. Allow for the inverse trig round trip.
  const sliding = s.angle > critical + 1e-12
  const friction = sliding ? normal * s.muK : downhill
  const acceleration = (downhill - friction) / s.mass
  const duration = sliding ? Math.sqrt(2 * s.distance / acceleration) : 2
  function at(seconds: number) {
    const time = Math.min(Math.max(0, seconds), duration)
    const speed = time * acceleration
    const distance = sliding && time === duration ? s.distance : speed * time / 2
    return { time, speed, distance }
  }
  return { weight, normal, downhill, limit, friction, critical, sliding, acceleration, duration, at }
}

export function validIncline(s: Incline): boolean {
  return s.angle >= 0 && s.angle <= 60 && s.mass >= 0.1 && s.mass <= 10 &&
    s.muK >= 0 && s.muK <= s.muS && s.muS <= 1 && s.distance >= 0.25 && s.distance <= 3 &&
    s.time >= 0 && s.time <= inclineMotion(s).duration + 1e-9
}

export function measureIncline(s: Incline, _t: Translate) {
  const m = inclineMotion(s)
  const { time, distance } = m.at(s.time)
  return {
    headers: ['θ (°)', 'μₛ', 'μₖ', 'm (kg)', 'θc (°)', 'N (N)', 'f (N)', 'a (m/s²)', 't (s)', 'x (m)'],
    values: [String(s.angle), String(s.muS), String(s.muK), String(s.mass), m.critical.toFixed(3),
      fixedReading(m.normal), fixedReading(m.friction), fixedReading(m.acceleration), fixedReading(time), fixedReading(distance)]
  }
}
