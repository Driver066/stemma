import { ELEMENT_ROWS } from './elements'

/** The elements of the periodic table, from `elements.ts`. */

export type ElementCategory =
  | 'nonmetal'
  | 'noble-gas'
  | 'alkali-metal'
  | 'alkaline-earth-metal'
  | 'metalloid'
  | 'halogen'
  | 'post-transition-metal'
  | 'transition-metal'
  | 'lanthanide'
  | 'actinide'

export const ELEMENT_CATEGORIES: readonly ElementCategory[] = [
  'alkali-metal',
  'alkaline-earth-metal',
  'transition-metal',
  'post-transition-metal',
  'metalloid',
  'nonmetal',
  'halogen',
  'noble-gas',
  'lanthanide',
  'actinide'
]

/** An element as `elements.ts` lists it; see `ChemicalElement` for the fields. */
export type ElementRow = readonly [
  number,
  string,
  string,
  string,
  number,
  boolean,
  number | null,
  string,
  string,
  readonly number[],
  number,
  number | null,
  string,
  string
]

export interface ChemicalElement {
  /** The atomic number. */
  number: number
  symbol: string
  name: { en: string; zh: string }
  /**
   * The standard atomic weight, in g/mol. For an element with no stable
   * isotope, the mass number of its longest-lived one: see `standardWeight`.
   */
  mass: number
  /** Whether `mass` is a standard atomic weight, rather than a mass number written in brackets. */
  standardWeight: boolean
  /** On the Pauling scale; null where none is known. */
  electronegativity: number | null
  /** The ground state, as `[Ar] 3d6 4s2`. */
  configuration: string
  /** The term of the ground level, as `5D4` or `4S°3/2` (° marks odd parity); '' where none is known. */
  groundLevel: string
  /** The oxidation states it commonly has. */
  oxidationStates: readonly number[]
  period: number
  /** 1 to 18; null for the lanthanides and actinides after La and Ac. */
  group: number | null
  block: 's' | 'p' | 'd' | 'f'
  category: ElementCategory
}

export const ELEMENTS: readonly ChemicalElement[] = ELEMENT_ROWS.map((row) => ({
  number: row[0],
  symbol: row[1],
  name: { en: row[2], zh: row[3] },
  mass: row[4],
  standardWeight: row[5],
  electronegativity: row[6],
  configuration: row[7],
  groundLevel: row[8],
  oxidationStates: row[9],
  period: row[10],
  group: row[11],
  block: row[12] as ChemicalElement['block'],
  category: row[13] as ElementCategory
}))

const BY_SYMBOL = new Map(ELEMENTS.map((element) => [element.symbol, element]))

export function elementBySymbol(symbol: string): ChemicalElement | undefined {
  return BY_SYMBOL.get(symbol)
}

export function elementByNumber(number: number): ChemicalElement | undefined {
  return ELEMENTS[number - 1]
}

/** The weight as a table shows it: `55.845`, or `[98]` for a mass number. */
export function massText(element: ChemicalElement): string {
  return element.standardWeight ? String(element.mass) : `[${element.mass}]`
}

/**
 * Where an element sits in the table: rows 1 to 7 are the periods, rows 9
 * and 10 the lanthanides and actinides set apart below (row 8 is the gap).
 * Columns are the groups, 1 to 18; the f-rows start under group 3.
 */
export function cellOf(element: ChemicalElement): { row: number; column: number } {
  const { number } = element
  if (number >= 57 && number <= 71) return { row: 9, column: 3 + (number - 57) }
  if (number >= 89 && number <= 103) return { row: 10, column: 3 + (number - 89) }
  return { row: element.period, column: element.group ?? 3 }
}

/** The configuration in LaTeX: `[\mathrm{Ar}]\,3d^{6}\,4s^{2}`. */
export function configurationLatex(configuration: string): string {
  return configuration
    .split(' ')
    .map((part) => {
      const core = /^\[([A-Za-z]+)\]$/.exec(part)
      if (core) return `[\\mathrm{${core[1]}}]`
      const shell = /^(\d)([spdfg])(\d+)$/.exec(part)
      return shell ? `${shell[1]}${shell[2]}^{${shell[3]}}` : `\\text{${part}}`
    })
    .join('\\,')
}

/** The ground level as a term symbol in LaTeX: `{}^{4}\mathrm{S}^{\circ}_{3/2}`. */
export function groundLevelLatex(level: string): string {
  const match = /^(\d+)([A-Z])(°?)(\d+(?:\/\d+)?)$/.exec(level)
  if (!match) return ''
  const [, multiplicity, letter, odd, j] = match
  return `{}^{${multiplicity}}\\mathrm{${letter}}${odd ? '^{\\circ}' : ''}_{${j}}`
}

/** The configuration with its noble-gas core written out: `1s2 2s2 2p6 3s2 3p6 3d6 4s2`. */
export function fullConfiguration(configuration: string): string {
  return configuration.replace(/\[([A-Za-z]+)\]/, (whole, core: string) => {
    const element = elementBySymbol(core)
    return element ? fullConfiguration(element.configuration) : whole
  })
}

/** How many electrons are in the outermost shell and in open d or f subshells: the valence electrons of a main-group element. */
export function valenceElectrons(element: ChemicalElement): number | null {
  if (element.block !== 's' && element.block !== 'p') return null
  const shells = fullConfiguration(element.configuration)
    .split(' ')
    .map((part) => /^(\d)([spdf])(\d+)$/.exec(part))
    .filter((match): match is RegExpExecArray => match !== null)
  const outer = Math.max(...shells.map((match) => Number(match[1])))
  return shells
    .filter((match) => Number(match[1]) === outer && (match[2] === 's' || match[2] === 'p'))
    .reduce((sum, match) => sum + Number(match[3]), 0)
}
