import type { Label } from './formatting'

/**
 * The colors that text in a note can be given from the menus. Each is
 * written as `<span style="color: var(--color-red)">…</span>`: the name of
 * a variable rather than a fixed color, so that it reads well on the light
 * and the dark look alike (Obsidian's themes name their colors the same
 * way). Print themes can override the shades, and LaTeX takes the light one.
 */

export interface TextColor {
  id: string
  label: Label
  /** On a light page, including the default PDF and LaTeX. */
  light: string
  /** On the dark look. */
  dark: string
}

export const TEXT_COLORS: readonly TextColor[] = [
  { id: 'red', label: { en: 'Red', zh: '红色' }, light: '#d0312d', dark: '#ff6b6b' },
  { id: 'orange', label: { en: 'Orange', zh: '橙色' }, light: '#b85600', dark: '#f5a35c' },
  { id: 'yellow', label: { en: 'Yellow', zh: '黄色' }, light: '#8f6b00', dark: '#e8c547' },
  { id: 'green', label: { en: 'Green', zh: '绿色' }, light: '#1e7f3c', dark: '#5fd283' },
  { id: 'blue', label: { en: 'Blue', zh: '蓝色' }, light: '#1565c0', dark: '#64a8ff' },
  { id: 'purple', label: { en: 'Purple', zh: '紫色' }, light: '#7444d4', dark: '#b597ff' },
  { id: 'pink', label: { en: 'Pink', zh: '粉色' }, light: '#c2287a', dark: '#f48cc4' },
  { id: 'gray', label: { en: 'Gray', zh: '灰色' }, light: '#6b6b6b', dark: '#a0a0a0' }
]

/** The CSS that a color of the list is written with in a note. */
export const textColorValue = (id: string, background = false): string => `var(--${background ? 'background' : 'color'}-${id})`

/** The tag that starts text of a color of the list. */
export const textColorOpen = (id: string, background = false): string =>
  `<span style="${background ? 'background-color' : 'color'}: ${textColorValue(id, background)}">`

export const TEXT_COLOR_CLOSE = '</span>'

/**
 * The tag `<span style="color: …">` alone, with nothing else in its style,
 * that a color from the menus is written with. Group 2 is the color.
 */
export const COLOR_SPAN_OPEN = /^<span\s+style\s*=\s*(["'])\s*color\s*:\s*([^"';]+?)\s*;?\s*\1\s*>$/i
export const BACKGROUND_SPAN_OPEN = /^<span\s+style\s*=\s*(["'])\s*background-color\s*:\s*([^"';]+?)\s*;?\s*\1\s*>$/i

/** Which color of the list a CSS color stands for, if any. */
export function textColorOf(value: string): TextColor | null {
  const name = /^var\(\s*--color-([\w-]+)\s*\)$/i.exec(value.trim())?.[1]?.toLowerCase()
  return TEXT_COLORS.find((color) => color.id === name) ?? null
}

export function backgroundHex(hex: string, dark = false): string {
  // Mix the ink with the page, keeping enough contrast for the text on top.
  const channels = hex.slice(1).match(/../g)!
  return '#' + channels.map((part) => Math.round(Number.parseInt(part, 16) * 0.22 + (dark ? 30 : 255) * 0.78).toString(16).padStart(2, '0')).join('')
}

/**
 * The print stylesheet starts with the light shades. The chosen export
 * theme sets its own variables on the article.
 */
export function textColorCss(): string {
  const vars = (shade: 'light' | 'dark'): string => TEXT_COLORS.map((color) =>
    `--color-${color.id}: ${color[shade]}; --background-${color.id}: ${backgroundHex(color[shade], shade === 'dark')};`
  ).join(' ')
  return [
    `:root { ${vars('light')} }`,
    `:root[data-theme='dark']:not(.print-page) { ${vars('dark')} }`
  ].join('\n')
}
