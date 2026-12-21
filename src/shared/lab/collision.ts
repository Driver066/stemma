import type { Translate } from '../i18n'

export interface Collision {
  kind: 'collision'
  massA: number
  massB: number
  velocityA: number
  velocityB: number
  xA: number
  xB: number
  gate1: number
  gate2: number
  restitution: number
  time: number
}

export const collision: Collision = {
  kind: 'collision', massA: 1, massB: 1, velocityA: 1, velocityB: 0,
  xA: 0.6, xB: 3, gate1: 1.6, gate2: 4, restitution: 1, time: 0
}

const length = 0.4, left = length / 2, right = 5 - left
const epsilon = 1e-9

// Leave a little space at release so contact can always be replayed.
export function collisionLimits(s: Collision) {
  return {
    xA: [0.25, s.xB - 0.45], xB: [s.xA + 0.45, 4.75],
    gate1: [left, s.gate2 - 0.4], gate2: [s.gate1 + 0.4, right]
  }
}

export function validCollision(s: Collision): boolean {
  return s.massA >= 0.1 && s.massA <= 5 && s.massB >= 0.1 && s.massB <= 5 &&
    Math.abs(s.velocityA) <= 3 && Math.abs(s.velocityB) <= 3 &&
    s.restitution >= 0 && s.restitution <= 1 &&
    s.xA >= 0.25 && s.xB <= 4.75 && s.xB - s.xA >= 0.45 - epsilon &&
    s.gate1 >= left && s.gate2 <= right && s.gate2 - s.gate1 >= 0.4 - epsilon &&
    s.time >= 0 && s.time <= collisionRun(s).duration
}

interface Crossing { cart: 'A' | 'B'; time: number; velocity: number }

/** Uniform motion on each side of a single instantaneous impact. Stop at the
 * first end of the track, before any external impulse can affect momentum. */
export function collisionRun(s: Collision) {
  const { massA, massB, velocityA: uA, velocityB: uB, xA, xB, restitution } = s
  const mass = massA + massB
  const cmVelocity = (massA * uA + massB * uB) / mass
  const relative = uA - uB
  const vA = cmVelocity - restitution * massB * relative / mass
  const vB = cmVelocity + restitution * massA * relative / mass
  function untilEnd(a: number, b: number, va: number, vb: number) {
    if (Math.abs(va) < 1e-12 && Math.abs(vb) < 1e-12) return 0
    return Math.min(va < 0 ? (left - a) / va : Infinity, vb > 0 ? (right - b) / vb : Infinity)
  }
  const limit = Math.min(30, untilEnd(xA, xB, uA, uB))
  const contact = relative > 0 ? (xB - xA - length) / relative : Infinity
  const impact = contact <= limit + epsilon ? Math.min(contact, limit) : null
  const hitA = xA + uA * (impact ?? 0), hitB = xB + uB * (impact ?? 0)
  const duration = impact === null ? limit : Math.min(30, impact + Math.max(0, untilEnd(hitA, hitB, vA, vB)))

  function at(t: number) {
    const time = Math.min(duration, Math.max(0, t))
    const struck = impact !== null && time + epsilon >= impact
    const a = struck ? hitA + vA * (time - impact) : xA + uA * time
    const b = struck ? hitB + vB * (time - impact) : xB + uB * time
    const va = struck ? vA : uA, vb = struck ? vB : uB
    // Solve for center crossings in each segment, including when scrubbing
    // backwards. A crossing at contact uses the incident velocity.
    function gate(x: number) {
      let latest: Crossing | null = null
      function pass(cart: Crossing['cart'], start: number, end: number, from: number, velocity: number) {
        if (Math.abs(velocity) < 1e-12) return
        const t = start + (x - from) / velocity
        if (t > start + epsilon && t <= end + epsilon && (!latest || t > latest.time)) latest = { cart, time: t, velocity }
      }
      const end = Math.min(time, impact ?? time)
      pass('A', 0, end, xA, uA)
      pass('B', 0, end, xB, uB)
      if (struck) {
        pass('A', impact, time, hitA, vA)
        pass('B', impact, time, hitB, vB)
      }
      return latest as Crossing | null
    }
    return {
      struck, xA: a, xB: b, velocityA: va, velocityB: vb, gate,
      center: (massA * a + massB * b) / mass,
      momentum: massA * va + massB * vb,
      kinetic: (massA * va ** 2 + massB * vb ** 2) / 2
    }
  }
  return { impact, duration, cmVelocity, at }
}

export function measureCollision(s: Collision, t: Translate) {
  const now = collisionRun(s).at(s.time)
  return {
    headers: ['t (s)', 'e', 'mA (kg)', 'mB (kg)', 'vA (m/s)', 'vB (m/s)', t('lab.collisionMomentum') + ' (kg·m/s)', 'K (J)'],
    values: [s.time, s.restitution, s.massA, s.massB, now.velocityA, now.velocityB, now.momentum, now.kinetic]
      .map(n => Math.abs(n) < 1e-12 ? '0' : Number(n.toPrecision(5)).toString())
  }
}
