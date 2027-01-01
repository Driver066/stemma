import type { Label } from './formatting'

/**
 * The color themes of the app. Each gives the CSS variables of styles.css
 * new values, one set for the light look and one for the dark look; which
 * look shows is still the `theme` setting (system, light or dark). The
 * `stemma` theme changes nothing. The light and the dark look can take their
 * colors from different themes (`ThemesByLook`).
 *
 * The palettes of `paper` (Flexoki, by Steph Ango), `catppuccin`
 * (Catppuccin Latte and Mocha) and `rose-pine` (Rosé Pine Dawn and Moon) are
 * MIT-licensed; see THIRD-PARTY-NOTICES. `glacier` follows the colors of the
 * Ice and Mystic variants of the Obsidian theme Fancy-a-Story, picked anew
 * for contrast. The remaining palettes are Stemma's own.
 *
 * Besides colors, a theme can give notes a pattern behind the text:
 * `note-pattern` is a background image. The size, position and repeat
 * of each layer follow the corresponding CSS background properties.
 */

export const COLOR_THEMES = ['stemma', 'glacier', 'paper', 'catppuccin', 'rose-pine', 'graph', 'blueprint', 'porcelain', 'orchard', 'christmas', 'new-year-2027'] as const
export type ColorTheme = (typeof COLOR_THEMES)[number]

export type Look = 'light' | 'dark'

/** CSS variables, by name without the leading dashes. */
type Vars = Record<string, string>

export interface ColorThemeInfo {
  id: ColorTheme
  label: Label
  /** The names of the light and the dark look, for when the looks are picked apart. */
  looks: Record<Look, Label>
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

/** LaTeX source colors are independent of the colors of typeset math in notes. */
export const LATEX_COLORS = [
  'latex-structure', 'latex-environment', 'latex-command', 'latex-math-command',
  'latex-math', 'latex-delimiter', 'latex-reference', 'latex-comment'
] as const
export type LatexColor = (typeof LATEX_COLORS)[number]
export type LatexColors = Record<Look, Partial<Record<LatexColor, string>>>

function latexPalette(
  structure: string, command: string, mathCommand: string, math: string,
  delimiter: string, reference: string, comment: string
): Record<LatexColor, string> {
  return {
    'latex-structure': structure,
    'latex-environment': command,
    'latex-command': command,
    'latex-math-command': mathCommand,
    'latex-math': math,
    'latex-delimiter': delimiter,
    'latex-reference': reference,
    'latex-comment': comment
  }
}

const LATEX_PALETTES: Record<ColorTheme, Record<Look, Record<LatexColor, string>>> = {
  stemma: {
    light: latexPalette('#a23a8f', '#1d7a85', '#2e7d4f', '#6d3c1e', '#2f5fc4', '#aa4758', '#78756e'),
    dark: latexPalette('#d08ad0', '#6fc3cc', '#8dc891', '#e3c1a5', '#8ab4f8', '#d895a1', '#8f8c85')
  },
  glacier: {
    light: latexPalette('#57368b', '#1c777c', '#08704e', '#854f31', '#3559af', '#994669', '#537275'),
    dark: latexPalette('#c279f5', '#82c5e6', '#78d6b0', '#f2c5a5', '#a6afff', '#efa4cc', '#95819f')
  },
  paper: {
    light: latexPalette('#627c0b', '#916e01', '#237e77', '#382857', '#bc5215', '#626153', '#757470'),
    dark: latexPalette('#879a39', '#d0a215', '#3aa99f', '#aca5c6', '#da702c', '#898c7f', '#878580')
  },
  catppuccin: {
    light: latexPalette('#8839ef', '#966012', '#327c23', '#a15737', '#1d62ec', '#ae4573', '#686b7b'),
    dark: latexPalette('#cba6f7', '#f9e2af', '#a6e3a1', '#e4c4bc', '#89b4fa', '#e2acc0', '#9399b2')
  },
  'rose-pine': {
    light: latexPalette('#286983', '#457880', '#9a6115', '#746691', '#a25a6e', '#5b7196', '#6f6b78'),
    dark: latexPalette('#529bb9', '#9ccfd8', '#f6c177', '#d2c2ed', '#ea9a97', '#809bcb', '#928fa4')
  },
  graph: {
    light: latexPalette('#8a3f8f', '#1d7a85', '#2e7d4f', '#6a3f21', '#1b4a8a', '#9e4958', '#67746c'),
    dark: latexPalette('#f5a3c0', '#f6dc6b', '#b9e3a5', '#f1d5b6', '#9fd3f2', '#f5b1a6', '#8b9f96')
  },
  blueprint: {
    light: latexPalette('#633b91', '#06646e', '#196445', '#184d70', '#065c96', '#91431a', '#526879'),
    dark: latexPalette('#e0baff', '#82e1ee', '#9ae6bc', '#bdebff', '#ffd279', '#ffb097', '#9eb9ce')
  },
  porcelain: {
    light: latexPalette('#00695e', '#23627b', '#445e27', '#114a58', '#9a4919', '#8f4261', '#576c69'),
    dark: latexPalette('#81dec4', '#95cae6', '#c4da90', '#ffe0a6', '#ffb885', '#f4aac4', '#b8aa9f')
  },
  christmas: {
    light: latexPalette('#a3304c', '#19654c', '#1d7056', '#195b49', '#275890', '#944b17', '#586b61'),
    dark: latexPalette('#ffa69c', '#9cdebd', '#99d9b1', '#f6d797', '#92cbe8', '#ffd27c', '#b0c8b9')
  },
  'new-year-2027': {
    light: latexPalette('#7e3b86', '#444f95', '#156565', '#6a438a', '#3458a8', '#945016', '#5a6482'),
    dark: latexPalette('#f6a9c0', '#bac4ff', '#9cdacc', '#ffe1a4', '#b1bdff', '#ffd081', '#b1bdd7')
  },
  orchard: {
    light: latexPalette('#924020', '#24635a', '#684287', '#415929', '#86531c', '#903952', '#666453'),
    dark: latexPalette('#c2da91', '#94ded5', '#dbb7ec', '#ffd285', '#ffac86', '#ffabc3', '#bda7a6')
  }
}

export function latexColorsFor(themes: ThemesByLook, look: Look, colors: LatexColors): Record<LatexColor, string> {
  return { ...LATEX_PALETTES[themes[look]][look], ...colors[look] }
}

const HEX = /^#[0-9a-f]{6}$/i

/** Valid style colors from anything, such as a settings file edited by hand. */
export function normalizeStyleColors(raw: unknown): StyleColors {
  return normalizeColors(raw, STYLE_COLORS)
}

export function normalizeLatexColors(raw: unknown): LatexColors {
  return normalizeColors(raw, LATEX_COLORS)
}

function normalizeColors<K extends string>(raw: unknown, keys: readonly K[]): Record<Look, Partial<Record<K, string>>> {
  const result: Record<Look, Partial<Record<K, string>>> = { light: {}, dark: {} }
  if (typeof raw !== 'object' || raw === null) return result
  for (const look of ['light', 'dark'] as const) {
    const colors = (raw as Record<string, unknown>)[look]
    if (typeof colors !== 'object' || colors === null) continue
    for (const key of keys) {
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

const line = (c: string, angle: string): string => `linear-gradient(${angle}, ${c} 1px, transparent 1px)`

/** Graduation marks shared by the editor and the margins of each printed page. */
export function draftingTicks(look: Look) {
  const ink = look === 'dark' ? 'rgba(189, 235, 255, 0.38)' : 'rgba(6, 92, 150, 0.27)'
  // Each tile starts with one full-length tick. Keep the four short ones
  // between long ticks, even in the half-size theme samples.
  const stops = [20, 40, 60, 80].map((p) => {
    const end = `calc(${p}% + 1px)`
    return `transparent ${p}%, ${ink} ${p}% ${end}, transparent ${end}`
  }).join(', ')
  const short = (angle: string): string => `linear-gradient(${angle}, ${stops})`
  const ticks = (angle: string) => [line(ink, angle), short(angle)].join(', ')
  return { side: ticks('180deg'), top: ticks('90deg') }
}

function draftingPaper(look: Look): Vars {
  const { side, top } = draftingTicks(look)
  const left = 'left 5px top 12px'
  const right = 'right 5px top 12px'
  return {
    'note-pattern': [side, side, top].join(', '),
    'note-pattern-size': '12px 100px, 5px 100px, 12px 100px, 5px 100px, 100px 12px, 100px 5px',
    'note-pattern-position': [left, left, right, right, '12px 5px', '12px 5px'].join(', '),
    'note-pattern-repeat': 'repeat-y, repeat-y, repeat-y, repeat-y, repeat-x, repeat-x'
  }
}

/** A grid of lines `minor` apart, darker every fifth line, as on graph paper. */
function grid(color: string, minor: number): Vars {
  const fine = `color-mix(in srgb, ${color} 45%, transparent)`
  return {
    'note-pattern': [line(color, '180deg'), line(color, '90deg'), line(fine, '180deg'), line(fine, '90deg')].join(', '),
    'note-pattern-size': `${minor * 5}px ${minor * 5}px, ${minor * 5}px ${minor * 5}px, ${minor}px ${minor}px, ${minor}px ${minor}px`
  }
}

// The same inks are used for the named colors of plot lines, file icons,
// terminal output, code and colored spans in the themes below.
function studyInks(ink: {
  text: string
  gray: string
  blue: string
  teal: string
  green: string
  red: string
  yellow: string
  orange: string
  purple: string
  pink: string
}): Vars {
  const { blue, teal, yellow, orange, purple, green, red, pink, gray, text } = ink
  const terminal = [gray, red, green, yellow, blue, purple, teal, text]
  return {
    text,
    'text-muted': gray,
    danger: red,
    ...icons([blue, teal, yellow, orange, purple, green, red, pink, gray]),
    ...textColors([red, orange, yellow, green, blue, purple, pink, gray]),
    ...plot([blue, red, green, orange, purple, teal]),
    ...syntax(gray, purple, green, orange, blue, teal),
    ...ansi([...terminal, ...terminal])
  }
}

const BOOK = "'Stemma CJK Noto Serif', 'Source Serif 4 Variable', serif"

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

const dawn = {
  base: '#faf4ed', surface: '#fffaf3', overlay: '#f2e9e1', muted: '#9893a5', subtle: '#797593', text: '#575279',
  love: '#b4637a', gold: '#ea9d34', rose: '#d7827e', pine: '#286983', foam: '#56949f', iris: '#907aa9',
  highlightLow: '#f4ede8', highlightMed: '#dfdad9', highlightHigh: '#cecacd',
  // Not Rosé Pine's: a gold and a green dark enough to read on its paper.
  deepGold: '#b8741a', green: '#3f7f6a'
}

const moon = {
  base: '#232136', surface: '#2a273f', overlay: '#393552', muted: '#6e6a86', subtle: '#908caa', text: '#e0def4',
  love: '#eb6f92', gold: '#f6c177', rose: '#ea9a97', pine: '#3e8fb0', foam: '#9ccfd8', iris: '#c4a7e7',
  highlightLow: '#2a283e', highlightMed: '#44415a', highlightHigh: '#56526e',
  green: '#95c9a8'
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
    looks: { light: { en: 'Stemma', zh: 'Stemma' }, dark: { en: 'Stemma', zh: 'Stemma' } },
    description: { en: 'Neutral warm grays.', zh: '中性的暖灰色。' },
    light: {},
    dark: {}
  },
  {
    id: 'glacier',
    label: { en: 'Glacier and Nebula', zh: '冰川 / 星夜' },
    looks: { light: { en: 'Glacier', zh: '冰川' }, dark: { en: 'Nebula', zh: '星夜' } },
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
      'on-accent': readableOn('#0080b8'),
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
    looks: { light: { en: 'Paper', zh: '纸' }, dark: { en: 'Ink', zh: '墨' } },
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
      'on-accent': readableOn('#4385BE'),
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
    looks: { light: { en: 'Catppuccin Latte', zh: 'Catppuccin Latte' }, dark: { en: 'Catppuccin Mocha', zh: 'Catppuccin Mocha' } },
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
  },
  {
    id: 'rose-pine',
    label: { en: 'Rosé Pine', zh: 'Rosé Pine' },
    looks: { light: { en: 'Rosé Pine Dawn', zh: 'Rosé Pine Dawn' }, dark: { en: 'Rosé Pine Moon', zh: 'Rosé Pine Moon' } },
    description: {
      en: 'Dawn by day and Moon by night: muted rose, pine and gold on soft paper and dusk violet.',
      zh: '白天 Dawn、夜里 Moon：柔和的玫瑰、松绿和金色，衬着米白纸和暮紫。'
    },
    light: {
      chrome: dawn.overlay,
      surface: dawn.base,
      border: dawn.highlightMed,
      'border-strong': dawn.highlightHigh,
      text: dawn.text,
      'text-muted': dawn.subtle,
      'text-faint': dawn.muted,
      accent: dawn.pine,
      danger: dawn.love,
      hover: 'rgba(87, 82, 121, 0.06)',
      active: 'rgba(87, 82, 121, 0.1)',
      selection: 'rgba(144, 122, 169, 0.22)',
      highlight: 'rgba(234, 157, 52, 0.3)',
      banner: '#f6e4cc',
      ...syntax(dawn.muted, dawn.pine, dawn.deepGold, dawn.iris, dawn.love, dawn.foam),
      ...icons([dawn.pine, dawn.foam, dawn.deepGold, dawn.rose, dawn.iris, dawn.green, dawn.love, '#c06c8f', dawn.muted]),
      ...textColors([dawn.love, dawn.rose, dawn.deepGold, dawn.green, dawn.pine, dawn.iris, '#c06c8f', dawn.subtle]),
      ...headings(dawn.iris, dawn.pine, dawn.love, dawn.deepGold, dawn.subtle, dawn.subtle),
      'math-color': dawn.pine,
      ...plot([dawn.pine, dawn.love, dawn.green, dawn.deepGold, dawn.iris, dawn.foam]),
      ...ansi([
        dawn.text, dawn.love, dawn.green, dawn.deepGold, dawn.pine, dawn.iris, dawn.foam, dawn.subtle,
        dawn.subtle, dawn.love, dawn.green, dawn.deepGold, dawn.pine, dawn.iris, dawn.foam, dawn.muted
      ])
    },
    dark: {
      chrome: moon.base,
      surface: moon.surface,
      border: moon.overlay,
      'border-strong': moon.highlightMed,
      text: moon.text,
      'text-muted': moon.subtle,
      'text-faint': moon.muted,
      accent: moon.iris,
      'on-accent': moon.base,
      danger: moon.love,
      hover: 'rgba(224, 222, 244, 0.06)',
      active: 'rgba(224, 222, 244, 0.1)',
      selection: 'rgba(196, 167, 231, 0.25)',
      highlight: 'rgba(246, 193, 119, 0.25)',
      banner: '#3e3446',
      shadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
      ...syntax(moon.muted, moon.pine, moon.gold, moon.iris, moon.rose, moon.foam),
      ...icons([moon.pine, moon.foam, moon.gold, moon.rose, moon.iris, moon.green, moon.love, '#f0a6c8', moon.subtle]),
      ...textColors([moon.love, moon.rose, moon.gold, moon.green, moon.foam, moon.iris, '#f0a6c8', moon.subtle]),
      ...headings(moon.iris, moon.foam, moon.rose, moon.gold, moon.subtle, moon.subtle),
      'math-color': moon.foam,
      ...plot([moon.pine, moon.love, moon.green, moon.gold, moon.iris, moon.foam]),
      ...ansi([
        moon.subtle, moon.love, moon.green, moon.gold, moon.foam, moon.iris, moon.rose, moon.text,
        moon.subtle, moon.love, moon.green, moon.gold, moon.foam, moon.iris, moon.rose, moon.text
      ])
    }
  },
  {
    id: 'graph',
    label: { en: 'Graph and Chalk', zh: '方格纸 / 黑板' },
    looks: { light: { en: 'Graph paper', zh: '方格纸' }, dark: { en: 'Chalkboard', zh: '黑板' } },
    description: {
      en: 'By day, notes on green-ruled graph paper in blue ink; by night, chalk on a dark green board.',
      zh: '白天是淡绿网格的方格纸、蓝墨水；夜里是墨绿黑板上的粉笔字。'
    },
    light: {
      chrome: '#eaf0e6',
      surface: '#fbfcf7',
      border: '#d3dfcf',
      'border-strong': '#b9c9b4',
      text: '#1f2a24',
      'text-muted': '#5c6b62',
      'text-faint': '#9aa89f',
      accent: '#1f7a5a',
      danger: '#c0392b',
      hover: 'rgba(31, 42, 36, 0.05)',
      active: 'rgba(31, 42, 36, 0.09)',
      selection: 'rgba(31, 122, 90, 0.18)',
      highlight: 'rgba(255, 224, 70, 0.55)',
      banner: '#f6efc8',
      ...syntax('#7b8a80', '#8a3f8f', '#2e7d4f', '#b3541e', '#1b4a8a', '#1d7a85'),
      ...icons(['#1b4a8a', '#1d7a85', '#a07a00', '#b3541e', '#7a3f8f', '#1f7a5a', '#c0392b', '#b03a7a', '#6b7a70']),
      ...textColors(['#c0392b', '#b3541e', '#a07a00', '#1f7a5a', '#1b4a8a', '#7a3f8f', '#b03a7a', '#6b7a70']),
      ...headings('#1f2a24', '#1f7a5a', '#1b4a8a', '#5c6b62', '#5c6b62', '#5c6b62'),
      'math-color': '#1b4a8a',
      ...plot(['#1b4a8a', '#c0392b', '#1f7a5a', '#b3541e', '#7a3f8f', '#1d7a85']),
      ...grid('rgba(40, 130, 95, 0.14)', 20)
    },
    dark: {
      chrome: '#1b2a24',
      surface: '#24372f',
      border: '#30463c',
      'border-strong': '#46604f',
      text: '#ecebe2',
      'text-muted': '#a9b5ac',
      'text-faint': '#6f8278',
      accent: '#f6dc6b',
      'on-accent': '#1b2a24',
      danger: '#f28b82',
      hover: 'rgba(236, 235, 226, 0.06)',
      active: 'rgba(236, 235, 226, 0.1)',
      selection: 'rgba(246, 220, 107, 0.22)',
      highlight: 'rgba(246, 220, 107, 0.25)',
      banner: '#3c3a22',
      shadow: '0 4px 16px rgba(0, 0, 0, 0.5)',
      ...syntax('#7f948a', '#f5a3c0', '#b9e3a5', '#f6c08b', '#9fd3f2', '#f6dc6b'),
      ...icons(['#9fd3f2', '#8fd6cc', '#f6dc6b', '#f6c08b', '#d0b4f0', '#b9e3a5', '#f28b82', '#f5a3c0', '#a9b5ac']),
      ...textColors(['#f28b82', '#f6c08b', '#f6dc6b', '#b9e3a5', '#9fd3f2', '#d0b4f0', '#f5a3c0', '#a9b5ac']),
      ...headings('#f6dc6b', '#9fd3f2', '#f5a3c0', '#b9e3a5', '#a9b5ac', '#a9b5ac'),
      'title-color': '#f4f1e4',
      'bold-color': '#ffffff',
      'math-color': '#f4f1e4',
      ...plot(['#9fd3f2', '#f28b82', '#b9e3a5', '#f6c08b', '#d0b4f0', '#8fd6cc']),
      ...ansi([
        '#a9b5ac', '#f28b82', '#b9e3a5', '#f6dc6b', '#9fd3f2', '#f5a3c0', '#8fd6cc', '#ecebe2',
        '#a9b5ac', '#f7a59e', '#cbeebb', '#f9e795', '#bde2f7', '#f8bfd3', '#aee3dc', '#ffffff'
      ]),
      // Chalk dust: faint specks over the board.
      'note-pattern': 'radial-gradient(rgba(255, 255, 255, 0.035) 1px, transparent 1.2px)',
      'note-pattern-size': '5px 5px'
    }
  },
  {
    id: 'blueprint',
    label: { en: 'Tracing Paper and Blueprint', zh: '描图纸 / 蓝晒' },
    looks: { light: { en: 'Tracing Paper', zh: '描图纸' }, dark: { en: 'Blueprint', zh: '蓝晒' } },
    description: {
      en: 'Graphite on tracing paper by day, pale blue lines on Prussian blue by night. Fine ticks run along the edges of notes.',
      zh: '白天是描图纸上的石墨字，夜里是普鲁士蓝底、浅蓝公式。笔记边缘有细刻度。'
    },
    light: {
      chrome: '#e5edf2',
      surface: '#f5f8fa',
      border: '#cedbe4',
      'border-strong': '#a2b8c8',
      'text-faint': '#73899b',
      accent: '#065c96',
      hover: 'rgba(25, 47, 68, 0.055)',
      active: 'rgba(6, 92, 150, 0.11)',
      selection: 'rgba(6, 92, 150, 0.19)',
      highlight: 'rgba(255, 192, 68, 0.4)',
      banner: '#fff0c9',
      ...studyInks({
        text: '#192f44', gray: '#526879', blue: '#065c96', teal: '#06646e', green: '#196445',
        red: '#b03e38', yellow: '#795600', orange: '#a34c12', purple: '#633b91', pink: '#943b6b'
      }),
      ...headings('#192f44', '#184d70', '#065c96', '#06646e', '#526879', '#526879'),
      'math-color': '#184d70',
      ...draftingPaper('light')
    },
    dark: {
      chrome: '#092843',
      surface: '#0e3559',
      border: '#224d70',
      'border-strong': '#466e8d',
      'text-faint': '#789cb9',
      accent: '#ffd279',
      'on-accent': '#092843',
      hover: 'rgba(189, 235, 255, 0.07)',
      active: 'rgba(189, 235, 255, 0.14)',
      selection: 'rgba(130, 212, 255, 0.25)',
      highlight: 'rgba(255, 210, 121, 0.26)',
      banner: '#474336',
      ...studyInks({
        text: '#edf6ff', gray: '#9eb9ce', blue: '#87daff', teal: '#73eee5', green: '#ace8a0',
        red: '#ff9b81', yellow: '#ffe489', orange: '#ffc16c', purple: '#d8b2ff', pink: '#ffb1d9'
      }),
      ...headings('#edf6ff', '#edf6ff', '#bdebff', '#ffd279', '#9eb9ce', '#9eb9ce'),
      'math-color': '#bdebff',
      ...draftingPaper('dark')
    }
  },
  {
    id: 'porcelain',
    label: { en: 'Porcelain and Amber Glass', zh: '白瓷 / 琥珀瓶' },
    looks: { light: { en: 'Porcelain', zh: '白瓷' }, dark: { en: 'Amber Glass', zh: '琥珀瓶' } },
    description: {
      en: 'Celadon, deep green and copper on porcelain by day, mint and warm ivory on amber glass by night.',
      zh: '白天是青瓷色侧栏、孔雀绿标题和白瓷底，夜里是琥珀瓶的深棕、暖白字和薄荷绿。'
    },
    light: {
      chrome: '#e1efea',
      surface: '#fbfcf9',
      border: '#ccded8',
      'border-strong': '#a4c2b9',
      'text-faint': '#708b84',
      accent: '#00695e',
      hover: 'rgba(0, 75, 65, 0.055)',
      active: 'rgba(0, 105, 94, 0.11)',
      selection: 'rgba(0, 135, 120, 0.2)',
      highlight: 'rgba(255, 194, 88, 0.4)',
      banner: '#fbefce',
      ...studyInks({
        text: '#182f2e', gray: '#576c69', blue: '#216184', teal: '#00695e', green: '#467026',
        red: '#af3d37', yellow: '#805e0d', orange: '#9a4919', purple: '#734c91', pink: '#9e3f65'
      }),
      ...headings('#00695e', '#00695e', '#9a4919', '#114a58', '#576c69', '#576c69'),
      'title-color': '#00695e',
      'math-color': '#114a58',
      'italic-color': '#9a4919',
      'font-prose': BOOK
    },
    dark: {
      chrome: '#201a15',
      surface: '#2b2119',
      border: '#473729',
      'border-strong': '#695344',
      'text-faint': '#927e6c',
      accent: '#81dec4',
      'on-accent': '#201a15',
      hover: 'rgba(248, 235, 217, 0.065)',
      active: 'rgba(129, 222, 196, 0.14)',
      selection: 'rgba(129, 222, 196, 0.23)',
      highlight: 'rgba(254, 183, 76, 0.27)',
      banner: '#4b341e',
      ...studyInks({
        text: '#f8ebd9', gray: '#b8aa9f', blue: '#95caef', teal: '#81dec4', green: '#c4da90',
        red: '#ff9385', yellow: '#ffda76', orange: '#ffb071', purple: '#cda9ff', pink: '#f4aac4'
      }),
      ...headings('#81dec4', '#81dec4', '#ffb885', '#ffe0a6', '#b8aa9f', '#b8aa9f'),
      'title-color': '#81dec4',
      'math-color': '#ffe0a6',
      'italic-color': '#ffb885',
      'font-prose': BOOK
    }
  },
  {
    id: 'orchard',
    label: { en: 'Orchard and Fireflies', zh: '果园 / 萤火' },
    looks: { light: { en: 'Orchard', zh: '果园' }, dark: { en: 'Fireflies', zh: '萤火' } },
    description: {
      en: 'Leaf green and apple red on pale wheat by day, honey and pear green on dark cherry by night.',
      zh: '白天是浅麦色纸、叶绿公式和苹果红，夜里是深樱桃色底、蜜黄公式和嫩绿标题。'
    },
    light: {
      chrome: '#f2eddf',
      surface: '#faf7ee',
      border: '#e0dbc7',
      'border-strong': '#c4b99e',
      'text-faint': '#90896f',
      accent: '#924020',
      hover: 'rgba(51, 53, 41, 0.06)',
      active: 'rgba(146, 64, 32, 0.1)',
      selection: 'rgba(151, 167, 76, 0.28)',
      highlight: 'rgba(245, 189, 60, 0.42)',
      banner: '#f6ecc2',
      ...studyInks({
        text: '#333529', gray: '#666453', blue: '#355d99', teal: '#24635a', green: '#4e691e',
        red: '#ac353a', yellow: '#825b09', orange: '#9c4915', purple: '#684287', pink: '#963952'
      }),
      ...headings('#415929', '#415929', '#924020', '#24635a', '#666453', '#666453'),
      'math-color': '#415929',
      'bold-color': '#924020',
      'font-prose': BOOK
    },
    dark: {
      chrome: '#201519',
      surface: '#2b1c20',
      border: '#483137',
      'border-strong': '#715057',
      'text-faint': '#927678',
      accent: '#ffac86',
      'on-accent': '#201519',
      hover: 'rgba(247, 233, 209, 0.065)',
      active: 'rgba(255, 172, 134, 0.14)',
      selection: 'rgba(255, 189, 152, 0.23)',
      highlight: 'rgba(255, 210, 133, 0.27)',
      banner: '#483525',
      ...studyInks({
        text: '#f7e9d1', gray: '#bda7a6', blue: '#a1caff', teal: '#85dacb', green: '#c2da91',
        red: '#ff8d91', yellow: '#ffd285', orange: '#ffac79', purple: '#d3abfa', pink: '#ffabc3'
      }),
      ...headings('#c2da91', '#c2da91', '#ffac86', '#94ded5', '#bda7a6', '#bda7a6'),
      'math-color': '#ffd285',
      'bold-color': '#ffac86',
      'font-prose': BOOK
    }
  },
  {
    id: 'christmas',
    label: { en: 'Christmas', zh: '圣诞' },
    looks: { light: { en: 'First Snow', zh: '初雪' }, dark: { en: 'Pine Night', zh: '松夜' } },
    description: {
      en: 'Holly, stitched edges and strings of lights on cream paper or deep pine.',
      zh: '冬青、缝线和串灯，浅色是初雪里的暖白纸，深色是灯下的松林。'
    },
    light: {
      chrome: '#f2f1e6', surface: '#fffdf6', border: '#dedfd0', 'border-strong': '#b4c2b7',
      'text-faint': '#7a857c', accent: '#aa3042', hover: 'rgba(40, 60, 53, 0.06)',
      active: 'rgba(170, 48, 66, 0.10)', selection: 'rgba(20, 117, 90, 0.22)',
      highlight: 'rgba(244, 186, 68, 0.38)', banner: '#fae4ad',
      ...studyInks({
        text: '#283c35', gray: '#586b61', blue: '#275890', teal: '#19654c', green: '#1d7056',
        red: '#b22f48', yellow: '#835809', orange: '#944b17', purple: '#85426f', pink: '#aa3042'
      }),
      ...headings('#12513e', '#12513e', '#aa3042', '#19654c', '#586b61', '#586b61'),
      ...plot(['#14755a', '#b22f48', '#275890', '#944b17', '#85426f', '#835809']),
      'title-color': '#12513e', 'math-color': '#195b49', 'syntax-keyword': '#a3304c', 'font-prose': BOOK
    },
    dark: {
      chrome: '#102924', surface: '#17342d', border: '#2d4c43', 'border-strong': '#4f7366',
      'text-faint': '#86a79e', accent: '#ff9e98', 'on-accent': '#102924', hover: 'rgba(237, 242, 229, 0.07)',
      active: 'rgba(255, 158, 152, 0.13)', selection: 'rgba(156, 222, 189, 0.22)',
      highlight: 'rgba(255, 210, 110, 0.25)', banner: '#484029',
      ...studyInks({
        text: '#edf2e5', gray: '#b0c8b9', blue: '#92cbe8', teal: '#9cdebd', green: '#99d9b1',
        red: '#ff9893', yellow: '#f6d797', orange: '#ffd27c', purple: '#d7b6fc', pink: '#ffa69c'
      }),
      ...headings('#c6ead0', '#c6ead0', '#ff9e98', '#9cdebd', '#b0c8b9', '#b0c8b9'),
      ...plot(['#83d9b7', '#ff9893', '#92cbe8', '#ffd27c', '#d7b6fc', '#f6d797']),
      'title-color': '#c6ead0', 'math-color': '#f6d797', 'syntax-keyword': '#ffa69c', 'font-prose': BOOK
    }
  },
  {
    id: 'new-year-2027',
    label: { en: 'New Year 2027', zh: '新年 2027' },
    looks: { light: { en: 'Daybreak', zh: '晨光' }, dark: { en: 'Midnight', zh: '零点' } },
    description: {
      en: 'Clock faces and fireworks in violet morning light or gold on midnight blue.',
      zh: '浅紫晨光或午夜蓝，金色星芒、时钟刻度和跨年烟花。'
    },
    light: {
      chrome: '#eceefa', surface: '#fcfbff', border: '#dadced', 'border-strong': '#b9bfd8',
      'text-faint': '#7f859d', accent: '#945016', hover: 'rgba(32, 40, 75, 0.06)',
      active: 'rgba(148, 80, 22, 0.10)', selection: 'rgba(92, 88, 181, 0.23)',
      highlight: 'rgba(255, 185, 93, 0.35)', banner: '#ffe5bc',
      ...studyInks({
        text: '#20284b', gray: '#5a6482', blue: '#3458a8', teal: '#444f95', green: '#156565',
        red: '#b23651', yellow: '#855300', orange: '#9c4f13', purple: '#7e3b86', pink: '#984573'
      }),
      ...headings('#3b4787', '#3b4787', '#945016', '#444f95', '#5a6482', '#5a6482'),
      ...plot(['#5358b3', '#af531a', '#156565', '#b23651', '#7e3b86', '#855300']),
      'title-color': '#3b4787', 'math-color': '#6a438a', 'font-prose': BOOK
    },
    dark: {
      chrome: '#111a32', surface: '#182442', border: '#303e5e', 'border-strong': '#53607e',
      'text-faint': '#8794b5', accent: '#ffd081', 'on-accent': '#111a32', hover: 'rgba(236, 239, 250, 0.07)',
      active: 'rgba(255, 208, 129, 0.12)', selection: 'rgba(164, 175, 255, 0.26)',
      highlight: 'rgba(255, 205, 119, 0.26)', banner: '#47372d',
      ...studyInks({
        text: '#eceffa', gray: '#b1bdd7', blue: '#b1bdff', teal: '#bac4ff', green: '#9cdacc',
        red: '#ff9991', yellow: '#ffcb77', orange: '#ffcb88', purple: '#d2b6ff', pink: '#f6a9c0'
      }),
      ...headings('#ffdc98', '#ffdc98', '#b1bdff', '#bac4ff', '#b1bdd7', '#b1bdd7'),
      ...plot(['#ffcb77', '#a4afff', '#9cdacc', '#ff9991', '#d2b6ff', '#f6a9c0']),
      'title-color': '#ffdc98', 'math-color': '#ffe1a4', 'syntax-keyword': '#f6a9c0', 'font-prose': BOOK
    }
  }
]

export function colorThemeInfo(id: ColorTheme): ColorThemeInfo {
  return COLOR_THEME_INFO.find((theme) => theme.id === id) ?? COLOR_THEME_INFO[0]
}

/** The theme whose colors each look takes. */
export type ThemesByLook = Record<Look, ColorTheme>

/** The themes of the two looks, from the settings `colorTheme` and `darkColorTheme`. */
export function themesByLook(settings: { colorTheme: ColorTheme; darkColorTheme: ColorTheme | null }): ThemesByLook {
  return { light: settings.colorTheme, dark: settings.darkColorTheme ?? settings.colorTheme }
}

const byLook = (themes: ColorTheme | ThemesByLook): ThemesByLook =>
  typeof themes === 'string' ? { light: themes, dark: themes } : themes

/** The colors of `look`, from the theme that look takes them from. */
export function lookColors(themes: ColorTheme | ThemesByLook, look: Look): Vars {
  return colorThemeInfo(byLook(themes)[look])[look]
}

const declarations = (vars: Vars): string =>
  Object.entries(vars)
    .map(([name, value]) => `--${name}: ${value};`)
    .join(' ')

/**
 * The CSS of a theme with the colors chosen in the settings over it. The
 * print page gets its colors separately from the export dialog.
 */
export function colorThemeCss(themes: ColorTheme | ThemesByLook, style: StyleColors = NO_STYLE_COLORS, latex?: LatexColors): string {
  const light = lookColors(themes, 'light')
  const dark = lookColors(themes, 'dark')
  return (['light', 'dark'] as const)
    .map((look) => {
      const vars: Vars = { ...(look === 'light' ? light : dark), ...style[look] }
      if (latex) Object.assign(vars, latexColorsFor(byLook(themes), look, latex))
      // The paper of each look in both, for the structure editor and drawing
      // boards, which can show the other look than the app's.
      if (light.surface) vars['canvas-light'] = light.surface
      if (dark.surface) vars['canvas-dark'] = dark.surface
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

/** Use dark ink on pale accents, black on mid-tones where near-black falls below 4.5:1. */
export function readableOn(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
  const linear = (c: number): number => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)
  if (luminance <= 1.05 / 4.5 - 0.05) return '#ffffff'
  return (luminance + 0.05) / (linear(17 / 255) + 0.05) >= 4.5 ? '#111111' : '#000000'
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
export function shownStyleColor(
  themes: ColorTheme | ThemesByLook,
  look: Look,
  key: StyleColor,
  style: StyleColors = NO_STYLE_COLORS
): string {
  const chosen = style[look][key]
  if (chosen) return chosen
  const theme = lookColors(themes, look)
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
