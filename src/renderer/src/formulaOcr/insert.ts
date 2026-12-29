import type { EditorState } from '@codemirror/state'
import { markdownAddressFor, resolveWikiTarget, wikiTargetFor } from '../../../shared/links'
import { baseName } from '../../../shared/paths'
import { contextAt } from '../editor/snippets/context'
import type { PdfSource } from './request'

/** Escape prices in Markdown prose only. In code and math the characters are literal input. */
export function plainTextForNote(state: EditorState, text: string): string {
  return contextAt(state, state.selection.main.from).mode === 'text' ? text.replace(/[\\$]/g, '\\$&') : text
}

/** Keep the link unambiguous even for duplicate names and wiki delimiters in filenames. */
export function pdfSourceLink(source: PdfSource, from: string, files: readonly string[], markdown: boolean): string {
  const { path, page } = source
  const target = wikiTargetFor(path, files)
  if (!markdown && !/[|[\]#^\\\r\n]/.test(target) && resolveWikiTarget(target, from, files) === path) {
    return '[[' + target + '#page=' + page + ']]'
  }
  const label = baseName(path).replace(/[[\]\\]/g, '\\$&').replace(/[\r\n]/g, ' ')
  const address = markdownAddressFor(path, from).replaceAll('(', '%28').replaceAll(')', '%29')
  return '[' + label + ' · ' + page + '](' + address + '#page=' + page + ')'
}
