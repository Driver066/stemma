import { describe, expect, it } from 'vitest'
import { COLOR_THEMES, lookColors } from '../../src/shared/colorThemes'
import { editorColors, exportColors } from '../../src/shared/exportColors'
import { normalizePdfExport } from '../../src/shared/pdfExport'
import { normalizeSettings } from '../../src/shared/settings'

describe('colors for paper', () => {
  it('keeps the two original styles for old settings and unknown themes', () => {
    for (const colorTheme of [undefined, null, '', 'dark', 'missing', ['paper']]) {
      const choices = normalizePdfExport({ colorTheme })
      expect(choices.colorTheme).toBe('default')
      expect(exportColors(choices.colorTheme)).toBeNull()
    }
    const settings = normalizeSettings({ pdfExport: { colorTheme: 'orchard' } })
    expect(normalizeSettings({ pdfExport: { fontSize: 12 } }, settings).pdfExport.colorTheme).toBe('orchard')
  })

  it('uses each theme’s light palette with opaque fills for both formats', () => {
    for (const id of COLOR_THEMES) {
      const { colorTheme } = normalizePdfExport({ colorTheme: id })
      expect(colorTheme).toBe(id)
      const colors = exportColors(colorTheme)!
      const theme = lookColors(id, 'light')
      expect(colors.text).toBe(theme.text ?? '#24231f')
      expect(colors.headings).toHaveLength(6)
      for (const color of [...colors.headings, colors.link, colors.code, colors.table, colors.highlight, ...Object.values(colors.named)]) {
        expect(color).toMatch(/^#[0-9a-f]{6}$/i)
      }
    }
  })

  it('follows the active theme but applies only the light overrides, leaving named choices unchanged', () => {
    const settings = normalizeSettings({
      colorTheme: 'paper', darkColorTheme: 'glacier', pdfExport: { colorTheme: 'current' },
      styleColors: { light: { 'h2-color': '#432abc', accent: '#624abc', highlight: '#ff0000' }, dark: { 'h2-color': '#ffffff' } }
    })
    const dark = editorColors(settings, true)
    const current = exportColors(settings.pdfExport.colorTheme, dark)!
    expect(current.headings.slice(0, 2)).toEqual(['#0b6e7a', '#432abc'])
    expect(current).toMatchObject({ link: '#624abc', math: '#0d4f57', highlight: '#ff8c8c' })
    expect(current.named['color-red']).toBe('#b23a3f')
    expect(exportColors('current', editorColors(settings, false))!.text).toBe('#100F0F')
    expect(exportColors('glacier', dark)!.headings[1]).toBe('#1f8fa0')
    expect(exportColors('glacier', dark)!.link).toBe('#0080b8')
  })
})

describe('export paper', () => {
  it('keeps old exports white, selects a theme on colored paper and remembers paper settings', () => {
    expect(normalizePdfExport({ paperAppearance: 'unknown', paperPattern: 1 })).toMatchObject({
      colorTheme: 'default', paperAppearance: 'white', paperPattern: false
    })
    const saved = normalizeSettings({ pdfExport: { paperAppearance: 'dark', paperPattern: true } })
    expect(saved.pdfExport.colorTheme).toBe('current')
    expect(normalizeSettings({ pdfExport: { margin: 'wide' } }, saved).pdfExport).toMatchObject({
      paperAppearance: 'dark', paperPattern: true, margin: 'wide'
    })
  })

  it('takes the paper and inks from the same look for every palette', () => {
    for (const id of COLOR_THEMES) {
      expect(exportColors(id)!.paper).toBe('#ffffff')
      expect(exportColors(id)!.pattern).toBeNull()
      for (const look of ['light', 'dark'] as const) {
        const theme = lookColors(id, look)
        const colors = exportColors(id, undefined, look)!
        expect(colors.paper).toBe(theme.surface ?? (look === 'dark' ? '#232221' : '#ffffff'))
        expect(colors.text).toBe(theme.text ?? (look === 'dark' ? '#e7e4dd' : '#24231f'))
        expect(colors.pattern?.background.backgroundImage).toBe(theme['note-pattern'])
        for (const color of [colors.highlight, colors.code, colors.table, ...Object.values(colors.named)]) {
          expect(color).toMatch(/^#[0-9a-f]{6}$/i)
        }
      }
    }
  })

  it('mixes highlights and named backgrounds with the chosen sheet and uses the matching custom inks', () => {
    const editor = editorColors(normalizeSettings({
      colorTheme: 'blueprint',
      styleColors: { light: { 'h1-color': '#112233' }, dark: { 'h1-color': '#ffeedd', highlight: '#ffffff' } }
    }), false)
    const dark = exportColors('current', editor, 'dark')!
    expect(dark.headings[0]).toBe('#ffeedd')
    expect(dark.highlight).toBe('#5b768e')
    expect(dark.named['color-red']).toBe('#ff9b81')
    expect(dark.named['background-red']).toBe('#434b62')
    expect(dark.pattern?.ticks?.side).toContain('linear-gradient(180deg')
    expect(exportColors('blueprint', editor, 'dark')!.headings[0]).toBe('#edf6ff')
    expect(exportColors('current', editor, 'light')!.headings[0]).toBe('#112233')
    expect(exportColors('graph', editor, 'light')!.pattern?.background.backgroundImage).toContain('linear-gradient')
    expect(exportColors('graph', editor, 'dark')!.pattern?.background.backgroundImage).toContain('radial-gradient')
  })
})
