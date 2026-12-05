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

export interface Settings {
  /** The mode a note opens in. Switching mode in a tab is not remembered. */
  editingMode: EditingMode
  /** Interface language; `system` follows the first preferred system language. */
  language: LanguageChoice
  /** Size of the text in notes, in pixels. Code is shown slightly smaller. */
  fontSize: number
  /** Whether a note shows its file name as a title above the text. */
  inlineTitle: boolean
}

export const DEFAULT_SETTINGS: Settings = {
  editingMode: 'live',
  language: 'system',
  fontSize: FONT_SIZE.default,
  inlineTitle: true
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
    inlineTitle: typeof input.inlineTitle === 'boolean' ? input.inlineTitle : base.inlineTitle
  }
}
