import { EQUATION_NUMBERING_CHOICES } from './equations'
import type { EquationNumbering } from './equations'
import { VECTOR_NOTATIONS } from './formulas/model'
import type { VectorNotation } from './formulas/model'

/**
 * User settings. They are stored by the main process in one JSON file and
 * edited on the settings screen.
 */

import { TEX_ENGINES, TEX_TOOLS } from './latex'
import type { TexEngine, TexTool } from './latex'
import { normalizeCustomCallouts } from './calloutTypes'
import type { CustomCallout } from './calloutTypes'
import { DEFAULT_PDF_EXPORT, normalizePdfExport } from './pdfExport'
import type { PdfExportOptions } from './pdfExport'
import { DEFAULT_TEX_PROFILES, normalizeTexProfiles } from './texProfiles'
import type { TexProfile } from './texProfiles'
import { SEARCH_ENGINES } from './browser'
import { COLOR_THEMES, NO_STYLE_COLORS, normalizeLatexColors, normalizeStyleColors } from './colorThemes'
import type { ColorTheme, LatexColors, StyleColors } from './colorThemes'
import { DEFAULT_FONTS, normalizeFonts } from './fonts'
import type { FontSettings } from './fonts'
import type { SearchEngine } from './browser'
import { OCR_ENGINE_CHOICES, OCR_MODES } from './formulaOcr'
import type { OcrEngineChoice, OcrMode } from './formulaOcr'
import { VALUE_SCOPES } from './check/scope'
import { DEFAULT_PANEL_LAYOUT, normalizePanelLayout } from './panels'
import { DEFAULT_FORMAT_BAR_LAYOUTS, normalizeLayouts } from './formatBarLayout'
import type { FormatBarLayouts } from './formatBarLayout'
import type { PanelLayout } from './panels'
import type { ValueScope } from './check/scope'
import { normalizeRules, normalizeWords } from './spell/prose'
import { DEFAULT_HISTORY_KINDS, normalizeHistoryKinds } from './historyKinds'
import type { HistoryKind } from './historyKinds'
import { WORD_COUNT_SKIPS } from './wordCount'

/**
 * How a Markdown note is shown. Each reading mode reuses an editing style.
 *
 * - `live`: formatted as you type; markers such as `**` hide when the cursor is elsewhere.
 * - `live-marks`: formatted as you type; markers always stay visible.
 * - `source-highlight`: plain source in a fixed-width font, with syntax colors.
 * - `source`: plain source with no styling at all.
 */
const EDITABLE_MODES = ['live', 'live-marks', 'source-highlight', 'source'] as const
export type EditingStyle = (typeof EDITABLE_MODES)[number]
export const EDITING_MODES = [...EDITABLE_MODES, 'read', 'read-source-highlight', 'read-source'] as const
export type EditingMode = (typeof EDITING_MODES)[number]

export function editingStyle(mode: EditingMode): EditingStyle {
  switch (mode) {
    case 'read': return 'live'
    case 'read-source-highlight': return 'source-highlight'
    case 'read-source': return 'source'
    default: return mode
  }
}

export function isReadingMode(mode: EditingMode): boolean {
  return editingStyle(mode) !== mode
}

/**
 * When a link shows a preview of what it leads to: while the mouse is over
 * it and Cmd (Ctrl on Windows and Linux) is held, as in Obsidian; on hover
 * alone; or never.
 */
export const LINK_PREVIEW_CHOICES = ['modifier', 'hover', 'off'] as const
export type LinkPreview = (typeof LINK_PREVIEW_CHOICES)[number]

/**
 * How much of the text focus mode leaves at full strength around the
 * cursor: its line; its block (a paragraph, a list item, a callout, a block
 * of math or code; in code, its function or class); or its section (the
 * text under its heading; in code, its outermost class or function).
 */
export const FOCUS_UNITS = ['line', 'block', 'section'] as const
export type FocusUnit = (typeof FOCUS_UNITS)[number]

/**
 * How much the app moves: the small marks of something done (a result
 * written, a step put right, a save, a run) and the timer's particles.
 * `system` is `full` unless the system asks to reduce motion, when it is
 * `reduced`: colours change without anything moving. `off` changes
 * nothing that it would not change without them.
 */
export const MOTION_CHOICES = ['system', 'full', 'reduced', 'off'] as const
export type MotionChoice = (typeof MOTION_CHOICES)[number]

/**
 * The quick-capture key at first, T for task: free in the usual apps, and
 * not Stemma's own Shift+Cmd+Space (a call's parameters) nor the Mac's
 * Ctrl+Opt+Space (the next input source).
 */
export const DEFAULT_QUICK_CAPTURE_KEY = 'CommandOrControl+Alt+Shift+T'

/** What the pomodoro timer draws of the focus sessions finished: trees, squares as on a calendar, or neither. */
export const TIMER_GARDENS = ['forest', 'squares', 'off'] as const
export type TimerGarden = (typeof TIMER_GARDENS)[number]

/** The unit after `unit`, from section back to line. */
export function nextFocusUnit(unit: FocusUnit): FocusUnit {
  return FOCUS_UNITS[(FOCUS_UNITS.indexOf(unit) + 1) % FOCUS_UNITS.length]
}

export const LANGUAGE_CHOICES = ['system', 'en', 'zh-CN'] as const
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number]

/**
 * The look of the app: following the system's light or dark appearance, or
 * always one of them. The colors of each look come from the color theme.
 */
export const THEME_CHOICES = ['system', 'light', 'dark'] as const
export type ThemeChoice = (typeof THEME_CHOICES)[number]

/** The kinds of English that the spelling check knows. */
export const SPELL_DIALECTS = ['american', 'british', 'canadian', 'australian', 'indian'] as const
export type SpellDialect = (typeof SPELL_DIALECTS)[number]

/** What formats Python: the first of ruff and black that is installed, or one of them. */
export const PYTHON_FORMATTERS = ['auto', 'ruff', 'black'] as const
export type PythonFormatter = (typeof PYTHON_FORMATTERS)[number]

export const FONT_SIZE = { min: 12, max: 24, default: 16 } as const
export const WENKAI_BOLD_STROKE = { min: 0, max: 0.05, step: 0.001, default: 0.025 } as const

/**
 * How wide the tabs above the editor are: each as wide as its whole name
 * (`full`), or narrower as more are open, down to a short name (`shrink`).
 */
export const TAB_WIDTH_CHOICES = ['shrink', 'full'] as const
export type TabWidth = (typeof TAB_WIDTH_CHOICES)[number]

/**
 * How wide the text of a note is: `readable`, a comfortable measure in the
 * middle, or a percentage of the width the editor has.
 */
export type NoteWidth = 'readable' | number

export const NOTE_WIDTH = { min: 40, max: 100, readable: '46rem' } as const

/**
 * The color shown on the settings screen while `matchColor` is not set. The
 * real default differs a little between the light and the dark look.
 */
export const DEFAULT_MATCH_COLOR = '#5fbf6a'

/** The options for compiling C++ that come with the app. */
export const DEFAULT_CPP_FLAGS = '-std=c++17 -O2 -Wall'
export const DEFAULT_C_FLAGS = '-std=c17 -O2 -Wall'

export { VECTOR_NOTATIONS, VALUE_SCOPES }
export type { VectorNotation, ValueScope }

/** The longest text accepted for a command or for compiler options. */
const MAX_COMMAND_LENGTH = 1000

/** Optional styling shared by the light and dark looks. */
export const THEME_DECORATIONS = [
  'themeCallouts',
  'themeTitle',
  'themeHeadings',
  'themePaper',
  'themeTabs',
  'themeOutline',
  'themeDrafts',
  'themeNotebook',
  'themeCode',
  'themeManual',
  'themeWelcome'
] as const

export interface Settings {
  /** The mode a note opens in. Switching mode in a tab is not remembered. */
  editingMode: EditingMode
  /** Independent from the default for Markdown files. */
  notebookMode: EditingMode
  /** Interface language; `system` follows the first preferred system language. */
  language: LanguageChoice
  /** Light or dark look; `system` follows the system's appearance. */
  theme: ThemeChoice
  /** Optional workspace illustrations. None affect file contents. */
  sidebarIllustration: boolean
  noteFooter: boolean
  noteCornerMotion: boolean
  noteCorner: boolean
  sidebarMotion: boolean
  noteFooterMotion: boolean
  themeCallouts: boolean
  themeTitle: boolean
  themeHeadings: boolean
  themePaper: boolean
  themeTabs: boolean
  themeOutline: boolean
  themeDrafts: boolean
  themeNotebook: boolean
  themeCode: boolean
  themeManual: boolean
  themeWelcome: boolean
  codeNavigator: boolean
  /**
   * The colors of the app: in both looks, or only in the light look when
   * `darkColorTheme` picks another for the dark look.
   */
  colorTheme: ColorTheme
  /** The colors of the dark look, when they differ from `colorTheme`; null keeps the same theme in both looks. */
  darkColorTheme: ColorTheme | null
  /** Colors of notes chosen one by one, over the theme's (headings, bold, math…). */
  styleColors: StyleColors
  /** Highlighting in LaTeX source files, separately for each look. */
  latexColors: LatexColors
  /** The fonts of notes and code (shared/fonts.ts). */
  fonts: FontSettings
  /** Extra stroke width in em for bold Chinese characters in LXGW WenKai. */
  wenkaiBoldStroke: number
  /** Size of the text in notes, in pixels. Code is shown slightly smaller. */
  fontSize: number
  /** How wide the text of a note is. */
  noteWidth: NoteWidth
  /** Whether a note shows its file name as a title above the text. */
  inlineTitle: boolean
  /** Omit the extra file name when the note already starts with the same heading. */
  mergeMatchingTitle: boolean
  /** Whether notes show line numbers. Code always does. */
  noteLineNumbers: boolean
  /** Whether links to a renamed or moved file are changed to follow it. */
  updateLinks: boolean
  /** Open files dragged from the tree in tabs and splits. Off inserts links in notes. */
  openOnFileDrop: boolean
  /** Whether a strip of buttons for common syntax shows beside notes and LaTeX files. */
  formatBar: boolean
  /** Whether a note or LaTeX file shows the path of headings above the line at the top while it is scrolled. */
  headingPath: boolean
  /** Whether typing a quote in the text of a note adds the closing one. Math and LaTeX files never pair quotes; code blocks pair them as code does. */
  pairQuotes: boolean
  /** Whether the text away from the cursor is dimmed, so that only the part being written stands out. */
  focusMode: boolean
  /** How much around the cursor focus mode leaves bright. */
  focusUnit: FocusUnit
  /** Whether, in focus mode, the line of the cursor is kept in the middle of the editor while typing. */
  typewriterScroll: boolean
  /** Whether Cmd+S also puts spaces between Chinese and Latin text in a note. */
  cjkSpacingOnSave: boolean
  /** The buttons of the format bar of notes and of LaTeX files, in order; null for a bar as it comes. */
  formatBarLayout: FormatBarLayouts
  /** Which panels the left and right bars hold, in which order, and which are hidden. */
  panelLayout: PanelLayout
  /**
   * Folders and files the search box leaves out, one per line: a path, a
   * pattern with `*`, or a regular expression between slashes. The vault's
   * own "Excluded files" from Obsidian are left out too.
   */
  searchExclude: string
  /** When a link shows a preview of the note or picture it leads to. */
  linkPreview: LinkPreview
  /**
   * The color that marks other occurrences of the selected text, as
   * `#rrggbb`. Null uses the color that comes with the light or dark look.
   */
  matchColor: string | null
  /**
   * Whether typing in the math of a note expands snippets, such as `sr`
   * into `^{2}`, and Tab moves on through a formula.
   */
  mathSnippets: boolean
  /** Whether the working in the math of a note is checked step by step, and steps that look wrong are marked. */
  checkSteps: boolean
  /**
   * The user's own math commands, written as in a LaTeX preamble with
   * `\newcommand` and `\DeclareMathOperator`. Notes typeset them, the
   * step check reads what they stand for, and an export to LaTeX writes
   * them in its preamble.
   */
  mathMacros: string
  /** Whether the units of the math of a note are checked, for symbols the note gives a unit to. */
  checkUnits: boolean
  /**
   * Which values written earlier in a note the math there uses: those of
   * its own section, or of the whole note. Working out the math at the
   * cursor, the step and unit checks and symbolic math all follow it.
   */
  valueScope: ValueScope
  /**
   * Which display formulas are numbered: as in LaTeX (rows of `equation`,
   * `align` and the like, and formulas with a `\label`), all of them, or
   * none (equations.ts).
   */
  equationNumbers: EquationNumbering
  /** Whether a reaction in `\ce{}` that does not keep its atoms or charge is marked, with a fix that balances it. */
  checkChemistry: boolean
  /**
   * Whether English words in notes, notebooks' text cells and, with
   * `spellCheckCode`, comments in code are checked for spelling. Chinese is
   * never checked.
   */
  spellCheck: boolean
  /** Whether English sentences in notes and notebooks' text cells are checked for grammar. */
  grammarCheck: boolean
  /** Whether the comments and docstrings of Python and C++ code are checked for spelling too. */
  spellCheckCode: boolean
  /** The kind of English the spelling follows, as "color" or "colour". */
  spellDialect: SpellDialect
  /** The user's own words, which are never marked as misspelled. */
  spellWords: string[]
  /** Rules of the grammar check that the user turned off, by name. */
  grammarRulesOff: string[]
  /**
   * Whether suggestions show while typing: names in Python and C++ code and
   * LaTeX commands in math.
   */
  codeCompletion: boolean
  languageServices: boolean
  /**
   * Whether taking a suggestion from a library also writes the `import` or
   * `#include` it needs at the top, as VS Code does.
   */
  autoImport: boolean
  /**
   * Whether the snippets that come with the app are used besides the
   * user's own. A snippet of the user's wins over one that comes with the
   * app for the same trigger.
   */
  builtInSnippets: boolean
  /** Whether `/` in math makes a fraction of what is before it, as `x/` gives `\frac{x}{}`. */
  autoFraction: boolean
  /**
   * Whether brackets around a sum, integral or fraction that a snippet just
   * wrote grow to fit, as `(\frac{a}{b})` becomes `\left( \frac{a}{b} \right)`.
   */
  autoEnlargeBrackets: boolean
  /** Whether Tab leaves the brackets or the formula that the cursor is at the end of. */
  tabout: boolean
  /** Whether Tab and Enter start the next cell and row in a matrix and similar environments. */
  matrixShortcuts: boolean
  /** Whether a snippet in math inside a line leaves out the space at the end of its text. */
  removeSnippetWhitespace: boolean
  /** Whether the brackets in math take a color for each level they are nested at. */
  rainbowBrackets: boolean
  /**
   * The Python that runs Python code: a command such as `python3`, or a
   * full path. Empty finds `python3` or `python` by itself.
   */
  javaServerPath: string
  javaRuntimeHome: string
  javaHome: string
  javaClasspath: string
  nativeKernelPython: string
  pythonPath: string
  /** Which formatter formats Python: the first one found of ruff and black, or one of them. */
  pythonFormatter: PythonFormatter
  /** Whether Cmd+S also formats a Python or C++ file. */
  formatOnSave: boolean
  /** The C++ compiler, as a command or a full path. Empty finds one by itself. */
  cppCompiler: string
  /** The options for compiling C++, such as `-std=c++17 -O2 -Wall`. */
  cppFlags: string
  /** The C compiler, as a command or a full path. Empty finds one by itself. */
  cCompiler: string
  /** The options for compiling C, such as `-std=c17 -O2 -Wall`. */
  cFlags: string
  /** What builds LaTeX documents. */
  texTool: TexTool
  /** The engine latexmk runs, unless a document asks for another with `% !TeX program`. */
  texEngine: TexEngine
  /** The command or full path of the build tool. Empty finds it by its name. */
  texCommand: string
  /** Whether a LaTeX document that was built builds again each time it is saved. */
  texBuildOnSave: boolean
  /** The ways of making a LaTeX file from a note, edited in the settings. */
  texExportProfiles: TexProfile[]
  /** The id of the profile that File > Export to LaTeX uses. */
  texExportProfile: string
  /** How formulas from the library write vectors: `\vec{a}` or `\mathbf{a}`. */
  vectorNotation: VectorNotation
  /** The choices last used to export a note to PDF. */
  pdfExport: PdfExportOptions
  /** Kinds of callout of the user's own, or changes to those that come with the app. */
  calloutTypes: CustomCallout[]
  /** Whether the kinds that Obsidian's Callout Manager plugin adds in the vault are used too. */
  calloutManager: boolean
  /**
   * The folder of templates, from the workspace's root. Empty follows the
   * vault's Templates plugin, or `Templates` if it has none.
   */
  templatesFolder: string
  /**
   * Whether edits are saved by themselves a moment after typing stops. Off,
   * they are saved with Save, and closing a tab or window asks first.
   */
  autoSave: boolean
  /** Whether a snapshot of each file is kept as it is saved, to find lost text again. */
  fileHistory: boolean
  /** The kinds of file that File History keeps snapshots of. */
  historyKinds: HistoryKind[]
  /** How wide the tabs above the editor are when many are open. */
  tabWidth: TabWidth
  /** Whether PDFs open with their pages inverted, white turned dark, while the app is in its dark look. */
  pdfInvertDark: boolean
  /** Whether drawing boards stay light, white paper, while the app is in its dark look. */
  drawingLightInDark: boolean
  /** In the dark look, the structure editor stays light unless switched. */
  structureLightInDark: boolean
  /** Whether the status bar counts the words of a note. */
  wordCount: boolean
  /** What the word count leaves out, unless a note's front matter says otherwise. */
  wordCountSkip: WordCountSkip[]
  /** How fast notes are read aloud, 1 being the voice's own speed. */
  readAloudRate: number
  /** The voice notes are read aloud with, by its URI; empty for the system's own for each language. */
  readAloudVoice: string
  /** Whether Tab and Enter in a table line up its columns, as Advanced Tables does. */
  tableFormat: boolean
  /** What the browser's address bar searches with. */
  browserSearchEngine: SearchEngine
  /** The page a new browser tab opens. Empty opens the search engine. */
  browserHomePage: string
  /** Whether the browser blocks ads and trackers by itself. */
  browserAdBlock: boolean
  /** Whether web links in notes and PDFs open in the browser in a tab, rather than the system's browser. */
  browserOpenLinks: boolean
  /** The folder of the workspace that pages clipped from the browser go into. Empty is the top of the workspace. */
  browserClipFolder: string
  /** Whether a clipped page's pictures are saved with it, in the attachment folder, rather than linked on the web. */
  browserClipImages: boolean
  /** Initial recognition mode for all picture sources. */
  formulaOcrMode: OcrMode
  /** Which model recognizes math in pictures. */
  formulaOcrEngine: OcrEngineChoice
  /** The Python that recognizes math, when not the one code runs with. Empty is that one. */
  formulaOcrPython: string
  /** How much the app moves, as MOTION_CHOICES says. */
  motion: MotionChoice
  /** What the pomodoro timer draws of the focus sessions finished. */
  timerGarden: TimerGarden
  /** Whether a key jots a task down into the to-do list from anywhere, Stemma in front or not. */
  quickCapture: boolean
  /** That key, as Electron writes accelerators, such as `CommandOrControl+Alt+Shift+T`. */
  quickCaptureKey: string
}

export const DEFAULT_SETTINGS: Settings = {
  editingMode: 'live',
  notebookMode: 'live',
  language: 'system',
  theme: 'system',
  sidebarIllustration: true,
  noteFooter: true,
  noteCornerMotion: true,
  noteCorner: true,
  sidebarMotion: true,
  noteFooterMotion: true,
  themeCallouts: true,
  themeTitle: true,
  themeHeadings: true,
  themePaper: true,
  themeTabs: true,
  themeOutline: true,
  themeDrafts: true,
  themeNotebook: true,
  themeCode: true,
  themeManual: true,
  themeWelcome: true,
  codeNavigator: true,
  colorTheme: 'stemma',
  darkColorTheme: null,
  styleColors: NO_STYLE_COLORS,
  latexColors: { light: {}, dark: {} },
  fonts: DEFAULT_FONTS,
  wenkaiBoldStroke: WENKAI_BOLD_STROKE.default,
  fontSize: FONT_SIZE.default,
  noteWidth: 'readable',
  inlineTitle: true,
  mergeMatchingTitle: true,
  noteLineNumbers: false,
  updateLinks: true,
  openOnFileDrop: true,
  searchExclude: '',
  formatBar: true,
  headingPath: true,
  pairQuotes: false,
  focusMode: false,
  focusUnit: 'block',
  typewriterScroll: false,
  cjkSpacingOnSave: false,
  formatBarLayout: DEFAULT_FORMAT_BAR_LAYOUTS,
  panelLayout: DEFAULT_PANEL_LAYOUT,
  linkPreview: 'modifier',
  matchColor: null,
  mathSnippets: true,
  checkSteps: true,
  mathMacros: '',
  checkUnits: true,
  valueScope: 'section',
  equationNumbers: 'latex',
  checkChemistry: true,
  spellCheck: true,
  grammarCheck: true,
  spellCheckCode: true,
  spellDialect: 'american',
  spellWords: [],
  grammarRulesOff: [],
  codeCompletion: true,
  languageServices: true,
  autoImport: true,
  builtInSnippets: true,
  autoFraction: true,
  autoEnlargeBrackets: true,
  tabout: true,
  matrixShortcuts: true,
  removeSnippetWhitespace: true,
  rainbowBrackets: true,
  javaServerPath: '',
  javaRuntimeHome: '',
  javaHome: '',
  javaClasspath: '',
  nativeKernelPython: '',
  pythonPath: '',
  pythonFormatter: 'auto',
  formatOnSave: false,
  cppCompiler: '',
  cppFlags: DEFAULT_CPP_FLAGS,
  cCompiler: '',
  cFlags: DEFAULT_C_FLAGS,
  texTool: 'latexmk',
  texEngine: 'pdflatex',
  texCommand: '',
  texBuildOnSave: true,
  texExportProfiles: DEFAULT_TEX_PROFILES.map((profile) => ({ ...profile })),
  texExportProfile: DEFAULT_TEX_PROFILES[0].id,
  vectorNotation: 'arrow',
  pdfExport: { ...DEFAULT_PDF_EXPORT, customMargins: { ...DEFAULT_PDF_EXPORT.customMargins } },
  calloutTypes: [],
  calloutManager: true,
  templatesFolder: '',
  autoSave: false,
  fileHistory: true,
  historyKinds: [...DEFAULT_HISTORY_KINDS],
  tabWidth: 'shrink',
  pdfInvertDark: false,
  drawingLightInDark: false,
  structureLightInDark: false,
  wordCount: true,
  wordCountSkip: [],
  readAloudRate: 1,
  readAloudVoice: '',
  tableFormat: true,
  browserSearchEngine: 'google',
  browserHomePage: '',
  browserAdBlock: true,
  browserOpenLinks: true,
  browserClipFolder: 'Clippings',
  browserClipImages: true,
  formulaOcrMode: 'formula',
  formulaOcrEngine: 'auto',
  formulaOcrPython: '',
  motion: 'system',
  timerGarden: 'forest',
  quickCapture: true,
  quickCaptureKey: DEFAULT_QUICK_CAPTURE_KEY
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' && value.length <= MAX_COMMAND_LENGTH && !value.includes('\n')
    ? value
    : fallback
}

function noteWidth(value: unknown, fallback: NoteWidth): NoteWidth {
  if (value === 'readable') return value
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(NOTE_WIDTH.max, Math.max(NOTE_WIDTH.min, Math.round(value)))
}

/** The width of a note's text as CSS. */
export function noteWidthCss(width: NoteWidth): string {
  return width === 'readable' ? NOTE_WIDTH.readable : `${width}%`
}

export { WORD_COUNT_SKIPS }
export type WordCountSkip = (typeof WORD_COUNT_SKIPS)[number]

/** The speeds notes can be read aloud at. */
export const READ_ALOUD_RATES = [0.75, 1, 1.25, 1.5, 1.75, 2] as const

function flag(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback
}

/**
 * Whether `value` is a key as Electron writes it: modifiers and one key
 * joined by `+`, with at least one modifier, since a key alone would be
 * taken from every other app.
 */
export function isAccelerator(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 80) return false
  const parts = value.split('+')
  if (parts.length < 2 || parts.some((part) => part === '')) return false
  const modifiers = new Set(['CommandOrControl', 'CmdOrCtrl', 'Command', 'Cmd', 'Control', 'Ctrl', 'Alt', 'Option', 'AltGr', 'Shift', 'Super', 'Meta'])
  const key = parts[parts.length - 1]
  const named = /^(Space|Tab|Enter|Return|Backspace|Delete|Up|Down|Left|Right|Home|End|PageUp|PageDown|Escape|Esc|Insert|Plus)$/u
  const known = /^[A-Za-z0-9]$/u.test(key) || /^F([1-9]|1[0-9]|2[0-4])$/u.test(key) || named.test(key) || (key.length === 1 && "-=[];',./`\\".includes(key))
  return parts.slice(0, -1).every((part) => modifiers.has(part)) && !modifiers.has(key) && known
}

function oneOf<T extends string>(choices: readonly T[], value: unknown, fallback: T): T {
  return choices.includes(value as T) ? (value as T) : fallback
}

/**
 * Turns anything, for example a settings file edited by hand or written by an
 * older version, into valid settings. Unknown or invalid values fall back to
 * the value in `base`.
 */
export function normalizeSettings(raw: unknown, base: Settings = DEFAULT_SETTINGS): Settings {
  const input = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const size = input.fontSize
  const stroke = input.wenkaiBoldStroke
  const profiles =
    input.texExportProfiles === undefined ? base.texExportProfiles : normalizeTexProfiles(input.texExportProfiles)
  return {
    editingMode: oneOf(EDITING_MODES, input.editingMode, base.editingMode),
    notebookMode: oneOf(EDITING_MODES, input.notebookMode, base.notebookMode),
    language: oneOf(LANGUAGE_CHOICES, input.language, base.language),
    theme: oneOf(THEME_CHOICES, input.theme, base.theme),
    sidebarIllustration: typeof input.sidebarIllustration === 'boolean' ? input.sidebarIllustration : base.sidebarIllustration,
    noteFooter: typeof input.noteFooter === 'boolean' ? input.noteFooter : base.noteFooter,
    noteCornerMotion: typeof input.noteCornerMotion === 'boolean' ? input.noteCornerMotion : base.noteCornerMotion,
    noteCorner: typeof input.noteCorner === 'boolean' ? input.noteCorner : base.noteCorner,
    sidebarMotion: typeof input.sidebarMotion === 'boolean' ? input.sidebarMotion : base.sidebarMotion,
    noteFooterMotion: typeof input.noteFooterMotion === 'boolean' ? input.noteFooterMotion : base.noteFooterMotion,
    themeCallouts: typeof input.themeCallouts === 'boolean' ? input.themeCallouts : base.themeCallouts,
    themeTitle: typeof input.themeTitle === 'boolean' ? input.themeTitle : base.themeTitle,
    themeHeadings: typeof input.themeHeadings === 'boolean' ? input.themeHeadings : base.themeHeadings,
    themePaper: typeof input.themePaper === 'boolean' ? input.themePaper : base.themePaper,
    themeTabs: typeof input.themeTabs === 'boolean' ? input.themeTabs : base.themeTabs,
    themeOutline: typeof input.themeOutline === 'boolean' ? input.themeOutline : base.themeOutline,
    themeDrafts: typeof input.themeDrafts === 'boolean' ? input.themeDrafts : base.themeDrafts,
    themeNotebook: typeof input.themeNotebook === 'boolean' ? input.themeNotebook : base.themeNotebook,
    themeCode: typeof input.themeCode === 'boolean' ? input.themeCode : base.themeCode,
    themeManual: typeof input.themeManual === 'boolean' ? input.themeManual : base.themeManual,
    themeWelcome: typeof input.themeWelcome === 'boolean' ? input.themeWelcome : base.themeWelcome,
    codeNavigator: typeof input.codeNavigator === 'boolean' ? input.codeNavigator : base.codeNavigator,
    colorTheme: oneOf(COLOR_THEMES, input.colorTheme, base.colorTheme),
    // Settings from before themes could differ by look have none: the same theme in both.
    darkColorTheme:
      input.darkColorTheme === undefined
        ? base.darkColorTheme
        : input.darkColorTheme === null
          ? null
          : (COLOR_THEMES as readonly unknown[]).includes(input.darkColorTheme)
            ? (input.darkColorTheme as ColorTheme)
            : base.darkColorTheme,
    latexColors: input.latexColors === undefined ? base.latexColors : normalizeLatexColors(input.latexColors),
    styleColors: input.styleColors === undefined ? base.styleColors : normalizeStyleColors(input.styleColors),
    fonts: input.fonts === undefined ? base.fonts : normalizeFonts(input.fonts),
    wenkaiBoldStroke:
      typeof stroke === 'number' && Number.isFinite(stroke)
        ? Math.min(WENKAI_BOLD_STROKE.max, Math.max(WENKAI_BOLD_STROKE.min, Math.round(stroke * 1000) / 1000))
        : base.wenkaiBoldStroke,
    fontSize:
      typeof size === 'number' && Number.isFinite(size)
        ? Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Math.round(size)))
        : base.fontSize,
    noteWidth: noteWidth(input.noteWidth, base.noteWidth),
    inlineTitle: typeof input.inlineTitle === 'boolean' ? input.inlineTitle : base.inlineTitle,
    mergeMatchingTitle: typeof input.mergeMatchingTitle === 'boolean' ? input.mergeMatchingTitle : base.mergeMatchingTitle,
    noteLineNumbers:
      typeof input.noteLineNumbers === 'boolean' ? input.noteLineNumbers : base.noteLineNumbers,
    updateLinks: typeof input.updateLinks === 'boolean' ? input.updateLinks : base.updateLinks,
    openOnFileDrop: flag(input.openOnFileDrop, base.openOnFileDrop),
    searchExclude:
      typeof input.searchExclude === 'string' && input.searchExclude.length <= 20_000
        ? input.searchExclude
        : base.searchExclude,
    formatBar: flag(input.formatBar, base.formatBar),
    headingPath: flag(input.headingPath, base.headingPath),
    pairQuotes: flag(input.pairQuotes, base.pairQuotes),
    focusMode: flag(input.focusMode, base.focusMode),
    focusUnit: oneOf(FOCUS_UNITS, input.focusUnit, base.focusUnit),
    typewriterScroll: flag(input.typewriterScroll, base.typewriterScroll),
    cjkSpacingOnSave: flag(input.cjkSpacingOnSave, base.cjkSpacingOnSave),
    formatBarLayout: input.formatBarLayout === undefined ? base.formatBarLayout : normalizeLayouts(input.formatBarLayout),
    panelLayout: input.panelLayout === undefined ? base.panelLayout : normalizePanelLayout(input.panelLayout),
    linkPreview: oneOf(LINK_PREVIEW_CHOICES, input.linkPreview, base.linkPreview),
    matchColor:
      input.matchColor === null
        ? null
        : typeof input.matchColor === 'string' && /^#[0-9a-f]{6}$/i.test(input.matchColor)
          ? input.matchColor.toLowerCase()
          : base.matchColor,
    mathSnippets: typeof input.mathSnippets === 'boolean' ? input.mathSnippets : base.mathSnippets,
    checkSteps: typeof input.checkSteps === 'boolean' ? input.checkSteps : base.checkSteps,
    mathMacros:
      typeof input.mathMacros === 'string' && input.mathMacros.length <= 20_000 ? input.mathMacros : base.mathMacros,
    // The step check's switch turned the unit check off too before it had its own.
    checkUnits: flag(input.checkUnits, input.checkSteps === false ? false : base.checkUnits),
    valueScope: oneOf(VALUE_SCOPES, input.valueScope, base.valueScope),
    equationNumbers: oneOf(EQUATION_NUMBERING_CHOICES, input.equationNumbers, base.equationNumbers),
    checkChemistry: typeof input.checkChemistry === 'boolean' ? input.checkChemistry : base.checkChemistry,
    spellCheck: flag(input.spellCheck, base.spellCheck),
    grammarCheck: flag(input.grammarCheck, base.grammarCheck),
    spellCheckCode: flag(input.spellCheckCode, base.spellCheckCode),
    spellDialect: oneOf(SPELL_DIALECTS, input.spellDialect, base.spellDialect),
    spellWords: input.spellWords === undefined ? base.spellWords : normalizeWords(input.spellWords),
    grammarRulesOff: input.grammarRulesOff === undefined ? base.grammarRulesOff : normalizeRules(input.grammarRulesOff),
    codeCompletion:
      typeof input.codeCompletion === 'boolean' ? input.codeCompletion : base.codeCompletion,
    autoImport: flag(input.autoImport, base.autoImport),
    languageServices: flag(input.languageServices, base.languageServices),
    builtInSnippets:
      typeof input.builtInSnippets === 'boolean' ? input.builtInSnippets : base.builtInSnippets,
    autoFraction: flag(input.autoFraction, base.autoFraction),
    autoEnlargeBrackets: flag(input.autoEnlargeBrackets, base.autoEnlargeBrackets),
    tabout: flag(input.tabout, base.tabout),
    matrixShortcuts: flag(input.matrixShortcuts, base.matrixShortcuts),
    removeSnippetWhitespace: flag(input.removeSnippetWhitespace, base.removeSnippetWhitespace),
    rainbowBrackets: flag(input.rainbowBrackets, base.rainbowBrackets),
    javaServerPath: text(input.javaServerPath, base.javaServerPath),
    javaRuntimeHome: text(input.javaRuntimeHome, base.javaRuntimeHome),
    javaHome: text(input.javaHome, base.javaHome),
    javaClasspath: text(input.javaClasspath, base.javaClasspath),
    nativeKernelPython: text(input.nativeKernelPython, base.nativeKernelPython),
    pythonPath: text(input.pythonPath, base.pythonPath),
    pythonFormatter: oneOf(PYTHON_FORMATTERS, input.pythonFormatter, base.pythonFormatter),
    formatOnSave: flag(input.formatOnSave, base.formatOnSave),
    cppCompiler: text(input.cppCompiler, base.cppCompiler),
    cppFlags: text(input.cppFlags, base.cppFlags),
    cCompiler: text(input.cCompiler, base.cCompiler),
    cFlags: text(input.cFlags, base.cFlags),
    texTool: oneOf(TEX_TOOLS, input.texTool, base.texTool),
    texEngine: oneOf(TEX_ENGINES, input.texEngine, base.texEngine),
    texCommand: text(input.texCommand, base.texCommand),
    texBuildOnSave: flag(input.texBuildOnSave, base.texBuildOnSave),
    texExportProfiles: profiles,
    texExportProfile: profiles.some((profile) => profile.id === input.texExportProfile)
      ? (input.texExportProfile as string)
      : profiles[0].id,
    vectorNotation: oneOf(VECTOR_NOTATIONS, input.vectorNotation, base.vectorNotation),
    pdfExport: input.pdfExport === undefined ? base.pdfExport : normalizePdfExport(input.pdfExport, base.pdfExport),
    calloutTypes: input.calloutTypes === undefined ? base.calloutTypes : normalizeCustomCallouts(input.calloutTypes),
    calloutManager: flag(input.calloutManager, base.calloutManager),
    templatesFolder: text(input.templatesFolder, base.templatesFolder).trim().replace(/^\/+|\/+$/g, ''),
    autoSave: flag(input.autoSave, base.autoSave),
    fileHistory: flag(input.fileHistory, base.fileHistory),
    historyKinds: normalizeHistoryKinds(input.historyKinds, base.historyKinds),
    tabWidth: oneOf(TAB_WIDTH_CHOICES, input.tabWidth, base.tabWidth),
    pdfInvertDark: flag(input.pdfInvertDark, base.pdfInvertDark),
    drawingLightInDark: flag(input.drawingLightInDark, base.drawingLightInDark),
    structureLightInDark: flag(input.structureLightInDark, base.structureLightInDark),
    wordCount: flag(input.wordCount, base.wordCount),
    wordCountSkip: Array.isArray(input.wordCountSkip)
      ? WORD_COUNT_SKIPS.filter((skip) => (input.wordCountSkip as unknown[]).includes(skip))
      : base.wordCountSkip,
    readAloudRate: typeof input.readAloudRate === 'number' && input.readAloudRate >= 0.5 && input.readAloudRate <= 2 ? input.readAloudRate : base.readAloudRate,
    readAloudVoice: text(input.readAloudVoice, base.readAloudVoice),
    tableFormat: flag(input.tableFormat, base.tableFormat),
    browserSearchEngine: oneOf(SEARCH_ENGINES, input.browserSearchEngine, base.browserSearchEngine),
    browserHomePage: text(input.browserHomePage, base.browserHomePage),
    browserAdBlock: flag(input.browserAdBlock, base.browserAdBlock),
    browserOpenLinks: flag(input.browserOpenLinks, base.browserOpenLinks),
    browserClipFolder: text(input.browserClipFolder, base.browserClipFolder),
    browserClipImages: flag(input.browserClipImages, base.browserClipImages),
    formulaOcrMode: oneOf(OCR_MODES, input.formulaOcrMode, base.formulaOcrMode),
    formulaOcrEngine: oneOf(OCR_ENGINE_CHOICES, input.formulaOcrEngine, base.formulaOcrEngine),
    formulaOcrPython: text(input.formulaOcrPython, base.formulaOcrPython),
    motion: oneOf(MOTION_CHOICES, input.motion, base.motion),
    timerGarden: oneOf(TIMER_GARDENS, input.timerGarden, base.timerGarden),
    quickCapture: flag(input.quickCapture, base.quickCapture),
    quickCaptureKey: isAccelerator(input.quickCaptureKey) ? input.quickCaptureKey : base.quickCaptureKey
  }
}
