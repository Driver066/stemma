// Ideal aqueous solutions at 25 °C. null denotes complete dissociation.
// For sulfuric acid the first proton dissociates fully and ka is Ka₂.
export const acids = {
  HCl: { ka: null, formula: 'HCl' },
  HNO3: { ka: null, formula: 'HNO₃' },
  H2SO4: { ka: 1.2e-2, formula: 'H₂SO₄' },
  CH3COOH: { ka: 1.8e-5, formula: 'CH₃COOH' },
  HCOOH: { ka: 1.8e-4, formula: 'HCOOH' }
}
export const bases = {
  NaOH: { kb: null, formula: 'NaOH' },
  KOH: { kb: null, formula: 'KOH' },
  NH3: { kb: 1.8e-5, formula: 'NH₃' },
  CH3NH2: { kb: 4.4e-4, formula: 'CH₃NH₂' }
}

export type Indicator = keyof typeof indicators

export interface Titration {
  kind: 'titration'
  acid: keyof typeof acids
  baseType: keyof typeof bases
  acidInBurette: boolean
  // Keep the original fields tied to their reagents when swapping vessels.
  // molarity is acid concentration, base is base concentration, volume is
  // always the starting volume of the flask in mL.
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
  kind: 'titration', acid: 'HCl', baseType: 'NaOH', acidInBurette: false,
  molarity: 0.1, volume: 25, base: 0.1,
  indicator: 'phenolphthalein', added: 0, flask: 145, burette: 145, blind: false
}

/** Stoichiometric volume in mL for complete neutralization. */
export function equivalent(s: Titration): number {
  const acid = s.molarity * (s.acid === 'H2SO4' ? 2 : 1)
  return s.acidInBurette ? s.volume * s.base / acid : s.volume * acid / s.base
}
export const aligned = (s: Titration): boolean => Math.abs(s.flask - s.burette) <= 15
export const dose = (s: Titration, ml: number): number =>
  Math.max(0, Math.min(50, Math.round((s.added + ml) * 100) / 100))

/** Solve charge balance in pH space. Both reagents can be weak. Their
 * charged fractions depend on free H+ and OH-, even at equivalence. */
export function pH(s: Titration, ml = s.added): number {
  const volume = s.volume + ml
  const acid = s.molarity * (s.acidInBurette ? ml : s.volume) / volume
  const base = s.base * (s.acidInBurette ? s.volume : ml) / volume
  const { ka } = acids[s.acid]
  const { kb } = bases[s.baseType]
  let lo = -1, hi = 15
  for (let i = 0; i < 48; i++) {
    const mid = (lo + hi) / 2
    const h = 10 ** -mid, oh = 1e-14 / h
    const anion = ka === null ? acid : acid * (ka / (ka + h) + (s.acid === 'H2SO4' ? 1 : 0))
    const cation = kb === null ? base : base * kb / (kb + oh)
    if (h + cation > oh + anion) lo = mid
    else hi = mid
  }
  return (lo + hi) / 2
}

export const indicators = {
  phenolphthalein: { low: 8.2, high: 10, from: '#b7e2eb', to: '#e32d91' },
  bromothymol: { low: 6, high: 7.6, from: '#f3cc35', to: '#1474de' },
  methylOrange: { low: 3.1, high: 4.4, from: '#df3a40', to: '#ffcd2a' },
  methylRed: { low: 4.4, high: 6.2, from: '#cf2242', to: '#ffdb35' },
  bromocresolGreen: { low: 3.8, high: 5.4, from: '#ffda25', to: '#1756db' },
  phenolRed: { low: 6.8, high: 8.4, from: '#ffdb35', to: '#db2443' },
  thymolphthalein: { low: 9.3, high: 10.5, from: '#b7e2eb', to: '#1b53ee' }
}

export function transition(s: Titration): number {
  const { low, high } = indicators[s.indicator]
  return Math.min(1, Math.max(0, (pH(s) - low) / (high - low)))
}
