import { describe, expect, it } from 'vitest'
import { createTranslator, pickLocale } from '../../src/shared/i18n'

describe('pickLocale', () => {
  it('uses Simplified Chinese for any Chinese system language', () => {
    expect(pickLocale('zh-CN')).toBe('zh-CN')
    expect(pickLocale('zh-Hans-CN')).toBe('zh-CN')
    expect(pickLocale('ZH')).toBe('zh-CN')
  })

  it('falls back to English for everything else', () => {
    expect(pickLocale('en-US')).toBe('en')
    expect(pickLocale('fr')).toBe('en')
    expect(pickLocale('')).toBe('en')
    expect(pickLocale(undefined)).toBe('en')
  })
})

describe('createTranslator', () => {
  it('returns the text for the chosen language', () => {
    expect(createTranslator('en')('tree.title')).toBe('Files')
    expect(createTranslator('zh-CN')('tree.title')).toBe('文件')
  })

  it('fills in placeholders', () => {
    expect(createTranslator('en')('editor.cannotOpen', { name: 'a.md' })).toBe('Cannot open a.md')
    expect(createTranslator('zh-CN')('editor.cannotOpen', { name: '作业.md' })).toBe(
      '无法打开 作业.md'
    )
  })

  it('leaves a placeholder in place when no value is given', () => {
    expect(createTranslator('en')('editor.cannotOpen')).toBe('Cannot open {name}')
  })

  it('does not treat replacement patterns in a value as special', () => {
    expect(createTranslator('en')('editor.cannotOpen', { name: '$&.md' })).toBe('Cannot open $&.md')
  })
})
