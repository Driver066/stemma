import { matchesPinyin } from './commandSearch'

/**
 * The search of the settings. What is typed is split at spaces, and every
 * part has to be found: in the name of a setting, also as the pinyin of its
 * Chinese ("zdbc" finds 自动保存), or as written in its explanation or in
 * the titles of its group and page.
 */

export function settingMatches(terms: readonly string[], name: string, around: readonly string[]): boolean {
  const lowerName = name.toLowerCase()
  const lowerAround = around.map((text) => text.toLowerCase())
  return terms.every(
    (term) => lowerName.includes(term) || matchesPinyin(lowerName, term) || lowerAround.some((text) => text.includes(term))
  )
}
