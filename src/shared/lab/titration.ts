export type Indicator = 'phenolphthalein' | 'bromothymol' | 'methylOrange'

export interface Titration {
  kind: 'titration'
  acid: 'HCl' | 'CH3COOH'
  molarity: number
  volume: number
  base: number
  indicator: Indicator
  added: number
  flask: number
  burette: number
  blind: boolean
}

export const titration: Titration = {
  kind: 'titration', acid: 'HCl', molarity: 0.1, volume: 25, base: 0.1,
  indicator: 'phenolphthalein', added: 0, flask: 145, burette: 145, blind: false
}

export const equivalent = (s: Titration): number => s.volume * s.molarity / s.base
export const aligned = (s: Titration): boolean => Math.abs(s.flask - s.burette) <= 15
export const dose = (s: Titration, ml: number): number =>
  Math.max(0, Math.min(50, Math.round((s.added + ml) * 100) / 100))

/** Ideal activities at 25 °C. Solve [H+] + [Na+] = [OH-] + [A-]
 * in pH space. Includes dilution, water autoionization and acetate
 * hydrolysis, including at zero added volume and at equivalence. */
export function pH(s: Titration, ml = s.added): number {
  const volume = s.volume + ml
  const acid = s.molarity * s.volume / volume
  const sodium = s.base * ml / volume
  const ka = 1.8e-5
  let lo = -1, hi = 15
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2
    const h = 10 ** -mid
    const anion = s.acid === 'HCl' ? acid : acid * ka / (ka + h)
    if (h + sodium > 1e-14 / h + anion) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export const indicators = {
  phenolphthalein: { low: 8.2, high: 10, from: '#b7e2eb', to: '#e32d91' },
  bromothymol: { low: 6, high: 7.6, from: '#f3cc35', to: '#1474de' },
  methylOrange: { low: 3.1, high: 4.4, from: '#df3a40', to: '#ffcd2a' }
}

export function transition(s: Titration): number {
  const { low, high } = indicators[s.indicator]
  return Math.min(1, Math.max(0, (pH(s) - low) / (high - low)))
}
