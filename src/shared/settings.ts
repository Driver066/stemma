/**
 * User settings. They are stored by the main process in one JSON file and
 * edited on the settings screen.
 */

/**
 * How a Markdown note is shown while editing.
 *
 * - `live`: formatted as you type; markers such as `**` hide when the cursor is elsewhere.
 * - `live-marks`: formatted as you type; markers always stay visible.
 * - `source-highlight`: plain source in a fixed-width font, with syntax colors.
 * - `source`: plain source with no styling at all.
 */
export const EDITING_MODES = ['live', 'live-marks', 'source-highlight', 'source'] as const
export type EditingMode = (typeof EDITING_MODES)[number]

export const LANGUAGE_CHOICES = ['system', 'en', 'zh-CN'] as const
export type LanguageChoice = (typeof LANGUAGE_CHOICES)[number]

export const FONT_SIZE = { min: 12, max: 24, default: 16 } as const

/**
 * The color shown on the settings screen while `matchColor` is not set. The
 * real default differs a little between the light and the dark look.
 */
export const DEFAULT_MATCH_COLOR = '#5fbf6a'

export interface Settings {
  /** The mode a note opens in. Switching mode in a tab is not remembered. */
  editingMode: EditingMode
  /** Interface language; `system` follows the first preferred system language. */
  language: LanguageChoice
  /** Size of the text in notes, in pixels. Code is shown slightly smaller. */
  fontSize: number
  /** Whether a note shows its file name as a title above the text. */
  inlineTitle: boolean
  /** Whether notes show line numbers. Code always does. */
  noteLineNumbers: boolean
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
}

export const DEFAULT_SETTINGS: Settings = {
  editingMode: 'live',
  language: 'system',
  fontSize: FONT_SIZE.default,
  inlineTitle: true,
  noteLineNumbers: false,
  matchColor: null,
  mathSnippets: true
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
  return {
    editingMode: oneOf(EDITING_MODES, input.editingMode, base.editingMode),
    language: oneOf(LANGUAGE_CHOICES, input.language, base.language),
    fontSize:
      typeof size === 'number' && Number.isFinite(size)
        ? Math.min(FONT_SIZE.max, Math.max(FONT_SIZE.min, Math.round(size)))
        : base.fontSize,
    inlineTitle: typeof input.inlineTitle === 'boolean' ? input.inlineTitle : base.inlineTitle,
    noteLineNumbers:
      typeof input.noteLineNumbers === 'boolean' ? input.noteLineNumbers : base.noteLineNumbers,
    matchColor:
      input.matchColor === null
        ? null
        : typeof input.matchColor === 'string' && /^#[0-9a-f]{6}$/i.test(input.matchColor)
          ? input.matchColor.toLowerCase()
          : base.matchColor,
    mathSnippets: typeof input.mathSnippets === 'boolean' ? input.mathSnippets : base.mathSnippets
  }
}
