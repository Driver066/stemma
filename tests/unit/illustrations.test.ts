import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COLOR_THEMES } from '../../src/shared/colorThemes'
import { normalizeSettings, THEME_DECORATIONS } from '../../src/shared/settings'
import { illustrationCss, illustrationSvg } from '../../src/renderer/src/illustrations/theme'

describe('workspace illustrations', () => {
  it('ships distinct welcome and guide paintings for each theme in both looks', () => {
    const files = new Set<string>()
    for (const theme of COLOR_THEMES) {
      for (const look of ['light', 'dark']) {
        for (const suffix of ['', '-guide']) {
          const path = `src/renderer/src/illustrations/welcome/${theme}-${look}${suffix}.webp`
          const bytes = readFileSync(path)
          expect(bytes.toString('ascii', 8, 12), path).toBe('WEBP')
          files.add(createHash('sha256').update(bytes).digest('hex'))
        }
      }
    }
    expect(files.size).toBe(COLOR_THEMES.length * 4)
  })

  it('draws independent, self-contained scenes for each theme and look', () => {
    const chapters = new Set<string>()
    const landscapes = new Set<string>()
    const corners = new Set<string>()
    for (const theme of COLOR_THEMES) {
      for (const look of ['light', 'dark'] as const) {
        const css = illustrationCss(theme, look)
        expect(css).toContain(':root:not(.print-page)')
        const drawings = Object.fromEntries(
          [...css.matchAll(/--art-(\w+): url\("data:image\/svg\+xml,([^"]+)"\)/g)].map(([, name, svg]) => [
            name,
            decodeURIComponent(svg)
          ])
        )
        expect(Object.keys(drawings)).toEqual(['landscape', 'chapter', 'endpiece', 'symbol', 'ribbon', 'corner', 'trail'])
        for (const [name, svg] of Object.entries(drawings)) {
          expect(svg, `${theme} ${look} ${name}`).toMatch(/^<svg .+<\/svg>$/s)
          expect(svg, `${theme} ${look} ${name}`).not.toMatch(/undefined|NaN|var\(|href=|<script|<image/)
        }
        expect(illustrationSvg('sidebar', theme, look)).toBe(drawings.landscape)
        expect(illustrationSvg('footer', theme, look)).toBe(drawings.endpiece)
        expect(illustrationSvg('corner', theme, look)).toBe(drawings.corner)
        expect(drawings.chapter).toContain('viewBox="0 0 440 132"')
        expect(drawings.chapter).not.toContain(drawings.landscape)
        expect(drawings.corner).not.toContain('<text')
        corners.add(drawings.corner)
        chapters.add(drawings.chapter)
        landscapes.add(drawings.landscape)
      }
    }
    expect(corners.size).toBe(COLOR_THEMES.length * 2)
    expect(chapters.size).toBe(COLOR_THEMES.length * 2)
    expect(landscapes.size).toBe(COLOR_THEMES.length * 2)
  })

  it('defaults to the original styling and preserves individual opt-outs across partial updates', () => {
    const keys = [...THEME_DECORATIONS, 'noteCorner', 'sidebarMotion', 'noteFooterMotion'] as const
    const disabled = Object.fromEntries(keys.map(key => [key, false]))
    const enabled = Object.fromEntries(keys.map(key => [key, true]))
    const invalid = Object.fromEntries(keys.map(key => [key, 'off']))
    expect(normalizeSettings({})).toMatchObject(enabled)
    expect(normalizeSettings(invalid)).toMatchObject(enabled)
    const saved = normalizeSettings(disabled)
    expect(saved).toMatchObject(disabled)
    expect(normalizeSettings({ ...invalid, themeTitle: true }, saved)).toMatchObject({ ...disabled, themeTitle: true })
  })

  it('keeps the two holiday looks and independent switches when reopening settings', () => {
    const choices = {
      colorTheme: 'christmas',
      darkColorTheme: 'new-year-2027',
      sidebarIllustration: false,
      noteFooter: true,
      noteCornerMotion: false,
      codeNavigator: false
    }
    expect(normalizeSettings(choices)).toMatchObject(choices)
    expect(normalizeSettings({ noteFooter: 'off', noteCornerMotion: 'off' })).toMatchObject({
      sidebarIllustration: true,
      noteCornerMotion: true,
      noteFooter: true,
      codeNavigator: true
    })
  })
})
