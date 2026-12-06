import { molarMass, parseSpecies } from './formula'
import { readAmount } from './ice'

/**
 * A reagent table, as in an organic lab notebook: what goes in, how much,
 * and in what proportion, the rest worked out. Written in a ```reagents
 * block, one reagent on each line, its cells split by `|`:
 *
 *     benzoic acid | C7H6O2 | 1.22 g | 1 equiv
 *     methanol | CH3OH | 3 equiv | d 0.792
 *     sulfuric acid | H2SO4 | 0.1 mL | d 1.84 | cat.
 *     product: methyl benzoate | C8H8O2 | 1.05 g
 *
 * The first cell is the name; `product:` in front of it marks what is made.
 * The others can come in any order: a formula, or a molar mass written as
 * `122.12 g/mol` or `MW 122.12`; a mass (g, mg); an amount (mol, mmol); a
 * volume (L, mL, µL); equivalents (`2 equiv`, `2 eq`); a density (`d 0.792`,
 * `0.792 g/mL`); a concentration (`2.0 M`); a purity (`98%`). Anything else
 * is a note, as `cat.` or `solvent`.
 *
 * The first reagent whose amount is known sets the scale: one equivalent of
 * it, or as many as written. From that each other reagent's amount follows
 * from its equivalents, and its mass and volume from its amount; or its
 * equivalents from what was weighed out. The product's theoretical yield is
 * one equivalent, or as many as written, and its yield what was obtained.
 */

export interface ReagentRow {
  name: string
  product: boolean
  /** As written: a formula, or null when only a molar mass is. */
  formula: string | null
  /** g/mol. */
  molarMass: number | null
  equiv: number | null
  mmol: number | null
  /** mg. */
  mass: number | null
  /** mL. */
  volume: number | null
  /** g/mL. */
  density: number | null
  /** mol/L. */
  molarity: number | null
  /** Of 1. */
  purity: number | null
  notes: string[]
  /** Which of the values were written, rather than worked out. */
  given: Set<'molarMass' | 'equiv' | 'mmol' | 'mass' | 'volume'>
  /** For a product: the theoretical yield in mmol and mg, and the yield obtained, of 1. */
  theoretical?: { mmol: number; mass: number | null }
  yield?: number | null
}

export interface ReagentTable {
  rows: ReagentRow[]
  /** The row that sets the scale, or -1 when no amount is known. */
  reference: number
}

const NUMBER = String.raw`([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?(?:\s*(?:\\times|×|x)\s*10\^\{?[+-−]?\d+\}?)?)`

const UNITS: {
  pattern: RegExp
  kind: 'mass' | 'mmol' | 'volume' | 'molarMass' | 'density' | 'molarity'
  factor: number
}[] = [
  {
    pattern: /^(?:g\/mol|g\s*mol\^?\{?-1\}?|g·mol⁻¹|da)$/i,
    kind: 'molarMass',
    factor: 1
  },
  {
    pattern: /^(?:g\/ml|g\/cm\^?\{?3\}?|g\/cm³|g\s*ml\^?\{?-1\}?|g\s*cm\^?\{?-3\}?)$/i,
    kind: 'density',
    factor: 1
  },
  {
    pattern: /^(?:M|mol\/[lL]|mol\s*[lL]\^?\{?-1\}?|mol\/dm\^?\{?3\}?|mol\/dm³)$/,
    kind: 'molarity',
    factor: 1
  },
  { pattern: /^mM$/, kind: 'molarity', factor: 1e-3 },
  { pattern: /^kg$/i, kind: 'mass', factor: 1e6 },
  { pattern: /^g$/i, kind: 'mass', factor: 1e3 },
  { pattern: /^mg$/i, kind: 'mass', factor: 1 },
  { pattern: /^(?:µg|μg|ug)$/i, kind: 'mass', factor: 1e-3 },
  { pattern: /^mol$/i, kind: 'mmol', factor: 1e3 },
  { pattern: /^mmol$/i, kind: 'mmol', factor: 1 },
  { pattern: /^(?:µmol|μmol|umol)$/i, kind: 'mmol', factor: 1e-3 },
  { pattern: /^l$/i, kind: 'volume', factor: 1e3 },
  { pattern: /^ml$/i, kind: 'volume', factor: 1 },
  { pattern: /^(?:µl|μl|ul)$/i, kind: 'volume', factor: 1e-3 }
]

type Cell =
  | { kind: 'formula'; formula: string; molarMass: number }
  | {
      kind: 'mass' | 'mmol' | 'volume' | 'molarMass' | 'density' | 'molarity' | 'equiv' | 'purity'
      value: number
    }
  | { kind: 'note'; text: string }

/** What one cell holds. */
export function readCell(text: string): Cell {
  const cell = text.trim()
  const number = (written: string): number | null => readAmount(written)
  // Labelled: MW 122.12, d = 0.792, ρ 0.79.
  const labelled = new RegExp(String.raw`^(MW|M\.W\.|FW|M_?r|d|ρ|density|密度|摩尔质量)\s*[:=：]?\s*${NUMBER}\s*(.*)$`, 'i').exec(cell)
  if (labelled) {
    const value = number(labelled[2])
    const unit = labelled[3].trim()
    if (value !== null && value > 0) {
      const molar = /^(?:MW|M\.W\.|FW|M_?r|摩尔质量)$/i.test(labelled[1])
      if (unit === '' || UNITS.some((one) => one.pattern.test(unit) && one.kind === (molar ? 'molarMass' : 'density'))) {
        return { kind: molar ? 'molarMass' : 'density', value }
      }
    }
  }
  const withUnit = new RegExp(String.raw`^${NUMBER}\s*(.*)$`).exec(cell)
  if (withUnit) {
    const value = number(withUnit[1])
    const unit = withUnit[2].trim().replace(/\.$/, '')
    if (value !== null && value >= 0) {
      if (/^(?:equiv|eq|equivalents?|当量)$/i.test(unit)) return { kind: 'equiv', value }
      if (/^(?:%|wt\s*%|w\/w|%\s*w\/w)$/i.test(unit) && value <= 100) return { kind: 'purity', value: value / 100 }
      const known = UNITS.find((one) => one.pattern.test(unit))
      if (known) return { kind: known.kind, value: value * known.factor }
    }
  }
  // A formula: one that can be read and weighed.
  if (/^[A-Z(\[]/.test(cell) && !/\s/.test(cell)) {
    const species = parseSpecies(cell)
    if (species && !species.electron && species.coefficient === null) {
      const mass = molarMass(species.atoms)
      if (Number.isFinite(mass) && mass > 0) return { kind: 'formula', formula: cell, molarMass: mass }
    }
  }
  return { kind: 'note', text: cell }
}

const PRODUCT = /^(?:product|prod\.?|产物|生成物)\s*[:：]\s*/i

/** The cells of a line: split by `|`, without those at its ends, as in a Markdown table. */
function cellsOf(line: string): string[] {
  return line
    .replace(/^\s*\|/, '')
    .replace(/\|\s*$/, '')
    .split('|')
    .map((cell) => cell.trim())
}

export function readReagents(source: string): ReagentTable {
  const rows: ReagentRow[] = []
  for (const raw of source.split('\n')) {
    const line = raw.trim()
    if (line === '' || line.startsWith('#')) continue
    const cells = cellsOf(line)
    // A rule under a header, as in a Markdown table.
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue
    const [first, ...rest] = cells
    const product = PRODUCT.test(first)
    const row: ReagentRow = {
      name: first.replace(PRODUCT, ''),
      product,
      formula: null,
      molarMass: null,
      equiv: null,
      mmol: null,
      mass: null,
      volume: null,
      density: null,
      molarity: null,
      purity: null,
      notes: [],
      given: new Set()
    }
    for (const text of rest) {
      if (text === '') continue
      const cell = readCell(text)
      if (cell.kind === 'note') row.notes.push(cell.text)
      else if (cell.kind === 'formula') {
        row.formula = cell.formula
        row.molarMass ??= cell.molarMass
      } else if (cell.kind === 'molarMass') {
        row.molarMass = cell.value
        row.given.add('molarMass')
      } else if (cell.kind === 'density') row.density = cell.value
      else if (cell.kind === 'molarity') row.molarity = cell.value
      else if (cell.kind === 'purity') row.purity = cell.value
      else {
        row[cell.kind] = cell.value
        row.given.add(cell.kind)
      }
    }
    // A name that is itself a formula, as NaOH, gives its molar mass.
    if (row.molarMass === null && row.formula === null) {
      const named = readCell(row.name)
      if (named.kind === 'formula') {
        row.formula = named.formula
        row.molarMass = named.molarMass
      }
    }
    // A header row, as `Reagent | MW | Equiv`, says nothing.
    const said = row.formula !== null || row.molarMass !== null || row.given.size > 0
    if (!said && rows.length === 0 && rest.length > 0) continue
    rows.push(row)
  }
  return work(rows)
}

/** The mmol of a row from what was written of it, or null. */
function amountOf(row: ReagentRow): number | null {
  if (row.mmol !== null) return row.mmol
  const purity = row.purity ?? 1
  if (row.mass !== null && row.molarMass) return (row.mass * purity) / row.molarMass
  if (row.volume !== null && row.molarity !== null) return row.volume * row.molarity
  if (row.volume !== null && row.density !== null && row.molarMass) return (row.volume * row.density * 1e3 * purity) / row.molarMass
  return null
}

function work(rows: ReagentRow[]): ReagentTable {
  for (const row of rows) if (!row.product) row.mmol = amountOf(row)
  const reference = rows.findIndex((row) => !row.product && row.mmol !== null && row.mmol > 0)
  if (reference < 0) {
    for (const row of rows) if (row.product) row.mmol = amountOf(row)
    return { rows, reference }
  }
  const base = (rows[reference].mmol as number) / (rows[reference].equiv ?? 1)
  for (const row of rows) {
    if (row.product) continue
    if (row.mmol === null && row.equiv !== null) row.mmol = base * row.equiv
    else if (row.mmol !== null && row.equiv === null) row.equiv = row.mmol / base
    if (row.mmol === null) continue
    // What to weigh or measure out, of the reagent as it comes.
    const purity = row.purity ?? 1
    if (row.mass === null && row.molarMass) row.mass = (row.mmol * row.molarMass) / purity
    if (row.volume === null) {
      if (row.molarity !== null) row.volume = row.mmol / row.molarity
      else if (row.density !== null && row.mass !== null) row.volume = row.mass / 1e3 / row.density
    }
  }
  for (const row of rows) {
    if (!row.product) continue
    const theoretical = base * (row.equiv ?? 1)
    row.theoretical = {
      mmol: theoretical,
      mass: row.molarMass ? theoretical * row.molarMass : null
    }
    const obtained = amountOf(row)
    row.mmol = obtained
    row.yield = obtained !== null ? obtained / theoretical : null
  }
  return { rows, reference }
}
