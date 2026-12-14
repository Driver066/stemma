import { describe, expect, it } from 'vitest'
import {
  COLOR_THEME_INFO,
  STYLE_COLORS,
  colorThemeCss,
  hexColor,
  normalizeStyleColors,
  readableOn,
  shownStyleColor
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

  it('tell where the structure editor and boards find each paper', () => {
    const css = colorThemeCss('paper')
    expect(css.match(/--canvas-dark: #100F0F;/g)).toHaveLength(2)
    expect(css.match(/--canvas-light: #FFFCF0;/g)).toHaveLength(2)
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
  })
})
