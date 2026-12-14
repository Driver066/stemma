/**
 * The special functions that probability needs: log Γ, the regularized
 * incomplete gamma and beta functions, and the normal distribution's
 * function and its inverse. All to about twelve significant figures, and
 * accurate far into the tails, where 1 − F(x) would be lost in rounding.
 */

const LANCZOS = [
  0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905,
  -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7
]

/** ln Γ(x) for x > 0. */
export function logGamma(x: number): number {
  if (x < 0.5) return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - logGamma(1 - x)
  const z = x - 1
  let sum = LANCZOS[0]
  for (let i = 1; i < 9; i++) sum += LANCZOS[i] / (z + i)
  const t = z + 7.5
  return 0.5 * Math.log(2 * Math.PI) + (z + 0.5) * Math.log(t) - t + Math.log(sum)
}

/** ln B(a, b). */
export function logBeta(a: number, b: number): number {
  const [small, big] = a < b ? [a, b] : [b, a]
  if (!(big > 1e4)) return logGamma(a) + logGamma(b) - logGamma(a + b)
  // ln Γ(big + small) − ln Γ(big) by Stirling's series, term against term, rather than two numbers near 10^16 apart.
  const correction = (x: number): number => 1 / (12 * x) - 1 / (360 * x ** 3) + 1 / (1260 * x ** 5)
  const rise = (big - 0.5) * Math.log1p(small / big) + small * Math.log(big + small) - small + correction(big + small) - correction(big)
  return logGamma(small) - rise
}

/** ln C(n, k), for whole n ≥ k ≥ 0: C(n, k) = 1 / ((n + 1) B(k + 1, n − k + 1)). */
export function logChoose(n: number, k: number): number {
  return -Math.log(n + 1) - logBeta(k + 1, n - k + 1)
}

const EPS = 1e-15
const TINY = 1e-300

/**
 * How many terms a series or continued fraction may take: those of the
 * incomplete gamma and beta functions need about √a near their middle,
 * so many for Pois(10⁸); past this, no answer rather than a wrong one.
 */
function termsFor(...sizes: number[]): number {
  // Never unbounded, as for a = ∞: ten million at most.
  return Math.min(10_000_000, 2000 + Math.ceil(20 * Math.sqrt(Math.max(1, ...sizes.filter(Number.isFinite)))))
}

/** The regularized incomplete gamma functions P(a, x) and Q(a, x) = 1 − P(a, x), each exact where it is small. */
export function gammaPQ(a: number, x: number): { p: number; q: number } {
  if (!(a > 0) || Number.isNaN(x)) return { p: NaN, q: NaN }
  if (x <= 0) return { p: 0, q: 1 }
  if (x === Infinity) return { p: 1, q: 0 }
  const front = Math.exp(-x + a * Math.log(x) - logGamma(a))
  if (x < a + 1) {
    // The series.
    let term = 1 / a
    let sum = term
    let done = false
    for (let n = 1, most = termsFor(a, x); n < most; n++) {
      term *= x / (a + n)
      sum += term
      if (Math.abs(term) < Math.abs(sum) * EPS) {
        done = true
        break
      }
    }
    if (!done) return { p: NaN, q: NaN }
    const p = sum * front
    return { p, q: 1 - p }
  }
  // The continued fraction, by Lentz's method.
  let b = x + 1 - a
  let c = 1 / TINY
  let d = 1 / b
  let h = d
  let done = false
  for (let i = 1, most = termsFor(a, x); i < most; i++) {
    const an = -i * (i - a)
    b += 2
    d = an * d + b
    if (Math.abs(d) < TINY) d = TINY
    c = b + an / c
    if (Math.abs(c) < TINY) c = TINY
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < EPS) {
      done = true
      break
    }
  }
  if (!done) return { p: NaN, q: NaN }
  const q = front * h
  return { p: 1 - q, q }
}

/** The continued fraction of the incomplete beta function. */
function betaFraction(a: number, b: number, x: number): number {
  const qab = a + b
  const qap = a + 1
  const qam = a - 1
  let c = 1
  let d = 1 - (qab * x) / qap
  if (Math.abs(d) < TINY) d = TINY
  d = 1 / d
  let h = d
  for (let m = 1, most = termsFor(a, b); m < most; m++) {
    const m2 = 2 * m
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2))
    d = 1 + aa * d
    if (Math.abs(d) < TINY) d = TINY
    c = 1 + aa / c
    if (Math.abs(c) < TINY) c = TINY
    d = 1 / d
    h *= d * c
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2))
    d = 1 + aa * d
    if (Math.abs(d) < TINY) d = TINY
    c = 1 + aa / c
    if (Math.abs(c) < TINY) c = TINY
    d = 1 / d
    const delta = d * c
    h *= delta
    if (Math.abs(delta - 1) < EPS) return h
  }
  // Not converged: no value rather than a wrong one.
  return NaN
}

/** The regularized incomplete beta function I_x(a, b) and 1 − I_x(a, b), each exact where it is small. */
export function betaI(a: number, b: number, x: number): { p: number; q: number } {
  if (!(a > 0) || !(b > 0) || Number.isNaN(x)) return { p: NaN, q: NaN }
  if (x <= 0) return { p: 0, q: 1 }
  if (x >= 1) return { p: 1, q: 0 }
  const front = Math.exp(a * Math.log(x) + b * Math.log1p(-x) - logBeta(a, b))
  if (x < (a + 1) / (a + b + 2)) {
    const p = (front * betaFraction(a, b, x)) / a
    return { p, q: 1 - p }
  }
  const q = (front * betaFraction(b, a, 1 - x)) / b
  return { p: 1 - q, q }
}

/** erfc(x), by the incomplete gamma function: exact in the far tail too. */
export function erfc(x: number): number {
  if (Number.isNaN(x)) return NaN
  const { p, q } = gammaPQ(0.5, x * x)
  return x >= 0 ? q : 1 + p
}

/** Φ(z), the standard normal distribution function. */
export function normalCdf(z: number): number {
  return 0.5 * erfc(-z / Math.SQRT2)
}

/** The standard normal density. */
export function normalPdf(z: number): number {
  return Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI)
}

/** Φ⁻¹(p), by Acklam's approximation, made exact by a step of Halley's method. */
export function normalQuantile(p: number): number {
  if (Number.isNaN(p) || p < 0 || p > 1) return NaN
  if (p === 0) return -Infinity
  if (p === 1) return Infinity
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239]
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572]
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783]
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416]
  const low = 0.02425
  let x: number
  if (p < low) {
    const q = Math.sqrt(-2 * Math.log(p))
    x = (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  } else if (p <= 1 - low) {
    const q = p - 0.5
    const r = q * q
    x = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
  } else {
    const q = Math.sqrt(-2 * Math.log1p(-p))
    x = -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1)
  }
  // Halley's step, against the side that is small.
  for (let step = 0; step < 2; step++) {
    // Φ(x) − p, by the smaller tail.
    const e = p < 0.5 ? normalCdf(x) - p : 1 - p - normalCdf(-x)
    const u = e * Math.sqrt(2 * Math.PI) * Math.exp((x * x) / 2)
    if (!Number.isFinite(u)) break
    x = x - u / (1 + (x * u) / 2)
  }
  return x
}
