import { unitNamed } from '../units'

/**
 * The units Stemma knows: the SI base units and the derived units with
 * names, each with its dimension, as powers of the base units, and its size
 * in SI units. Kept apart from `units.ts` so that the parser can read units
 * written in math without importing the evaluator.
 */

/** Powers of kg, m, s, A, K, mol and cd. */
export type Dimension = readonly number[]

export const BASE = ['kg', 'm', 's', 'A', 'K', 'mol', 'cd'] as const

export const DIMENSIONLESS: Dimension = [0, 0, 0, 0, 0, 0, 0]

export function base(index: number): Dimension {
  return DIMENSIONLESS.map((_, i) => (i === index ? 1 : 0))
}

export function times(a: Dimension, b: Dimension, power = 1): Dimension {
  return a.map((value, i) => value + power * b[i])
}

export function scale(a: Dimension, power: number): Dimension {
  return a.map((value) => value * power)
}

export function sameDimension(a: Dimension, b: Dimension): boolean {
  return a.every((value, i) => Math.abs(value - b[i]) < 1e-9)
}

/** A unit: its dimension, and how many of the SI unit of that dimension it is. */
export interface UnitValue {
  dimension: Dimension
  factor: number
}

const UNITS = new Map<string, UnitValue>()
BASE.forEach((name, index) => UNITS.set(name, { dimension: base(index), factor: 1 }))
function define(name: string, unit: string, factor = 1): void {
  const value = parseUnitValue(unit)
  UNITS.set(name, { dimension: value.dimension, factor: value.factor * factor })
}

export class UnitError extends Error {}

/** Reads a unit such as `kg*m/s^2`, `N*m^2/kg^2`, `C^2/(N*m^2)` or `1`. */
export function parseUnit(text: string): Dimension {
  return parseUnitValue(text).dimension
}

/** Like `parseUnit`, with how many SI units it is: 1.602e-19 for `eV`. */
export function parseUnitValue(text: string): UnitValue {
  let index = 0
  const source = text.replace(/\s+/g, '')
  const peek = (): string => source[index] ?? ''

  function factor(): UnitValue {
    let value: UnitValue
    if (peek() === '(') {
      index++
      value = product()
      if (peek() !== ')') throw new UnitError(`unit ${text}: expected )`)
      index++
    } else {
      const name = /^[A-Za-z]+|^1/.exec(source.slice(index))
      if (!name) throw new UnitError(`unit ${text}: unexpected ${peek() || 'end'}`)
      index += name[0].length
      if (name[0] === '1') value = { dimension: DIMENSIONLESS, factor: 1 }
      else {
        const known = lookUp(name[0])
        if (!known) throw new UnitError(`unit ${text}: unknown unit ${name[0]}`)
        value = known
      }
    }
    if (peek() === '^') {
      index++
      const power = /^-?\d+(?:\.\d+)?/.exec(source.slice(index))
      if (!power) throw new UnitError(`unit ${text}: expected a power`)
      index += power[0].length
      value = { dimension: scale(value.dimension, Number(power[0])), factor: value.factor ** Number(power[0]) }
    }
    return value
  }

  function product(): UnitValue {
    let value = factor()
    while (peek() === '*' || peek() === '/') {
      const op = source[index++]
      const next = factor()
      const sign = op === '*' ? 1 : -1
      value = { dimension: times(value.dimension, next.dimension, sign), factor: value.factor * next.factor ** sign }
    }
    return value
  }

  const result = product()
  if (index !== source.length) throw new UnitError(`unit ${text}: unexpected ${peek()}`)
  return result
}

define('rad', '1')
define('N', 'kg*m/s^2')
define('J', 'N*m')
define('eV', 'J', 1.602176634e-19)
define('W', 'J/s')
define('Pa', 'N/m^2')
define('Hz', '1/s')
define('C', 'A*s')
define('V', 'W/A')
define('F', 'C/V')
define('Ohm', 'V/A')
define('S', 'A/V')
define('T', 'N/(A*m)')
define('Wb', 'T*m^2')
define('H', 'Wb/A')

// Units that chemistry, and much else, writes.
define('g', 'kg', 1e-3)
define('L', 'm^3', 1e-3)
define('min', 's', 60)
define('h', 's', 3600)
define('atm', 'Pa', 101325)
define('bar', 'Pa', 1e5)
define('Torr', 'Pa', 101325 / 760)
define('mmHg', 'Pa', 133.322387415)
define('cal', 'J', 4.184)
define('M', 'mol/L')
define('Da', 'kg', 1.66053906892e-27)
define('u', 'kg', 1.66053906892e-27)
define('amu', 'kg', 1.66053906892e-27)

// The calculator writes these customary units into notes. Share its factors
// without importing its aliases, offset temperatures or broader prefix rules
// (e.g. pH and dV must not become prefixed units here).
const CUSTOMARY = [
  'in', 'ft', 'yd', 'mi', 'nmi', 'mil', 'acre', 'lb', 'oz', 'ton', 'st', 'slug', 'gr',
  'gal', 'qt', 'pt', 'cup', 'floz', 'tbsp', 'tsp', 'mph', 'kn', 'lbf', 'kip', 'psi',
  'inHg', 'BTU', 'therm', 'hp'
]
for (const name of CUSTOMARY) {
  const unit = unitNamed(name)!
  // Calculator dimensions start with length, mass. Formulas use mass, length.
  const [length, mass, ...rest] = unit.dimension
  UNITS.set(name, { factor: unit.factor, dimension: [mass, length, ...rest] })
}

/** SI prefixes, written in plain letters: `u` stands for micro. */
const PREFIXES = new Map<string, number>([
  ['T', 1e12],
  ['G', 1e9],
  ['M', 1e6],
  ['k', 1e3],
  ['d', 1e-1],
  ['c', 1e-2],
  ['m', 1e-3],
  ['u', 1e-6],
  ['n', 1e-9],
  ['p', 1e-12],
  ['f', 1e-15]
])

/**
 * The units that take a prefix. Left out are those whose prefixed names
 * are more often something else: `pH` is not a picohenry, nor `dV` a
 * decivolt. Deci and centi go only on litres and metres.
 */
const PREFIXED = new Set(['m', 'g', 's', 'L', 'mol', 'J', 'eV', 'Pa', 'Hz', 'W', 'V', 'A', 'C', 'F', 'N', 'cal', 'M', 'Da', 'bar', 'Ohm'])
const SMALL_ONLY: Record<string, readonly string[]> = { d: ['L', 'm'], c: ['m', 'L'] }

/**
 * A unit by its name, or by a prefix and the name of a unit, as `kJ`,
 * `mL`, `mmol`, `nm` or `kPa`. A name of its own wins: `min` is minutes.
 */
function lookUp(name: string): UnitValue | undefined {
  const known = UNITS.get(name)
  if (known) return known
  const prefix = name[0]
  const rest = name.slice(1)
  const factor = PREFIXES.get(prefix)
  const unit = UNITS.get(rest)
  if (factor === undefined || !unit || !PREFIXED.has(rest)) return undefined
  if (SMALL_ONLY[prefix] && !SMALL_ONLY[prefix].includes(rest)) return undefined
  return { dimension: unit.dimension, factor: unit.factor * factor }
}
