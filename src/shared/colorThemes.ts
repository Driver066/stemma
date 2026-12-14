import type { Label } from './formatting'

/**
 * The color themes of the app. Each gives the CSS variables of styles.css
 * new values, one set for the light look and one for the dark look; which
 * look shows is still the `theme` setting (system, light or dark). The
 * `stemma` theme changes nothing.
 *
 * The palettes of `paper` (Flexoki, by Steph Ango) and `catppuccin`
 * (Catppuccin Latte and Mocha) are MIT-licensed; see THIRD-PARTY-NOTICES.
 * `glacier` follows the colors of the Ice and Mystic variants of the
 * Obsidian theme Fancy-a-Story, picked anew for contrast.
 */

export const COLOR_THEMES = ['stemma', 'glacier', 'paper', 'catppuccin'] as const
export type ColorTheme = (typeof COLOR_THEMES)[number]

export type Look = 'light' | 'dark'

/** CSS variables, by name without the leading dashes. */
type Vars = Record<string, string>

export interface ColorThemeInfo {
  id: ColorTheme
  label: Label
  description: Label
  light: Vars
  dark: Vars
}

/**
 * The colors of a note that the settings can change one by one, as Obsidian's
 * Style Settings plugin does. Each is a CSS variable that the editor, link
 * previews and notebooks read, and that a theme may set too.
 */
export const STYLE_COLORS = [
  'accent',
  'title-color',
  'h1-color',
  'h2-color',
  'h3-color',
  'h4-color',
  'h5-color',
  'h6-color',
  'bold-color',
  'italic-color',
  'math-color',
  'link-color',
  'highlight'
] as const
export type StyleColor = (typeof STYLE_COLORS)[number]

/** Colors chosen in the settings, for each look; a color left out follows the theme. */
export type StyleColors = Record<Look, Partial<Record<StyleColor, string>>>

export const NO_STYLE_COLORS: StyleColors = { light: {}, dark: {} }

const HEX = /^#[0-9a-f]{6}$/i

/** Valid style colors from anything, such as a settings file edited by hand. */
export function normalizeStyleColors(raw: unknown): StyleColors {
  const result: StyleColors = { light: {}, dark: {} }
  if (typeof raw !== 'object' || raw === null) return result
  for (const look of ['light', 'dark'] as const) {
    const colors = (raw as Record<string, unknown>)[look]
    if (typeof colors !== 'object' || colors === null) continue
    for (const key of STYLE_COLORS) {
      const value = (colors as Record<string, unknown>)[key]
      if (typeof value === 'string' && HEX.test(value)) result[look][key] = value.toLowerCase()
    }
  }
  return result
}

const icons = (c: readonly string[]): Vars => {
  const names = ['blue', 'teal', 'yellow', 'orange', 'purple', 'green', 'red', 'pink', 'gray']
  return Object.fromEntries(names.map((name, i) => [`icon-${name}`, c[i]]))
}

const syntax = (comment: string, keyword: string, string: string, number: string, fn: string, type: string): Vars => ({
  'syntax-comment': comment,
  'syntax-keyword': keyword,
  'syntax-string': string,
  'syntax-number': number,
  'syntax-function': fn,
  'syntax-type': type
})

/** The colors that text in a note can be given (textColors.ts), in this theme's hues. */
const textColors = (c: readonly string[]): Vars => {
  const names = ['red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink', 'gray']
  return Object.fromEntries(names.map((name, i) => [`color-${name}`, c[i]]))
}

const headings = (...c: string[]): Vars => Object.fromEntries(c.map((color, i) => [`h${i + 1}-color`, color]))

/** Hues for the 16 colors of terminals and notebook output. */
const ansi = (c: readonly string[]): Vars => Object.fromEntries(c.map((color, i) => [`ansi-${i}`, color]))

/** The six colors that plots draw lines in, in order: blue, red, green, orange, purple, teal. */
const plot = (c: readonly string[]): Vars => Object.fromEntries(c.map((color, i) => [`plot-${i + 1}`, color]))

const SERIF =
  "'Iowan Old Style', Charter, 'Bitstream Charter', 'Source Serif 4', 'Songti SC', 'Source Han Serif SC', 'Noto Serif CJK SC', SimSun, serif"

const flexoki = {
  light: ['#AF3029', '#BC5215', '#AD8301', '#66800B', '#24837B', '#205EA6', '#5E409D', '#A02F6F'],
  dark: ['#D14D41', '#DA702C', '#D0A215', '#879A39', '#3AA99F', '#4385BE', '#8B7EC8', '#CE5D97']
}

const latte = {
  rosewater: '#dc8a78', flamingo: '#dd7878', pink: '#ea76cb', mauve: '#8839ef', red: '#d20f39', maroon: '#e64553',
  peach: '#fe640b', yellow: '#df8e1d', green: '#40a02b', teal: '#179299', sky: '#04a5e5', sapphire: '#209fb5',
  blue: '#1e66f5', lavender: '#7287fd', text: '#4c4f69', subtext1: '#5c5f77', subtext0: '#6c6f85', overlay2: '#7c7f93',
  overlay1: '#8c8fa1', overlay0: '#9ca0b0', surface2: '#acb0be', surface1: '#bcc0cc', surface0: '#ccd0da',
  base: '#eff1f5', mantle: '#e6e9ef', crust: '#dce0e8'
}

const mocha = {
  rosewater: '#f5e0dc', flamingo: '#f2cdcd', pink: '#f5c2e7', mauve: '#cba6f7', red: '#f38ba8', maroon: '#eba0ac',
  peach: '#fab387', yellow: '#f9e2af', green: '#a6e3a1', teal: '#94e2d5', sky: '#89dceb', sapphire: '#74c7ec',
  blue: '#89b4fa', lavender: '#b4befe', text: '#cdd6f4', subtext1: '#bac2de', subtext0: '#a6adc8', overlay2: '#9399b2',
  overlay1: '#7f849c', overlay0: '#6c7086', surface2: '#585b70', surface1: '#45475a', surface0: '#313244',
  base: '#1e1e2e', mantle: '#181825', crust: '#11111b'
}

export const COLOR_THEME_INFO: readonly ColorThemeInfo[] = [
  {
    id: 'stemma',
    label: { en: 'Stemma', zh: 'Stemma' },
    description: { en: 'Neutral warm grays.', zh: '中性的暖灰色。' },
    light: {},
    dark: {}
  },
  {
    id: 'glacier',
    label: { en: 'Glacier and Nebula', zh: '冰川 / 星夜' },
    description: {
      en: 'Pale ice blue by day, deep violet by night, with colored headings, bold and italics.',
      zh: '白天淡青、夜里深紫，标题、粗体、斜体都带颜色。'
    },
    light: {
      chrome: '#d3e5e8',
      surface: '#e7f3f5',
      border: '#c0d5d8',
      'border-strong': '#a0b9bd',
      text: '#083a3f',
      'text-muted': '#497175',
      'text-faint': '#8aa7ab',
      accent: '#0080b8',
      danger: '#b23a3f',
      hover: 'rgba(8, 58, 63, 0.06)',
      active: 'rgba(8, 58, 63, 0.1)',
      selection: 'rgba(31, 158, 173, 0.25)',
      highlight: 'rgba(240, 214, 60, 0.5)',
      banner: '#f1edc4',
      ...syntax('#5f8387', '#57368b', '#0b722c', '#9a6a10', '#2c49a4', '#1e7f86'),
      ...icons(['#2c49a4', '#1f8a96', '#8f7a10', '#a8661a', '#6a44b0', '#0b722c', '#9a474b', '#b0449f', '#5f8387']),
      ...textColors(['#b23a3f', '#a8661a', '#8f7a10', '#0b722c', '#2c49a4', '#6a44b0', '#b0449f', '#5f8387']),
      ...headings('#0b6e7a', '#1f8fa0', '#2c49a4', '#57368b', '#57368b', '#57368b'),
      'title-color': '#083a3f',
      'italic-color': '#8261ed',
      'math-color': '#0d4f57',
      ...plot(['#2c49a4', '#b23a3f', '#0b722c', '#a8661a', '#6a44b0', '#1f8a96'])
    },
    dark: {
      chrome: '#18121d',
      surface: '#110a16',
      border: '#2b2331',
      'border-strong': '#493d51',
      text: '#ead9f2',
      'text-muted': '#a68db0',
      'text-faint': '#6c5a75',
      accent: '#00b3ff',
      'on-accent': '#04131c',
      danger: '#e85879',
      hover: 'rgba(243, 208, 255, 0.06)',
      active: 'rgba(243, 208, 255, 0.1)',
      selection: 'rgba(181, 82, 224, 0.32)',
      highlight: 'rgba(245, 222, 33, 0.25)',
      banner: '#33282a',
      shadow: '0 4px 16px rgba(0, 0, 0, 0.6)',
      ...syntax('#76647f', '#c279f5', '#6bbf75', '#e68f5c', '#8a98f0', '#82c5e6'),
      ...icons(['#8a98f0', '#82c5e6', '#e6cf3a', '#e68f5c', '#c279f5', '#6bbf75', '#e85879', '#eea4f9', '#8e7897']),
      ...textColors(['#e85879', '#e68f5c', '#e6cf3a', '#6bbf75', '#8a98f0', '#c279f5', '#eea4f9', '#8e7897']),
      ...headings('#d8a4ff', '#bc9bff', '#98caff', '#f597b8', '#f597b8', '#f597b8'),
      'title-color': '#f3d0ff',
      'bold-color': '#f64605',
      'italic-color': '#f7f006',
      'math-color': '#d9ccff',
      ...plot(['#8a98f0', '#e85879', '#6bbf75', '#e68f5c', '#c279f5', '#82c5e6'])
    }
  },
  {
    id: 'paper',
    label: { en: 'Paper and Ink', zh: '纸墨' },
    description: {
      en: 'Ink on warm paper in a serif face, closest to the exported PDF. Colors from Flexoki.',
      zh: '米色纸上的墨字，衬线字体，最接近导出的 PDF。配色来自 Flexoki。'
    },
    light: {
      chrome: '#F2F0E5',
      surface: '#FFFCF0',
      border: '#E6E4D9',
      'border-strong': '#CECDC3',
      text: '#100F0F',
      'text-muted': '#6F6E69',
      'text-faint': '#B7B5AC',
      accent: '#205EA6',
      danger: '#AF3029',
      hover: 'rgba(16, 15, 15, 0.05)',
      active: 'rgba(16, 15, 15, 0.09)',
      selection: 'rgba(32, 94, 166, 0.18)',
      highlight: 'rgba(208, 162, 21, 0.32)',
      banner: '#FAEEC6',
      ...syntax('#878580', '#66800B', '#24837B', '#5E409D', '#BC5215', '#AD8301'),
      ...icons(['#205EA6', '#24837B', '#AD8301', '#BC5215', '#5E409D', '#66800B', '#AF3029', '#A02F6F', '#6F6E69']),
      ...textColors([...flexoki.light.slice(0, 4), flexoki.light[5], flexoki.light[6], flexoki.light[7], '#6F6E69']),
      ...headings('#100F0F', '#AF3029', '#100F0F', '#403E3C', '#403E3C', '#403E3C'),
      ...plot([flexoki.light[5], flexoki.light[0], flexoki.light[3], flexoki.light[1], flexoki.light[6], flexoki.light[4]]),
      'font-prose': SERIF
    },
    dark: {
      chrome: '#1C1B1A',
      surface: '#100F0F',
      border: '#282726',
      'border-strong': '#403E3C',
      text: '#CECDC3',
      'text-muted': '#878580',
      'text-faint': '#575653',
      accent: '#4385BE',
      danger: '#D14D41',
      hover: 'rgba(206, 205, 195, 0.06)',
      active: 'rgba(206, 205, 195, 0.1)',
      selection: 'rgba(67, 133, 190, 0.3)',
      highlight: 'rgba(208, 162, 21, 0.28)',
      banner: '#3A2D04',
      ...syntax('#878580', '#879A39', '#3AA99F', '#8B7EC8', '#DA702C', '#D0A215'),
      ...icons(['#4385BE', '#3AA99F', '#D0A215', '#DA702C', '#8B7EC8', '#879A39', '#D14D41', '#CE5D97', '#878580']),
      ...textColors([...flexoki.dark.slice(0, 4), flexoki.dark[5], flexoki.dark[6], flexoki.dark[7], '#878580']),
      ...headings('#E6E4D9', '#D14D41', '#CECDC3', '#B7B5AC', '#B7B5AC', '#B7B5AC'),
      ...plot([flexoki.dark[5], flexoki.dark[0], flexoki.dark[3], flexoki.dark[1], flexoki.dark[6], flexoki.dark[4]]),
      'title-color': '#E6E4D9',
      'font-prose': SERIF
    }
  },
  {
    id: 'catppuccin',
    label: { en: 'Catppuccin', zh: 'Catppuccin' },
    description: {
      en: 'Latte by day and Mocha by night: soft pastels, headings in a rainbow.',
      zh: '白天 Latte、夜里 Mocha：柔和的粉彩，标题按彩虹色分级。'
    },
    light: {
      chrome: latte.mantle,
      surface: latte.base,
      border: latte.surface0,
      'border-strong': latte.surface1,
      text: latte.text,
      'text-muted': latte.subtext0,
      'text-faint': latte.overlay0,
      accent: latte.mauve,
      danger: latte.red,
      hover: 'rgba(76, 79, 105, 0.06)',
      active: 'rgba(76, 79, 105, 0.1)',
      selection: 'rgba(136, 57, 239, 0.18)',
      highlight: 'rgba(223, 142, 29, 0.3)',
      banner: '#f5e6cc',
      ...syntax(latte.overlay2, latte.mauve, latte.green, latte.peach, latte.blue, latte.yellow),
      ...icons([latte.blue, latte.teal, latte.yellow, latte.peach, latte.mauve, latte.green, latte.red, latte.pink, latte.overlay1]),
      ...textColors([latte.red, latte.peach, latte.yellow, latte.green, latte.blue, latte.mauve, latte.pink, latte.overlay2]),
      ...headings(latte.red, latte.peach, latte.green, latte.sapphire, latte.blue, latte.lavender),
      'bold-color': latte.maroon,
      'italic-color': latte.mauve,
      'math-color': latte.blue,
      ...plot([latte.blue, latte.red, latte.green, latte.peach, latte.mauve, latte.teal]),
      ...ansi([
        latte.subtext1, latte.red, latte.green, latte.yellow, latte.blue, latte.pink, latte.teal, latte.surface2,
        latte.surface2, latte.red, latte.green, latte.yellow, latte.blue, latte.pink, latte.teal, latte.subtext0
      ])
    },
    dark: {
      chrome: mocha.mantle,
      surface: mocha.base,
      border: mocha.surface0,
      'border-strong': mocha.surface1,
      text: mocha.text,
      'text-muted': mocha.subtext0,
      'text-faint': mocha.overlay0,
      accent: mocha.mauve,
      'on-accent': mocha.crust,
      danger: mocha.red,
      hover: 'rgba(205, 214, 244, 0.06)',
      active: 'rgba(205, 214, 244, 0.1)',
      selection: 'rgba(203, 166, 247, 0.25)',
      highlight: 'rgba(249, 226, 175, 0.25)',
      banner: '#3a3428',
      ...syntax(mocha.overlay2, mocha.mauve, mocha.green, mocha.peach, mocha.blue, mocha.yellow),
      ...icons([mocha.blue, mocha.teal, mocha.yellow, mocha.peach, mocha.mauve, mocha.green, mocha.red, mocha.pink, mocha.overlay1]),
      ...textColors([mocha.red, mocha.peach, mocha.yellow, mocha.green, mocha.blue, mocha.mauve, mocha.pink, mocha.overlay2]),
      ...headings(mocha.red, mocha.peach, mocha.green, mocha.sapphire, mocha.blue, mocha.lavender),
      'bold-color': mocha.maroon,
      'italic-color': mocha.mauve,
      'math-color': mocha.lavender,
      ...plot([mocha.blue, mocha.red, mocha.green, mocha.peach, mocha.mauve, mocha.teal]),
      ...ansi([
        mocha.surface1, mocha.red, mocha.green, mocha.yellow, mocha.blue, mocha.pink, mocha.teal, mocha.subtext1,
        mocha.surface2, mocha.red, mocha.green, mocha.yellow, mocha.blue, mocha.pink, mocha.teal, mocha.subtext0
      ])
    }
  }
]

export function colorThemeInfo(id: ColorTheme): ColorThemeInfo {
  return COLOR_THEME_INFO.find((theme) => theme.id === id) ?? COLOR_THEME_INFO[0]
}

const declarations = (vars: Vars): string =>
  Object.entries(vars)
    .map(([name, value]) => `--${name}: ${value};`)
    .join(' ')

/**
 * The CSS of a theme with the colors chosen in the settings over it. The
 * page laid out for export to PDF keeps the light colors of styles.css.
 */
export function colorThemeCss(id: ColorTheme, style: StyleColors = NO_STYLE_COLORS): string {
  const theme = colorThemeInfo(id)
  return (['light', 'dark'] as const)
    .map((look) => {
      const vars: Vars = { ...theme[look], ...style[look] }
      // The paper of each look in both, for the structure editor and drawing
      // boards, which can show the other look than the app's.
      if (theme.light.surface) vars['canvas-light'] = theme.light.surface
      if (theme.dark.surface) vars['canvas-dark'] = theme.dark.surface
      if (style[look].accent) {
        // Selections and the color of text on the accent follow a chosen accent.
        vars.selection = `color-mix(in srgb, ${style[look].accent} ${look === 'dark' ? 30 : 20}%, transparent)`
        vars['on-accent'] = readableOn(style[look].accent!)
      }
      if (style[look].highlight) vars.highlight = `color-mix(in srgb, ${style[look].highlight} ${look === 'dark' ? 32 : 45}%, transparent)`
      const body = declarations(vars)
      return body ? `:root[data-theme='${look}']:not(.print-page) { ${body} }` : ''
    })
    .filter(Boolean)
    .join('\n')
}

/** Black or white, whichever reads better on `hex`. */
export function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const linear = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
  // Where black and white have the same contrast with the color.
  return luminance > 0.179 ? '#111111' : '#ffffff'
}

/** The colors of styles.css that the style colors fall back to, for each look. */
const BASE: Record<Look, { text: string; accent: string; highlight: string }> = {
  light: { text: '#24231f', accent: '#3565c9', highlight: '#ffd000' },
  dark: { text: '#e7e4dd', accent: '#7ea4f5', highlight: '#ffd000' }
}

/** A color as #rrggbb, for a color picker; the alpha of rgba() is dropped. */
export function hexColor(value: string): string | null {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase()
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value)
  if (!rgb) return null
  return `#${rgb.slice(1, 4).map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`
}

/**
 * The color a style color has in `look`: the one chosen in the settings, else
 * the theme's, else what it falls back to (the text color for headings,
 * bold, italics and math; the accent for links).
 */
export function shownStyleColor(id: ColorTheme, look: Look, key: StyleColor, style: StyleColors = NO_STYLE_COLORS): string {
  const chosen = style[look][key]
  if (chosen) return chosen
  const theme = colorThemeInfo(id)[look]
  const own = theme[key] && hexColor(theme[key])
  if (own) return own
  const text = hexColor(theme.text ?? '') ?? BASE[look].text
  const accent = hexColor(theme.accent ?? '') ?? BASE[look].accent
  switch (key) {
    case 'accent':
    case 'link-color':
      return style[look].accent ?? accent
    case 'highlight':
      return BASE[look].highlight
    default:
      return text
  }
}
