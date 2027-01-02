import type { Label } from './formatting'

/**
 * The fonts that the settings offer for notes and code. Those marked
 * `bundled` come with the app (renderer/src/fonts.css); the others are the
 * system's own, with stand-ins for each system. `theme` keeps the color
 * theme's choice (Paper and Ink sets a serif), or the system's.
 */

export interface FontChoice {
  id: string
  label: Label
  /** The CSS font-family list, without a generic family at the end. */
  stack: string
  bundled?: boolean
}

const THEME: FontChoice = { id: 'theme', label: { en: 'From the theme', zh: '跟随主题' }, stack: '' }

// One file, separate CSS ranges so a choice in either row leaves the other alone.
const RILL = { id: 'stemma-rill', label: { en: 'Stemma Rill (Beta · NC)', zh: '微弧 Rill（Beta · NC）' }, bundled: true }
const RILL_LATIN = "'Stemma Rill Latin'"
const RILL_HAN = "'Stemma CJK Rill'"

/** For the Latin letters of a note. */
export const LATIN_FONTS: readonly FontChoice[] = [
  THEME,
  { id: 'system', label: { en: 'System', zh: '系统字体' }, stack: "system-ui, -apple-system, 'Segoe UI'" },
  { ...RILL, stack: RILL_LATIN },
  { id: 'inter', label: { en: 'Inter', zh: 'Inter' }, stack: "'Inter Variable'", bundled: true },
  { id: 'atkinson-hyperlegible-next', label: { en: 'Atkinson Hyperlegible Next', zh: 'Atkinson Hyperlegible Next' }, stack: "'Atkinson Hyperlegible Next Variable'", bundled: true },
  { id: 'ibm-plex-sans', label: { en: 'IBM Plex Sans', zh: 'IBM Plex Sans' }, stack: "'IBM Plex Sans Variable'", bundled: true },
  { id: 'source-sans-3', label: { en: 'Source Sans 3', zh: 'Source Sans 3' }, stack: "'Source Sans 3 Variable'", bundled: true },
  { id: 'source-serif', label: { en: 'Source Serif 4', zh: 'Source Serif 4（衬线）' }, stack: "'Source Serif 4 Variable'", bundled: true },
  { id: 'literata', label: { en: 'Literata', zh: 'Literata（衬线）' }, stack: "'Literata Variable'", bundled: true },
  { id: 'system-serif', label: { en: 'System serif', zh: '系统衬线' }, stack: "'Iowan Old Style', 'New York', Charter, Georgia, 'Times New Roman'" }
]

/**
 * For the Chinese characters of a note. Each name is a font
 * that has only Chinese characters and punctuation, so that it can go first
 * in a font list and leave Latin letters to the fonts after it.
 */
export const CJK_FONTS: readonly FontChoice[] = [
  THEME,
  { id: 'system', label: { en: 'System', zh: '系统字体（苹方、微软雅黑）' }, stack: "'Stemma CJK System'" },
  { ...RILL, stack: RILL_HAN },
  { id: 'noto-sans', label: { en: 'Source Han Sans (Noto Sans SC)', zh: '思源黑体' }, stack: "'Stemma CJK Noto Sans'", bundled: true },
  { id: 'noto-serif', label: { en: 'Source Han Serif (Noto Serif SC)', zh: '思源宋体' }, stack: "'Stemma CJK Noto Serif'", bundled: true },
  { id: 'wenkai', label: { en: 'LXGW WenKai', zh: '霞鹜文楷' }, stack: "'Stemma CJK WenKai'", bundled: true },
  { id: 'songti', label: { en: 'System Song', zh: '系统宋体' }, stack: "'Stemma CJK Songti'" },
  { id: 'kaiti', label: { en: 'System Kai', zh: '系统楷体' }, stack: "'Stemma CJK Kaiti'" }
]

/** For the headings and the title of a note; `text` is the font of the text. */
export const HEADING_FONTS: readonly FontChoice[] = [
  { id: 'text', label: { en: 'Same as the text', zh: '和正文一样' }, stack: '' },
  { ...RILL, stack: RILL_HAN + ', ' + RILL_LATIN },
  { id: 'smiley', label: { en: 'Smiley Sans', zh: '得意黑' }, stack: "'Smiley Sans'", bundled: true },
  { id: 'noto-sans', label: { en: 'Source Han Sans', zh: '思源黑体' }, stack: "'Stemma CJK Noto Sans', 'Inter Variable'", bundled: true },
  { id: 'noto-serif', label: { en: 'Source Han Serif', zh: '思源宋体' }, stack: "'Stemma CJK Noto Serif', 'Source Serif 4 Variable'", bundled: true },
  { id: 'wenkai', label: { en: 'LXGW WenKai', zh: '霞鹜文楷' }, stack: "'LXGW WenKai'", bundled: true }
]

/** For code, in code files and in notes. */
export const CODE_FONTS: readonly FontChoice[] = [
  THEME,
  { id: 'stemma-mono', label: { en: 'Stemma Mono (Beta · NC)', zh: 'Stemma Mono（Beta · NC）' }, stack: "'Stemma Mono'", bundled: true },
  { id: 'jetbrains-mono', label: { en: 'JetBrains Mono', zh: 'JetBrains Mono' }, stack: "'JetBrains Mono Variable'", bundled: true },
  { id: 'fira-code', label: { en: 'Fira Code', zh: 'Fira Code' }, stack: "'Fira Code Variable'", bundled: true },
  { id: 'cascadia-code', label: { en: 'Cascadia Code', zh: 'Cascadia Code' }, stack: "'Cascadia Code Variable'", bundled: true },
  { id: 'source-code-pro', label: { en: 'Source Code Pro', zh: 'Source Code Pro' }, stack: "'Source Code Pro Variable'", bundled: true },
  { id: 'maple-mono', label: { en: 'Maple Mono', zh: 'Maple Mono（圆角）' }, stack: "'Maple Mono'", bundled: true }
]

export interface FontSettings {
  latin: string
  cjk: string
  heading: string
  code: string
}

export const DEFAULT_FONTS: FontSettings = { latin: 'theme', cjk: 'theme', heading: 'text', code: 'theme' }

export const FONT_PRESETS = [
  { id: 'theme', label: THEME.label, fonts: DEFAULT_FONTS },
  {
    id: 'stemma', label: { en: 'Stemma (Beta · NC)', zh: 'Stemma（Beta · NC）' },
    fonts: { latin: 'stemma-rill', cjk: 'stemma-rill', heading: 'stemma-rill', code: 'stemma-mono' }
  },
  {
    id: 'flight', label: { en: 'Flight', zh: '航迹' },
    fonts: { latin: 'source-serif', cjk: 'noto-sans', heading: 'noto-serif', code: 'jetbrains-mono' }
  },
  {
    id: 'folio', label: { en: 'Folio', zh: '纸本' },
    fonts: { latin: 'literata', cjk: 'noto-serif', heading: 'noto-sans', code: 'source-code-pro' }
  },
  {
    id: 'field-notes', label: { en: 'Field Notes', zh: '手记' },
    fonts: { latin: 'inter', cjk: 'wenkai', heading: 'text', code: 'maple-mono' }
  }
] as const

/** A preset is a shortcut for four editable choices. Only those choices are saved. */
export function fontPresetId({ latin, cjk, heading, code }: FontSettings): string {
  return FONT_PRESETS.find(({ fonts }) =>
    fonts.latin === latin && fonts.cjk === cjk && fonts.heading === heading && fonts.code === code
  )?.id ?? 'custom'
}

const ids = (list: readonly FontChoice[]): string[] => list.map((font) => font.id)

/** Valid font settings from anything; an unknown font falls back to the default. */
export function normalizeFonts(raw: unknown): FontSettings {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const pick = (list: readonly FontChoice[], value: unknown, fallback: string): string =>
    typeof value === 'string' && ids(list).includes(value) ? value : fallback
  return {
    latin: pick(LATIN_FONTS, input.latin, DEFAULT_FONTS.latin),
    cjk: pick(CJK_FONTS, input.cjk, DEFAULT_FONTS.cjk),
    heading: pick(HEADING_FONTS, input.heading, DEFAULT_FONTS.heading),
    code: pick(CODE_FONTS, input.code, DEFAULT_FONTS.code)
  }
}

/** The fonts of styles.css, which a theme may change. */
export const DEFAULT_PROSE_STACK = "system-ui, -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif"
export const DEFAULT_MONO_STACK = "ui-monospace, 'SF Mono', Menlo, Consolas, 'Liberation Mono', monospace"

const stackOf = (list: readonly FontChoice[], id: string): string => list.find((font) => font.id === id)?.stack ?? ''

/**
 * The CSS font lists for the font variables, from the settings and the
 * theme's own (`themeProse`, `themeMono`), or null for a variable that the
 * settings leave to the theme. The Chinese font goes first: it has only
 * Chinese characters, and the Latin letters fall through to the fonts after.
 */
export function fontStacks(
  fonts: FontSettings,
  themeProse: string = DEFAULT_PROSE_STACK,
  themeMono: string = DEFAULT_MONO_STACK
): { prose: string | null; heading: string | null; mono: string | null } {
  const cjk = fonts.cjk === 'theme' ? [] : [stackOf(CJK_FONTS, fonts.cjk)]
  const latin = fonts.latin === 'theme' ? [] : [stackOf(LATIN_FONTS, fonts.latin)]
  const prose = cjk.length || latin.length ? [...cjk, ...latin, themeProse].join(', ') : null
  const heading = fonts.heading === 'text' ? null : `${stackOf(HEADING_FONTS, fonts.heading)}, var(--font-prose)`
  const mono = fonts.code === 'theme' && !cjk.length ? null : [...(fonts.code === 'theme' ? [] : [stackOf(CODE_FONTS, fonts.code)]), ...cjk, themeMono].join(', ')
  return { prose, heading, mono }
}
