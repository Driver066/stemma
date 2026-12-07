import type { Localized } from '../formulas/model'

/**
 * Physical constants, as the sidebar's constants page lists them and the
 * calculator reads them: the CODATA 2022 recommended values, a few values
 * agreed on by convention, and some astronomical ones.
 */

/** A value of a constant, in one unit. */
export interface ConstantValue {
  /** The symbol it goes into a note with, in LaTeX: `h`, `m_e c^2`. */
  latex: string
  /** The value in `unit`. */
  value: number
  /**
   * The digits as the source prints them, grouped in threes, before the
   * power of ten: `6.626 070 15`. Ends in `…` when the digits of an exact
   * value go on.
   */
  digits: string
  /** The power of ten that `digits` is multiplied by. */
  exponent: number
  /** The standard uncertainty in the last digits, as `15` in 6.674 30(15); null for an exact value. */
  uncertainty: string | null
  /** Whether the value is exact by definition (or follows from exact ones). */
  exact: boolean
  /** The unit, as formula packs write it: `J*s`, `m^3/(kg*s^2)`; `1` for none. */
  unit: string
  /** The unit in LaTeX, as it goes after the value: `\mathrm{J\,s}`. Empty for none. */
  unitLatex: string
}

export type ConstantGroup = 'universal' | 'electromagnetic' | 'atomic' | 'chemical' | 'conventional' | 'astronomy'

export const CONSTANT_GROUPS: readonly ConstantGroup[] = [
  'universal',
  'electromagnetic',
  'atomic',
  'chemical',
  'conventional',
  'astronomy'
]

/**
 * Where a value comes from: the CODATA table, worked out from values in it
 * (as 1/(4πε₀)), agreed on by convention (as standard gravity), or an
 * astronomical value (IAU, rounded).
 */
export type ConstantSource = 'codata' | 'derived' | 'conventional' | 'astronomy'

export interface PhysicalConstant extends ConstantValue {
  /** Stays the same across versions: `planck`. */
  id: string
  /** What it is called in the calculator: `h`, `ħ`, `m_e`. */
  name: string
  /** Other names the calculator takes, such as `hbar`. */
  aliases: string[]
  title: Localized
  group: ConstantGroup
  source: ConstantSource
  /** More words to find it by, in either language. */
  keywords: string[]
  note?: Localized
  /** The same constant in other units, as h in eV·s. */
  alternatives?: ConstantValue[]
}

/** The digits without the grouping spaces or the `…`: `6.62607015`. */
export function plainDigits(value: ConstantValue): string {
  return value.digits.replace(/[\s…]/g, '')
}

/**
 * The digits rounded to `significant` figures, or all of them when it is
 * null or no fewer than they have. A rounded value too long to read
 * without one gets a power of ten: 299 792 458 to three figures is 3.00 × 10⁸.
 */
export function roundedDigits(
  value: ConstantValue,
  significant: number | null
): { mantissa: string; exponent: number } {
  const digits = plainDigits(value)
  const figures = digits.replace(/^-?[0.]*/, '').replace('.', '').length
  if (significant === null || significant >= figures) return { mantissa: digits, exponent: value.exponent }
  const [mantissa, power] = Number(digits).toPrecision(significant).split('e')
  return { mantissa, exponent: value.exponent + Number(power ?? 0) }
}

/** The value in LaTeX, with its power of ten: `6.62607015 \times 10^{-34}`. */
export function numberLatex(value: ConstantValue, significant: number | null = null): string {
  const { mantissa, exponent } = roundedDigits(value, significant)
  return exponent === 0 ? mantissa : `${mantissa} \\times 10^{${exponent}}`
}

/** The value and its unit in LaTeX: `6.62607015 \times 10^{-34}\,\mathrm{J\,s}`. */
export function valueLatex(value: ConstantValue, significant: number | null = null): string {
  const number = numberLatex(value, significant)
  if (!value.unitLatex) return number
  return `${number}\\,${value.unitLatex}`
}

/**
 * The constant as it goes into a note, `h = 6.62607015 \times 10^{-34}\,\mathrm{J\,s}`,
 * which "Work Out Result" then reads as the value of h.
 */
export function definitionLatex(value: ConstantValue, significant: number | null = null): string {
  return `${value.latex} = ${valueLatex(value, significant)}`
}

/** The value as a calculator or a program reads it: `6.62607015e-34`. */
export function plainNumber(value: ConstantValue, significant: number | null = null): string {
  const { mantissa, exponent } = roundedDigits(value, significant)
  return exponent === 0 ? mantissa : `${mantissa}e${exponent}`
}
