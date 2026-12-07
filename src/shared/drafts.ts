import type { MessageKey } from './i18n'

/**
 * The drafts of the scratchpad, the bar on the right of the window. Each is
 * a tab of the bar, opened from the View menu with Ctrl+Option and its
 * place in DRAFT_ORDER, which never changes, so that a key always opens the
 * same draft.
 */

export type DraftId = 'plot' | 'calculator' | 'chemistry' | 'code'

/** Every draft the bar may have, in its order. */
export const DRAFT_ORDER: readonly DraftId[] = ['plot', 'calculator', 'chemistry', 'code']

/** The drafts the bar has. */
export const DRAFT_IDS: readonly DraftId[] = ['plot', 'calculator', 'chemistry', 'code']

export const DRAFT_LABELS: Record<DraftId, MessageKey> = {
  plot: 'drafts.plot',
  calculator: 'drafts.calculator',
  chemistry: 'drafts.chemistry',
  code: 'drafts.code'
}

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
