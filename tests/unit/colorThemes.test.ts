import { describe, expect, it } from 'vitest'
import {
  COLOR_THEME_INFO,
  STYLE_COLORS,
  colorThemeCss,
  hexColor,
  latexColorsFor,
  normalizeLatexColors,
  normalizeStyleColors,
  readableOn,
  shownStyleColor,
  themesByLook
} from '../../src/shared/colorThemes'
import { normalizeSettings } from '../../src/shared/settings'

describe('color themes', () => {
  it('give each look the same variables', () => {
    for (const theme of COLOR_THEME_INFO) {
      if (theme.id === 'stemma') continue
      const light = Object.keys(theme.light).filter((name) => !['on-accent', 'shadow', 'title-color', 'bold-color', 'italic-color', 'math-color'].includes(name))
      for (const name of light) expect(theme.dark, `${theme.id} dark ${name}`).toHaveProperty(name)
    }
  })

  it('leave the page printed to PDF alone', () => {
    const css = colorThemeCss('glacier')
    expect(css).toContain(":root[data-theme='light']:not(.print-page)")
    expect(css).toContain(":root[data-theme='dark']:not(.print-page)")
    expect(colorThemeCss('stemma')).toBe('')
  })

  it('put the colors chosen over the theme, in their look only', () => {
    const css = colorThemeCss('catppuccin', { light: { 'bold-color': '#123456', accent: '#ffee00' }, dark: {} })
    const [light, dark] = css.split('\n')
    expect(light).toContain('--bold-color: #123456;')
    expect(light).not.toContain('--bold-color: #e64553;')
    // A light accent gets dark text on it, and selections in its hue.
    expect(light).toContain('--on-accent: #111111;')
    expect(light).toContain('--selection: color-mix(in srgb, #ffee00 20%, transparent);')
    expect(dark).toContain('--bold-color: #eba0ac;')
  })

  it('keep LaTeX overrides separate from note colors and from the other look', () => {
    const themes = { light: 'stemma', dark: 'glacier' } as const
    const custom = normalizeLatexColors({ light: { 'latex-math': '#ABCDEF', accent: '#123456' }, dark: { 'latex-command': 'red' } })
    expect(custom).toEqual({ light: { 'latex-math': '#abcdef' }, dark: {} })
    const [light, dark] = colorThemeCss(themes, undefined, custom).split('\n')
    expect(light).toContain('--latex-math: #abcdef;')
    expect(dark).toContain('--latex-math: #f2c5a5;')
    expect(dark).toContain('--latex-command: #82c5e6;')
  })

  it('put readable text on each accent and readable LaTeX on each surface', () => {
    const luminance = (hex: string): number => {
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
      const linear = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
      return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
    }
    const contrast = (a: string, b: string): number => {
      const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x)
      return (high + 0.05) / (low + 0.05)
    }
    for (const theme of COLOR_THEME_INFO) {
      for (const look of ['light', 'dark'] as const) {
        const colors = latexColorsFor({ light: theme.id, dark: theme.id }, look, { light: {}, dark: {} })
        const surface = theme[look].surface ?? (look === 'light' ? '#ffffff' : '#232221')
        for (const [key, color] of Object.entries(colors)) {
          expect(contrast(color, surface), [theme.id, look, key].join(' ')).toBeGreaterThanOrEqual(4.5)
        }
        if (['blueprint', 'porcelain', 'orchard', 'christmas', 'new-year-2027'].includes(theme.id)) {
          const palette = theme[look]
          for (const [key, ink] of Object.entries(palette)) {
            if (/^(text$|text-muted$|math-color$|h[1-6]-color$|plot-|syntax-|color-|ansi-)/.test(key)) {
              expect(contrast(ink, surface), [theme.id, look, key].join(' ')).toBeGreaterThanOrEqual(4.5)
            }
          }
        }
        const accent = theme[look].accent
        if (!accent) continue
        expect(contrast(accent, theme[look]['on-accent'] ?? '#ffffff'), `${theme.id} ${look}`).toBeGreaterThan(3)
      }
    }
  })

  it('give graph paper its grid and the chalkboard its dust, in notes', () => {
    const [light, dark] = colorThemeCss('graph').split('\n')
    expect(light).toMatch(/--note-pattern: linear-gradient\(180deg, rgba\(40, 130, 95, 0\.14\) 1px, transparent 1px\)/)
    expect(light).toContain('--note-pattern-size: 100px 100px, 100px 100px, 20px 20px, 20px 20px;')
    expect(dark).toContain('--note-pattern: radial-gradient(')
    expect(colorThemeCss('rose-pine')).not.toContain('--note-pattern')
  })

  it('tell where the structure editor and boards find each paper', () => {
    const css = colorThemeCss('paper')
    expect(css.match(/--canvas-dark: #100F0F;/g)).toHaveLength(2)
    expect(css.match(/--canvas-light: #FFFCF0;/g)).toHaveLength(2)
  })
})

describe('themes picked apart for each look', () => {
  it('take each look from its own theme', () => {
    const css = colorThemeCss({ light: 'paper', dark: 'catppuccin' })
    const [light, dark] = css.split('\n')
    expect(light).toContain(":root[data-theme='light']")
    expect(light).toContain('--surface: #FFFCF0;')
    expect(dark).toContain(":root[data-theme='dark']")
    expect(dark).toContain('--bold-color: #eba0ac;')
    expect(dark).not.toContain('#100F0F;')
    // The structure editor and boards find each look's paper from its own theme.
    expect(css.match(/--canvas-light: #FFFCF0;/g)).toHaveLength(2)
    expect(css.match(/--canvas-dark: #100F0F;/g)).toBeNull()
  })

  it('leave a look that keeps Stemma as styles.css has it', () => {
    const css = colorThemeCss({ light: 'stemma', dark: 'glacier' })
    const [light, dark] = css.split('\n')
    // Only where the boards find the dark paper.
    expect(light).toBe(":root[data-theme='light']:not(.print-page) { --canvas-dark: #110a16; }")
    expect(dark).toContain('--bold-color: #f64605;')
  })

  it('read the two looks from the settings, the same theme for settings from before', () => {
    expect(themesByLook(normalizeSettings({ colorTheme: 'paper' }))).toEqual({ light: 'paper', dark: 'paper' })
    expect(themesByLook(normalizeSettings({ colorTheme: 'paper', darkColorTheme: 'catppuccin' }))).toEqual({ light: 'paper', dark: 'catppuccin' })
    expect(normalizeSettings({ darkColorTheme: 'nope' }).darkColorTheme).toBeNull()
    const split = normalizeSettings({ colorTheme: 'paper', darkColorTheme: 'graph' })
    expect(normalizeSettings({ darkColorTheme: null }, split).darkColorTheme).toBeNull()
    expect(normalizeSettings({ theme: 'dark' }, split).darkColorTheme).toBe('graph')
  })

  it('show the color pickers the colors of the theme of their look', () => {
    expect(shownStyleColor({ light: 'stemma', dark: 'glacier' }, 'dark', 'bold-color')).toBe('#f64605')
    expect(shownStyleColor({ light: 'stemma', dark: 'glacier' }, 'light', 'bold-color')).toBe('#24231f')
  })
})

describe('style colors', () => {
  it('keep only valid colors of known names', () => {
    expect(normalizeStyleColors({ light: { 'h1-color': '#ABCDEF', 'h9-color': '#000000', accent: 'red' }, dark: 3 })).toEqual({
      light: { 'h1-color': '#abcdef' },
      dark: {}
    })
    expect(normalizeStyleColors(null)).toEqual({ light: {}, dark: {} })
    expect(normalizeSettings({ styleColors: { dark: { 'math-color': '#00ff00' } } }).styleColors).toEqual({ light: {}, dark: { 'math-color': '#00ff00' } })
    expect(normalizeSettings({ colorTheme: 'nope' }).colorTheme).toBe('stemma')
  })

  it('show what each color is now, for the color pickers', () => {
    expect(shownStyleColor('stemma', 'light', 'h1-color')).toBe('#24231f')
    expect(shownStyleColor('stemma', 'dark', 'link-color')).toBe('#7ea4f5')
    expect(shownStyleColor('glacier', 'dark', 'bold-color')).toBe('#f64605')
    expect(shownStyleColor('glacier', 'light', 'bold-color')).toBe('#083a3f')
    expect(shownStyleColor('catppuccin', 'light', 'highlight')).toBe('#df8e1d')
    expect(shownStyleColor('paper', 'light', 'h2-color', { light: { 'h2-color': '#010203' }, dark: {} })).toBe('#010203')
    for (const key of STYLE_COLORS) expect(shownStyleColor('stemma', 'dark', key)).toMatch(/^#[0-9a-f]{6}$/)
  })

  it('read colors for the pickers', () => {
    expect(hexColor('rgba(240, 214, 60, 0.5)')).toBe('#f0d63c')
    expect(hexColor('#ABCDEF')).toBe('#abcdef')
    expect(hexColor('var(--x)')).toBeNull()
    expect(readableOn('#00b3ff')).toBe('#111111')
    expect(readableOn('#3565c9')).toBe('#ffffff')
    // A medium gray is too pale for white but too dark for near-black.
    expect(readableOn('#787878')).toBe('#000000')
  })
})
