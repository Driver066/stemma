import type { Translate } from '../i18n'
import { fixedReading } from './readings'

export interface Projectile {
  kind: 'projectile'
  height: number
  speed: number
  angle: number
  target: number
  compare: boolean
  predict: boolean
  time: number
}

export const projectile: Projectile = {
  kind: 'projectile', height: 4.905, speed: 8, angle: 0, target: 8, compare: true, predict: true, time: 0
}

const g = 9.81
export const basketRadius = 0.5

/** Point particles with no drag. The basket opening is at ground level.
 * Freeze each particle at its first landing, keeping the incident velocity. */
export function projectileFlight(s: Projectile) {
  const radians = s.angle * Math.PI / 180
  const vx = s.angle === 90 ? 0 : s.speed * Math.cos(radians)
  const vy = s.speed * Math.sin(radians)
  const drop = Math.sqrt(2 * s.height / g)
  const duration = vy === 0 ? drop : (vy + Math.sqrt(vy * vy + 2 * g * s.height)) / g
  const range = vx * duration
  const error = range - s.target
  const hit = Math.abs(error) <= basketRadius + 1e-12
  function at(seconds: number) {
    const time = Math.max(0, Math.min(duration, seconds))
    const y = time === duration ? 0 : s.height + vy * time - g * time * time / 2
    const dropY = time >= drop ? 0 : s.height - g * time * time / 2
    return { time, x: vx * time, y, dropY, vx, vy: vy - g * time }
  }
  return { duration, drop, range, error, hit, at }
}

export function validProjectile(s: Projectile): boolean {
  return s.height >= 0 && s.height <= 5 && s.speed >= 1 && s.speed <= 10 &&
    s.angle >= 0 && s.angle <= 90 && s.target >= 0 && s.target <= 15 &&
    s.time >= 0 && s.time <= projectileFlight(s).duration + 1e-12
}

export function measureProjectile(s: Projectile, t: Translate) {
  const m = projectileFlight(s)
  return {
    headers: ['h (m)', 'v₀ (m/s)', 'θ (°)', 'T (s)', t('lab.projectile.drop') + ' (s)', 'R (m)',
      t('lab.projectile.target') + ' (m)', 'Δx (m)'],
    values: [String(s.height), String(s.speed), String(s.angle), fixedReading(m.duration),
      s.compare ? fixedReading(m.drop) : '—', fixedReading(m.range), String(s.target), fixedReading(m.error)]
  }
}
