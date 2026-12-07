import { normalize } from '../formulas/search'
import { pinyinInitials } from '../formulas/pinyin'
import type { PhysicalConstant } from './model'

/**
 * Finding a constant by what the user types: its name in either language,
 * the first letters of the pinyin of its Chinese name (`plkcs` for
 * 普朗克常数), its symbol (`hbar`, `m_e`, `k_B`) or another word for it.
 */

interface Field {
  text: string
  weight: number
}

export interface IndexedConstant {
  constant: PhysicalConstant
  fields: Field[]
}

const WEIGHTS = { title: 10, symbol: 9, initials: 7, keyword: 6 } as const

/** A symbol in LaTeX as typed in plain letters: `\hbar` is `hbar`, `m_\mu` is `mmu`. */
function plainSymbol(latex: string): string {
  return latex.replace(/\\(?:mathrm|text)\b/g, '').replace(/\\([a-zA-Z]+)/g, '$1')
}

function symbolsOf(constant: PhysicalConstant): string[] {
  return [constant.name, ...constant.aliases, plainSymbol(constant.latex), constant.latex]
}

export function indexConstants(constants: readonly PhysicalConstant[]): IndexedConstant[] {
  return constants.map((constant) => {
    const fields: Field[] = []
    const add = (text: string, weight: number): void => {
      const normalized = normalize(text)
      if (normalized && !fields.some((field) => field.text === normalized && field.weight >= weight)) {
        fields.push({ text: normalized, weight })
      }
    }
    add(constant.title.en, WEIGHTS.title)
    add(constant.title.zh, WEIGHTS.title)
    // The Chinese name without what is in brackets, as 原子质量常数 of 原子质量常数（1 u）.
    add(constant.title.zh.replace(/（[^）]*）/g, ''), WEIGHTS.title)
    for (const symbol of [constant.latex, constant.name, ...constant.aliases]) add(plainSymbol(symbol), WEIGHTS.symbol)
    for (const keyword of constant.keywords) add(keyword, WEIGHTS.keyword)
    for (const text of [constant.title.zh.replace(/（[^）]*）/g, ''), ...constant.keywords]) {
      for (const initials of pinyinInitials(text)) add(initials, WEIGHTS.initials)
    }
    return { constant, fields }
  })
}

function matchQuality(field: string, word: string): number {
  if (field === word) return 1
  if (field.startsWith(word)) return 0.8
  if (field.includes(word)) return 0.55
  return 0
}

function bestMatch(entry: IndexedConstant, word: string): number {
  let best = 0
  for (const field of entry.fields) best = Math.max(best, field.weight * matchQuality(field.text, word))
  return best
}

/**
 * The constants that match every word of the query, best first; those that
 * match equally well keep their order. An empty query matches all of them.
 */
export function searchConstants(index: readonly IndexedConstant[], query: string): PhysicalConstant[] {
  const words = query
    .split(/\s+/)
    .map(normalize)
    .filter((word) => word.length > 0)
  if (words.length === 0) return index.map((entry) => entry.constant)
  const typed = query.trim()
  return index
    .map((entry, order) => {
      let score = 0
      for (const word of words) {
        const best = bestMatch(entry, word)
        if (best === 0) return { entry, order, score: 0 }
        score += best
      }
      if (words.length > 1) score += bestMatch(entry, words.join(''))
      // Letter case tells G from g and m_e from M_earth when the symbol is typed as it is written.
      if (symbolsOf(entry.constant).includes(typed)) score += 5
      return { entry, order, score }
    })
    .filter((result) => result.score > 0)
    .sort((a, b) => b.score - a.score || a.order - b.order)
    .map((result) => result.entry.constant)
}
