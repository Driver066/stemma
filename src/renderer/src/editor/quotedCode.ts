import { indentUnit, syntaxTree } from '@codemirror/language'
import { EditorSelection, Prec } from '@codemirror/state'
import type { ChangeSpec, EditorState, Extension, SelectionRange } from '@codemirror/state'
import { keymap } from '@codemirror/view'
import type { Command } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'

/**
 * Enter in a code block that sits in a quote or a callout. Markdown's own
 * Enter carries the quote's `>` to the next line everywhere except in a
 * code block, where the text belongs to the code's language; the new line
 * then falls out of the quote and the block with it. Here the new line gets
 * the quote marks of the line it was split from, as in Obsidian, and the
 * code's indentation.
 */

/** How many quotes hold the code block at `pos`, or 0 if `pos` is not in a code block. */
function quotesAroundCode(state: EditorState, pos: number): number {
  let inCode = false
  let quotes = 0
  for (let node: SyntaxNode | null = syntaxTree(state).resolveInner(pos, -1); node; node = node.parent) {
    if (node.name === 'FencedCode') inCode = true
    else if (inCode && node.name === 'Blockquote') quotes++
  }
  return inCode ? quotes : 0
}

/** Openers after which code usually goes on indented. */
const OPENS_BLOCK = /[:{([]$/

/** The text that starts the line after `line`, split at `column`, inside `quotes` quotes. */
export function quotedLineStart(
  line: string,
  column: number,
  quotes: number,
  unit: string,
  isFence: boolean
): string {
  const quoted = prefixLength(line, quotes)
  let prefix = line.slice(0, quoted)
  const rest = line.slice(quoted)
  // A quote mark without the space after it still gets one on the new line.
  if (prefix.endsWith('>')) prefix += ' '
  const indent = /^[ \t]*/.exec(rest)?.[0] ?? ''
  const before = line.slice(0, column).trimEnd()
  const extra = !isFence && before.length > quoted && OPENS_BLOCK.test(before) ? unit : ''
  return prefix + indent + extra
}

function split(
  state: EditorState,
  range: SelectionRange,
  quotes: number
): { changes: ChangeSpec; range: SelectionRange } {
  const line = state.doc.lineAt(range.from)
  // On the fence line itself, the code has not started yet.
  const node = syntaxTree(state).resolveInner(range.from, -1)
  const isFence = node.name === 'CodeInfo' || node.name === 'CodeMark'
  const unit = state.facet(indentUnit)
  const insert = state.lineBreak + quotedLineStart(line.text, range.from - line.from, quotes, unit, isFence)
  return {
    changes: { from: range.from, to: range.to, insert },
    range: EditorSelection.cursor(range.from + insert.length)
  }
}

export const continueQuotedCode: Command = (view) => {
  const { state } = view
  const quotes = state.selection.ranges.map((range) => quotesAroundCode(state, range.from))
  if (quotes.some((count) => count === 0)) return false
  let index = 0
  view.dispatch(
    state.update(
      state.changeByRange((range) => split(state, range, quotes[index++])),
      { scrollIntoView: true, userEvent: 'input' }
    )
  )
  return true
}

/** How long the quote marks at the start of `line` are, for `quotes` quotes. */
function prefixLength(line: string, quotes: number): number {
  let length = 0
  for (let count = 0; count < quotes; count++) {
    const quote = /^[ \t]*>[ \t]?/.exec(line.slice(length))
    if (!quote) break
    length += quote[0].length
  }
  return length
}

/**
 * Tab and Shift-Tab on the lines of a quoted code block: the code is
 * indented after the quote marks, which stay at the start of the line.
 * Indenting the whole line, as elsewhere, would take it out of the quote.
 */
function shiftQuotedCode(more: boolean): Command {
  return (view) => {
    const { state } = view
    const unit = state.facet(indentUnit)
    const lines = new Map<number, number>()
    for (const range of state.selection.ranges) {
      const quotes = quotesAroundCode(state, range.from)
      if (quotes === 0) return false
      const last = state.doc.lineAt(range.to).number
      for (let number = state.doc.lineAt(range.from).number; number <= last; number++) {
        // A selection that ends at the start of a line leaves that line alone.
        if (number > state.doc.lineAt(range.from).number && state.doc.line(number).from === range.to) continue
        lines.set(number, quotes)
      }
    }
    const changes: ChangeSpec[] = []
    for (const [number, quotes] of lines) {
      const line = state.doc.line(number)
      const at = line.from + prefixLength(line.text, quotes)
      if (more) {
        changes.push({ from: at, insert: unit })
      } else {
        const space = /^[ \t]*/.exec(line.text.slice(at - line.from))?.[0] ?? ''
        const width = Math.min(space.length, space.startsWith('\t') ? 1 : unit.length)
        if (width > 0) changes.push({ from: at, to: at + width })
      }
    }
    if (changes.length > 0) {
      view.dispatch(state.update({ changes, userEvent: more ? 'input.indent' : 'delete.dedent' }))
    }
    return true
  }
}

/** Enter and Tab in a quoted code block, ahead of the editor's own keys and Markdown's. */
export const quotedCode: Extension = Prec.high(
  keymap.of([
    { key: 'Enter', run: continueQuotedCode },
    { key: 'Tab', run: shiftQuotedCode(true), shift: shiftQuotedCode(false) }
  ])
)
