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

/** The elements that match, best first: the symbol itself, then names that start with it, then the rest. */
export function searchElements(query: string): ChemicalElement[] {
  const text = query.trim()
  if (text === '') return [...ELEMENTS]
  const lower = text.toLowerCase()
  const scored: { element: ChemicalElement; score: number }[] = []
  for (const { element, en, initials } of indexed()) {
    let score = 0
    if (element.symbol.toLowerCase() === lower) score = 100
    else if (String(element.number) === text) score = 90
    else if (element.name.zh === text) score = 85
    else if (en.startsWith(lower)) score = 60
    else if (element.name.zh.includes(text)) score = 55
    else if (/^[a-z]+$/.test(lower) && initials.some((each) => each === lower)) score = 50
    else if (en.includes(lower)) score = 30
    if (score > 0) scored.push({ element, score })
  }
  return scored.sort((a, b) => b.score - a.score || a.element.number - b.element.number).map(({ element }) => element)
}
