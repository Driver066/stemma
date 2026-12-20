import { pinyinInitials } from '../formulas/pinyin'
import { ELEMENTS } from './element'
import type { ChemicalElement } from './element'

/** Finds elements by symbol, number, English or Chinese name, or the pinyin initials of the Chinese name. */

interface Indexed {
  element: ChemicalElement
  en: string
  initials: string[]
}

let index: Indexed[] | null = null

function indexed(): Indexed[] {
  index ??= ELEMENTS.map((element) => ({
    element,
    en: element.name.en.toLowerCase(),
    initials: pinyinInitials(element.name.zh)
  }))
  return index
}

/** An exact lookup lights just one cell. Otherwise offer initials and name matches. */
export function searchElements(query: string): ChemicalElement[] {
  const text = query.trim()
  if (text === '') return [...ELEMENTS]
  const lower = text.toLowerCase()
  const scored: { element: ChemicalElement; score: number }[] = []
  for (const { element, en, initials } of indexed()) {
    let score = 0
    if (element.symbol.toLowerCase() === lower || String(element.number) === text || element.name.zh === text || en === lower) return [element]
    if (initials.includes(lower)) score = 70
    else if (en.startsWith(lower)) score = 60
    else if (element.name.zh.includes(text)) score = 55
    else if (en.includes(lower)) score = 30
    if (score > 0) scored.push({ element, score })
  }
  return scored.sort((a, b) => b.score - a.score || a.element.number - b.element.number).map(({ element }) => element)
}
