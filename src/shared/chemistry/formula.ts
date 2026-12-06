import { elementBySymbol } from './element'
import type { ChemicalElement } from './element'
import { parseRational } from './rational'
import type { Rational } from './rational'

/**
 * Reads chemical formulas as mhchem writes them in `\ce{}`: `H2O`,
 * `Ca(OH)2`, `[Cu(NH3)4]^2+`, `SO4^{2-}`, `CuSO4*5H2O`, `e-`, with a
 * count in front (`2H2O`, `1/2 O2`) and a state after (`(aq)`). What it
 * cannot read for certain, such as `R-OH` or `(C6H10O5)_n`, it gives up
 * on, so that nothing is said about it rather than something wrong.
 */

export interface Species {
  /** As written, without the space around it. */
  text: string
  /** Where it starts in the text it was read from, its count included. */
  from: number
  to: number
  /** The count written in front; null when none is. */
  coefficient: Rational | null
  /** Where the count is, or would go: an empty range at the formula when none is written. */
  coefficientFrom: number
  coefficientTo: number
  /** How many of each atom one unit holds. */
  atoms: Map<string, number>
  /** The charge of one unit, in elementary charges. */
  charge: number
  /** Whether it is an electron, `e-`. */
  electron: boolean
  /**
   * Whether an atom in it is a written isotope, as `^{14}C`: its molar mass
   * is not that of the elements, and a nuclear reaction does not keep them.
   */
  isotope: boolean
}

const ISOTOPE = /\^\{?\d+\}?(?:_\{?\d+\}?)?(?=[A-Z])/

/** States written after a formula: `(aq)`, `(s)`, `_{(l)}`. */
const STATE = /(?:_?\{?\((?:aq|s|l|g|cr|sln|ads|am|soln)\)\}?)$/

/** `^{2+}`, `^2+`, `^-`, `^{3-}` or a sign at the end, `H+` and `OH-`. */
function chargeOf(body: string): { rest: string; charge: number } | null {
  const braced = /\^\{\.?(\d*)\.?([+-])\.?\}$/.exec(body) ?? /\^\{\.?([+-])(\d*)\}$/.exec(body)
  if (braced) {
    const [digits, sign] = /\d/.test(braced[1]) || braced[1] === '' ? [braced[1], braced[2]] : [braced[2], braced[1]]
    return { rest: body.slice(0, braced.index), charge: (sign === '-' ? -1 : 1) * (digits ? Number(digits) : 1) }
  }
  const caret = /\^(\d*)([+-])$/.exec(body)
  if (caret) return { rest: body.slice(0, caret.index), charge: (caret[2] === '-' ? -1 : 1) * (caret[1] ? Number(caret[1]) : 1) }
  // A roman numeral over an atom is its oxidation state, not a charge.
  const roman = /\^\{?[+-]?[IVX]+\}?$/.exec(body)
  if (roman) return { rest: body.slice(0, roman.index), charge: 0 }
  const signs = /([+-]+)$/.exec(body)
  if (signs) {
    const kinds = new Set(signs[1])
    if (kinds.size !== 1) return null
    return { rest: body.slice(0, signs.index), charge: (signs[1][0] === '-' ? -1 : 1) * signs[1].length }
  }
  return { rest: body, charge: 0 }
}

class Reader {
  index = 0
  constructor(readonly text: string) {}
  peek(): string {
    return this.text[this.index] ?? ''
  }
  done(): boolean {
    return this.index >= this.text.length
  }
}

/** A count after an atom or a group: `2`, `_2`, `_{2}`; 1 when none is written. */
function readCount(reader: Reader): number | null {
  const rest = reader.text.slice(reader.index)
  const match = /^(?:_\{(\d+)\}|_(\d+)|(\d+))/.exec(rest)
  if (!match) {
    // A count that is not a number, as in (C2H4)_n, cannot be worked with.
    if (/^_\{?[a-zA-Z]/.test(rest)) return null
    return 1
  }
  reader.index += match[0].length
  return Number(match[1] ?? match[2] ?? match[3])
}

function addAtoms(into: Map<string, number>, atoms: Map<string, number>, times: number): void {
  for (const [symbol, count] of atoms) into.set(symbol, (into.get(symbol) ?? 0) + count * times)
}

const CLOSE: Record<string, string> = { '(': ')', '[': ']', '{': '}' }

/** Atoms and groups up to `close`, or to the end. */
function readGroup(reader: Reader, close: string | null): Map<string, number> | null {
  const atoms = new Map<string, number>()
  let any = false
  while (!reader.done()) {
    const char = reader.peek()
    if (close !== null && char === close) {
      reader.index++
      return any ? atoms : null
    }
    if (char in CLOSE) {
      reader.index++
      const inner = readGroup(reader, CLOSE[char])
      if (!inner) return null
      const count = readCount(reader)
      if (count === null) return null
      addAtoms(atoms, inner, count)
      any = true
      continue
    }
    // An isotope's mass and number in front of its atom: ^{14}C, ^{235}_{92}U.
    const isotope = new RegExp(`^${ISOTOPE.source}`).exec(reader.text.slice(reader.index))
    if (isotope) {
      reader.index += isotope[0].length
      continue
    }
    // Bonds between atoms, as in CH2=CH2 and HC#CH.
    if ((char === '-' || char === '=' || char === '#' || char === '~') && any) {
      reader.index++
      continue
    }
    const element = readElement(reader)
    if (!element) return null
    const count = readCount(reader)
    if (count === null) return null
    atoms.set(element.symbol, (atoms.get(element.symbol) ?? 0) + count)
    any = true
  }
  return close === null && any ? atoms : null
}

/** An atom's symbol: two letters where they name an element, as Co, else one, as C in CO. */
function readElement(reader: Reader): ChemicalElement | null {
  const rest = reader.text.slice(reader.index)
  const match = /^[A-Z][a-z]?/.exec(rest)
  if (!match) return null
  const two = match[0].length === 2 ? elementBySymbol(match[0]) : undefined
  if (two) {
    reader.index += 2
    return two
  }
  const one = elementBySymbol(match[0][0])
  if (!one) return null
  reader.index += 1
  return one
}

/** The atoms of a formula with no count in front and no charge: `CuSO4*5H2O`, `Ca(OH)2`. */
export function atomsOf(formula: string): Map<string, number> | null {
  const atoms = new Map<string, number>()
  // Water of crystallization and other adducts, after a dot or a star.
  const parts = formula.split(/\*|·|•|\\cdot|(?<=[\w)\]])\.(?=\d*[A-Z(])/)
  for (const part of parts) {
    const counted = /^(\d+)(?=[A-Z([])/.exec(part)
    const times = counted ? Number(counted[1]) : 1
    const reader = new Reader(counted ? part.slice(counted[0].length) : part)
    const inner = readGroup(reader, null)
    if (!inner || !reader.done()) return null
    addAtoms(atoms, inner, times)
  }
  return atoms
}

/**
 * Reads one formula, as `2H2O(l)` or `SO4^{2-}`, found at `offset` in a
 * longer text. Null if it is not one that can be read for certain.
 */
export function parseSpecies(written: string, offset = 0): Species | null {
  const leading = written.length - written.trimStart().length
  const text = written.trim()
  if (text === '') return null
  const from = offset + leading
  const count = /^(\d+\/\d+|\d*\.\d+|\d+)(\s*)(?=[A-Za-z([^])/.exec(text)
  let coefficient: Rational | null = null
  let bodyStart = 0
  if (count) {
    coefficient = parseRational(count[1])
    if (coefficient === null) return null
    bodyStart = count[0].length
  }
  let body = text.slice(bodyStart).replace(STATE, '')
  const charged = chargeOf(body)
  if (!charged) return null
  body = charged.rest
  const base = {
    text,
    from,
    to: from + text.length,
    coefficient,
    coefficientFrom: from,
    coefficientTo: from + (count ? count[1].length + count[2].length : 0)
  }
  if (body === 'e' && charged.charge === -1) {
    return { ...base, atoms: new Map(), charge: -1, electron: true, isotope: false }
  }
  if (body === '' || /\s/.test(body)) return null
  const atoms = atomsOf(body)
  if (!atoms) return null
  return { ...base, atoms, charge: charged.charge, electron: false, isotope: ISOTOPE.test(body) }
}

/** The molar mass of atoms, in g/mol. */
export function molarMass(atoms: ReadonlyMap<string, number>): number {
  let total = 0
  for (const [symbol, count] of atoms) total += (elementBySymbol(symbol)?.mass ?? NaN) * count
  return total
}

export interface CompositionPart {
  symbol: string
  count: number
  /** The atoms' share of the mass, from 0 to 1. */
  fraction: number
}

/** Each element's share of the mass, in the order the formula names them. */
export function composition(atoms: ReadonlyMap<string, number>): CompositionPart[] {
  const total = molarMass(atoms)
  return [...atoms].map(([symbol, count]) => ({
    symbol,
    count,
    fraction: ((elementBySymbol(symbol)?.mass ?? NaN) * count) / total
  }))
}

/** Whether any atom of the formula has a mass number rather than a standard weight. */
export function hasEstimatedMass(atoms: ReadonlyMap<string, number>): boolean {
  return [...atoms.keys()].some((symbol) => elementBySymbol(symbol)?.standardWeight === false)
}

/** A molar mass to three decimals, as tables give them: 18.015. */
export function massNumberText(mass: number): string {
  return mass.toFixed(3)
}

/** The formula in Hill order, as `C2H6O`: carbon, hydrogen, then the rest by symbol. */
export function hillFormula(atoms: ReadonlyMap<string, number>): string {
  const symbols = [...atoms.keys()]
  const carbon = atoms.has('C')
  const order = carbon
    ? ['C', ...(atoms.has('H') ? ['H'] : []), ...symbols.filter((s) => s !== 'C' && s !== 'H').sort()]
    : symbols.sort()
  return order.map((symbol) => symbol + (atoms.get(symbol) === 1 ? '' : String(atoms.get(symbol)))).join('')
}
