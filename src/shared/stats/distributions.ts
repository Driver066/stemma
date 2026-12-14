import { betaI, gammaPQ, logBeta, logChoose, logGamma, normalCdf, normalPdf, normalQuantile } from './special'

/**
 * The distributions of STAT 4201 and 4202, with the parameters as those
 * courses write them: N(μ, σ²) by its variance, Exp(λ) and Gamma(α, λ) by
 * their rate, Geo(p) and NegBin(k, p) counting the trials up to the k-th
 * success, Hypergeometric(N, M, n) drawing n from N of which M are marked.
 * Each gives its density (or probability) at a point, P(X ≤ x), P(X > x),
 * its quantiles, mean and variance.
 */

export type Family =
  | 'normal'
  | 'binomial'
  | 'bernoulli'
  | 'geometric'
  | 'negbinomial'
  | 'hypergeometric'
  | 'poisson'
  | 'duniform'
  | 'uniform'
  | 'exponential'
  | 'gamma'
  | 'chisq'
  | 'beta'
  | 't'
  | 'f'
  | 'lognormal'
  | 'weibull'
  | 'cauchy'
  | 'laplace'

export interface Distribution {
  family: Family
  params: number[]
  discrete: boolean
  /** The least and greatest values it takes, or ±∞. */
  lower: number
  upper: number
  /** The density, or for a discrete one P(X = x). */
  density(x: number): number
  /** P(X ≤ x). */
  cdf(x: number): number
  /** P(X > x), exact where it is small. */
  sf(x: number): number
  /** The least x with P(X ≤ x) ≥ p. */
  quantile(p: number): number
  /** The least x with P(X > x) ≤ α: an upper-tail critical value. */
  upperQuantile(alpha: number): number
  /** NaN where there is none, as for Cauchy. */
  mean: number
  variance: number
}

interface FamilyInfo {
  /** How many parameters, at least and at most. */
  arity: [number, number]
  discrete: boolean
  /** The parameters' names, as the course writes them. */
  params: string[]
}

export const FAMILIES: Record<Family, FamilyInfo> = {
  normal: { arity: [2, 2], discrete: false, params: ['\\mu', '\\sigma^2'] },
  binomial: { arity: [2, 2], discrete: true, params: ['n', 'p'] },
  bernoulli: { arity: [1, 1], discrete: true, params: ['p'] },
  geometric: { arity: [1, 1], discrete: true, params: ['p'] },
  negbinomial: { arity: [2, 2], discrete: true, params: ['k', 'p'] },
  hypergeometric: { arity: [3, 3], discrete: true, params: ['N', 'M', 'n'] },
  poisson: { arity: [1, 1], discrete: true, params: ['\\lambda'] },
  duniform: { arity: [2, 2], discrete: true, params: ['a', 'b'] },
  uniform: { arity: [2, 2], discrete: false, params: ['a', 'b'] },
  exponential: { arity: [1, 1], discrete: false, params: ['\\lambda'] },
  gamma: { arity: [2, 2], discrete: false, params: ['\\alpha', '\\lambda'] },
  chisq: { arity: [1, 1], discrete: false, params: ['\\nu'] },
  beta: { arity: [2, 2], discrete: false, params: ['\\alpha', '\\beta'] },
  t: { arity: [1, 1], discrete: false, params: ['\\nu'] },
  f: { arity: [2, 2], discrete: false, params: ['\\nu_1', '\\nu_2'] },
  lognormal: { arity: [2, 2], discrete: false, params: ['\\mu', '\\sigma^2'] },
  weibull: { arity: [2, 2], discrete: false, params: ['k', '\\lambda'] },
  cauchy: { arity: [2, 2], discrete: false, params: ['x_0', '\\gamma'] },
  laplace: { arity: [2, 2], discrete: false, params: ['\\mu', 'b'] }
}

/**
 * The names of each family, lowercase, as written in a note or the
 * calculator. Some letters stand for a family only after `\sim`, where
 * they cannot be a probability or an expectation: P(λ) and E(λ), as
 * Chinese textbooks write Poisson and exponential.
 */
const NAMES: Record<string, Family> = {
  n: 'normal',
  normal: 'normal',
  norm: 'normal',
  gauss: 'normal',
  gaussian: 'normal',
  b: 'binomial',
  bin: 'binomial',
  binom: 'binomial',
  binomial: 'binomial',
  ber: 'bernoulli',
  bern: 'bernoulli',
  bernoulli: 'bernoulli',
  geo: 'geometric',
  geom: 'geometric',
  geometric: 'geometric',
  nb: 'negbinomial',
  nbin: 'negbinomial',
  negbin: 'negbinomial',
  negbinom: 'negbinomial',
  negbinomial: 'negbinomial',
  negativebinomial: 'negbinomial',
  hg: 'hypergeometric',
  hyper: 'hypergeometric',
  hgeom: 'hypergeometric',
  hypergeom: 'hypergeometric',
  hypergeometric: 'hypergeometric',
  poi: 'poisson',
  pois: 'poisson',
  poisson: 'poisson',
  du: 'duniform',
  dunif: 'duniform',
  duniform: 'duniform',
  u: 'uniform',
  unif: 'uniform',
  uniform: 'uniform',
  exp: 'exponential',
  expo: 'exponential',
  exponential: 'exponential',
  gamma: 'gamma',
  ga: 'gamma',
  chisq: 'chisq',
  chi2: 'chisq',
  chisquare: 'chisq',
  chisquared: 'chisq',
  beta: 'beta',
  t: 't',
  student: 't',
  f: 'f',
  lognormal: 'lognormal',
  lognorm: 'lognormal',
  ln: 'lognormal',
  logn: 'lognormal',
  weibull: 'weibull',
  weib: 'weibull',
  cauchy: 'cauchy',
  laplace: 'laplace',
  de: 'laplace'
}

/** Names that are a family only after `\sim`. */
const AFTER_SIM: Record<string, Family> = { p: 'poisson', e: 'exponential' }

/** The family a name stands for; `afterSim` when it follows `\sim`. */
export function familyNamed(name: string, afterSim = false): Family | undefined {
  const key = name.toLowerCase().replace(/[\s_-]/g, '')
  return NAMES[key] ?? (afterSim ? AFTER_SIM[key] : undefined)
}

const whole = (value: number): boolean => Number.isInteger(value)

/** Why parameters do not make a distribution, or null when they do. */
function badParameters(family: Family, p: number[]): boolean {
  if (p.some((value) => !Number.isFinite(value))) return true
  switch (family) {
    case 'normal':
    case 'lognormal':
      return !(p[1] > 0)
    case 'binomial':
      return !(whole(p[0]) && p[0] >= 0 && p[1] >= 0 && p[1] <= 1)
    case 'bernoulli':
      return !(p[0] >= 0 && p[0] <= 1)
    case 'geometric':
      return !(p[0] > 0 && p[0] <= 1)
    case 'negbinomial':
      return !(whole(p[0]) && p[0] >= 1 && p[1] > 0 && p[1] <= 1)
    case 'hypergeometric':
      return !(p.every(whole) && p[0] >= 0 && p[1] >= 0 && p[1] <= p[0] && p[2] >= 0 && p[2] <= p[0])
    case 'poisson':
      return !(p[0] > 0)
    case 'duniform':
      return !(whole(p[0]) && whole(p[1]) && p[1] >= p[0])
    case 'uniform':
      return !(p[1] > p[0])
    case 'exponential':
    case 'chisq':
    case 't':
      return !(p[0] > 0)
    case 'gamma':
    case 'beta':
    case 'f':
    case 'weibull':
      return !(p[0] > 0 && p[1] > 0)
    case 'cauchy':
    case 'laplace':
      return !(p[1] > 0)
  }
}

/** P(X ≤ k) and P(X > k) of Bin(n, q), for 0 ≤ k < n and 0 < q < 1. */
function binomialTails(n: number, q: number, k: number): { cdf: number; sf: number } {
  if (q < 0.5) {
    const { p, q: rest } = betaI(k + 1, n - k, q)
    return { cdf: rest, sf: p }
  }
  const { p, q: rest } = betaI(n - k, k + 1, 1 - q)
  return { cdf: p, sf: rest }
}

/**
 * The smallest x in [a, b] where `rising(x)` holds, for a test that holds from some point on; NaN if halving does
 * not get there. Enough halvings to reach the smallest numbers there are, as the median 0.5^1000 of Beta(0.001, 1).
 */
function bisect(rising: (x: number) => boolean, a: number, b: number): number {
  for (let i = 0; i < 2200; i++) {
    const m = (a + b) / 2
    if (m === a || m === b) return b
    if (rising(m)) b = m
    else a = m
  }
  return NaN
}

interface Parts {
  lower: number
  upper: number
  density: (x: number) => number
  cdf: (x: number) => number
  sf: (x: number) => number
  mean: number
  variance: number
  /** Where most of it is, for finding quantiles. */
  center: number
  scale: number
  quantile?: (p: number) => number
}

function continuous(family: Family, p: number[]): Parts {
  switch (family) {
    case 'normal': {
      const [mu, v] = p
      const s = Math.sqrt(v)
      return {
        lower: -Infinity,
        upper: Infinity,
        density: (x) => normalPdf((x - mu) / s) / s,
        cdf: (x) => normalCdf((x - mu) / s),
        sf: (x) => normalCdf((mu - x) / s),
        quantile: (q) => mu + s * normalQuantile(q),
        mean: mu,
        variance: v,
        center: mu,
        scale: s
      }
    }
    case 'lognormal': {
      const [mu, v] = p
      const s = Math.sqrt(v)
      return {
        lower: 0,
        upper: Infinity,
        density: (x) => (x > 0 ? normalPdf((Math.log(x) - mu) / s) / (s * x) : 0),
        cdf: (x) => (x > 0 ? normalCdf((Math.log(x) - mu) / s) : 0),
        sf: (x) => (x > 0 ? normalCdf((mu - Math.log(x)) / s) : 1),
        quantile: (q) => Math.exp(mu + s * normalQuantile(q)),
        mean: Math.exp(mu + v / 2),
        variance: (Math.exp(v) - 1) * Math.exp(2 * mu + v),
        center: Math.exp(mu),
        scale: Math.exp(mu) * s
      }
    }
    case 'uniform': {
      const [a, b] = p
      return {
        lower: a,
        upper: b,
        density: (x) => (x >= a && x <= b ? 1 / (b - a) : 0),
        cdf: (x) => Math.min(1, Math.max(0, (x - a) / (b - a))),
        sf: (x) => Math.min(1, Math.max(0, (b - x) / (b - a))),
        quantile: (q) => a + q * (b - a),
        mean: (a + b) / 2,
        variance: (b - a) ** 2 / 12,
        center: (a + b) / 2,
        scale: b - a
      }
    }
    case 'exponential': {
      const [rate] = p
      return {
        lower: 0,
        upper: Infinity,
        density: (x) => (x >= 0 ? rate * Math.exp(-rate * x) : 0),
        cdf: (x) => (x > 0 ? -Math.expm1(-rate * x) : 0),
        sf: (x) => (x > 0 ? Math.exp(-rate * x) : 1),
        quantile: (q) => -Math.log1p(-q) / rate,
        mean: 1 / rate,
        variance: 1 / rate ** 2,
        center: 1 / rate,
        scale: 1 / rate
      }
    }
    case 'gamma':
    case 'chisq': {
      const [shape, rate] = family === 'gamma' ? p : [p[0] / 2, 0.5]
      return {
        lower: 0,
        upper: Infinity,
        density: (x) => {
          if (x < 0) return 0
          if (x === 0) return shape < 1 ? Infinity : shape === 1 ? rate : 0
          return Math.exp(shape * Math.log(rate) + (shape - 1) * Math.log(x) - rate * x - logGamma(shape))
        },
        cdf: (x) => gammaPQ(shape, rate * x).p,
        sf: (x) => gammaPQ(shape, rate * x).q,
        mean: shape / rate,
        variance: shape / rate ** 2,
        center: shape / rate,
        scale: Math.sqrt(shape) / rate
      }
    }
    case 'beta': {
      const [a, b] = p
      return {
        lower: 0,
        upper: 1,
        density: (x) => {
          if (x < 0 || x > 1) return 0
          if (x === 0) return a < 1 ? Infinity : a === 1 ? b : 0
          if (x === 1) return b < 1 ? Infinity : b === 1 ? a : 0
          return Math.exp((a - 1) * Math.log(x) + (b - 1) * Math.log1p(-x) - logBeta(a, b))
        },
        cdf: (x) => betaI(a, b, x).p,
        sf: (x) => betaI(a, b, x).q,
        mean: a / (a + b),
        variance: (a * b) / ((a + b) ** 2 * (a + b + 1)),
        center: a / (a + b),
        scale: 0.25
      }
    }
    case 't': {
      const [nu] = p
      // P(T > t) for t ≥ 0.
      const upper = (t: number): number => 0.5 * betaI(nu / 2, 0.5, nu / (nu + t * t)).p
      return {
        lower: -Infinity,
        upper: Infinity,
        density: (x) => Math.exp(logGamma((nu + 1) / 2) - logGamma(nu / 2) - 0.5 * Math.log(nu * Math.PI) - ((nu + 1) / 2) * Math.log1p((x * x) / nu)),
        cdf: (x) => (x >= 0 ? 1 - upper(x) : upper(-x)),
        sf: (x) => (x >= 0 ? upper(x) : 1 - upper(-x)),
        mean: nu > 1 ? 0 : NaN,
        variance: nu > 2 ? nu / (nu - 2) : nu > 1 ? Infinity : NaN,
        center: 0,
        scale: nu > 2 ? Math.sqrt(nu / (nu - 2)) : 2
      }
    }
    case 'f': {
      const [d1, d2] = p
      // I(d1x/(d1x+d2); d1/2, d2/2) below, I(d2/(d1x+d2); d2/2, d1/2) above: each tail from its own small argument.
      const tails = (x: number): { cdf: number; sf: number } => {
        const low = (d1 * x) / (d1 * x + d2)
        const high = d2 / (d1 * x + d2)
        if (low <= high) {
          const { p, q } = betaI(d1 / 2, d2 / 2, low)
          return { cdf: p, sf: q }
        }
        const { p, q } = betaI(d2 / 2, d1 / 2, high)
        return { cdf: q, sf: p }
      }
      return {
        lower: 0,
        upper: Infinity,
        density: (x) => {
          if (x < 0) return 0
          if (x === 0) return d1 < 2 ? Infinity : d1 === 2 ? 1 : 0
          return Math.exp(0.5 * (d1 * Math.log(d1 * x) + d2 * Math.log(d2) - (d1 + d2) * Math.log(d1 * x + d2)) - Math.log(x) - logBeta(d1 / 2, d2 / 2))
        },
        cdf: (x) => (x > 0 ? tails(x).cdf : 0),
        sf: (x) => (x > 0 ? tails(x).sf : 1),
        mean: d2 > 2 ? d2 / (d2 - 2) : NaN,
        variance: d2 > 4 ? (2 * d2 * d2 * (d1 + d2 - 2)) / (d1 * (d2 - 2) ** 2 * (d2 - 4)) : d2 > 2 ? Infinity : NaN,
        center: 1,
        scale: 1
      }
    }
    case 'weibull': {
      const [k, lambda] = p
      return {
        lower: 0,
        upper: Infinity,
        density: (x) => (x < 0 ? 0 : x === 0 ? (k < 1 ? Infinity : k === 1 ? 1 / lambda : 0) : (k / lambda) * (x / lambda) ** (k - 1) * Math.exp(-((x / lambda) ** k))),
        cdf: (x) => (x > 0 ? -Math.expm1(-((x / lambda) ** k)) : 0),
        sf: (x) => (x > 0 ? Math.exp(-((x / lambda) ** k)) : 1),
        quantile: (q) => lambda * (-Math.log1p(-q)) ** (1 / k),
        mean: lambda * Math.exp(logGamma(1 + 1 / k)),
        variance: lambda * lambda * (Math.exp(logGamma(1 + 2 / k)) - Math.exp(2 * logGamma(1 + 1 / k))),
        center: lambda,
        scale: lambda
      }
    }
    case 'cauchy': {
      const [x0, g] = p
      return {
        lower: -Infinity,
        upper: Infinity,
        density: (x) => 1 / (Math.PI * g * (1 + ((x - x0) / g) ** 2)),
        // The small tail by atan of 1/z, which keeps 1/(πz) far out, where atan(z) is π/2 to the last digit.
        cdf: (x) => {
          const z = (x - x0) / g
          return z < 0 ? Math.atan(-1 / z) / Math.PI : 1 - (z === 0 ? 0.5 : Math.atan(1 / z) / Math.PI)
        },
        sf: (x) => {
          const z = (x - x0) / g
          return z > 0 ? Math.atan(1 / z) / Math.PI : 1 - (z === 0 ? 0.5 : Math.atan(-1 / z) / Math.PI)
        },
        // By the tail's own small probability, as -1/tan(πq), rather than q − 1/2, which 10^{-20} would not change.
        quantile: (q) =>
          Number.isNaN(q) || q < 0 || q > 1 ? NaN : q === 0 ? -Infinity : q === 1 ? Infinity : q === 0.5 ? x0 : q < 0.5 ? x0 - g / Math.tan(Math.PI * q) : x0 + g / Math.tan(Math.PI * (1 - q)),
        mean: NaN,
        variance: NaN,
        center: x0,
        scale: g
      }
    }
    case 'laplace': {
      const [mu, b] = p
      return {
        lower: -Infinity,
        upper: Infinity,
        density: (x) => Math.exp(-Math.abs(x - mu) / b) / (2 * b),
        cdf: (x) => (x < mu ? 0.5 * Math.exp((x - mu) / b) : 1 - 0.5 * Math.exp(-(x - mu) / b)),
        sf: (x) => (x < mu ? 1 - 0.5 * Math.exp((x - mu) / b) : 0.5 * Math.exp(-(x - mu) / b)),
        quantile: (q) => (q < 0.5 ? mu + b * Math.log(2 * q) : mu - b * Math.log(2 - 2 * q)),
        mean: mu,
        variance: 2 * b * b,
        center: mu,
        scale: b
      }
    }
    default:
      throw new Error(family)
  }
}

/** A distribution on whole numbers: its probabilities, and P(X ≤ k) and P(X > k) at whole k. */
function discrete(family: Family, p: number[]): Parts {
  switch (family) {
    case 'binomial':
    case 'bernoulli': {
      const [n, q] = family === 'binomial' ? p : [1, p[0]]
      return {
        lower: 0,
        upper: n,
        density: (k) => {
          if (q === 0) return k === 0 ? 1 : 0
          if (q === 1) return k === n ? 1 : 0
          return Math.exp(logChoose(n, k) + k * Math.log(q) + (n - k) * Math.log1p(-q))
        },
        // P(X ≤ k) = I_{1−q}(n − k, k + 1) = 1 − I_q(k + 1, n − k): by the smaller of q and 1 − q, as 1 − 10^{-17} is 1.
        cdf: (k) => (k < 0 ? 0 : k >= n ? 1 : q === 0 ? 1 : q === 1 ? 0 : binomialTails(n, q, k).cdf),
        sf: (k) => (k < 0 ? 1 : k >= n ? 0 : q === 0 ? 0 : q === 1 ? 1 : binomialTails(n, q, k).sf),
        mean: n * q,
        variance: n * q * (1 - q),
        center: n * q,
        scale: Math.max(1, Math.sqrt(n * q * (1 - q)))
      }
    }
    case 'geometric': {
      const [q] = p
      return {
        lower: 1,
        upper: Infinity,
        density: (k) => (k >= 1 ? q * Math.pow(1 - q, k - 1) : 0),
        cdf: (k) => (k >= 1 ? -Math.expm1(k * Math.log1p(-q)) : 0),
        sf: (k) => (k >= 1 ? Math.exp(k * Math.log1p(-q)) : 1),
        mean: 1 / q,
        variance: (1 - q) / (q * q),
        center: 1 / q,
        scale: Math.max(1, Math.sqrt(1 - q) / q)
      }
    }
    case 'negbinomial': {
      const [r, q] = p
      return {
        lower: r,
        upper: Infinity,
        // Certain success: the r-th comes at trial r.
        density: (x) => (q === 1 ? (x === r ? 1 : 0) : x >= r ? Math.exp(logChoose(x - 1, r - 1) + r * Math.log(q) + (x - r) * Math.log1p(-q)) : 0),
        // At most x trials for the r-th success: at least r successes in x trials, I_q(r, x − r + 1).
        cdf: (x) => (x >= r ? betaI(r, x - r + 1, q).p : 0),
        sf: (x) => (x >= r ? betaI(r, x - r + 1, q).q : 1),
        mean: r / q,
        variance: (r * (1 - q)) / (q * q),
        center: r / q,
        scale: Math.max(1, Math.sqrt(r * (1 - q)) / q)
      }
    }
    case 'poisson': {
      const [lambda] = p
      return {
        lower: 0,
        upper: Infinity,
        density: (k) => (k >= 0 ? Math.exp(k * Math.log(lambda) - lambda - logGamma(k + 1)) : 0),
        // P(X ≤ k) = Q(k + 1, λ).
        cdf: (k) => (k >= 0 ? gammaPQ(k + 1, lambda).q : 0),
        sf: (k) => (k >= 0 ? gammaPQ(k + 1, lambda).p : 1),
        mean: lambda,
        variance: lambda,
        center: lambda,
        scale: Math.max(1, Math.sqrt(lambda))
      }
    }
    case 'hypergeometric': {
      const [N, M, n] = p
      const lower = Math.max(0, n - (N - M))
      const upper = Math.min(n, M)
      const pmf = (k: number): number => (k < lower || k > upper ? 0 : Math.exp(logChoose(M, k) + logChoose(N - M, n - k) - logChoose(N, n)))
      const mode = Math.min(upper, Math.max(lower, Math.floor(((n + 1) * (M + 1)) / (N + 2))))
      // A tail away from the mode, term by term from its end with p(j±1)/p(j), until the terms no longer count.
      const below = (k: number): number => {
        let term = pmf(k)
        let total = term
        for (let j = k; j > lower && term > total * 1e-17; j--) {
          term *= (j * (N - M - n + j)) / ((M - j + 1) * (n - j + 1))
          total += term
        }
        return Math.min(1, total)
      }
      const above = (k: number): number => {
        let term = pmf(k)
        let total = term
        for (let j = k; j < upper && term > total * 1e-17; j++) {
          term *= ((M - j) * (n - j)) / ((j + 1) * (N - M - n + j + 1))
          total += term
        }
        return Math.min(1, total)
      }
      const cdf = (k: number): number => (k < lower ? 0 : k >= upper ? 1 : k < mode ? below(k) : 1 - above(k + 1))
      const sf = (k: number): number => (k < lower ? 1 : k >= upper ? 0 : k + 1 > mode ? above(k + 1) : 1 - below(k))
      return {
        lower,
        upper,
        density: pmf,
        cdf,
        sf,
        mean: (n * M) / N,
        variance: N > 1 ? n * (M / N) * (1 - M / N) * ((N - n) / (N - 1)) : 0,
        center: (n * M) / N,
        scale: 1
      }
    }
    case 'duniform': {
      const [a, b] = p
      const count = b - a + 1
      return {
        lower: a,
        upper: b,
        density: (k) => (k >= a && k <= b ? 1 / count : 0),
        cdf: (k) => Math.min(1, Math.max(0, (k - a + 1) / count)),
        sf: (k) => Math.min(1, Math.max(0, (b - k) / count)),
        mean: (a + b) / 2,
        variance: (count * count - 1) / 12,
        center: (a + b) / 2,
        scale: count
      }
    }
    default:
      throw new Error(family)
  }
}

/** A distribution of a family with these parameters, or null when they do not make one. */
export function distribution(family: Family, params: number[]): Distribution | null {
  const info = FAMILIES[family]
  if (params.length < info.arity[0] || params.length > info.arity[1]) return null
  if (badParameters(family, params)) return null
  const parts = info.discrete ? discrete(family, params) : continuous(family, params)
  const { lower, upper } = parts
  if (info.discrete) {
    // Whole numbers past 2^53 cannot be counted one by one, as x + 1 is x there: no such distribution.
    const safe = (x: number): boolean => !Number.isFinite(x) || Number.isSafeInteger(x)
    if (!(safe(lower) && safe(upper) && Math.abs(parts.center) + 100 * parts.scale < 2 ** 52)) return null
    // Whole numbers only: between them, P(X ≤ x) is that at the whole number below.
    // Past either end of the support, as x = ∞, nothing is left to work out.
    const cdf = (x: number): number => (Number.isNaN(x) ? NaN : x < lower ? 0 : x >= upper ? 1 : parts.cdf(Math.floor(x)))
    const sf = (x: number): number => (Number.isNaN(x) ? NaN : x < lower ? 1 : x >= upper ? 0 : parts.sf(Math.floor(x)))
    const quantile = (q: number): number => {
      if (Number.isNaN(q) || q < 0 || q > 1) return NaN
      if (q === 0) return lower
      if (q === 1) return upper
      // Every discrete family here starts at a whole number: P(X ≤ lower − 1) = 0 < q. Doubling up past q, then halving.
      let a = lower - 1
      let b = Math.max(lower, Math.ceil(parts.center))
      for (let step = Math.ceil(parts.scale); cdf(b) < q && b < upper; step *= 2) b = Math.min(upper, b + step)
      while (b - a > 1) {
        const m = Math.floor((a + b) / 2)
        if (m === a || m === b) break
        if (cdf(m) >= q) b = m
        else a = m
      }
      return b
    }
    return {
      family,
      params,
      discrete: true,
      lower,
      upper,
      // Nothing outside the support, where a formula such as the binomial's C(n, k) need not give 0.
      density: (x) => (Number.isInteger(x) && x >= lower && x <= upper ? parts.density(x) : 0),
      cdf,
      sf,
      quantile,
      upperQuantile: (alpha) => quantile(1 - alpha),
      mean: parts.mean,
      variance: parts.variance
    }
  }
  const quantile =
    parts.quantile ??
    ((q: number): number => {
      if (Number.isNaN(q) || q < 0 || q > 1) return NaN
      if (q === 0) return lower
      if (q === 1) return upper
      // By the tail that is small, so that it stays exact.
      return search((x) => (q < 0.5 ? parts.cdf(x) >= q : parts.sf(x) <= 1 - q))
    })
  /** A bracket, then halving, for where `below` starts to hold. */
  const search = (below: (x: number) => boolean): number => {
    let a = Number.isFinite(lower) ? lower : parts.center - parts.scale
    for (let step = parts.scale; !Number.isFinite(lower) && below(a); step *= 2) a -= step
    let b = Number.isFinite(upper) ? upper : parts.center + parts.scale
    for (let step = parts.scale; !Number.isFinite(upper) && !below(b); step *= 2) b += step
    return bisect(below, a, b)
  }
  const clamped = (x: number): number => Math.min(upper, Math.max(lower, x))
  return {
    family,
    params,
    discrete: false,
    lower,
    upper,
    density: parts.density,
    cdf: parts.cdf,
    sf: parts.sf,
    // Exact only where the family has a formula for it: clamped to where it lives.
    quantile: (q) => clamped(quantile(q)),
    // From α itself, which 1 − α would lose when small, as the critical value of α = 10^{-20}.
    upperQuantile: (alpha) =>
      Number.isNaN(alpha) || alpha < 0 || alpha > 1 ? NaN : alpha >= 0.5 || alpha === 0 ? clamped(quantile(1 - alpha)) : clamped(search((x) => parts.sf(x) <= alpha)),
    mean: parts.mean,
    variance: parts.variance
  }
}

/** One interval of values: its ends, each included or not; an end that is missing is ±∞. */
export interface Interval {
  from: number
  fromIncluded: boolean
  to: number
  toIncluded: boolean
}

/** P(X in the interval). */
export function probabilityIn(d: Distribution, interval: Interval): number {
  const { from, to } = interval
  if (Number.isNaN(from) || Number.isNaN(to)) return NaN
  if (to < from) return 0
  if (d.discrete) {
    // Whole numbers: the least and greatest in it.
    const low = interval.fromIncluded ? Math.ceil(from) : Math.floor(from) + 1
    const high = interval.toIncluded ? Math.floor(to) : Math.ceil(to) - 1
    if (high < low) return 0
    return between(d, low - 1, high)
  }
  if (from === to) return 0
  return between(d, from, to)
}

/** P(a < X ≤ b), by the tail that is small, so that a probability far out in it stays exact. */
function between(d: Distribution, a: number, b: number): number {
  const lowTail = a === -Infinity ? 1 : d.sf(a)
  if (lowTail < 0.5) return Math.max(0, lowTail - (b === Infinity ? 0 : d.sf(b)))
  return Math.max(0, (b === Infinity ? 1 : d.cdf(b)) - (a === -Infinity ? 0 : d.cdf(a)))
}

/** P(X in any of the intervals), counting where they overlap once. */
export function probabilityOf(d: Distribution, intervals: readonly Interval[]): number {
  if (intervals.some((interval) => Number.isNaN(interval.from) || Number.isNaN(interval.to))) return NaN
  // As whole numbers for a discrete distribution, low to high, each in one closed piece.
  const pieces: Interval[] = d.discrete
    ? intervals.map((interval) => ({
        from: interval.fromIncluded ? Math.ceil(interval.from) : Math.floor(interval.from) + 1,
        fromIncluded: true,
        to: interval.toIncluded ? Math.floor(interval.to) : Math.ceil(interval.to) - 1,
        toIncluded: true
      }))
    : intervals.map((interval) => ({ ...interval }))
  const sorted = pieces.filter((piece) => piece.to >= piece.from).sort((a, b) => a.from - b.from)
  const merged: Interval[] = []
  for (const piece of sorted) {
    const last = merged[merged.length - 1]
    // Pieces that overlap, touch, or are whole numbers one after another, as 1..3 and 4..6, are one.
    const joins = last !== undefined && (piece.from < last.to || (piece.from === last.to && (last.toIncluded || piece.fromIncluded)) || (d.discrete && piece.from === last.to + 1))
    if (!joins) {
      merged.push(piece)
      continue
    }
    if (piece.to > last.to) {
      last.to = piece.to
      last.toIncluded = piece.toIncluded
    } else if (piece.to === last.to) last.toIncluded ||= piece.toIncluded
  }
  return Math.min(1, merged.reduce((total, interval) => total + probabilityIn(d, interval), 0))
}
