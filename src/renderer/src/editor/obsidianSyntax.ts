import { Tag, tags } from '@lezer/highlight'
import type { BlockContext, InlineContext, LeafBlock, LeafBlockParser, Line, MarkdownConfig } from '@lezer/markdown'
import { readAnchor } from '../../../shared/inlineHtml'
import { readCenterTag } from '../../../shared/centered'
import { isPageBreak } from '../../../shared/pdfExport'

/**
 * Teaches the Markdown parser the rest of what Obsidian writes besides wiki
 * links and math:
 *
 * - `==highlight==`: a `Highlight` node with `HighlightMark`s.
 * - `%%comment%%` inside a paragraph (`PercentComment`), and `%%` on a line
 *   of its own that opens a comment over several lines
 *   (`PercentCommentBlock`). The parser's own `Comment` is HTML's `<!-- -->`.
 * - Footnotes: `[^label]` (`FootnoteRef`), `^[inline text]`
 *   (`InlineFootnote`) and definitions `[^label]: text`
 *   (`FootnoteDefinition`, whose `FootnoteDefLabel` is the `[^label]:`).
 *   Without this, a definition such as `[^1]: Text` is read as a link
 *   reference and disappears.
 * - Tags such as `#topic/sub` (`HashTag`).
 * - Block ids, as in `text ^abc123` at the end of a line (`BlockId`).
 * - Empty HTML anchors on their own lines (`CustomAnchor`).
 * - Explicit PDF page breaks, such as `\newpage` on its own line (`PageBreak`).
 * - The tags of a centered block, such as `<div align="center">` and
 *   `</div>` on lines of their own (`CenterTag`, see `shared/centered.ts`).
 *   Each is a block of its own line, rather than the start of an HTML block
 *   that runs on to the next blank line, so what is between is Markdown.
 */

export const highlightTag = Tag.define()
export const commentTag = Tag.define()
export const footnoteTag = Tag.define()
export const hashTagTag = Tag.define()
export const blockIdTag = Tag.define()
export const centerTagTag = Tag.define()

const EQUALS = 61
const PERCENT = 37
const OPEN = 91
const CLOSE = 93
const CARET = 94
const HASH = 35
const NEWLINE = 10
const LESS_THAN = 60
const BACKSLASH = 92

const isSpace = (text: string): boolean => /^\s?$/.test(text)

/** The `[!kind]` that makes the first line of a quote the title of a callout. */
const CALLOUT_TITLE = /^\[![^\]|]+(?:\|[^\]]*)?\]/

/**
 * True if nothing but quote marks comes before the block being read in its
 * quote: only the first line of a quote can be the title of a callout. The
 * parser keeps what the quote holds so far in `block`, which its types leave
 * out.
 */
function startsQuote(cx: BlockContext): boolean {
  const block = (cx as unknown as { block?: { children: { type: { name: string } }[] } }).block
  return block !== undefined && block.children.every((child) => child.type.name === 'QuoteMark')
}

// ------------------------------------------------------------- Highlight

const HighlightDelim = { resolve: 'Highlight', mark: 'HighlightMark' }

function parseHighlight(cx: InlineContext, next: number, pos: number): number {
  if (next !== EQUALS || cx.char(pos + 1) !== EQUALS || cx.char(pos + 2) === EQUALS) return -1
  // Obsidian is lenient: `==` opens before any text and closes after any,
  // also next to Chinese punctuation.
  const before = cx.slice(pos - 1, pos)
  const after = cx.slice(pos + 2, pos + 3)
  return cx.addDelimiter(HighlightDelim, pos, pos + 2, !isSpace(after), !isSpace(before))
}

// -------------------------------------------------------------- Comments

function parseInlineComment(cx: InlineContext, next: number, pos: number): number {
  if (next !== PERCENT || cx.char(pos + 1) !== PERCENT) return -1
  const close = cx.slice(pos + 2, cx.end).indexOf('%%')
  if (close === -1) return -1
  const end = pos + 2 + close + 2
  return cx.addElement(cx.elt('PercentComment', pos, end))
}

function parseCommentBlock(cx: BlockContext, line: Line): boolean {
  if (line.next !== PERCENT || line.text.charCodeAt(line.pos + 1) !== PERCENT) return false
  const from = cx.lineStart + line.pos
  const rest = line.text.slice(line.pos + 2)
  const close = rest.indexOf('%%')
  if (close !== -1) {
    // `%% note %%` on its own line; with text after it, it is a comment inside a paragraph.
    if (rest.slice(close + 2).trim() !== '') return false
    cx.nextLine()
    cx.addElement(cx.elt('PercentCommentBlock', from, cx.prevLineEnd()))
    return true
  }
  // Up to the line with the closing `%%`, or the end of the container.
  const inContainer = (): boolean => (line as Line & { depth: number }).depth >= cx.depth
  while (cx.nextLine() && inContainer()) {
    if (line.text.indexOf('%%', line.pos) !== -1) {
      cx.nextLine()
      break
    }
  }
  cx.addElement(cx.elt('PercentCommentBlock', from, cx.prevLineEnd()))
  return true
}

// ------------------------------------------- Center tags and page breaks

function blockMarker(line: Line): 'CenterTag' | 'PageBreak' | 'CustomAnchor' | null {
  if (line.indent - line.baseIndent >= 4 || (line.next !== LESS_THAN && line.next !== BACKSLASH)) return null
  const text = line.text.slice(line.pos)
  if (isPageBreak(text)) return 'PageBreak'
  if (readAnchor(text)) return 'CustomAnchor'
  return readCenterTag(text) ? 'CenterTag' : null
}

function parseBlockMarker(cx: BlockContext, line: Line): boolean {
  const name = blockMarker(line)
  if (!name) return false
  const from = cx.lineStart + line.pos
  const to = cx.lineStart + line.text.length
  cx.nextLine()
  cx.addElement(cx.elt(name, from, to))
  return true
}

// ------------------------------------------------------------- Footnotes

const LABEL = /^\[\^([^\]\s]+)\]/

function parseFootnoteRef(cx: InlineContext, next: number, pos: number): number {
  if (next !== OPEN || cx.char(pos + 1) !== CARET) return -1
  const match = LABEL.exec(cx.slice(pos, Math.min(cx.end, pos + 200)))
  if (!match) return -1
  const end = pos + match[0].length
  return cx.addElement(
    cx.elt('FootnoteRef', pos, end, [
      cx.elt('FootnoteMark', pos, pos + 2),
      cx.elt('FootnoteLabel', pos + 2, end - 1),
      cx.elt('FootnoteMark', end - 1, end)
    ])
  )
}

function parseInlineFootnote(cx: InlineContext, next: number, pos: number): number {
  if (next !== CARET || cx.char(pos + 1) !== OPEN) return -1
  let depth = 1
  for (let at = pos + 2; at < cx.end; at++) {
    const char = cx.char(at)
    if (char === 92) at++
    else if (char === OPEN) depth++
    else if (char === CLOSE && --depth === 0) {
      return cx.addElement(
        cx.elt('InlineFootnote', pos, at + 1, [
          cx.elt('FootnoteMark', pos, pos + 2),
          ...cx.parser.parseInline(cx.slice(pos + 2, at), pos + 2),
          cx.elt('FootnoteMark', at, at + 1)
        ])
      )
    }
  }
  return -1
}

/**
 * A paragraph that starts with `[^label]:`. It takes the place of the link
 * reference definition that the parser would otherwise see there.
 */
class FootnoteDefinitionParser implements LeafBlockParser {
  nextLine(_cx: BlockContext, _line: Line, leaf: LeafBlock): boolean {
    // Keep the other parsers, such as the one for link references, off this paragraph.
    leaf.parsers = leaf.parsers.filter((parser) => parser === this)
    return false
  }

  finish(cx: BlockContext, leaf: LeafBlock): boolean {
    const match = /^\[\^([^\]\s]+)\]:/.exec(leaf.content)
    if (!match) return false
    const start = leaf.start
    const labelEnd = start + match[0].length
    cx.addLeafElement(
      leaf,
      cx.elt('FootnoteDefinition', start, start + leaf.content.length, [
        cx.elt('FootnoteDefLabel', start, labelEnd, [
          cx.elt('FootnoteMark', start, start + 2),
          cx.elt('FootnoteLabel', start + 2, labelEnd - 2),
          cx.elt('FootnoteMark', labelEnd - 2, labelEnd)
        ]),
        ...cx.parser.parseInline(leaf.content.slice(match[0].length), labelEnd)
      ])
    )
    return true
  }
}

// ------------------------------------------------------- Tags, block ids

/** What a tag is made of, as Obsidian allows it. */
const TAG_BODY = /^[\p{L}\p{N}\p{M}_/-]+/u

function parseHashTag(cx: InlineContext, next: number, pos: number): number {
  if (next !== HASH || !isSpace(cx.slice(pos - 1, pos))) return -1
  const match = TAG_BODY.exec(cx.slice(pos + 1, Math.min(cx.end, pos + 200)))
  // A number alone, as in "#1", is no tag.
  if (!match || /^[\d/]+$/.test(match[0])) return -1
  return cx.addElement(cx.elt('HashTag', pos, pos + 1 + match[0].length))
}

function parseBlockId(cx: InlineContext, next: number, pos: number): number {
  if (next !== CARET || !isSpace(cx.slice(pos - 1, pos))) return -1
  const match = /^\^[A-Za-z0-9-]+/.exec(cx.slice(pos, Math.min(cx.end, pos + 100)))
  if (!match) return -1
  const end = pos + match[0].length
  // Only at the end of a line.
  if (end < cx.end && cx.char(end) !== NEWLINE) return -1
  return cx.addElement(cx.elt('BlockId', pos, end))
}

export const obsidianSyntax: MarkdownConfig = {
  defineNodes: [
    { name: 'Highlight', style: { 'Highlight/...': highlightTag } },
    { name: 'HighlightMark', style: tags.processingInstruction },
    { name: 'PercentComment', style: commentTag },
    { name: 'PercentCommentBlock', block: true, style: commentTag },
    { name: 'FootnoteRef', style: footnoteTag },
    { name: 'InlineFootnote' },
    { name: 'FootnoteDefinition', block: true },
    { name: 'FootnoteDefLabel', style: footnoteTag },
    { name: 'FootnoteMark', style: tags.processingInstruction },
    { name: 'FootnoteLabel' },
    { name: 'HashTag', style: hashTagTag },
    { name: 'BlockId', style: blockIdTag },
    { name: 'PageBreak', block: true },
    { name: 'CustomAnchor', block: true, style: tags.labelName },
    { name: 'CenterTag', block: true, style: centerTagTag }
  ],
  parseInline: [
    { name: 'PercentComment', parse: parseInlineComment, before: 'Link' },
    { name: 'FootnoteRef', parse: parseFootnoteRef, before: 'Link' },
    { name: 'InlineFootnote', parse: parseInlineFootnote, before: 'Link' },
    { name: 'BlockId', parse: parseBlockId, before: 'Link' },
    { name: 'HashTag', parse: parseHashTag, before: 'Link' },
    { name: 'Highlight', parse: parseHighlight, after: 'Emphasis' }
  ],
  parseBlock: [
    {
      name: 'PercentCommentBlock',
      parse: parseCommentBlock,
      before: 'FencedCode'
    },
    {
      name: 'BlockMarker',
      parse: parseBlockMarker,
      // A marker right under a line of text still ends its paragraph.
      endLeaf: (_cx, line) => blockMarker(line) !== null,
      before: 'HTMLBlock'
    },
    {
      name: 'FootnoteDefinition',
      leaf: (_cx, leaf) => (/^\[\^[^\]\s]+\]:/.test(leaf.content) ? new FootnoteDefinitionParser() : null),
      // A definition on the next line starts a block of its own, as in `[^a]: A` then `[^b]: B`.
      endLeaf: (_cx, line) => /^\[\^[^\]\s]+\]:/.test(line.text.slice(line.pos)),
      before: 'LinkReference'
    },
    {
      // The title line of a callout is a block of its own, as in Obsidian,
      // so that `---` under it is a rule and not the underline of a heading.
      name: 'CalloutTitle',
      endLeaf: (cx, _line, leaf) =>
        cx.parentType().name === 'Blockquote' &&
        !leaf.content.includes('\n') &&
        CALLOUT_TITLE.test(leaf.content) &&
        startsQuote(cx)
    }
  ]
}
