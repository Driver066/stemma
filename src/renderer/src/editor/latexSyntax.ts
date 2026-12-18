import { StreamLanguage } from '@codemirror/language'
import type { StringStream } from '@codemirror/language'
import { Tag } from '@lezer/highlight'
import { LATEX_COLORS } from '../../../shared/colorThemes'

// Give LaTeX its own tags so a color change never recolors other languages.
const tokens = [...LATEX_COLORS, 'latex-title', 'latex-bracket'] as const
const tokenTable = Object.fromEntries(tokens.map((key) => [key, Tag.define()]))
export const latexStyles = tokens.map((key) => ({ tag: tokenTable[key], class: key }))

const headings = /^(part|chapter|(?:sub){0,2}section|(?:sub)?paragraph|title|frametitle)$/
const references = /^(label|(?:eq|auto|page|name|v|c|C|V|sub)?ref|(?:auto|paren|text|no|foot|smart|super)?cite[a-z]*|bibitem)$/i
const words = /^(text[a-zA-Z]*|mbox|hbox|tag|operatorname|intertext|shortintertext|emph|caption)$/
const mathEnvironments = /^(math|displaymath|equation|eqnarray|align|alignat|xalignat|xxalignat|flalign|gather|multline|aligned|alignedat|gathered|multlined|split|cases|dcases|[pbBvV]?matrix|smallmatrix|array)\*?$/
const literalEnvironments = /^(verbatim|Verbatim|lstlisting|minted|comment)\*?$/

type Mode = 'text' | 'math' | 'title' | 'reference'
type Argument = Mode | 'begin' | 'end'
interface Frame {
  close: string
  mode: Mode
  /** After a short title or citation note, the required argument is still to come. */
  resume?: Argument
}
interface State {
  // Frames are immutable. StreamLanguage copies the array at parse checkpoints.
  frames: Frame[]
  pending?: Argument
  environment?: 'begin' | 'end'
  name?: string
  literalEnd?: string
}

/** A missing brace in a formula must not color the paragraphs after its end. */
function closeMath(state: State, delimiter: string): void {
  const index = state.frames.findLastIndex((frame) => frame.close === delimiter)
  if (index >= 0) state.frames.length = index
}

function environment(state: State): void {
  const name = state.name ?? ''
  if (state.environment === 'begin' && literalEnvironments.test(name)) {
    state.literalEnd = '\\end{' + name + '}'
  } else if (mathEnvironments.test(name)) {
    if (state.environment === 'begin') state.frames.push({ close: name, mode: 'math' })
    else closeMath(state, name)
  }
  state.environment = undefined
  state.name = undefined
}

function command(stream: StringStream, state: State, mode: Mode): string {
  if (!stream.eatWhile(/[a-zA-Z@]/)) {
    const symbol = stream.next()
    if (symbol === '\\') return 'latex-delimiter'
    if (symbol === '(' || symbol === '[') {
      state.frames.push({ close: symbol === '(' ? '\\)' : '\\]', mode: 'math' })
      return 'latex-delimiter'
    }
    if (symbol === ')' || symbol === ']') {
      closeMath(state, '\\' + symbol)
      return 'latex-delimiter'
    }
    return 'latex-command'
  }

  const name = stream.current().slice(1)
  if (name === 'verb') {
    stream.eat('*')
    const delimiter = stream.next()
    if (delimiter && stream.skipTo(delimiter)) stream.next()
    else stream.skipToEnd()
    return 'latex-command'
  }
  if (headings.test(name)) {
    stream.eat('*')
    state.pending = 'title'
    return 'latex-structure'
  }
  if (name === 'begin' || name === 'end') {
    state.pending = name
    return 'latex-structure'
  }
  if (/^(maketitle|documentclass|usepackage|appendix|tableofcontents|item)$/.test(name)) return 'latex-structure'
  if (references.test(name)) state.pending = 'reference'
  else if (words.test(name)) state.pending = 'text'
  else if (name === 'ensuremath') state.pending = 'math'
  else return mode === 'math' ? 'latex-math-command' : 'latex-command'
  stream.eat('*')
  return 'latex-command'
}

function token(stream: StringStream, state: State): string | null {
  if (state.literalEnd) {
    const end = stream.string.indexOf(state.literalEnd, stream.pos)
    if (end !== stream.pos) {
      stream.pos = end < 0 ? stream.string.length : end
      return null
    }
    state.literalEnd = undefined
  }
  if (stream.eatSpace()) return null
  if (stream.eat('%')) {
    stream.skipToEnd()
    return 'latex-comment'
  }
  // Wait for the closing brace before changing modes, even across a line break.
  if (state.environment) {
    if (stream.eat('}')) {
      environment(state)
      return 'latex-bracket'
    }
    if (stream.eatWhile(/[^{}%\\\s]/)) {
      state.name = stream.current()
      return 'latex-environment'
    }
    state.environment = undefined
    state.name = undefined
  }
  const top = state.frames.at(-1)
  const mode = top?.mode ?? 'text'
  const arg = state.pending
  state.pending = undefined
  const ch = stream.next()
  if (ch === '\\') return command(stream, state, mode)
  if (ch === '$') {
    // In adjacent inline formulas $a$$b$, the middle dollars close and reopen.
    // Look through unfinished math groups, stopping at a text argument
    // where a dollar may legitimately introduce a nested formula.
    let i = state.frames.length - 1
    while (i >= 0 && state.frames[i].mode === 'math' && state.frames[i].close === '}') i--
    const close = state.frames[i]?.close
    if (close === '$' || (close === '$$' && stream.eat('$'))) state.frames.length = i
    else state.frames.push({ close: stream.eat('$') ? '$$' : '$', mode: 'math' })
    return 'latex-delimiter'
  }
  if (ch === '{') {
    if (arg === 'begin' || arg === 'end') state.environment = arg
    else state.frames.push({ close: '}', mode: arg ?? mode })
    return 'latex-bracket'
  }
  if (ch === '[' && (arg || top?.close === ']')) {
    state.frames.push({ close: ']', mode: arg === 'title' ? 'title' : mode, resume: arg })
    return 'latex-bracket'
  }
  if (ch === '}' || ch === ']') {
    if (top?.close === ch) {
      state.frames.pop()
      state.pending = top.resume
    }
    return 'latex-bracket'
  }
  if (ch === '[') return 'latex-bracket'
  if (ch === '&') return 'latex-delimiter'
  stream.eatWhile(/[^\\%{}$\[\]&\s]/)
  if (mode === 'math') return 'latex-math'
  if (mode === 'reference') return 'latex-reference'
  if (mode === 'title') return 'latex-title'
  return null
}

export const latexLanguage = StreamLanguage.define<State>({
  name: 'latex',
  tokenTable,
  startState: () => ({ frames: [] }),
  // A paragraph break ends unfinished inline math while the user types.
  blankLine(state) {
    if (state.literalEnd) return
    state.pending = state.environment = state.name = undefined
    const first = state.frames.findIndex(({ close }) => close === '$' || close === '\\)')
    if (first >= 0) state.frames.length = first
  },
  token,
  languageData: { commentTokens: { line: '%' } }
})
