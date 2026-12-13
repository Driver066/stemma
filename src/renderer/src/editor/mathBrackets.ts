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
 * pairs. Code blocks and inline code pair quotes as code does.
 */
export const mathBrackets: Extension = Prec.high(
  EditorState.languageData.of((state, pos) => {
    const place = placeAt(state, pos)
    if (place === 'code') return []
    return place || !pairsQuotesInText() ? [{ closeBrackets: NO_QUOTES }] : []
  })
)

/** In a LaTeX file, no closing quote is added anywhere. */
export const latexBrackets: Extension = EditorState.languageData.of(() => [{ closeBrackets: NO_QUOTES }])
