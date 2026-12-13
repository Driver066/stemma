import { ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState } from '@codemirror/state'
import type { SyntaxNode, Tree } from '@lezer/common'
import { commentMasks, hasWords, makePiece } from '../../../shared/spell/prose'
import type { Mask, PieceMode, ProsePiece } from '../../../shared/spell/prose'
import { noteCell } from '../editor/notePath'

/**
 * The text of a note, or of the comments of code, that the spelling and
 * grammar check reads, cut into pieces: each paragraph, heading or table
 * cell of a note, each comment or docstring of code. What is not prose,
 * such as math, code, links and front matter, is left out or blanked.
 */

/** Blocks of a note that are not prose at all. */
const SKIPPED_BLOCKS = new Set([
  'FrontMatter',
  'FencedCode',
  'CodeBlock',
  'BlockMath',
  'HTMLBlock',
  'CommentBlock',
  'ProcessingInstructionBlock',
  'PercentCommentBlock',
  'LinkReference',
  'HorizontalRule',
  'CenterTag',
  'TableDelimiter'
])

/** Blocks of a note that hold a line or more of text, and how much of it is checked. */
const TEXT_BLOCKS: Record<string, PieceMode> = {
  Paragraph: 'prose',
  ATXHeading1: 'prose',
  ATXHeading2: 'prose',
  ATXHeading3: 'prose',
  ATXHeading4: 'prose',
  ATXHeading5: 'prose',
  ATXHeading6: 'prose',
  SetextHeading1: 'prose',
  SetextHeading2: 'prose',
  // A cell is a few words, not a sentence.
  TableCell: 'words',
  TableHeader: 'words'
}

/** Inline parts of a note put out of the text with a stand-in word, so that the sentence around them still reads. */
const STANDIN_NODES = new Set(['InlineMath', 'InlineCode', 'WikiLink', 'Embed', 'Image', 'URL', 'Autolink'])

/** Inline parts of a note that are blanked out: marks, tags, markup and labels. */
const BLANK_NODES = new Set([
  'HTMLTag',
  'Comment',
  'PercentComment',
  'HashTag',
  'FootnoteRef',
  'FootnoteDefLabel',
  'BlockId',
  'Escape',
  'Entity',
  'LinkLabel',
  'LinkTitle',
  'ProcessingInstruction'
])

function isMark(name: string): boolean {
  return name.endsWith('Mark') || name === 'TaskMarker' || name === 'TableDelimiter'
}

/** The whole tree of the state's document, parsing what is left if it can in a moment. */
function treeOf(state: EditorState): Tree {
  return ensureSyntaxTree(state, state.doc.length, 200) ?? syntaxTree(state)
}

/** The masks for the inline parts of a block, with offsets from `from`. */
function inlineMasks(block: SyntaxNode, from: number): Mask[] {
  const masks: Mask[] = []
  const visit = (node: SyntaxNode): void => {
    for (let child = node.firstChild; child; child = child.nextSibling) {
      const name = child.name
      const at = { from: child.from - from, to: child.to - from }
      // The words of a link are checked, its address is not.
      if (node.name === 'Link' && name === 'URL') masks.push(at)
      else if (STANDIN_NODES.has(name)) masks.push({ ...at, standIn: true })
      else if (BLANK_NODES.has(name) || isMark(name)) masks.push(at)
      else visit(child)
    }
  }
  visit(block)
  return masks
}

/** A callout's `[!note]` and the `>` of quoted lines after the first, which belong to the quote, not the text. */
function lineMasks(text: string): Mask[] {
  const masks: Mask[] = []
  const callout = /^\s*\[![\w-]+\][+-]?/.exec(text)
  if (callout) masks.push({ from: 0, to: callout[0].length })
  let offset = 0
  for (const line of text.split('\n')) {
    if (offset > 0) {
      const quote = /^[ \t]*(?:>[ \t]?)+/.exec(line)
      if (quote) masks.push({ from: offset, to: offset + quote[0].length })
    }
    offset += line.length + 1
  }
  return masks
}

/** The pieces of a note to check. */
export function notePieces(state: EditorState): ProsePiece[] {
  const pieces: ProsePiece[] = []
  const doc = state.doc
  // The editor of a table cell: its text is a cell's, a few words.
  const inCell = state.facet(noteCell) !== null
  treeOf(state).iterate({
    enter(node) {
      if (SKIPPED_BLOCKS.has(node.name)) return false
      const mode = inCell && TEXT_BLOCKS[node.name] !== undefined ? 'words' : TEXT_BLOCKS[node.name]
      if (mode === undefined) return true
      // A table's header row holds cells; the cells are the pieces.
      if (node.name === 'TableHeader') return true
      const text = doc.sliceString(node.from, node.to)
      if (!/[A-Za-z]/.test(text)) return false
      const masks = [...lineMasks(text), ...inlineMasks(node.node, node.from)]
      const piece = makePiece(text, node.from, masks, mode)
      if (hasWords(piece)) pieces.push(piece)
      return false
    }
  })
  return pieces
}

/** Kinds of nodes in Python and C++ that are comments. */
const COMMENTS = new Set(['Comment', 'LineComment', 'BlockComment'])
/** Kinds of nodes that name something in code: the words of these are not misspelled in its comments. */
const NAMES = /Name$|Identifier$|^Identifier/

/** The comments and docstrings of code, and the names its code uses. */
export interface CodePieces {
  pieces: ProsePiece[]
  known: Set<string>
}

/** Whether a Python string node is a docstring: a string standing alone as a statement. */
function isDocstring(node: SyntaxNode): boolean {
  const parent = node.parent
  return parent !== null && parent.name === 'ExpressionStatement' && parent.firstChild?.name === 'String' && parent.firstChild.nextSibling === null
}

/** The pieces of code to check: its comments, and in Python its docstrings, for spelling alone. */
export function codePieces(state: EditorState, language: 'python' | 'cpp'): CodePieces {
  const pieces: ProsePiece[] = []
  const known = new Set<string>()
  const doc = state.doc
  // Comments that follow one another line by line are read as one.
  let run: { from: number; to: number } | null = null
  const flush = (): void => {
    if (!run) return
    const text = doc.sliceString(run.from, run.to)
    const piece = makePiece(text, run.from, commentMasks(text, language), 'words')
    if (hasWords(piece)) pieces.push(piece)
    run = null
  }
  treeOf(state).iterate({
    enter(node) {
      if (COMMENTS.has(node.name)) {
        const between = run ? doc.sliceString(run.to, node.from) : ''
        if (run && /^[ \t]*\n[ \t]*$/.test(between)) run.to = node.to
        else {
          flush()
          run = { from: node.from, to: node.to }
        }
        return false
      }
      if (language === 'python' && node.name === 'String' && isDocstring(node.node)) {
        flush()
        const text = doc.sliceString(node.from, node.to)
        const open = /^[rRuUbBfF]*("""|'''|"|')/.exec(text)
        const quote = open?.[1] ?? '"'
        const masks: Mask[] = [{ from: 0, to: open ? open[0].length : 0 }]
        if (text.endsWith(quote) && text.length >= (open?.[0].length ?? 0) + quote.length) {
          masks.push({ from: text.length - quote.length, to: text.length })
        }
        masks.push(...commentMasks(text, language))
        const piece = makePiece(text, node.from, masks, 'words')
        if (hasWords(piece)) pieces.push(piece)
        return false
      }
      if (NAMES.test(node.name) && node.to - node.from <= 64) {
        for (const word of doc.sliceString(node.from, node.to).split(/[^A-Za-z]+/)) if (word) known.add(word.toLowerCase())
      }
      return true
    }
  })
  flush()
  return { pieces, known }
}
