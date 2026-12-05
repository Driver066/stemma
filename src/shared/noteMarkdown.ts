import MarkdownIt from 'markdown-it'
import cjkFriendly from 'markdown-it-cjk-friendly'
import type { StateBlock, StateCore, StateInline, Token } from 'markdown-it'
import { findWikiLinks, maskCode } from './links'
import { keptBars } from './tableRows'

/**
 * Markdown as Obsidian reads it, for what is made from a note: printing
 * (renderNote.ts) and LaTeX (texExport.ts). The parser knows `$math$`,
 * `$$math$$` and wiki links besides CommonMark; it keeps single line
 * breaks, as Obsidian shows them.
 *
 * Tokens it adds: `math_inline` and `math_display` inside a line,
 * `math_block` for `$$` on lines of their own (each with the TeX as
 * `content`), and `wiki_link` and `wiki_embed` with the link as `meta.link`.
 */

export function noteParser(): ReturnType<typeof MarkdownIt> {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: true })
  // `**第一条。**接着` is bold, as in Obsidian and the editor (cjkEmphasis.ts).
  md.use(cjkFriendly)
  md.inline.ruler.before('escape', 'math', inlineMath)
  md.inline.ruler.before('link', 'wiki_link', wikiLink())
  md.block.ruler.before('fence', 'math_block', blockMath, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.core.ruler.after('normalize', 'keep_bars', keepBars)
  md.core.ruler.push('restore_bars', restoreBars)
  return md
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

const DOLLAR = 0x24

/** `$x$` and `$$x$$` inside a line, by the same rules as the editor (mathSyntax.ts). */
function inlineMath(state: StateInline, silent: boolean): boolean {
  const { src, pos, posMax } = state
  if (src.charCodeAt(pos) !== DOLLAR) return false
  const width = src.charCodeAt(pos + 1) === DOLLAR ? 2 : 1
  const start = pos + width
  if (start >= posMax || (width === 1 && /\s/.test(src[start]))) return false
  for (let index = start; index < posMax; index++) {
    const code = src.charCodeAt(index)
    if (code === 0x5c) {
      index++
      continue
    }
    if (code !== DOLLAR) continue
    if (index === start) return false
    if (width === 2) {
      if (src.charCodeAt(index + 1) !== DOLLAR) continue
    } else if (/\d/.test(src[index + 1] ?? '')) {
      continue
    }
    if (!silent) {
      const token = state.push(width === 2 ? 'math_display' : 'math_inline', 'math', 0)
      token.content = src.slice(start, index)
    }
    state.pos = index + width
    return true
  }
  return false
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
export function withoutHidden(text: string): string {
  const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, '')
  // Comments are found where code is blanked out, then cut from the text itself.
  const comments = [...maskCode(body).matchAll(/%%[\s\S]*?%%/g)]
  let result = ''
  let at = 0
  for (const comment of comments) {
    result += body.slice(at, comment.index)
    at = comment.index + comment[0].length
  }
  return result + body.slice(at)
}
