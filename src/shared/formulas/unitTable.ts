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
        const known = UNITS.get(name[0])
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
define('T', 'N/(A*m)')
define('Wb', 'T*m^2')
define('H', 'Wb/A')
