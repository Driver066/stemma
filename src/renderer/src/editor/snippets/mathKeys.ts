import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import { EditorSelection } from '@codemirror/state'
import type { EditorState, TransactionSpec } from '@codemirror/state'
import { formulaText } from './docMath'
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
export function autoFraction(source: string, math?: MathRange): { length: number; expansion: Expansion } | null {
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
    // Plot commas separate coordinates and range bounds, even without
    // spaces. Leave TeX's thin space (\,) and decimal commas in notes alone.
    const separator = math?.plot && char === ',' && text[index - 1] !== '\\'
    if (separator || ' $([{\n+-=<>&\t'.includes(char)) {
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
  return { length, expansion: expansion([math?.escapeBackslashes ? '\\' : '', `\\frac{${numerator}}{`, 0, '}', 1]) }
}

/** Environments laid out in rows, which Enter starts. */
const ROW_ENVIRONMENTS = new Set([
  'matrix',
  'matrix*',
  'pmatrix',
  'pmatrix*',
  'bmatrix',
  'bmatrix*',
  'Bmatrix',
  'Bmatrix*',
  'vmatrix',
  'vmatrix*',
  'Vmatrix',
  'Vmatrix*',
  'smallmatrix',
  'array',
  'darray',
  'subarray',
  'cases',
  'dcases',
  'rcases',
  'drcases',
  'align',
  'align*',
  'aligned',
  'alignat',
  'alignat*',
  'alignedat',
  'gather',
  'gather*',
  'gathered',
  'split'
])

/**
 * Of those, the ones without cells: a row of `gather` is one formula, and
 * `subarray` has one column.
 */
const NO_CELLS = new Set(['gather', 'gather*', 'gathered', 'subarray'])

function currentEnvironment(state: EditorState, pos: number, math: MathRange): string | null {
  const before = state.sliceDoc(math.plot?.from ?? math.from, pos)
  return environmentAt(math.plot ? withoutComments(before) : before)
}

/** Whether `pos` is inside a matrix-like environment of the formula. */
export function inMatrix(state: EditorState, pos: number, math: MathRange): boolean {
  const environment = currentEnvironment(state, pos, math)
  return environment !== null && ROW_ENVIRONMENTS.has(environment)
}

/** Whether `pos` is inside an environment whose rows are split into cells by `&`. */
export function inCells(state: EditorState, pos: number, math: MathRange): boolean {
  const environment = currentEnvironment(state, pos, math)
  return environment !== null && ROW_ENVIRONMENTS.has(environment) && !NO_CELLS.has(environment)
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

/** What closes each opening bracket that Tab can leave. */
const CLOSER: Record<string, string> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '\\{': '\\}',
  '\\lbrace': '\\rbrace',
  '\\lbrack': '\\rbrack',
  '\\langle': '\\rangle',
  '\\lvert': '\\rvert',
  '\\lVert': '\\rVert',
  '\\lfloor': '\\rfloor',
  '\\lceil': '\\rceil',
  '\\left': '\\right'
}
const CLOSERS = new Set(Object.values(CLOSER))

/**
 * The pieces of a formula that matter for Tab in a matrix: brackets, the
 * `&` and `\\` between cells and rows, and the start and end of
 * environments. A `\left` or `\right` takes its delimiter with it.
 */
const TOKEN =
  /\\(?:begin|end)\{[^{}]*\}|\\(?:left|right)(?![A-Za-z])\s*(?:\\[A-Za-z]+|\\.|[^\s\\])?|\\[A-Za-z]+|\\\\|\\.|[()[\]{}&]/g

type Piece = { kind: 'open' | 'close' | 'cell' | 'begin' | 'end'; key: string; from: number; to: number }

function* pieces(text: string): Generator<Piece> {
  for (const match of text.matchAll(TOKEN)) {
    const token = match[0]
    const from = match.index
    const to = from + token.length
    if (token.startsWith('\\begin{')) yield { kind: 'begin', key: token, from, to }
    else if (token.startsWith('\\end{')) yield { kind: 'end', key: token, from, to }
    else if (token === '&' || token === '\\\\') yield { kind: 'cell', key: token, from, to }
    else if (/^\\left(?![A-Za-z])/.test(token)) yield { kind: 'open', key: '\\left', from, to }
    else if (/^\\right(?![A-Za-z])/.test(token)) yield { kind: 'close', key: '\\right', from, to }
    else if (token in CLOSER) yield { kind: 'open', key: token, from, to }
    else if (CLOSERS.has(token)) yield { kind: 'close', key: token, from, to }
  }
}

/** An open bracket, or with `key` null the start of an environment, and where it is. */
interface Opened {
  key: string | null
  from: number
}

/**
 * What is still open at the end of `text`, outermost first. Each cell
 * starts afresh within its environment: a bracket left open in an earlier
 * cell is a slip of the pen.
 */
function openedAt(text: string): Opened[] {
  const stack: Opened[] = []
  const toLevel = (): void => {
    while (stack.length > 0 && stack.at(-1)!.key !== null) stack.pop()
  }
  for (const piece of pieces(text)) {
    if (piece.kind === 'begin') stack.push({ key: null, from: piece.from })
    else if (piece.kind === 'end') {
      toLevel()
      stack.pop()
    } else if (piece.kind === 'cell') toLevel()
    else if (piece.kind === 'open') stack.push({ key: piece.key, from: piece.from })
    else {
      // A closing bracket closes the nearest one of its kind in the cell;
      // one with no partner, as in [0, 1), closes nothing.
      for (let at = stack.length - 1; at >= 0 && stack[at].key !== null; at--) {
        if (CLOSER[stack[at].key!] === piece.key) {
          stack.length = at
          break
        }
      }
    }
  }
  return stack
}

/** The brackets of the cell that are still open at the end of `text`, innermost last. */
function openBrackets(text: string): string[] {
  const stack = openedAt(text)
  const level = stack.findLastIndex((opened) => opened.key === null)
  return stack.slice(level + 1).map((opened) => opened.key!)
}

/**
 * Where the bracket opened by `open` closes in `text`, which starts inside
 * it: the end of its closing bracket, or -1 if the cell ends first.
 */
function closingEnd(text: string, open: string): number {
  const stack: (string | null)[] = []
  for (const piece of pieces(text)) {
    const nested = stack.includes(null)
    if (piece.kind === 'begin') stack.push(null)
    else if (piece.kind === 'end') {
      if (!nested) return -1
      while (stack.at(-1) !== null) stack.pop()
      stack.pop()
    } else if (piece.kind === 'cell') {
      if (!nested) return -1
    } else if (piece.kind === 'open') stack.push(piece.key)
    else {
      let at = stack.length - 1
      while (at >= 0 && stack[at] !== null && CLOSER[stack[at]!] !== piece.key) at--
      if (at >= 0 && stack[at] !== null) stack.length = at
      else if (!nested && piece.key === CLOSER[open]) return piece.to
    }
  }
  return -1
}

/**
 * `text` with its comments, from an unescaped `%` to the end of the line,
 * turned into spaces, so that a bracket in a comment is not one of the
 * formula's. Positions stay where they were.
 */
function withoutComments(text: string): string {
  return text.replace(/((?:^|[^\\])(?:\\\\)*)(%[^\n]*)/g, (_, lead: string, comment: string) =>
    lead + ' '.repeat(comment.length)
  )
}

/**
 * Tab in math with a snippet stop still ahead at `stop`: out of the bracket
 * the cursor is in, instead, when going to the stop would also leave the
 * bracket around that one. Stops of different snippets can sit far apart:
 * in \left[ \left( x| \right) \right] the next stop may be behind the
 * outer bracket, and Tab then leaves one bracket at a time. Going from one
 * argument to the next, as in \frac{a|}{}, stays as it is. Null if the
 * stop is the place to go.
 */
export function leaveBracketBeforeStop(
  state: EditorState,
  pos: number,
  math: MathRange,
  stop: number
): TransactionSpec | null {
  if (stop <= pos || stop > math.to) return null
  const formula = formulaText(state, math)
  const text = withoutComments(formula.text)
  const offset = formula.offset(pos)
  const opened = openedAt(text.slice(0, offset))
  const inner = opened.at(-1)
  if (!inner || inner.key === null) return null
  const end = closingEnd(text.slice(offset), inner.key)
  if (end === -1 || formula.offset(stop) <= offset + end) return null
  // Past the bracket, the stop may still be within what holds it.
  const outside = opened.slice(0, -1)
  const atStop = openedAt(text.slice(0, formula.offset(stop)))
  if (outside.every((item, index) => atStop[index]?.from === item.from)) return null
  return {
    selection: EditorSelection.cursor(formula.position(offset + end)),
    scrollIntoView: true,
    userEvent: 'select'
  }
}

/** An empty argument still to be filled in, as the second one of `\frac{x}{}`. */
const EMPTY_ARGUMENT = /\{(\s*)\}/g

/**
 * Tab in a cell of a matrix or an aligned environment, before it starts
 * the next cell: out of the bracket the cursor is in, if the bracket closes
 * in the same cell; or else into an empty `{}` that is still ahead in the
 * cell. Null if there is neither, and Tab starts the next cell.
 */
export function leaveCellBracket(
  state: EditorState,
  pos: number,
  math: MathRange
): TransactionSpec | null {
  const formula = formulaText(state, math)
  const text = withoutComments(formula.text)
  const offset = formula.offset(pos)
  const before = text.slice(0, offset)
  const after = text.slice(offset)
  const open = openBrackets(before).at(-1)
  if (open !== undefined) {
    const end = closingEnd(after, open)
    if (end !== -1) {
      return {
        selection: EditorSelection.cursor(formula.position(offset + end)),
        scrollIntoView: true,
        userEvent: 'select'
      }
    }
    return null
  }
  // The rest of the cell, at its own level.
  let cellEnd = after.length
  let depth = 0
  for (const piece of pieces(after)) {
    if (piece.kind === 'begin') depth++
    else if (piece.kind === 'end' && depth-- === 0) {
      cellEnd = piece.from
      break
    } else if (piece.kind === 'cell' && depth === 0) {
      cellEnd = piece.from
      break
    }
  }
  // An escaped brace, as in \{\}, is a bracket and not an argument.
  const empty = [...after.slice(0, cellEnd).matchAll(EMPTY_ARGUMENT)].find(
    (match) => after[match.index - 1] !== '\\'
  )
  if (!empty) return null
  return {
    selection: EditorSelection.cursor(formula.position(offset + empty.index + 1 + empty[1].length)),
    scrollIntoView: true,
    userEvent: 'select'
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
    (spaced ? '' : ' ') + (math.escapeBackslashes ? '\\\\\\\\' : '\\\\') +
    (math.display && math.pythonQuote?.length !== 1 ? '\n' + linePrefix(state, pos) : ' ')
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
  const after = state.sliceDoc(pos, math.plot?.to ?? math.to)
  const rest = math.plot ? withoutComments(after) : after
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
  if (!math.closed || math.plot) return null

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
