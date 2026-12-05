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

/** Commands inside brackets that make them grow, as in LaTeX Suite. */
export const ENLARGE_TRIGGERS = ['\\sum', '\\int', '\\frac', '\\prod', '\\bigcup', '\\bigcap']

/** Opening brackets that can grow, and what closes each. */
const GROWING: Record<string, string> = {
  '(': ')',
  '[': ']',
  '\\{': '\\}',
  '\\lbrace': '\\rbrace',
  '\\lbrack': '\\rbrack',
  '\\langle': '\\rangle',
  '\\lvert': '\\rvert',
  '\\lVert': '\\rVert',
  '\\lfloor': '\\rfloor',
  '\\lceil': '\\rceil'
}
const CLOSING = new Map([...Object.entries(GROWING), ['{', '}']].map(([open, close]) => [close, open]))

/** Commands that give the bracket after them a size of its own. */
const SIZED = /^\\(?:left|right|middle|big|Big|bigg|Bigg)[lrm]?$/

/** A change to a formula's text, at positions in that text. */
export interface TextChange {
  from: number
  to: number
  insert: string
}

/**
 * The changes that make brackets in `source`, a whole formula, grow to fit
 * a sum, an integral or a fraction inside them: `(\frac{a}{b})` becomes
 * `\left( \frac{a}{b} \right)`. Brackets that already have a size, such as
 * `\left(` or `\big[`, and braces stay as they are.
 */
export function bracketsToEnlarge(source: string, triggers = ENLARGE_TRIGGERS): TextChange[] {
  interface Open {
    token: string
    from: number
    to: number
    /** Brackets that stay as they are: sized already, braces, or a command's optional argument. */
    fixed: boolean
    /** How many environments were open around it. */
    depth: number
    /** Whether a cell or row of its environment ends inside it, where \left and \right cannot pair up. */
    split: boolean
  }
  const open: Open[] = []
  const changes: TextChange[] = []
  let sized = false
  // Whether the token before was a command, whose [ starts an optional argument, as in \sqrt[3].
  let afterCommand = false
  let depth = 0
  for (let index = 0; index < source.length; ) {
    let token = source[index]
    if (token === '\\') {
      const name = /^[A-Za-z]+/.exec(source.slice(index + 1, index + 40))
      token = name ? '\\' + name[0] : source.slice(index, index + 2)
    }
    const from = index
    index += token.length
    if (SIZED.test(token)) {
      sized = true
      afterCommand = false
      continue
    }
    if (token === '\\begin') depth++
    else if (token === '\\end') depth = Math.max(0, depth - 1)
    else if (token === '&' || token === '\\\\') {
      for (const pair of open) if (pair.depth === depth) pair.split = true
    }
    if (token === '{' || token in GROWING) {
      const fixed = token === '{' || sized || (token === '[' && afterCommand)
      open.push({ token, from, to: index, fixed, depth, split: false })
    } else if (CLOSING.has(token)) {
      const opener = CLOSING.get(token)
      let at = open.length - 1
      while (at >= 0 && open[at].token !== opener) at--
      if (at >= 0) {
        const pair = open[at]
        open.length = at
        const inside = source.slice(pair.to, from)
        if (!pair.fixed && !pair.split && !sized && triggers.some((name) => inside.includes(name))) {
          changes.push({ from: pair.from, to: pair.to, insert: `\\left${pair.token} ` })
          changes.push({ from, to: index, insert: ` \\right${token}` })
        }
      }
    } else if (token.trim() === '') {
      continue
    }
    sized = false
    afterCommand = /^\\[A-Za-z]+$/.test(token)
  }
  return changes.sort((a, b) => a.from - b.from)
}

/**
 * A snippet's text without the space at its end, for math inside a line,
 * as LaTeX Suite's "remove snippet whitespace" does: `\frac{d}{dx} ` and
 * `\lim_{ $0 } $1` lose the space before the end or before the last stop.
 */
export function trimSnippetEnd(template: string, next = ''): string {
  let trimmed = template
  if (template.endsWith(' ')) trimmed = template.trimEnd()
  else {
    const last = / (\$\d)$/.exec(template)
    if (last) trimmed = template.slice(0, last.index) + last[1]
  }
  // A command such as \oplus keeps its space before a letter that follows, or the two would run together.
  if (/[A-Za-z]/.test(next) && /\\[A-Za-z]+(?:\$\d)?$/.test(trimmed)) return template
  return trimmed
}
