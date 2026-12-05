import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { environmentAt } from './context'
import type { MathRange } from './context'
import { SNIPPET_VARIABLES } from './snippet'
import { expansion } from './template'
import type { Expansion } from './template'

/**
 * What a few keys do inside math besides expanding snippets: `/` makes a
 * fraction of what is before it, Tab leaves brackets and formulas, and in a
 * matrix Tab and Enter start the next cell and row. The behavior follows
 * LaTeX Suite.
 */

const OPENING: Record<string, string> = { ')': '(', ']': '[', '}': '{' }

/** The index of the bracket that the closing bracket at `index` closes, or -1. */
function matchingOpen(text: string, index: number): number {
  const close = text[index]
  const open = OPENING[close]
  let depth = 0
  for (let at = index; at >= 0; at--) {
    if (text[at] === close) depth++
    else if (text[at] === open && --depth === 0) return at
  }
  return -1
}

/** The index of the bracket that closes the opening bracket at `index`, or -1. */
function matchingClose(text: string, index: number, open: string, close: string): number {
  let depth = 0
  for (let at = index; at < text.length; at++) {
    if (text[at] === open) depth++
    else if (text[at] === close && --depth === 0) return at
  }
  return -1
}

/**
 * Whether `close` is a closing bracket that has its opening bracket in
 * `source`, a whole formula: every bracket of its kind is one of a pair.
 * Typing it in front of the same bracket then means stepping over that one.
 */
export function closesPair(source: string, close: string): boolean {
  const open = OPENING[close]
  if (open === undefined) return false
  let depth = 0
  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (char === '\\') index++
    else if (char === open) depth++
    else if (char === close && --depth < 0) return false
  }
  return depth === 0
}

const GREEK_THEN_SPACE = new RegExp(`(${SNIPPET_VARIABLES.GREEK}) ([^ ])`, 'g')

/**
 * The fraction that typing `/` at the end of `source` makes: the term
 * before the cursor becomes the numerator. `source` is the formula from its
 * start to the cursor. Null if there is nothing to make a fraction of.
 */
export function autoFraction(source: string): { length: number; expansion: Expansion } | null {
  // A Greek letter and what follows it, as in "\pi r", stay together.
  const text = source.replace(GREEK_THEN_SPACE, '$1#$2')
  let start = 0
  for (let index = text.length - 1; index >= 0; index--) {
    const char = text[index]
    if (char in OPENING) {
      index = matchingOpen(text, index)
      if (index === -1) return null
      continue
    }
    // The numerator ends at a space, an opening bracket, a sign, a
    // comparison, or the "&" between the cells of a matrix.
    if (' $([{\n+-=<>&\t'.includes(char)) {
      start = index + 1
      break
    }
  }
  let numerator = source.slice(start)
  if (numerator === '') return null
  const length = numerator.length
  // (a+b)/ gives \frac{a+b}{}: the brackets were only there for grouping.
  if (
    numerator.startsWith('(') &&
    matchingClose(numerator, 0, '(', ')') === numerator.length - 1
  ) {
    numerator = numerator.slice(1, -1)
  }
  return { length, expansion: expansion([`\\frac{${numerator}}{`, 0, '}', 1]) }
}

/** Environments laid out in cells and rows. */
const MATRIX_ENVIRONMENTS = new Set([
  'matrix',
  'pmatrix',
  'bmatrix',
  'Bmatrix',
  'vmatrix',
  'Vmatrix',
  'smallmatrix',
  'array',
  'cases',
  'dcases',
  'rcases',
  'align',
  'align*',
  'aligned',
  'alignat',
  'alignedat',
  'gather',
  'gather*',
  'gathered',
  'split'
])

/** Whether `pos` is inside a matrix-like environment of the formula. */
export function inMatrix(state: EditorState, pos: number, math: MathRange): boolean {
  const environment = environmentAt(state.sliceDoc(math.from, pos))
  return environment !== null && MATRIX_ENVIRONMENTS.has(environment)
}

/** Tab in a matrix: the next cell. */
export function nextCell(state: EditorState, pos: number): TransactionSpec {
  const insert = /\s$/.test(state.sliceDoc(pos - 1, pos)) ? '& ' : ' & '
  return {
    changes: { from: pos, insert },
    selection: EditorSelection.cursor(pos + insert.length),
    scrollIntoView: true,
    userEvent: 'input'
  }
}

/**
 * What a quote or an indented block puts at the start of each of its lines:
 * the line's indentation and its quote marks. Which ">" is a quote mark is
 * for the parser to say, since a line of a formula can start with one too.
 */
export function linePrefix(state: EditorState, pos: number): string {
  const line = state.doc.lineAt(pos)
  const tree = ensureSyntaxTree(state, line.to, 50) ?? syntaxTree(state)
  let end = /^[ \t]*/.exec(line.text)?.[0].length ?? 0
  while (
    line.text[end] === '>' &&
    tree.resolveInner(line.from + end, 1).name === 'QuoteMark'
  ) {
    end++
    if (line.text[end] === ' ' || line.text[end] === '\t') end++
  }
  return line.text.slice(0, end)
}

/** Enter in a matrix: the next row. */
export function nextRow(state: EditorState, pos: number, math: MathRange): TransactionSpec {
  const spaced = /\s$/.test(state.sliceDoc(pos - 1, pos))
  // Math inside a line stays on its line.
  const insert =
    (spaced ? '' : ' ') + '\\\\' + (math.display ? '\n' + linePrefix(state, pos) : ' ')
  return {
    changes: { from: pos, insert },
    selection: EditorSelection.cursor(pos + insert.length),
    scrollIntoView: true,
    userEvent: 'input'
  }
}

/** Shift+Enter in a matrix: out of it, to after its `\end{...}`. */
export function leaveEnvironment(
  state: EditorState,
  pos: number,
  math: MathRange
): TransactionSpec | null {
  const rest = state.sliceDoc(pos, math.to)
  let depth = 0
  for (const match of rest.matchAll(/\\(begin|end)\{[^{}]*\}/g)) {
    if (match[1] === 'begin') depth++
    else if (depth-- === 0) {
      return {
        selection: EditorSelection.cursor(pos + match.index + match[0].length),
        scrollIntoView: true,
        userEvent: 'select'
      }
    }
  }
  return null
}

/**
 * Tab in math: to after the next closing bracket, or, with none ahead, out
 * of the formula.
 */
export function tabOut(state: EditorState, pos: number, math: MathRange): TransactionSpec | null {
  const rest = state.sliceDoc(pos, math.to)
  const bracket = /[)\]}]|\\rangle/.exec(rest)
  if (bracket) {
    return {
      selection: EditorSelection.cursor(pos + bracket.index + bracket[0].length),
      scrollIntoView: true,
      userEvent: 'select'
    }
  }
  if (!math.closed) return null

  if (!math.block) {
    // Spaces left at the end of the formula go: "$x $" is not good form.
    const content = state.sliceDoc(math.from, math.to)
    const trimmed = content.trimEnd()
    const cut = trimmed === '' ? 0 : content.length - trimmed.length
    return {
      changes: { from: math.to - cut, to: math.to },
      selection: EditorSelection.cursor(math.outerTo - cut),
      scrollIntoView: true,
      userEvent: 'select'
    }
  }
  // Out of a block: to the line below it, which is made if there is none.
  const last = state.doc.lineAt(math.outerTo)
  if (last.number === state.doc.lines) {
    return {
      changes: { from: last.to, insert: '\n' },
      selection: EditorSelection.cursor(last.to + 1),
      scrollIntoView: true,
      userEvent: 'input'
    }
  }
  return {
    selection: EditorSelection.cursor(last.to + 1),
    scrollIntoView: true,
    userEvent: 'select'
  }
}
