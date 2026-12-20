import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode, Tree } from '@lezer/common'
import { isPlotFence } from '../../../../shared/plot/messages'
import { docMath, docMathAt } from './docMath'
import type { SnippetMode } from './snippet'

/** The formula that a position is in. */
export interface MathRange {
  /** Formula text, or one plot line without its comment. */
  from: number
  to: number
  /** Where the closing dollars end. Equal to `to` if the formula is not closed. */
  outerTo: number
  /** Shown on its own (`$$`), as opposed to inside a line (`$`). */
  display: boolean
  /** A block with lines to itself, as opposed to math inside a paragraph. */
  block: boolean
  closed: boolean
  /** The rest of the plot is relevant only for multi-line environments such as cases. */
  plot?: { from: number; to: number }
  /** TeX in a non-raw Python literal needs two backslashes for each one. */
  escapeBackslashes?: boolean
  /** The delimiter of a docstring being edited directly in Python source. */
  pythonQuote?: string
}

export interface EditContext {
  mode: SnippetMode
  /** Set in the modes `inline`, `block` and `mathText`. */
  math: MathRange | null
}

/** Commands whose argument is words or a name, not math. */
const TEXT_COMMANDS = new Set([
  'text',
  'textbf',
  'textit',
  'textrm',
  'textsf',
  'texttt',
  'textnormal',
  'mbox',
  'hbox',
  'tag',
  'label',
  'operatorname',
  'color',
  'begin',
  'end'
])

/** How far back from the cursor a formula is read. Longer formulas are rare. */
const SCAN_LIMIT = 4000

/**
 * Whether the end of `source`, the start of a formula up to the cursor, is
 * inside the braces of a command such as `\text{}`.
 */
export function inTextCommand(source: string): boolean {
  return openCommands(source).some((name) => TEXT_COMMANDS.has(name))
}

/**
 * The commands whose braces the end of `source` is inside, outermost
 * first: `pu` for `\pu{3 x`. Braces of no command are left out.
 */
export function openCommands(source: string): string[] {
  const open: (string | null)[] = []
  let command: string | null = null
  for (let index = 0; index < source.length; index++) {
    const char = source[index]
    if (char === '\\') {
      const name = /^[A-Za-z]+\*?/.exec(source.slice(index + 1, index + 40))
      if (name) {
        command = name[0].replace('*', '')
        index += name[0].length
      } else {
        command = null
        index++ // an escaped character, such as \{
      }
    } else if (char === '{') {
      open.push(command)
      command = null
    } else if (char === '}') {
      open.pop()
      command = null
    } else if (char !== ' ') {
      command = null
    }
  }
  return open.filter((name): name is string => name !== null)
}

/** The environments, as in `\begin{pmatrix}`, that the end of `source` is inside, outermost first. */
export function openEnvironments(source: string): string[] {
  const open: string[] = []
  for (const match of source.matchAll(/\\(begin|end)\{([^{}]*)\}/g)) {
    if (match[1] === 'begin') open.push(match[2])
    else open.pop()
  }
  return open
}

/** The environment, as in `\begin{pmatrix}`, that the end of `source` is inside. */
export function environmentAt(source: string): string | null {
  return openEnvironments(source).at(-1) ?? null
}

function treeAt(state: EditorState, pos: number): Tree {
  return ensureSyntaxTree(state, Math.min(state.doc.length, pos + 1), 50) ?? syntaxTree(state)
}

function mathOf(state: EditorState, pos: number, math: MathRange): EditContext {
  const source = state.sliceDoc(Math.max(math.from, pos - SCAN_LIMIT), pos)
  const mode = inTextCommand(math.escapeBackslashes ? source.replaceAll('\\\\', '\\') : source) ? 'mathText' : math.display ? 'block' : 'inline'
  return { mode, math }
}

/** A plot line accepts formula typing, but commands that act on dollar math
 * (including Plot Math itself) must still see a fenced code block. */
function plotLine(state: EditorState, pos: number, fence: SyntaxNode): MathRange | null {
  const info = fence.getChild('CodeInfo')
  if (!info || !isPlotFence(state.sliceDoc(info.from, info.to))) return null
  const close = fence.getChildren('CodeMark')[1]
  const plot = {
    from: state.doc.lineAt(fence.from).to + 1,
    to: close ? state.doc.lineAt(close.from).from - 1 : fence.to
  }
  if (pos < plot.from || pos > plot.to) return null
  const line = state.doc.lineAt(pos)
  // While editing the closing fence, trailing text can turn it back into code.
  if (/^[\s>]*(?:```|~~~)/.test(line.text)) return null
  // A backslash escapes the next character, just as in the plot reader.
  let to = line.to
  for (const match of line.text.matchAll(/\\.|%/g)) {
    if (match[0] === '%') {
      to = line.from + match.index
      break
    }
  }
  if (pos > to) return null
  return { from: line.from, to, outerTo: to, display: true, block: true, closed: true, plot }
}

/** Where `pos` is: in text, in math or in code. */
export function contextAt(state: EditorState, pos: number, use: 'formula' | 'typing' = 'formula'): EditContext {
  const place = placeAt(state, pos, use)
  if (place === 'code') return { mode: 'code', math: null }
  return place ? mathOf(state, pos, place) : { mode: 'text', math: null }
}

/**
 * The formula that `pos` is in, or null in text and code. Cheaper than
 * `contextAt`, which also reads the formula to tell `\text{}` apart.
 */
export function mathAt(state: EditorState, pos: number): MathRange | null {
  const place = placeAt(state, pos)
  return place === 'code' ? null : place
}

/** Whether `pos` is in math, in code (a code block or inline code), or in text (null). */
export function placeAt(state: EditorState, pos: number, use: 'formula' | 'typing' = 'formula'): MathRange | 'code' | null {
  if (state.facet(docMath)) return docMathAt(state, pos) ?? 'code'
  const tree = treeAt(state, pos)
  for (const side of [-1, 1] as const) {
    for (let node: SyntaxNode | null = tree.resolveInner(pos, side); node; node = node.parent) {
      const { name } = node
      if (name === 'FencedCode') {
        return use === 'typing' && !state.readOnly ? plotLine(state, pos, node) ?? 'code' : 'code'
      }
      if (name === 'CodeBlock') return 'code'
      if (name === 'InlineCode' && node.from < pos && pos < node.to) return 'code'
      if (name !== 'InlineMath' && name !== 'BlockMath') continue
      const [open, close] = node.getChildren('MathMark')
      if (!open) continue
      const display = open.to - open.from === 2
      const block = name === 'BlockMath'
      if (close) {
        if (pos >= open.to && pos <= close.from) {
          return { from: open.to, to: close.from, outerTo: close.to, display, block, closed: true }
        }
      } else if (pos >= open.to) {
        // A block whose closing dollars are yet to be typed.
        return { from: open.to, to: node.to, outerTo: node.to, display, block, closed: false }
      }
    }
  }
  return emptyFormula(state, tree, pos)
}

/**
 * A formula with nothing in it yet, `$$` with the cursor between the
 * dollars. The parser cannot know it for one: at the start of a line the
 * same two dollars open a block.
 */
function emptyFormula(state: EditorState, tree: Tree, pos: number): MathRange | null {
  const line = state.doc.lineAt(pos)
  const isBlank = (char: string): boolean => char === ' ' || char === '\t'
  let left = pos - line.from - 1
  while (left >= 0 && isBlank(line.text[left])) left--
  let right = pos - line.from
  while (right < line.length && isBlank(line.text[right])) right++
  if (left < 0 || line.text[left] !== '$' || line.text[right] !== '$') return null
  if (line.text[left - 1] === '\\') return null

  // Neither dollar may belong to a finished formula next to the cursor.
  const free = (at: number): boolean => {
    const node = tree.resolveInner(at, 1)
    return !(node.name === 'MathMark' && node.parent?.getChildren('MathMark').length === 2)
  }
  if (!free(line.from + left) || !free(line.from + right)) return null
  return {
    from: line.from + left + 1,
    to: line.from + right,
    outerTo: line.from + right + 1,
    display: false,
    block: false,
    closed: true
  }
}
