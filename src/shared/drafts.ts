import type { MessageKey } from './i18n'

/**
 * The drafts of the scratchpad, the bar on the right of the window. Each is
 * a tab of the bar, opened from the View menu with Ctrl+Option and its
 * place in DRAFT_ORDER, which never changes, so that a key always opens the
 * same draft.
 */

export type DraftId = 'plot' | 'calculator' | 'chemistry' | 'code' | 'markdown' | 'drawing'

/** Every draft the bar may have, in its order. */
export const DRAFT_ORDER: readonly DraftId[] = ['plot', 'calculator', 'chemistry', 'code', 'markdown', 'drawing']

/** The drafts the bar has. */
export const DRAFT_IDS: readonly DraftId[] = ['plot', 'calculator', 'chemistry', 'code', 'markdown', 'drawing']

export const DRAFT_LABELS: Record<DraftId, MessageKey> = {
  plot: 'drafts.plot',
  calculator: 'drafts.calculator',
  chemistry: 'drafts.chemistry',
  code: 'drafts.code',
  markdown: 'drafts.markdown',
  drawing: 'drafts.drawing'
}

/**
 * The name the Markdown draft goes by where a note's path is wanted: the
 * commands that act on the note in front, such as working out math, act on
 * it while it has the focus. No file can have it, and its links are read
 * as a note's at the top of the open folder.
 */
export const MARKDOWN_DRAFT_PATH = '\u0000Markdown draft.md'

/** The key's digit of a draft: 1 for the first in DRAFT_ORDER. */
export function draftDigit(id: DraftId): number {
  return DRAFT_ORDER.indexOf(id) + 1
}

export type DraftCommand = `show-draft-${DraftId}`

export function isDraftId(value: unknown): value is DraftId {
  return typeof value === 'string' && (DRAFT_ORDER as readonly string[]).includes(value)
}

/** A draft saved as a file: where it went. */
export interface DraftSaved {
  /** The absolute path of the file. */
  path: string
  /** Its path in the open folder, if it went there. */
  inWorkspace: string | null
}
