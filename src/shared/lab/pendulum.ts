export interface Pendulum {
  kind: 'pendulum'
  angleA: number
  angleB: number
  lengthA: number
  lengthB: number
  gravity: number
}

export const pendulum: Pendulum = { kind: 'pendulum', angleA: 5, angleB: 60, lengthA: 1, lengthB: 1, gravity: 9.81 }
const rad = Math.PI / 180

/** Exact finite-amplitude period via the arithmetic-geometric mean. A
 * stationary bob has no measurable period. Angles are in degrees. */
export function period(angle: number, length: number, gravity: number): number | null {
  if (!angle) return null
  let a = 1, b = Math.cos(angle * rad / 2)
  for (let i = 0; i < 6; i++) [a, b] = [(a + b) / 2, Math.sqrt(a * b)]
  return 2 * Math.PI * Math.sqrt(length / gravity) / a
}

/** Integrate one undamped swing, then sample it by simulation time. This
 * avoids accumulating drift or depending on the display frame rate. */
export function swing(angle: number, length: number, gravity: number) {
  const T = period(angle, length, gravity)
  if (!T) return { T, at: (_time: number) => 0 }
  const n = 512, dt = T / n
  const acc = (x: number) => -gravity / length * Math.sin(x)
  let q = angle * rad, v = 0
  const samples = [angle]
  for (let i = 0; i < n; i++) {
    const a1 = acc(q), v2 = v + dt * a1 / 2
    const a2 = acc(q + dt * v / 2), v3 = v + dt * a2 / 2
    const a3 = acc(q + dt * v2 / 2), v4 = v + dt * a3
    const a4 = acc(q + dt * v3)
    q += dt * (v + 2 * v2 + 2 * v3 + v4) / 6
    v += dt * (a1 + 2 * a2 + 2 * a3 + a4) / 6
    samples.push(q / rad)
  }
  return { T, at(time: number) {
    const u = (time % T) * n / T
    const i = Math.min(n - 1, Math.floor(u))
    return samples[i] + (u - i) * (samples[i + 1] - samples[i])
  } }
}
