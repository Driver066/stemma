import { describe, expect, it } from 'vitest'
import { DEFAULT_FONTS, DEFAULT_MONO_STACK, DEFAULT_PROSE_STACK, FONT_PRESETS, fontPresetId, fontStacks, normalizeFonts } from '../../src/shared/fonts'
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

  it('recognizes a preset from the four saved choices alone', () => {
    expect(fontPresetId(DEFAULT_FONTS)).toBe('theme')
    for (const { id, fonts } of FONT_PRESETS) {
      const saved = normalizeSettings({ fonts }).fonts
      expect(saved).toEqual(fonts)
      expect(fontPresetId(saved)).toBe(id)
      for (const [key, value] of Object.entries({ latin: 'ibm-plex-sans', cjk: 'system', heading: 'smiley', code: 'fira-code' })) {
        expect(fontPresetId({ ...saved, [key]: value })).toBe('custom')
      }
    }
  })

  it('keeps Rill text, headings and Mono independently selectable', () => {
    const preset = FONT_PRESETS.find(({ id }) => id === 'stemma')!
    expect(normalizeFonts(preset.fonts)).toEqual({
      latin: 'stemma-rill', cjk: 'stemma-rill', heading: 'stemma-rill', code: 'stemma-mono'
    })
    const rill = "'Stemma CJK Rill', 'Stemma Rill Latin'"
    expect(fontStacks(preset.fonts)).toEqual({
      prose: rill + ', ' + DEFAULT_PROSE_STACK,
      heading: rill + ', var(--font-prose)',
      mono: "'Stemma Mono', 'Stemma CJK Rill', " + DEFAULT_MONO_STACK
    })
    expect(fontStacks({ ...DEFAULT_FONTS, code: 'stemma-mono' })).toEqual({
      prose: null, heading: null, mono: "'Stemma Mono', " + DEFAULT_MONO_STACK
    })
    expect(fontStacks({ ...DEFAULT_FONTS, cjk: 'stemma-rill', latin: 'inter' }).prose)
      .toBe("'Stemma CJK Rill', 'Inter Variable', " + DEFAULT_PROSE_STACK)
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
