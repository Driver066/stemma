import { describe, expect, it } from 'vitest'
import { DEFAULT_FONTS, DEFAULT_MONO_STACK, DEFAULT_PROSE_STACK, fontStacks, normalizeFonts } from '../../src/shared/fonts'
import { normalizeSettings } from '../../src/shared/settings'

describe('font settings', () => {
  it('keep known fonts only', () => {
    expect(normalizeFonts({ latin: 'inter', cjk: 'comic', heading: 'smiley', code: 7 })).toEqual({
      latin: 'inter',
      cjk: 'theme',
      heading: 'smiley',
      code: 'theme'
    })
    expect(normalizeSettings({}).fonts).toEqual(DEFAULT_FONTS)
  })

  it('leave the fonts to the theme by default', () => {
    expect(fontStacks(DEFAULT_FONTS)).toEqual({ prose: null, heading: null, mono: null })
  })

  it('put the Chinese font first, the Latin one next and the theme’s last', () => {
    const { prose, mono, heading } = fontStacks({ latin: 'source-serif', cjk: 'wenkai', heading: 'text', code: 'fira-code' })
    expect(prose).toBe(`'Stemma CJK WenKai', 'Source Serif 4 Variable', ${DEFAULT_PROSE_STACK}`)
    expect(mono).toBe(`'Fira Code Variable', 'Stemma CJK WenKai', ${DEFAULT_MONO_STACK}`)
    expect(heading).toBeNull()
  })

  it('keep the theme’s Latin font when only the Chinese one is chosen', () => {
    const serif = "'Iowan Old Style', serif"
    expect(fontStacks({ ...DEFAULT_FONTS, cjk: 'noto-serif' }, serif).prose).toBe(`'Stemma CJK Noto Serif', ${serif}`)
    expect(fontStacks({ ...DEFAULT_FONTS, heading: 'smiley' }).heading).toBe("'Smiley Sans', var(--font-prose)")
  })
})
