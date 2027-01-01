import { DocInput, ensureSyntaxTree, syntaxTree } from '@codemirror/language'
import type { EditorState, Text } from '@codemirror/state'
import { NodeProp } from '@lezer/common'
import type { SyntaxNode, Tree } from '@lezer/common'
import { parser as javaParser } from '@lezer/java'
import { parser as cppParser } from '@lezer/cpp'
import { parser as pythonParser } from '@lezer/python'
import { isReferencesHeading } from '../../../shared/wordCount'
import { commentMasks, noteProse, hasWords, makePiece } from '../../../shared/spell/prose'
import type { Mask, PieceMode, ProsePiece } from '../../../shared/spell/prose'
import { isDocLiteral } from '../editor/docstring'
import { codeLanguage } from '../editor/languages'

/**
 * The text of a note, or of the comments of code, that the spelling and
 * grammar check reads, cut into pieces: each paragraph, heading or table
 * cell of a note, each comment or docstring of code. What is not prose,
 * such as math, code, links and front matter, is left out or blanked.
 */

/** Blocks of a note that are not prose at all. */
const SKIPPED_BLOCKS = new Set([
  'FrontMatter',
  'CodeBlock',
  'BlockMath',
  'HTMLBlock',
  'CommentBlock',
  'ProcessingInstructionBlock',
  'PercentCommentBlock',
  'LinkReference',
  'HorizontalRule',
  'CenterTag',
  'CustomAnchor',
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
export function inlineMasks(block: SyntaxNode, from: number): Mask[] {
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
export function lineMasks(text: string): Mask[] {
  const masks: Mask[] = []
  const callout = /^\s*\[![^\]|]+(?:\|[^\]]*)?\][+-]?/.exec(text)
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

/** Leave attributed words as written. Ordinary callouts still hold the author's own text. */
function quotedBlock(doc: Text, block: SyntaxNode): boolean {
  for (let parent = block.parent; parent; parent = parent.parent) {
    if (parent.name !== 'Blockquote') continue
    const start = doc.sliceString(parent.from, doc.lineAt(parent.from).to)
    const callout = /^>\s*\[!([^\]|]+)(?:\|[^\]]*)?\]/.exec(start)
    if (!callout || /^(quote|cite)$/i.test(callout[1])) return true
  }
  return false
}

function quotations(text: string, masks: Mask[]): void {
  // Only pair visible delimiters. An apostrophe in a contraction isn't a closing quote.
  const chars = text.split('')
  for (const mask of masks) chars.fill(' ', mask.from, mask.to)
  const quotes = /“[^“”]+”|「[^「」]+」|『[^『』]+』|‘(?:[^‘’]|’(?=\p{L}))+’(?!\p{L})|"[^"]+"|(?<!\p{L})'(?:[^']|'(?=\p{L}))+'(?!\p{L})/gu
  for (const match of chars.join('').matchAll(quotes)) {
    masks.push({ from: match.index, to: match.index + match[0].length, standIn: true })
  }
}

/** The pieces of a note to check. */
export function notePieces(state: EditorState, checkComments = true): ProsePiece[] {
  const pieces: ProsePiece[] = []
  const doc = state.doc
  let references = 0
  treeOf(state).iterate({
    enter(node) {
      const heading = /^(?:ATX|Setext)Heading(\d)$/.exec(node.name)
      if (heading && node.node.parent?.name === 'Document') {
        const level = Number(heading[1])
        if (level <= references) references = 0
        const title = doc.sliceString(node.from, node.to).replace(/^#+\s+|\s+#+$|\n[=-]+\s*$/g, '')
        if (!references && isReferencesHeading(title)) references = level
      }
      if (references) return false
      if (node.name === 'FencedCode') {
        if (checkComments) fencedComments(doc, node.node, pieces)
        return false
      }
      if (SKIPPED_BLOCKS.has(node.name)) return false
      const mode = TEXT_BLOCKS[node.name]
      if (mode === undefined) return true
      // A table's header row holds cells; the cells are the pieces.
      if (node.name === 'TableHeader') return true
      const text = doc.sliceString(node.from, node.to)
      if (!/[A-Za-z]/.test(text) || quotedBlock(doc, node.node)) return false
      const masks = [...lineMasks(text), ...inlineMasks(node.node, node.from)]
      quotations(text, masks)
      for (const piece of noteProse(text, node.from, masks, mode)) {
        if (hasWords(piece)) pieces.push(piece)
      }
      return false
    }
  })
  return pieces
}

/** Kinds of nodes in Python and C++ that are comments. */
const COMMENTS = new Set(['Comment', 'LineComment', 'BlockComment'])
/** Kinds of nodes that name something in code: the words of these are not misspelled in its comments. */
const NAMES = /Name$|Identifier$|^Identifier|^Definition$/

/** Read the same ranges as the highlighter, even inside a list or blockquote. */
function fencedComments(doc: Text, fence: SyntaxNode, pieces: ProsePiece[]): void {
  const info = fence.getChild('CodeInfo')
  if (!info) return
  const language = codeLanguage(doc.sliceString(info.from, info.to))?.name
  if (language !== 'python' && language !== 'cpp' && language !== 'java') return
  const ranges = fence.getChildren('CodeText')
  if (!ranges.length) return
  // A notebook cell can be checked before the highlighter has loaded its parser.
  const parser = language === 'python' ? pythonParser : language === 'java' ? javaParser : cppParser
  const mounted = fence.prop(NodeProp.mounted)?.tree
  const base = ranges[0].from
  const tree = mounted?.type.name === parser.topNode.name && mounted.length === ranges[ranges.length - 1].to - base
    ? mounted
    : parser.parse(new DocInput(doc), [], ranges)
  collectComments(doc, tree, language, base, pieces)
}

/** The pieces of code to check: its comments, and in Python its docstrings, for spelling alone. */
export function codePieces(state: EditorState, language: 'python' | 'cpp' | 'java'): ProsePiece[] {
  const pieces: ProsePiece[] = []
  collectComments(state.doc, treeOf(state), language, 0, pieces)
  return pieces
}

/** Share names within one file, cell or fence, never with surrounding prose or other fences. */
function collectComments(doc: Text, tree: Tree, language: 'python' | 'cpp' | 'java', base: number, pieces: ProsePiece[]): void {
  const known = new Set<string>()
  // Comments that follow one another line by line are read as one.
  let run: { from: number; to: number } | null = null
  const flush = (): void => {
    if (!run) return
    const text = doc.sliceString(run.from, run.to)
    const piece = makePiece(text, run.from, commentMasks(text, language), 'words')
    if (hasWords(piece)) pieces.push({ ...piece, known })
    run = null
  }
  tree.iterate({
    enter(node) {
      const from = base + node.from
      const to = base + node.to
      if (COMMENTS.has(node.name)) {
        const between = run ? doc.sliceString(run.to, from) : ''
        if (run && /^[ \t]*\n[ \t]*$/.test(between)) run.to = to
        else {
          flush()
          run = { from, to }
        }
        return false
      }
      if (language === 'python' && node.name === 'String' && isDocLiteral(node.node)) {
        flush()
        const text = doc.sliceString(from, to)
        const open = /^[rRuU]?("""|'''|"|')/.exec(text)
        if (!open) return false
        const quote = open[1]
        const masks: Mask[] = [{ from: 0, to: open[0].length }]
        if (text.endsWith(quote) && text.length >= open[0].length + quote.length) {
          masks.push({ from: text.length - quote.length, to: text.length })
        }
        masks.push(...commentMasks(text, language))
        const piece = makePiece(text, from, masks, 'words')
        if (hasWords(piece)) pieces.push({ ...piece, known })
        return false
      }
      if (NAMES.test(node.name) && to - from <= 64) {
        for (const word of doc.sliceString(from, to).split(/[^A-Za-z]+/)) if (word) known.add(word.toLowerCase())
      }
      return true
    }
  })
  flush()
}
