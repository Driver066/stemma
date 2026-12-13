import type { EditorState } from '@codemirror/state'
import { findingsOf } from '../../../shared/spell/prose'
import type { ProsePiece, SpellFinding, SpellOptions } from '../../../shared/spell/prose'
import type { Settings } from '../../../shared/settings'
import { harperConfig, lintTexts } from './harper'
import { codePieces, notePieces } from './pieces'

/** What the spelling and grammar check reads: a note or a notebook's text cell, or the comments of code. */
export type SpellTarget = 'note' | 'python' | 'cpp'

type SpellSettings = Pick<
  Settings,
  'spellCheck' | 'grammarCheck' | 'spellCheckCode' | 'spellDialect' | 'spellWords' | 'grammarRulesOff'
>

/** Whether anything is checked in this kind of text, with these settings. */
export function spellEnabled(target: SpellTarget, settings: SpellSettings): boolean {
  if (target === 'note') return settings.spellCheck || settings.grammarCheck
  return settings.spellCheck && settings.spellCheckCode
}

function optionsFor(target: SpellTarget, settings: SpellSettings, known?: Set<string>): SpellOptions {
  return {
    spelling: settings.spellCheck,
    // Comments are checked for spelling alone: they are seldom whole sentences.
    grammar: target === 'note' && settings.grammarCheck,
    words: new Set(settings.spellWords),
    rulesOff: new Set(settings.grammarRulesOff),
    known
  }
}

/** The spelling and grammar findings in a state's document. */
export async function findSpelling(state: EditorState, target: SpellTarget, settings: SpellSettings): Promise<SpellFinding[]> {
  if (!spellEnabled(target, settings)) return []
  let pieces: ProsePiece[]
  let known: Set<string> | undefined
  if (target === 'note') pieces = notePieces(state)
  else ({ pieces, known } = codePieces(state, target))
  if (pieces.length === 0) return []
  const lints = await lintTexts(
    pieces.map((piece) => piece.text),
    harperConfig(settings)
  )
  const options = optionsFor(target, settings, known)
  return pieces.flatMap((piece, index) =>
    findingsOf(piece, state.doc.sliceString(piece.from, piece.from + piece.text.length), lints[index] ?? [], options)
  )
}
