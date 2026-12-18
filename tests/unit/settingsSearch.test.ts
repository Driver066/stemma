import { describe, expect, it } from 'vitest'
import { settingMatches } from '../../src/shared/settingsSearch'
import { searchTerms, termRanges } from '../../src/shared/searchTerms'

describe('settingMatches', () => {
  it('finds a setting by its name, its explanation or the titles above it', () => {
    expect(settingMatches(searchTerms('autosave'), 'Save automatically', ['Saves edits a moment after you stop typing'])).toBe(false)
    expect(settingMatches(searchTerms('save'), 'Save automatically', [])).toBe(true)
    expect(settingMatches(searchTerms('moment'), 'Save automatically', ['Saves edits a moment after you stop typing'])).toBe(true)
    expect(settingMatches(searchTerms('保存'), '文件历史', ['每次保存时留一份快照'])).toBe(true)
    expect(settingMatches(searchTerms('浏览器'), '主页', ['浏览', '浏览器'])).toBe(true)
  })

  it('needs every word typed, in any order and any case', () => {
    expect(settingMatches(searchTerms('PDF dark'), 'Invert PDFs in the dark look', [])).toBe(true)
    expect(settingMatches(searchTerms('dark pdf'), 'Invert PDFs in the dark look', [])).toBe(true)
    expect(settingMatches(searchTerms('pdf light'), 'Invert PDFs in the dark look', [])).toBe(false)
  })

  it('finds Chinese names by pinyin, but not explanations', () => {
    expect(settingMatches(searchTerms('zdbc'), '自动保存', [])).toBe(true)
    expect(settingMatches(searchTerms('zidong'), '自动保存', [])).toBe(true)
    expect(settingMatches(searchTerms('zdbc'), '文件历史', ['自动保存时也留快照'])).toBe(false)
  })

  it('matches everything with nothing typed', () => {
    expect(searchTerms('   ')).toEqual([])
    expect(settingMatches([], 'Anything', [])).toBe(true)
  })
})

describe('termRanges', () => {
  it('keeps offsets in the original text when lowercase takes more space', () => {
    expect(termRanges('İ Area', ['area', 'i'])).toEqual([[0, 1], [2, 6]])
  })

  it('gives where each word is written, in order, ignoring case', () => {
    expect(termRanges('Format code when pressing Save', ['save', 'code'])).toEqual([
      [7, 11],
      [26, 30]
    ])
    expect(termRanges('按保存时，每次保存', ['保存'])).toEqual([
      [1, 3],
      [7, 9]
    ])
  })
})
