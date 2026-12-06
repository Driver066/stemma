import { parseSpecies } from './formula'
import type { Species } from './formula'
import { nullSpace, rational, sub, toNumber, wholeNumbers, ZERO } from './rational'
import type { Rational } from './rational'

/**
 * Reads the chemistry in a formula's `\ce{}` groups, and checks that a
 * reaction keeps its atoms and its charge: the same of each on both sides.
 */

/** A `\ce{}` or `\pu{}` group in math: where its braces' contents are. */
export interface ChemGroup {
  command: 'ce' | 'pu'
  /** The contents, between the braces. */
  text: string
  from: number
  to: number
}

/** The end of a group that starts with `{` at `open`: the index after its `}`, or -1. */
function groupEnd(text: string, open: number): number {
  let depth = 0
  for (let index = open; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') index++
    else if (char === '{') depth++
    else if (char === '}' && --depth === 0) return index + 1
  }
  return -1
}

/** The `\ce{}` and `\pu{}` groups in a piece of LaTeX, with offsets into it. */
export function chemGroups(latex: string): ChemGroup[] {
  const groups: ChemGroup[] = []
  const pattern = /\\(ce|pu)\s*\{/g
  for (let match = pattern.exec(latex); match; match = pattern.exec(latex)) {
    const open = match.index + match[0].length - 1
    const end = groupEnd(latex, open)
    if (end < 0) break
    groups.push({ command: match[1] as 'ce' | 'pu', text: latex.slice(open + 1, end - 1), from: open + 1, to: end - 1 })
    pattern.lastIndex = end
  }
  return groups
}

export interface Arrow {
  /** As written: `->`, `<=>`, `->[\Delta]`. */
  text: string
  from: number
  to: number
  /** Whether something is written over or under it, as `->[H2SO4]`. */
  conditions: boolean
}

export interface Reaction {
  /** The species on each side of each arrow: `sides[0]` the reactants, the last the products. */
  sides: Species[][]
  arrows: Arrow[]
}

const ARROW = /<-->|<=>>|<<=>|<=>|<->|->|<-/y

/** Terms that stand for energy rather than matter: light, heat. */
const ENERGY = new Set(['hv', 'hν', 'h\\nu', '\\Delta', 'Δ', 'heat', 'energy', 'light', '热', '光', '能量', 'E'])

/** The arrows of `text` that are not inside brackets, with what is written over them. */
function arrowsIn(text: string): Arrow[] {
  const arrows: Arrow[] = []
  let depth = 0
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '(' || char === '[' || char === '{') depth++
    else if (char === ')' || char === ']' || char === '}') depth--
    if (depth !== 0 || char !== '<' && char !== '-') continue
    ARROW.lastIndex = index
    const match = ARROW.exec(text)
    if (!match) continue
    // A charge at the end of a formula, as in OH-, is not an arrow: an arrow has a space or a start before it.
    if (match[0] === '-' || (index > 0 && !/\s/.test(text[index - 1]) && match[0].startsWith('-'))) continue
    let end = index + match[0].length
    let conditions = false
    for (let more = 0; more < 2 && text[end] === '['; more++) {
      let level = 0
      let close = end
      for (; close < text.length; close++) {
        if (text[close] === '[') level++
        else if (text[close] === ']' && --level === 0) break
      }
      if (close >= text.length) break
      if (text.slice(end + 1, close).trim() !== '') conditions = true
      end = close + 1
    }
    arrows.push({ text: text.slice(index, end), from: index, to: end, conditions })
    index = end - 1
  }
  return arrows
}

/** The terms of one side, `2H2 + O2`, split at a `+` with space around it. */
function termsOf(text: string, offset: number): { text: string; from: number }[] {
  const terms: { text: string; from: number }[] = []
  let start = 0
  const plus = /\s\+\s/g
  for (let match = plus.exec(text); match; match = plus.exec(text)) {
    terms.push({ text: text.slice(start, match.index), from: offset + start })
    start = match.index + match[0].length
  }
  terms.push({ text: text.slice(start), from: offset + start })
  return terms
}

/** Reads one side of a reaction; null if a term cannot be read for certain. */
function sideOf(text: string, offset: number): Species[] | null {
  const species: Species[] = []
  for (const term of termsOf(text, offset)) {
    // A precipitate (v) or a gas (^) is marked after its formula with a space.
    const cleaned = term.text.replace(/\s+[v^]\s*$/, '')
    if (ENERGY.has(cleaned.trim())) continue
    const one = parseSpecies(cleaned, term.from)
    if (!one) return null
    species.push(one)
  }
  return species.length > 0 ? species : null
}

/**
 * The reaction written in the text of a `\ce{}`, offsets into that text;
 * null if it is not a reaction, or has a part that cannot be read.
 */
export function parseReaction(text: string): Reaction | null {
  const arrows = arrowsIn(text)
  if (arrows.length === 0) return null
  const sides: Species[][] = []
  let start = 0
  const bounds: [number, number][] = []
  for (const arrow of arrows) {
    bounds.push([start, arrow.from])
    start = arrow.to
  }
  bounds.push([start, text.length])
  for (const [from, to] of bounds) {
    const side = sideOf(text.slice(from, to), from)
    if (!side) return null
    sides.push(side)
  }
  return { sides, arrows }
}

export interface Imbalance {
  /** Per element, what is on the left and on the right, for those that differ. */
  atoms: { symbol: string; left: number; right: number }[]
  /** The charges of the two sides, when they differ. */
  charge: { left: number; right: number } | null
}

function countOf(species: Species): number {
  return species.coefficient ? toNumber(species.coefficient) : 1
}

/** What each side holds: atoms by element, and the charge. */
export function totals(side: readonly Species[]): { atoms: Map<string, number>; charge: number } {
  const atoms = new Map<string, number>()
  let charge = 0
  for (const species of side) {
    const times = countOf(species)
    for (const [symbol, count] of species.atoms) atoms.set(symbol, (atoms.get(symbol) ?? 0) + count * times)
    charge += species.charge * times
  }
  return { atoms, charge }
}

const close = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9

/** How the two sides of a step differ; null if they hold the same atoms and charge. */
export function imbalance(left: readonly Species[], right: readonly Species[]): Imbalance | null {
  const a = totals(left)
  const b = totals(right)
  const symbols = [...new Set([...a.atoms.keys(), ...b.atoms.keys()])]
  const atoms = symbols
    .map((symbol) => ({ symbol, left: a.atoms.get(symbol) ?? 0, right: b.atoms.get(symbol) ?? 0 }))
    .filter(({ left: l, right: r }) => !close(l, r))
  const charge = close(a.charge, b.charge) ? null : { left: a.charge, right: b.charge }
  return atoms.length === 0 && charge === null ? null : { atoms, charge }
}

/**
 * Whether a step is one to check. Organic chemistry writes a change with
 * its reagents over the arrow and leaves out what else forms, as in
 * `CH3CH2OH ->[KMnO4] CH3COOH`: such a step, with conditions over the
 * arrow and a compound of two or more carbons, is not an equation to
 * balance. `2KClO3 ->[\Delta] 2KCl + 3O2` is.
 */
export function isEquation(left: readonly Species[], right: readonly Species[], arrow: Arrow): boolean {
  if (!arrow.conditions) return true
  return ![...left, ...right].some((species) => (species.atoms.get('C') ?? 0) >= 2)
}

/**
 * The smallest whole counts that balance the step, in the order of the
 * species, left then right; null when there is no single way to.
 */
export function balance(left: readonly Species[], right: readonly Species[]): bigint[] | null {
  const all = [...left, ...right]
  const symbols = [...new Set(all.flatMap((species) => [...species.atoms.keys()]))]
  const rows: Rational[][] = symbols.map((symbol) =>
    all.map((species, index) => {
      const count = rational(species.atoms.get(symbol) ?? 0)
      return index < left.length ? count : sub(ZERO, count)
    })
  )
  rows.push(all.map((species, index) => (index < left.length ? rational(species.charge) : rational(-species.charge))))
  const basis = nullSpace(rows, all.length)
  if (basis.length !== 1) return null
  let whole = wholeNumbers(basis[0])
  if (whole.every((value) => value <= 0n)) whole = whole.map((value) => -value)
  if (!whole.every((value) => value > 0n)) return null
  return whole
}

/** The text of a `\ce{}` with the counts of a step set to `counts`: none is written for 1. */
export function withCounts(text: string, species: readonly Species[], counts: readonly bigint[]): string {
  let result = text
  for (const edit of [...countEdits(text, species, counts)].reverse()) {
    result = result.slice(0, edit.from) + edit.insert + result.slice(edit.to)
  }
  return result
}

export interface TextEdit {
  from: number
  to: number
  insert: string
}

/**
 * The changes to the counts alone that give `counts`, first to last. Only
 * the counts change, so what lies between the formulas, such as the `>` of
 * a quote that a reaction runs on into, is left as it is.
 */
export function countEdits(text: string, species: readonly Species[], counts: readonly bigint[]): TextEdit[] {
  const edits: TextEdit[] = []
  species.forEach((one, index) => {
    // A space written after the old count stays after the new one.
    const old = text.slice(one.coefficientFrom, one.coefficientTo)
    const space = /\s*$/.exec(old)?.[0] ?? ''
    const insert = counts[index] === 1n ? '' : String(counts[index]) + space
    if (insert !== old) edits.push({ from: one.coefficientFrom, to: one.coefficientTo, insert })
  })
  return edits.sort((a, b) => a.from - b.from)
}
