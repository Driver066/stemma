import katex from 'katex'
import MarkdownIt from 'markdown-it'
import type { StateBlock, StateCore, StateInline, Token } from 'markdown-it'
import { workspaceFileUrl } from '../../../shared/api'
import {
  findWikiLinks,
  imageSize,
  isImage,
  maskCode,
  resolveMarkdownAddress,
  resolveWikiTarget
} from '../../../shared/links'
import type { WikiLink } from '../../../shared/links'

/**
 * A note as HTML, for printing and export to PDF: Markdown as Obsidian
 * reads it, with math set by KaTeX, callouts as boxes, wiki links as their
 * text and embedded pictures shown. Single line breaks are kept, as in
 * Obsidian; front matter and `%%comments%%` are left out.
 */

export interface RenderContext {
  /** The note's workspace-relative path, for resolving links and pictures. */
  notePath: string
  /** Every file of the workspace. */
  files: readonly string[]
  /** How a kind of callout looks: a color name and an SVG path for its icon. */
  calloutLook(kind: string): { color: string; icon: string }
  /** The title of a callout that does not give one. */
  calloutTitle(kind: string): string
}

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

function tex(source: string, displayMode: boolean): string {
  return katex.renderToString(source, { displayMode, throwOnError: false, output: 'html', strict: false, trust: false })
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
    const [link] = findWikiLinks(src.slice(pos, state.posMax))
    if (!link || link.from !== 0) return false
    if (!silent) {
      const token = state.push(embed ? 'wiki_embed' : 'wiki_link', '', 0)
      token.meta = { link }
    }
    state.pos += link.to
    return true
  }
}

function imageTag(path: string, alt: string, sizeText: string | null): string {
  const size = imageSize(sizeText)
  const style = size ? ` style="width:${size.width}px${size.height ? `;height:${size.height}px` : ''}"` : ''
  return `<img src="${escape(workspaceFileUrl(path))}" alt="${escape(alt)}"${style}>`
}

// --------------------------------------------------------------- Callouts

/** Turns quotes that start with `[!kind]` into callout boxes. */
function callouts(context: RenderContext) {
  return (state: StateCore): void => {
    const tokens = state.tokens
    for (let index = 0; index < tokens.length; index++) {
      const open = tokens[index]
      if (open.type !== 'blockquote_open') continue
      const paragraph = tokens[index + 1]
      const inline = tokens[index + 2]
      if (paragraph?.type !== 'paragraph_open' || inline?.type !== 'inline') continue
      const match = /^\[!([^\]|]+)(?:\|[^\]]*)?\][+-]?[ \t]*([^\n]*)/.exec(inline.content)
      if (!match) continue
      const kind = match[1].trim().toLowerCase()
      const look = context.calloutLook(kind)
      const title = match[2].trim() || context.calloutTitle(kind)
      open.tag = 'div'
      open.attrSet('class', `callout callout-${look.color}`)
      open.attrSet('data-callout', kind)
      // The quote's closing tag, at the same depth.
      let depth = 0
      for (let close = index; close < tokens.length; close++) {
        if (tokens[close].type === 'blockquote_open') depth++
        else if (tokens[close].type === 'blockquote_close' && --depth === 0) {
          tokens[close].tag = 'div'
          break
        }
      }
      const heading = new state.Token('html_block', '', 0)
      heading.content =
        `<div class="callout-title"><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">` +
        `<path d="${escape(look.icon)}" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>` +
        `<span>${state.md.renderInline(title, state.env)}</span></div>\n`
      // What follows the title line stays as the first paragraph.
      const newline = inline.content.indexOf('\n')
      if (newline === -1) {
        tokens.splice(index + 1, 3, heading)
      } else {
        inline.content = inline.content.slice(newline + 1)
        inline.children = []
        state.md.inline.parse(inline.content, state.md, state.env, inline.children)
        tokens.splice(index + 1, 0, heading)
      }
    }
  }
}

/** `- [ ] task` and `- [x] done` as boxes. */
function taskLists(state: StateCore): void {
  for (let index = 2; index < state.tokens.length; index++) {
    const inline = state.tokens[index]
    if (inline.type !== 'inline' || state.tokens[index - 2]?.type !== 'list_item_open') continue
    const match = /^\[([ xX])\]\s/.exec(inline.content)
    const first = inline.children?.[0]
    if (!match || !first || first.type !== 'text') continue
    first.content = first.content.slice(match[0].length)
    const box = new state.Token('html_inline', '', 0)
    box.content = `<input type="checkbox" disabled${match[1] === ' ' ? '' : ' checked'}> `
    inline.children!.unshift(box)
    state.tokens[index - 2].attrSet('class', 'task')
  }
}

// ------------------------------------------------------------------ Setup

/** Front matter at the very start, and `%%comments%%` outside code. */
function withoutHidden(text: string): string {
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

export function renderNote(text: string, context: RenderContext): string {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: true })
  md.inline.ruler.before('escape', 'math', inlineMath)
  md.inline.ruler.before('link', 'wiki_link', wikiLink())
  md.block.ruler.before('fence', 'math_block', blockMath, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })
  md.core.ruler.push('callouts', callouts(context))
  md.core.ruler.push('task_lists', taskLists)

  md.renderer.rules.math_inline = (tokens, index) => tex(tokens[index].content, false)
  md.renderer.rules.math_display = (tokens, index) => tex(tokens[index].content, true)
  md.renderer.rules.math_block = (tokens, index) => `<div class="math-block">${tex(tokens[index].content, true)}</div>\n`
  md.renderer.rules.wiki_link = (tokens, index) => {
    const { link } = tokens[index].meta as { link: WikiLink }
    const shown = link.alias || [link.target, link.heading].filter(Boolean).join(' › ')
    return `<span class="internal-link">${escape(shown)}</span>`
  }
  md.renderer.rules.wiki_embed = (tokens, index) => {
    const { link } = tokens[index].meta as { link: WikiLink }
    const path = resolveWikiTarget(link.target, context.notePath, context.files)
    if (path !== null && isImage(path)) {
      const alt = link.alias !== null && imageSize(link.alias) === null ? link.alias : link.target
      return imageTag(path, alt, link.alias)
    }
    return `<span class="internal-link">${escape(link.alias || link.target)}</span>`
  }
  const defaultImage = md.renderer.rules.image!
  md.renderer.rules.image = (tokens: Token[], index, options, env, self) => {
    const token = tokens[index]
    const src = String(token.attrGet('src') ?? '')
    const path = resolveMarkdownAddress(src, context.notePath, context.files)
    if (path === null) return defaultImage(tokens, index, options, env, self)
    const alt = token.content
    const size = imageSize(alt)
    return imageTag(path, size ? alt.slice(0, alt.lastIndexOf('|')) : alt, size ? alt : null)
  }
  // Links to the note's own files lead nowhere in a PDF: their text remains.
  md.validateLink = (url) => /^(https?:|mailto:)/i.test(url.trim()) || !/^[a-z][a-z0-9+.-]*:/i.test(url.trim())

  return md.render(withoutHidden(text))
}
