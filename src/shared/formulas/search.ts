import type { Formula } from './model'
import { pinyinInitials } from './pinyin'

/**
 * Finding formulas by what the user types: a name or alias in either
 * language, the first letters of a Chinese name's pinyin, a piece of the
 * formula itself such as `F=ma`, or the meaning of a symbol.
 */

interface Field {
  text: string
  /** How much a match here counts. */
  weight: number
}

export interface IndexedFormula {
  formula: Formula
  fields: Field[]
}

/** Lower case, without accents, spaces or punctuation that people type either way. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .replace(/\p{Mn}/gu, '')
    .toLowerCase()
    .replace(/[\s'’`·・,，。.\-–—_()（）]/g, '')
}

/** The formula's text without the commands and braces, as `\vec{F}=m\vec{a}` gives `F=ma`. */
function plainMath(latex: string): string {
  return latex
    .replace(/\\(?:vec|hat|bar|dot|ddot|tilde|mathbf|boldsymbol|mathrm|text|left|right|,|;|!|quad)\b/g, '')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/[{}\\\s]/g, '')
}

const WEIGHTS = { name: 10, alias: 8, initials: 7, math: 6, symbol: 3, pack: 2 } as const

/** Prepares formulas for searching. `packNames` gives each pack's names, for finding by subject. */
export function indexFormulas(
  formulas: readonly Formula[],
  packNames: ReadonlyMap<string, readonly string[]> = new Map()
): IndexedFormula[] {
  return formulas.map((formula) => {
    const fields: Field[] = []
    const add = (text: string, weight: number): void => {
      const normalized = normalize(text)
      if (normalized) fields.push({ text: normalized, weight })
    }
    const names = [formula.name.en, formula.name.zh]
    for (const name of new Set(names)) add(name, WEIGHTS.name)
    for (const alias of formula.aliases) add(alias, WEIGHTS.alias)
    for (const text of new Set([...names, ...formula.aliases])) {
      for (const initials of pinyinInitials(text)) add(initials, WEIGHTS.initials)
    }
    for (const form of formula.forms) {
      add(plainMath(form.latex), WEIGHTS.math)
    }
    // What a theorem or definition says: words in it find it, below its name.
    if (formula.statement) {
      for (const statement of new Set([formula.statement.en, formula.statement.zh])) add(plainMath(statement.replace(/\$/g, ' ')), WEIGHTS.symbol)
    }
    for (const symbol of formula.symbols) {
      for (const meaning of new Set([symbol.meaning.en, symbol.meaning.zh])) add(meaning, WEIGHTS.symbol)
    }
    if (formula.source.kind === 'builtin') {
      for (const name of packNames.get(formula.source.pack) ?? []) add(name, WEIGHTS.pack)
    }
    return { formula, fields }
  })
}

/** How well one word of the query matches a field, from 0 (not at all) to 1. */
function matchQuality(field: string, word: string): number {
  if (field === word) return 1
  if (field.startsWith(word)) return 0.8
  if (field.includes(word)) return 0.55
  return 0
}

/** The best match of one word, or of the whole query run together, in any field. */
function bestMatch(entry: IndexedFormula, word: string): number {
  let best = 0
  for (const field of entry.fields) best = Math.max(best, field.weight * matchQuality(field.text, word))
  return best
}

/**
 * How well a whole query matches a formula; 0 if some word of it matches
 * nothing. A query of several words also counts as a phrase, so that
 * "chain rule" puts "Chain rule" before "Chain rule in several variables".
 */
function score(entry: IndexedFormula, words: readonly string[]): number {
  let total = 0
  for (const word of words) {
    const best = bestMatch(entry, word)
    if (best === 0) return 0
    total += best
  }
  return words.length > 1 ? total + bestMatch(entry, words.join('')) : total
}

/**
 * The formulas that match every word of the query, best first. Formulas
 * that match equally well keep their order in the index. An empty query
 * matches everything.
 */
export function searchFormulas(index: readonly IndexedFormula[], query: string): Formula[] {
  const words = query
    .split(/\s+/)
    .map(normalize)
    .filter((word) => word.length > 0)
  if (words.length === 0) return index.map((entry) => entry.formula)
  return index
    .map((entry, order) => ({ entry, order, score: score(entry, words) }))
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((result) => result.entry.formula)
}
