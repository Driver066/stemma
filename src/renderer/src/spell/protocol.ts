import type { HarperLint } from '../../../shared/spell/prose'
import type { SpellDialect } from '../../../shared/settings'

/** What the page and Harper's worker say to each other. */

export interface HarperConfig {
  dialect: SpellDialect
  /** Words that are never misspelled: the app's words of science and code, and the user's. */
  words: string[]
  /** Harper's rules that the user turned off. */
  rulesOff: string[]
}

export type HarperRequest =
  | { id: number; type: 'configure'; wasm: string; config: HarperConfig }
  | { id: number; type: 'lint'; wasm: string; texts: string[] }

export type HarperReply = { id: number; ok: true; lints: HarperLint[][] } | { id: number; ok: false; error: string }
