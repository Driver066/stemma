import { EditorState, Prec } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { placeAt } from './snippets/context'
import { pairsQuotesInText } from './quotePairing'

/**
 * Which characters typing closes at once, for the editor's `closeBrackets`.
 * Quotes are left out: in math `'` is a prime, so `f''` was typed as
 * `f'''` (the second `'` came with a closing one), and in LaTeX quotes are
 * written ``like this''. Brackets are closed as everywhere else.
 */
const NO_QUOTES = { brackets: ['(', '[', '{'], before: ')]}:;>' }

/**
 * In a note, no closing quote is added in math, nor in text unless the
 * setting asks for it: an apostrophe or a quote in prose is seldom wanted in
 * pairs. Even then, not right after a formula. Code blocks and inline code
 * pair quotes as code does.
 */
export const mathBrackets: Extension = Prec.high(
  EditorState.languageData.of((state, pos) => {
    const place = placeAt(state, pos, 'typing')
    if (place === 'code') return []
    if (place || !pairsQuotesInText()) return [{ closeBrackets: NO_QUOTES }]
    // Right after a formula, as in $U$'s, a quote is an apostrophe, as after a word.
    return pos > 0 && state.sliceDoc(pos - 1, pos) === '$' ? [{ closeBrackets: NO_QUOTES }] : []
  })
)

/** In a LaTeX file, no closing quote is added anywhere. */
export const latexBrackets: Extension = EditorState.languageData.of(() => [{ closeBrackets: NO_QUOTES }])
