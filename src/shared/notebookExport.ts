import type { Token } from 'markdown-it'
import type { WikiLink } from './links'
import { noteParser, withoutHidden } from './noteMarkdown'
import { isPlotFence, plotFence } from './plot/messages'
import { readPlot } from './plot/read'
import { commentText, plotWolfram } from './plot/wolfram'

/**
 * File > Export to Mathematica: a note as a Mathematica notebook (.nb).
 * Headings become sections, paragraphs and lists text, and each plot
 * block an input cell with its Wolfram Language code, ready to evaluate;
 * code blocks in Wolfram Language (```wolfram, ```mathematica, ```wl) are
 * input cells too, and other code is shown as a program. Math stays as it
 * is written, in LaTeX.
 */

export const NOTEBOOK_MARK = '(* Made by Stemma from '

export function isExportedNotebook(text: string): boolean {
  return text.split('\n', 8).some((line) => line.startsWith(NOTEBOOK_MARK))
}

const WOLFRAM_FENCES = new Set(['wolfram', 'mathematica', 'wl', 'wolfram-language', 'wolframlanguage'])

export interface NotebookContext {
  /** The note's name, for its title cell and the mark. */
  name: string
  /** The values the note gives before each plot block, in order. */
  plotValues?: (source: string) => ReadonlyMap<string, number>
}

/**
 * A string as Mathematica reads it: quotes and backslashes escaped, and
 * letters outside ASCII as \:XXXX, as a notebook file keeps them. With
 * `code`, a `\[Name]` stays a named character.
 */
export function wolframString(text: string, code = false): string {
  let out = ''
  for (let index = 0; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      const named = code ? /^\\\[[A-Za-z]+\]/.exec(text.slice(index)) : null
      if (named) {
        out += named[0]
        index += named[0].length - 1
      } else out += '\\\\'
    } else if (char === '"') out += '\\"'
    else if (char === '\n') out += '\\n'
    else if (char === '\t') out += '\\t'
    else {
      const point = text.codePointAt(index)!
      if (point < 0x80) out += char
      else if (point <= 0xffff) out += `\\:${point.toString(16).padStart(4, '0')}`
      else {
        out += `\\|${point.toString(16).padStart(6, '0')}`
        index++
      }
    }
  }
  return `"${out}"`
}

function closeOf(tokens: Token[], index: number): number {
  let depth = 0
  for (let at = index; at < tokens.length; at++) {
    depth += tokens[at].nesting
    if (depth === 0) return at
  }
  return tokens.length - 1
}

/** Text with its bold and italic, as TextData. */
function textData(children: Token[]): string {
  const parts: string[] = []
  let bold = 0
  let italic = 0
  let pending = ''
  const flush = (): void => {
    if (pending === '') return
    const options = [bold > 0 ? 'FontWeight->"Bold"' : '', italic > 0 ? 'FontSlant->"Italic"' : ''].filter(Boolean)
    parts.push(options.length > 0 ? `StyleBox[${wolframString(pending)}, ${options.join(', ')}]` : wolframString(pending))
    pending = ''
  }
  const walk = (tokens: Token[]): void => {
    for (const token of tokens) {
      switch (token.type) {
        case 'strong_open':
          flush()
          bold++
          break
        case 'strong_close':
          flush()
          bold--
          break
        case 'em_open':
          flush()
          italic++
          break
        case 'em_close':
          flush()
          italic--
          break
        case 'softbreak':
        case 'hardbreak':
          pending += '\n'
          break
        case 'math_inline':
          pending += `$${token.content}$`
          break
        case 'math_display':
          pending += `$$${token.content}$$`
          break
        case 'code_inline':
          pending += token.content
          break
        case 'image':
          pending += token.content
          break
        case 'wiki_link':
        case 'wiki_embed': {
          const { link } = token.meta as { link: WikiLink }
          pending += link.alias || [link.target, link.heading].filter(Boolean).join(' › ')
          break
        }
        case 'footnote_ref':
        case 'footnote_anchor':
          break
        default:
          if (token.children) walk(token.children)
          else pending += token.content
      }
    }
  }
  walk(children)
  flush()
  if (parts.length === 0) return '""'
  return parts.length === 1 && !parts[0].startsWith('StyleBox') ? parts[0] : `TextData[{${parts.join(', ')}}]`
}

const cell = (content: string, style: string): string => `Cell[${content}, ${wolframString(style)}]`

/** The note as the text of a .nb file. */
export function noteToNotebook(text: string, context: NotebookContext): string {
  const md = noteParser()
  const tokens = md.parse(withoutHidden(text), {})
  const cells: string[] = [cell(wolframString(context.name), 'Title')]
  let plotCells = 0

  const blocks = (start: number, end: number, depth: number): void => {
    let index = start
    while (index < end) {
      const token = tokens[index]
      const close = token.nesting === 1 ? closeOf(tokens, index) : index
      block(index, close, depth)
      index = close + 1
    }
  }

  const block = (index: number, close: number, depth: number): void => {
    const token = tokens[index]
    switch (token.type) {
      case 'heading_open': {
        const level = Number(token.tag.slice(1))
        cells.push(cell(textData(tokens[index + 1].children ?? []), level <= 1 ? 'Section' : level === 2 ? 'Subsection' : 'Subsubsection'))
        break
      }
      case 'paragraph_open':
        cells.push(cell(textData(tokens[index + 1].children ?? []), depth === 0 ? 'Text' : depth === 1 ? 'Item' : 'Subitem'))
        break
      case 'bullet_list_open':
      case 'ordered_list_open': {
        const ordered = token.type === 'ordered_list_open'
        let at = index + 1
        while (at < close) {
          const end = closeOf(tokens, at)
          if (tokens[at].type === 'list_item_open') {
            const before = cells.length
            blocks(at + 1, end, depth + 1)
            // The first paragraph of a numbered item is numbered.
            if (ordered && cells.length > before) cells[before] = cells[before].replace(/, "(Sub)?[Ii]tem"\]$/, (_, sub: string | undefined) => `, "${sub ? 'Subi' : 'I'}temNumbered"]`)
          }
          at = end + 1
        }
        break
      }
      case 'blockquote_open':
      case 'center_open':
        blocks(index + 1, close, depth)
        break
      case 'fence': {
        const language = token.info.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
        const content = token.content.replace(/\n$/, '')
        if (isPlotFence(token.info)) {
          const spec = readPlot(content, context.plotValues?.(content) ?? new Map(), plotFence(token.info) ?? undefined)
          // Each block's functions are its own, as f$2 after the first block.
          plotCells++
          cells.push(cell(wolframString(plotWolfram(spec, plotCells > 1 ? { suffix: `$${plotCells}` } : {}), true), 'Input'))
        } else if (WOLFRAM_FENCES.has(language)) cells.push(cell(wolframString(content, true), 'Input'))
        else cells.push(cell(wolframString(content), 'Program'))
        break
      }
      case 'code_block':
        cells.push(cell(wolframString(token.content.replace(/\n$/, '')), 'Program'))
        break
      case 'math_block':
        cells.push(cell(wolframString(`$$${token.content.trim()}$$`), 'DisplayFormula'))
        break
      case 'table_open': {
        // A table as lines of text, its cells apart by tabs.
        const rows: string[] = []
        let row: string[] = []
        for (let at = index + 1; at < close; at++) {
          const each = tokens[at]
          if (each.type === 'tr_open') row = []
          else if (each.type === 'inline') row.push(each.content)
          else if (each.type === 'tr_close') rows.push(row.join('\t'))
        }
        cells.push(cell(wolframString(rows.join('\n')), 'Text'))
        break
      }
      default:
        break
    }
  }

  blocks(0, tokens.length, 0)
  return [
    '(* Content-type: application/vnd.wolfram.mathematica *)',
    '',
    `${NOTEBOOK_MARK}${commentText(wolframString(context.name).slice(1, -1))} *)`,
    '',
    'Notebook[{',
    cells.join(',\n'),
    '}]',
    ''
  ].join('\n')
}
