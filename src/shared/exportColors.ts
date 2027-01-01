import { COLOR_THEMES, draftingTicks, lookColors, shownStyleColor, themesByLook } from './colorThemes'
import type { ColorTheme, Look, StyleColors } from './colorThemes'
import { TEXT_COLORS } from './textColors'

/** The original print styles, the editor (including custom colors), or a fixed palette. */
export const EXPORT_THEMES = ['current', 'default', ...COLOR_THEMES] as const
export type ExportTheme = (typeof EXPORT_THEMES)[number]

export const PAPER_APPEARANCES = ['white', 'light', 'dark'] as const
export type PaperAppearance = (typeof PAPER_APPEARANCES)[number]

export const paperLook = (paper: PaperAppearance): Look => paper === 'dark' ? 'dark' : 'light'

/** A word processor can omit page backgrounds in print. Keep the ink readable on white. */
export const wordPaper = (paper: PaperAppearance) => paper === 'dark' ? 'light' : paper

export interface EditorColors {
  theme: ColorTheme
  styleColors: StyleColors
}

/** Use the theme currently on screen, even if the two looks use different themes. */
export function editorColors(
  settings: { colorTheme: ColorTheme; darkColorTheme: ColorTheme | null; styleColors: StyleColors },
  dark: boolean
): EditorColors {
  return { theme: themesByLook(settings)[dark ? 'dark' : 'light'], styleColors: settings.styleColors }
}

/** Opaque fills also work for Word shading, which has no alpha. */
function tint(hex: string, opacity: number, paper: string): string {
  return '#' + [1, 3, 5].map((i) => {
    const ink = parseInt(hex.slice(i, i + 2), 16)
    const base = parseInt(paper.slice(i, i + 2), 16)
    return Math.round(ink * opacity + base * (1 - opacity)).toString(16).padStart(2, '0')
  }).join('')
}

/**
 * Shared by PDF, Word and their dialog samples. White paper takes the light
 * inks. A missing emphasis color means to inherit (e.g. bold in a heading).
 */
export function exportColors(choice: ExportTheme, editor?: EditorColors, appearance: PaperAppearance = 'white') {
  if (choice === 'default') return null
  const id = choice === 'current' ? editor?.theme ?? 'stemma' : choice
  const style = choice === 'current' ? editor?.styleColors : undefined
  const look = paperLook(appearance)
  const dark = look === 'dark'
  const theme = lookColors(id, look)
  const ink = { ...theme, ...style?.[look] }
  const paper = appearance === 'white' ? '#ffffff' : theme.surface ?? (dark ? '#232221' : '#ffffff')
  const pattern = appearance !== 'white' && theme['note-pattern'] ? {
    ticks: id === 'blueprint' ? draftingTicks(look) : null,
    background: {
      backgroundImage: theme['note-pattern'],
      backgroundSize: theme['note-pattern-size'],
      backgroundPosition: theme['note-pattern-position'],
      backgroundRepeat: theme['note-pattern-repeat']
    }
  } : null
  const accent = shownStyleColor(id, look, 'accent', style)
  const text = theme.text ?? (dark ? '#e7e4dd' : '#24231f')
  const opacity = style?.[look].highlight
    ? (dark ? 0.32 : 0.45)
    : Number(/,\s*([\d.]+)\)$/.exec(theme.highlight)?.[1] ?? (dark ? 0.28 : 0.4))
  const named: Record<string, string> = {}
  for (const item of TEXT_COLORS) {
    const color = theme['color-' + item.id] ?? item[look]
    named['color-' + item.id] = color
    named['background-' + item.id] = tint(color, 0.22, paper)
  }
  for (const [key, color] of Object.entries(theme)) {
    if (key.startsWith('icon-') || key.startsWith('plot-')) named[key] = color
  }
  return {
    paper, pattern, text, accent, named,
    title: ink['title-color'] ?? text,
    headings: ([1, 2, 3, 4, 5, 6] as const).map((n) => ink[`h${n}-color`] ?? text),
    bold: ink['bold-color'],
    italic: ink['italic-color'],
    math: ink['math-color'],
    link: shownStyleColor(id, look, 'link-color', style),
    highlight: tint(shownStyleColor(id, look, 'highlight', style), opacity, paper),
    muted: theme['text-muted'] ?? (dark ? '#a09c92' : '#6f6c64'),
    rule: theme['border-strong'] ?? (dark ? '#46433f' : '#cfccc4'),
    border: theme.border ?? (dark ? '#33312e' : '#e3e1db'),
    code: tint(accent, dark ? 0.09 : 0.055, paper),
    table: tint(accent, dark ? 0.15 : 0.1, paper)
  }
}

export type ExportColors = ReturnType<typeof exportColors>
