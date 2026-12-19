import { ensureSyntaxTree, indentUnit, syntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState, Prec } from '@codemirror/state'
import type { ChangeSpec, Extension, SelectionRange, Transaction, TransactionSpec } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import type { Command } from '@codemirror/view'
import type { SyntaxNode } from '@lezer/common'

/**
 * Enter in a code block that sits in a quote or a callout. Markdown's own
 * Enter carries the quote's `>` to the next line everywhere except in a
 * code block, where the text belongs to the code's language; the new line
 * then falls out of the quote and the block with it. Here the new line gets
 * the quote marks of the line it was split from, as in Obsidian, and the
 * code's indentation. Between brackets, as in `{|}`, the closing bracket
 * goes on a line of its own below an indented empty line, as it does in a
 * code block outside a quote.
 */

/** A key can arrive before the background parser has reached the quoted line. */
function nodeAt(state: EditorState, pos: number): SyntaxNode {
  const tree = syntaxTree(state)
  if (tree.length < pos && /^[ \t]*>/.test(state.doc.lineAt(pos).text)) {
    const parsed = ensureSyntaxTree(state, Math.min(pos + 1, state.doc.length), 50)
    if (parsed) return parsed.resolveInner(pos, -1)
  }
  return tree.resolveInner(pos, -1)
}

/** The code block at `pos` and how many quotes hold it, or null if `pos` is not in a code block. */
function quotedCodeAt(state: EditorState, pos: number): { code: SyntaxNode; quotes: number } | null {
  let code: SyntaxNode | null = null
  let quotes = 0
  for (let node: SyntaxNode | null = nodeAt(state, pos); node; node = node.parent) {
    if (node.name === 'FencedCode') code ??= node
    else if (code && node.name === 'Blockquote') quotes++
  }
  return code ? { code, quotes } : null
}

/** How many quotes hold the code block at `pos`, or 0 if `pos` is not in a code block. */
function quotesAroundCode(state: EditorState, pos: number): number {
  return quotedCodeAt(state, pos)?.quotes ?? 0
}

/** Openers after which code usually goes on indented. */
const OPENS_BLOCK = /[:{([]$/

const CLOSER: Record<string, string> = { '{': '}', '(': ')', '[': ']' }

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
  const node = nodeAt(state, range.from)
  const isFence = node.name === 'CodeInfo' || node.name === 'CodeMark'
  const unit = state.facet(indentUnit)
  const start = quotedLineStart(line.text, range.from - line.from, quotes, unit, isFence)
  const insert = state.lineBreak + start
  // `{|}`: the closing bracket goes on the line after the cursor's, back at
  // the indentation of the line with the opening one.
  const before = line.text.slice(0, range.from - line.from).trimEnd()
  const after = /^[ \t]*/.exec(line.text.slice(range.to - line.from))?.[0] ?? ''
  const closer = line.text.charAt(range.to - line.from + after.length)
  if (!isFence && before.length > 0 && CLOSER[before.charAt(before.length - 1)] === closer) {
    const outer = quotedLineStart(line.text, range.from - line.from, quotes, unit, true)
    return {
      changes: { from: range.from, to: range.to + after.length, insert: insert + state.lineBreak + outer },
      range: EditorSelection.cursor(range.from + insert.length)
    }
  }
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

const OPENER: Record<string, string> = { '}': '{', ')': '(', ']': '[' }

/**
 * The indentation of the line that opens the bracket closed at `pos`, in a
 * code block in `quotes` quotes that starts at `codeFrom`, or null if no line
 * of the block opens it. Strings and comments are not told apart from code.
 */
function openerIndent(state: EditorState, pos: number, codeFrom: number, quotes: number): string | null {
  const first = state.doc.lineAt(codeFrom).number + 1
  const stack: string[] = []
  for (let number = state.doc.lineAt(pos).number - 1; number >= first; number--) {
    const text = state.doc.line(number).text
    const code = text.slice(prefixLength(text, quotes))
    for (let index = code.length - 1; index >= 0; index--) {
      const char = code.charAt(index)
      if (OPENER[char]) stack.push(char)
      else if (CLOSER[char]) {
        if (stack.length === 0) return /^[ \t]*/.exec(code)?.[0] ?? ''
        stack.pop()
      }
    }
  }
  return null
}

/**
 * A closing bracket typed on an empty line of a quoted code block goes back
 * to the indentation of the line that opened it, as the code's language
 * does it outside a quote. There, the quote marks keep the language from
 * seeing that the line holds nothing else.
 */
const dedentClosing = EditorView.inputHandler.of((view, from, to, text) => {
  const { state } = view
  if (!OPENER[text] || state.selection.ranges.length > 1 || from !== to) return false
  const found = quotedCodeAt(state, from)
  if (!found || found.quotes === 0) return false
  const line = state.doc.lineAt(from)
  if (from === found.code.from || line.from === state.doc.lineAt(found.code.from).from) return false
  const quoted = prefixLength(line.text, found.quotes)
  if (quoted === 0 || from - line.from < quoted) return false
  if (!/^[ \t]*$/.test(line.text.slice(quoted, from - line.from))) return false
  if (!/^[ \t]*$/.test(line.text.slice(from - line.from))) return false
  const indent = openerIndent(state, from, found.code.from, found.quotes)
  if (indent === null) return false
  const start = line.from + quoted
  const insert = indent + text
  view.dispatch({
    changes: { from: start, to: from, insert },
    selection: { anchor: start + insert.length },
    userEvent: 'input.type'
  })
  return true
})

/** The quote marks in front of `pos` on its line, if `pos` is in a quote and after them; empty otherwise. */
export function quotePrefixAt(state: EditorState, pos: number): string {
  let quotes = 0
  for (let node: SyntaxNode | null = nodeAt(state, pos); node; node = node.parent) {
    if (node.name === 'Blockquote') quotes++
  }
  const line = state.doc.lineAt(pos)
  const marks = line.text.slice(0, prefixLength(line.text, quotes))
  if (!marks || pos - line.from < marks.length) return ''
  // A bare `>` still gets its space on the new lines.
  return /[ \t]$/.test(marks) ? marks : marks + ' '
}

/** `text` with `prefix` in front of every line after the first, unless they already have one. */
export function quotePasted(text: string, prefix: string): string {
  const lines = text.split(/\r\n?|\n/)
  if (!prefix || lines.length < 2) return text
  const rest = lines.slice(1).filter((line) => line.trim() !== '')
  // Copied out of the same quote, the lines kept their marks.
  if (rest.length > 0 && rest.every((line) => line.startsWith(prefix.trimEnd()))) return text
  return lines.map((line, index) => (index === 0 ? line : prefix + line)).join('\n')
}

/**
 * Text pasted or dropped into a quote or a callout gets the quote marks on
 * each of its lines, so that all of it stays in the box: pasted code lands
 * in the code block it is pasted into, rather than its second line ending
 * the callout. Text pasted at the very start of a line, before the marks,
 * is left as it is.
 */
const quotePaste = EditorState.transactionFilter.of((tr: Transaction): Transaction | TransactionSpec[] => {
  if (!tr.docChanged || !(tr.isUserEvent('input.paste') || tr.isUserEvent('input.drop'))) return tr
  const start = tr.startState
  const changes: { from: number; to: number; insert: string }[] = []
  let changed = false
  tr.changes.iterChanges((fromA, toA, _fromB, _toB, inserted) => {
    let insert = inserted.toString()
    const prefix = quotePrefixAt(start, fromA)
    if (prefix && inserted.lines > 1) {
      const quoted = quotePasted(insert, prefix).replace(/\n/g, start.lineBreak)
      if (quoted !== insert) {
        insert = quoted
        changed = true
      }
    }
    changes.push({ from: fromA, to: toA, insert })
  })
  if (!changed) return tr
  // The cursor goes after each pasted piece, as it does without the marks.
  const ends: number[] = []
  let shift = 0
  for (const change of changes) {
    shift += change.insert.length - (change.to - change.from)
    ends.push(change.to + shift)
  }
  const ranges = tr.newSelection.ranges
  const selection =
    ranges.length === ends.length && ranges.every((range) => range.empty)
      ? EditorSelection.create(ends.map((end) => EditorSelection.cursor(end)))
      : undefined
  return [
    {
      changes,
      selection,
      scrollIntoView: tr.scrollIntoView,
      userEvent: tr.isUserEvent('input.drop') ? 'input.drop' : 'input.paste'
    }
  ]
})

/**
 * Enter, Tab and closing brackets in a quoted code block, ahead of the
 * editor's own keys and Markdown's, and pasting into a quote.
 */
export const quotedCode: Extension = [
  Prec.high(
    keymap.of([
      { key: 'Enter', run: continueQuotedCode },
      { key: 'Tab', run: shiftQuotedCode(true), shift: shiftQuotedCode(false) }
    ])
  ),
  Prec.high(dedentClosing),
  quotePaste
]
