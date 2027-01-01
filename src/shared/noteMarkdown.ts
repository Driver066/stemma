import MarkdownIt from 'markdown-it'
import cjkFriendly from 'markdown-it-cjk-friendly'
import type { StateBlock, StateCore, StateInline, Token } from 'markdown-it'
import footnotes from 'markdown-it-footnote'
import highlights from 'markdown-it-mark'
import { pairCenterTags, readCenterTag } from './centered'
import type { CenterTag } from './centered'
import { isPageBreak } from './pdfExport'
import { mathEnd } from './inlineMath'
import { CUSTOM_ANCHOR, inlineHtmlStyle, readAnchor, readInlineTag } from './inlineHtml'
import { findWikiLinks, maskCode } from './links'
import { keptBars } from './tableRows'

/**
 * Markdown as Obsidian reads it, for what is made from a note: printing
 * (renderNote.ts) and LaTeX (texExport.ts). The parser knows `$math$`,
 * `$$math$$`, wiki links, footnotes (`[^1]` and `^[inline]`), `==highlights==`,
 * `#tags`, block ids and formatting HTML such as `<u>` besides CommonMark;
 * it keeps single line breaks, as Obsidian shows them.
 *
 * Tokens it adds: `math_inline` and `math_display` inside a line,
 * `math_block` for `$$` on lines of their own (each with the TeX as
 * `content`), `wiki_link` and `wiki_embed` with the link as `meta.link`,
 * `hashtag` with the tag as `content`, and `html_format` with
 * `meta: { name, closing, style }` for formatting HTML (`<br>` has the name
 * `br`), and `center_open` and `center_close` around a centered block
 * (centered.ts), which render as `<div class="note-center">`, and `eq_ref`
 * for `\eqref{name}` or `\ref{name}` in the text, with
 * `meta: { kind, name }` and the source as `content`. Footnotes and
 * highlights come with the tokens of markdown-it-footnote and
 * markdown-it-mark. Block ids are left out.
 */

export function noteParser(): ReturnType<typeof MarkdownIt> {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: true })
  // `**第一条。**接着` is bold, as in Obsidian and the editor (cjkEmphasis.ts).
  md.use(cjkFriendly)
  md.inline.ruler.before('escape', 'math', inlineMath)
  md.inline.ruler.before('escape', 'eq_ref', equationReference)
  md.inline.ruler.before('link', 'wiki_link', wikiLink())
  md.block.ruler.before('fence', 'math_block', blockMath, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.block.ruler.before('html_block', 'center_tag', htmlMarker, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.core.ruler.after('block', 'center_pairs', pairCenters)
  md.core.ruler.after('normalize', 'keep_bars', keepBars)
  md.core.ruler.after('block', 'callout_titles', calloutTitles)
  md.core.ruler.push('restore_bars', restoreBars)
  md.use(footnotes)
  md.use(highlights)
  md.inline.ruler.after('text', 'block_id', blockId)
  md.inline.ruler.after('text', 'hashtag', hashTag)
  md.inline.ruler.before('html_inline', 'html_format', formatHtml)
  md.core.ruler.push('html_format_pairs', pairFormatHtml)
  return md
}

// ------------------------------------------------------- Callout titles

/** The `[!kind]` that makes the first line of a quote the title of a callout. */
const CALLOUT_TITLE = /^\[![^\]|]+(?:\|[^\]]*)?\]/

/**
 * The title line of a callout is a block of its own in Obsidian, so `---`
 * under it is a rule, not the underline of a heading as CommonMark reads it.
 * The title becomes a paragraph again, followed by a rule, or by the heading
 * the lines after it make.
 */
function calloutTitles(state: StateCore): void {
  const tokens = state.tokens
  for (let index = 0; index + 3 < tokens.length; index++) {
    const [quote, open, inline, close] = tokens.slice(index, index + 4)
    if (quote.type !== 'blockquote_open' || open.type !== 'heading_open' || open.markup !== '-') continue
    if (inline.type !== 'inline' || !CALLOUT_TITLE.test(inline.content)) continue
    const newline = inline.content.indexOf('\n')
    const line = open.map?.[0] ?? 0
    const paragraph = (type: 'paragraph_open' | 'paragraph_close', nesting: 1 | -1): Token => {
      const token = new state.Token(type, 'p', nesting)
      token.block = true
      token.level = open.level
      token.map = [line, line + 1]
      return token
    }
    const title = new state.Token('inline', '', 0)
    title.content = newline === -1 ? inline.content : inline.content.slice(0, newline)
    title.level = inline.level
    title.map = [line, line + 1]
    title.children = []
    const after: Token[] = []
    if (newline === -1) {
      const rule = new state.Token('hr', 'hr', 0)
      rule.block = true
      rule.markup = '---'
      rule.level = open.level
      rule.map = [line + 1, line + 2]
      after.push(rule)
    } else {
      inline.content = inline.content.slice(newline + 1)
      if (open.map) open.map = [line + 1, open.map[1]]
      after.push(open, inline, close)
    }
    tokens.splice(index + 1, 3, paragraph('paragraph_open', 1), title, paragraph('paragraph_close', -1), ...after)
  }
}

// ------------------------------------------------- Equation references

/** `\eqref{name}` or `\ref{name}` in the text, referring to a numbered formula (equations.ts). */
function equationReference(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x5c) return false
  const match = /^\\(eqref|ref)\s*\{([^{}\n]*)\}/.exec(state.src.slice(state.pos, state.posMax))
  if (!match) return false
  if (!silent) {
    const token = state.push('eq_ref', '', 0)
    token.content = match[0]
    token.meta = { kind: match[1], name: match[2].trim() }
  }
  state.pos += match[0].length
  return true
}

// --------------------------------------------- Tags, block ids and HTML

/** What a tag is made of, as Obsidian allows it (the same as in the editor). */
const TAG_BODY = /^[\p{L}\p{N}\p{M}_/-]+/u

function hashTag(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state
  if (src.charCodeAt(pos) !== 0x23 || (pos > 0 && !/\s/.test(src[pos - 1]))) return false
  const match = TAG_BODY.exec(src.slice(pos + 1, state.posMax))
  if (!match || /^[\d/]+$/.test(match[0])) return false
  if (!silent) state.push('hashtag', '', 0).content = '#' + match[0]
  state.pos += 1 + match[0].length
  return true
}

/** ` ^abc123` at the end of a line marks a block for links; it is not shown. */
function blockId(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state
  if (src.charCodeAt(pos) !== 0x5e || (pos > 0 && !/\s/.test(src[pos - 1]))) return false
  const match = /^\^[A-Za-z0-9-]+(?=[ \t]*(?:\n|$))/.exec(src.slice(pos, state.posMax))
  if (!match) return false
  // Nothing to show, but the space before it should not remain at the end of the line.
  if (!silent && state.pending.endsWith(' ')) state.pending = state.pending.trimEnd()
  state.pos += match[0].length
  return true
}

const anchorStart = new RegExp('^' + CUSTOM_ANCHOR.source, 'iu')

/** Formatting HTML such as `<u>` and `<br>`; other HTML stays text. */
function formatHtml(state: StateInline, silent: boolean): boolean {
  const { src, pos } = state
  if (src.charCodeAt(pos) !== 0x3c) return false
  const anchor = anchorStart.exec(src.slice(pos, state.posMax))
  if (anchor) {
    state.pos += anchor[0].length
    return true
  }
  const match = /^<\/?[a-zA-Z][a-zA-Z0-9]*(?:\s[^<>]*?)?\/?>/.exec(src.slice(pos, Math.min(state.posMax, pos + 300)))
  const tag = match && readInlineTag(match[0])
  if (!match || !tag) return false
  const style = tag.name === 'br' ? '' : tag.closing ? '' : inlineHtmlStyle(tag.name, tag.attributes)
  if (tag.name !== 'br' && (tag.closing ? inlineHtmlStyle(tag.name, '') : style) === null) return false
  if (!silent) state.push('html_format', '', 0).meta = { name: tag.name, closing: tag.closing, style, written: match[0] }
  state.pos += match[0].length
  return true
}

/**
 * Keeps only the formatting tags that open and close inside the same
 * paragraph, so that what is made from the tokens stays balanced. A tag
 * left without its partner becomes the text it was written as.
 */
function pairFormatHtml(state: { tokens: Token[] }): void {
  for (const block of state.tokens) {
    if (block.type !== 'inline' || !block.children) continue
    const open: Token[] = []
    const unpaired = new Set<Token>()
    for (const token of block.children) {
      const tag = formatOf(token)
      if (!tag || tag.name === 'br') continue
      if (!tag.closing) {
        open.push(token)
        continue
      }
      const index = open.map((item) => formatOf(item)?.name).lastIndexOf(tag.name)
      if (index === -1) {
        unpaired.add(token)
        continue
      }
      for (const left of open.splice(index).slice(1)) unpaired.add(left)
    }
    for (const left of open) unpaired.add(left)
    for (const token of unpaired) {
      token.content = formatOf(token)?.written ?? ''
      token.type = 'text'
    }
  }
}

export interface FormatTag {
  name: string
  closing: boolean
  /** The CSS for the text of an opening tag; '' for a closing tag and `<br>`. */
  style: string
  /** The tag as written. */
  written: string
}

/** The formatting tag of an `html_format` token. */
export function formatOf(token: Token): FormatTag | null {
  return token.type === 'html_format' ? (token.meta as unknown as FormatTag) : null
}

// ------------------------------------------------------------------ Tables

/**
 * Stands in for a bar inside math or a wiki link while the text is parsed,
 * so that the table rule does not divide a cell there, as in `| $|x|$ |`,
 * nor take the backslash from `$\|v\|$` (tableRows.ts). One character for
 * one, so that positions stay the same.
 */
const KEPT_BAR = '\uE000'

function keepBars(state: StateCore): void {
  if (!state.src.includes('|')) return
  state.src = state.src
    .split('\n')
    .map((line) => {
      const kept = line.includes('|') ? keptBars(line) : []
      if (kept.length === 0) return line
      // Positions count UTF-16 units, as split('') does.
      const units = line.split('')
      for (const at of kept) units[at] = KEPT_BAR
      return units.join('')
    })
    .join('\n')
}

function restoreBars(state: StateCore): void {
  const restore = (tokens: Token[] | null): void => {
    for (const token of tokens ?? []) {
      if (token.content.includes(KEPT_BAR)) token.content = token.content.replaceAll(KEPT_BAR, '|')
      if (token.info.includes(KEPT_BAR)) token.info = token.info.replaceAll(KEPT_BAR, '|')
      for (const attribute of token.attrs ?? []) {
        if (typeof attribute[1] === 'string') attribute[1] = attribute[1].replaceAll(KEPT_BAR, '|')
      }
      restore(token.children)
    }
  }
  restore(state.tokens)
}

// ------------------------------------------------------------------ Math

/** `$x$` and `$$x$$` inside a line, by the same rules as the editor (mathSyntax.ts). */
export function inlineMath(state: StateInline, silent: boolean): boolean {
  const { src, pos, posMax } = state
  const end = mathEnd(src, pos, posMax)
  if (end < 0) return false
  if (!silent) {
    const width = src[pos + 1] === '$' ? 2 : 1
    const token = state.push(width === 2 ? 'math_display' : 'math_inline', 'math', 0)
    token.content = src.slice(pos + width, end - width)
  }
  state.pos = end
  return true
}

/** `$$` blocks on lines of their own. */
function blockMath(state: StateBlock, startLine: number, endLine: number, silent: boolean): boolean {
  const first = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine])
  if (!first.startsWith('$$')) return false
  const rest = first.slice(2).trimEnd()
  let content: string
  let line = startLine
  // As in the editor: one line of math only if its first closing `$$` ends the line.
  const close = rest.indexOf('$$')
  if (close !== -1) {
    if (close !== rest.length - 2 || rest.slice(0, close).trim() === '') return false
    content = rest.slice(0, close)
  } else {
    const lines = [rest]
    let closed = false
    while (++line < endLine) {
      const text = state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line])
      if (state.sCount[line] < state.blkIndent) break
      const trimmed = text.trimEnd()
      if (trimmed.endsWith('$$')) {
        lines.push(trimmed.slice(0, -2))
        closed = true
        break
      }
      lines.push(text)
    }
    if (!closed) line--
    content = lines.join('\n')
  }
  if (silent) return true
  const token = state.push('math_block', 'math', 0)
  token.content = content
  token.map = [startLine, line + 1]
  state.line = line + 1
  return true
}

// -------------------------------------------------------- Centered blocks

/** A standalone anchor or the start or end of a centered block. */
function htmlMarker(state: StateBlock, startLine: number, _endLine: number, silent: boolean): boolean {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false
  const text = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine])
  // A standalone anchor should leave no empty paragraph in print.
  if (readAnchor(text)) {
    if (!silent) state.line = startLine + 1
    return true
  }
  const tag = readCenterTag(text)
  if (!tag) return false
  if (silent) return true
  const token = state.push('center_tag', '', 0)
  token.meta = { ...tag }
  token.block = true
  token.map = [startLine, startLine + 1]
  state.line = startLine + 1
  return true
}

/**
 * Turns each pair of tags in one container into `center_open` and
 * `center_close` around what they hold. A tag without its other half is left out.
 */
function pairCenters(state: StateCore): void {
  const tokens = state.tokens
  if (!tokens.some((token) => token.type === 'center_tag')) return
  const tags: { tag: CenterTag; container: string; token: Token }[] = []
  const containers: number[] = []
  tokens.forEach((token, index) => {
    if (token.type === 'center_tag') tags.push({ tag: token.meta as unknown as CenterTag, container: String(containers.at(-1) ?? -1), token })
    else if (token.nesting === 1) containers.push(index)
    else if (token.nesting === -1) containers.pop()
  })
  const paired = new Set<Token>()
  for (const [open, close] of pairCenterTags(tags)) {
    paired.add(open.token).add(close.token)
    open.token.type = 'center_open'
    open.token.nesting = 1
    close.token.type = 'center_close'
    close.token.nesting = -1
    for (const token of [open.token, close.token]) token.tag = 'div'
    open.token.attrSet('class', 'note-center')
    const from = tokens.indexOf(open.token)
    const to = tokens.indexOf(close.token)
    for (let index = from + 1; index < to; index++) tokens[index].level++
  }
  state.tokens = tokens.filter((token) => token.type !== 'center_tag' || paired.has(token))
}

// ------------------------------------------------------------ Wiki links

function wikiLink() {
  return (state: StateInline, silent: boolean): boolean => {
    const { src, pos } = state
    const embed = src.charCodeAt(pos) === 0x21
    if (!src.startsWith(embed ? '![[' : '[[', pos)) return false
    const [link] = findWikiLinks(src.slice(pos, state.posMax).replaceAll(KEPT_BAR, '|'))
    if (!link || link.from !== 0) return false
    if (!silent) {
      const token = state.push(embed ? 'wiki_embed' : 'wiki_link', '', 0)
      token.meta = { link }
    }
    state.pos += link.to
    return true
  }
}

/** Front matter at the very start, and `%%comments%%` outside code. */
export function withoutHidden(text: string, sourceLines?: number[]): string {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')
  // Comments are found where code is blanked out, then cut from the text itself.
  const comments = [...maskCode(body).matchAll(/%%[\s\S]*?%%/g)]
  // Optionally map the parser's zero-based lines back to one-based editor lines.
  let line = sourceLines ? 1 + (text.slice(0, text.length - body.length).match(/\n/g)?.length ?? 0) : 1
  sourceLines?.push(line)
  const visible = (chunk: string): string => {
    if (sourceLines) {
      for (let i = 0; i < chunk.length; i++) if (chunk[i] === '\n') sourceLines.push(++line)
    }
    return chunk
  }
  let result = ''
  let at = 0
  for (const comment of comments) {
    result += visible(body.slice(at, comment.index))
    if (sourceLines) {
      line += comment[0].match(/\n/g)?.length ?? 0
      if (!result || result.endsWith('\n')) sourceLines[sourceLines.length - 1] = line
    }
    at = comment.index + comment[0].length
  }
  return result + visible(body.slice(at))
}

/** An explicit page break in a printable document, including between adjacent lines. */
export function pageBreak(state: StateBlock, startLine: number, _endLine: number, silent: boolean): boolean {
  if (state.sCount[startLine] - state.blkIndent >= 4) return false
  const text = state.src.slice(state.bMarks[startLine] + state.tShift[startLine], state.eMarks[startLine])
  if (!isPageBreak(text)) return false
  if (silent) return true
  const token = state.push('page_break', '', 0)
  token.map = [startLine, startLine + 1]
  state.line = startLine + 1
  return true
}
