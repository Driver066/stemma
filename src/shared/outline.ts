import { mathEnd } from './inlineMath'
import { maskCode } from './links'
import type { Heading } from './links'
import { noteParser, withoutHidden } from './noteMarkdown'

/**
 * The outline of a document: its headings, in order, with their level and
 * line. Notes give their `#` headings; LaTeX gives its sectioning commands.
 */

export type { Heading }

/** A heading in the outline: its plain text, and the Markdown it is written in, to show it formatted. */
export interface OutlineHeading extends Heading {
  markup: string
}

const TEX_LEVELS: Record<string, number> = {
  part: 1,
  chapter: 2,
  section: 3,
  subsection: 4,
  subsubsection: 5,
  paragraph: 6
}

/** The sectioning commands of a LaTeX file, outside comments, as headings. */
export function texHeadings(text: string): Heading[] {
  const headings: Heading[] = []
  const lines = text.split('\n')
  const used = new Set<number>()
  lines.forEach((raw, index) => {
    // What follows an unescaped % is a comment.
    const line = raw.replace(/(^|[^\\])%.*$/, '$1')
    const pattern = /\\(part|chapter|section|subsection|subsubsection|paragraph)\*?\s*(?:\[[^\]]*\]\s*)?\{/g
    for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
      const start = match.index + match[0].length
      let depth = 1
      let end = start
      while (end < line.length && depth > 0) {
        if (line[end] === '\\') end++
        else if (line[end] === '{') depth++
        else if (line[end] === '}') depth--
        end++
      }
      const title = line.slice(start, depth === 0 ? end - 1 : end).trim()
      if (title !== '') {
        headings.push({ level: TEX_LEVELS[match[1]], text: title, line: index + 1 })
        used.add(TEX_LEVELS[match[1]])
      }
    }
  })
  // A document without parts and chapters starts its outline at its sections.
  const top = Math.min(...used)
  return headings.map((heading) => ({ ...heading, level: heading.level - top + 1 }))
}

/** A heading's text as it reads: without Markdown's marks around words and links. */
export function plainHeading(text: string): string {
  return text
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, '$2')
    .replace(/\[\[([^\]]*)\]\]/g, (_, target: string) => target.replace(/#/g, ' › '))
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|==|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^\\*])\*(?!\s)([^*]+?)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+\^[\w-]+$/, '')
    .trim()
}

/**
 * The `#` headings of a note, with their text as written. A line in a code
 * block is no heading; inline code in a heading is part of it, as in
 * `# The \`sort\` function`, so the text is read from the line itself.
 */
function noteHeadings(text: string): Heading[] {
  const lines = text.split('\n')
  const headings: Heading[] = []
  maskCode(text)
    .split('\n')
    .forEach((masked, index) => {
      if (!/^ {0,3}#{1,6}[ \t]/.test(masked)) return
      const match = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(lines[index].replace(/\r$/, ''))
      if (match && match[2] !== '') headings.push({ level: match[1].length, text: match[2], line: index + 1 })
    })
  return headings
}

/** The outline of a file, by its kind; empty for kinds that have none. */
export function outlineOf(path: string, text: string): OutlineHeading[] {
  if (/\.(md|markdown)$/i.test(path)) {
    // Front matter is not part of the text.
    const front = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
    const skipped = front ? front[0].split('\n').length - 1 : 0
    const body = front ? '\n'.repeat(skipped) + text.slice(front[0].length) : text
    return noteHeadings(body).map((heading) => ({ ...heading, text: plainHeading(heading.text), markup: heading.text }))
  }
  if (/\.tex$/i.test(path)) return texHeadings(text).map((heading) => ({ ...heading, markup: texTitleMarkup(heading.text) }))
  return []
}

// ------------------------------------------------------- Heading markup

/**
 * A heading's text as the outline shows it: words, math, code, and runs in
 * bold, italic, struck through or highlighted. Links show their text.
 */
export type HeadingPart =
  | { kind: 'text'; text: string }
  | { kind: 'math'; tex: string }
  | { kind: 'code'; text: string }
  | { kind: 'strong' | 'em' | 'del' | 'mark'; parts: HeadingPart[] }

const MARKS: { open: string; kind: 'strong' | 'em' | 'del' | 'mark' }[] = [
  { open: '**', kind: 'strong' },
  { open: '__', kind: 'strong' },
  { open: '~~', kind: 'del' },
  { open: '==', kind: 'mark' },
  { open: '*', kind: 'em' },
  { open: '_', kind: 'em' }
]

const isWordChar = (char: string | undefined): boolean => char !== undefined && /[\p{L}\p{N}]/u.test(char)

/** Where the math or code that starts at `at` ends, past its closing mark; -1 if none starts there. */
function spanEnd(text: string, at: number): number {
  if (text[at] === '`') {
    let run = 1
    while (text[at + run] === '`') run++
    const close = text.indexOf('`'.repeat(run), at + run)
    return close === -1 ? -1 : close + run
  }
  if (text[at] === '$') return mathEnd(text, at)
  return -1
}

/** Where the closing `mark` of a run opened at `from` starts, or -1. */
function closingMark(text: string, from: number, mark: string): number {
  for (let index = from; index < text.length; index++) {
    const char = text[index]
    if (char === '\\') {
      index++
      continue
    }
    if (char === '`' || char === '$') {
      const end = spanEnd(text, index)
      if (end !== -1) {
        index = end - 1
        continue
      }
    }
    if (!text.startsWith(mark, index)) continue
    // The last marks of a run close it: `***x***` is italic inside bold.
    let end = index
    while (text[end] === mark[0]) end++
    const close = end - mark.length
    if (close <= from || /\s/.test(text[close - 1])) {
      index = end - 1
      continue
    }
    // An underscore inside a word, as in snake_case, closes nothing.
    if (mark[0] === '_' && isWordChar(text[close + mark.length])) {
      index = end - 1
      continue
    }
    return close
  }
  return -1
}

/** Parses a heading's Markdown into the parts the outline shows. */
export function headingParts(source: string): HeadingPart[] {
  const text = source
    // A block id at the end, and comments, are not shown.
    .replace(/\s+\^[\w-]+$/, '')
    .replace(/%%[\s\S]*?%%/g, '')
    .trim()
  const parts: HeadingPart[] = []
  let plain = ''
  const flush = (): void => {
    if (plain !== '') parts.push({ kind: 'text', text: plain })
    plain = ''
  }
  let index = 0
  while (index < text.length) {
    const char = text[index]
    if (char === '\\' && index + 1 < text.length && /[!-/:-@[-`{-~]/.test(text[index + 1])) {
      plain += text[index + 1]
      index += 2
      continue
    }
    if (char === '`' || char === '$') {
      const end = spanEnd(text, index)
      if (end !== -1) {
        flush()
        if (char === '`') {
          const run = /^`+/.exec(text.slice(index))![0].length
          parts.push({ kind: 'code', text: text.slice(index + run, end - run).trim() })
        } else {
          const dollars = text[index + 1] === '$' ? 2 : 1
          parts.push({ kind: 'math', tex: text.slice(index + dollars, end - dollars).trim() })
        }
        index = end
        continue
      }
    }
    // Links show their text: [[note|text]], [[note#part]], [text](address).
    const wiki = /^!?\[\[([^\]|]*)(?:\|([^\]]*))?\]\]/.exec(text.slice(index))
    if (wiki) {
      plain += wiki[2] ?? wiki[1].replace(/#/g, ' › ')
      index += wiki[0].length
      continue
    }
    const link = /^!?\[((?:[^\]\\]|\\.)*)\]\([^)]*\)/.exec(text.slice(index))
    if (link) {
      flush()
      parts.push(...headingParts(link[1]))
      index += link[0].length
      continue
    }
    const mark = MARKS.find((candidate) => text.startsWith(candidate.open, index))
    if (mark && !/\s/.test(text[index + mark.open.length] ?? ' ')) {
      const intraword = mark.open[0] === '_' && isWordChar(text[index - 1])
      const close = intraword ? -1 : closingMark(text, index + mark.open.length, mark.open)
      if (close !== -1) {
        flush()
        parts.push({ kind: mark.kind, parts: headingParts(text.slice(index + mark.open.length, close)) })
        index = close + mark.open.length
        continue
      }
    }
    plain += char
    index++
  }
  flush()
  return parts
}

/** A LaTeX section title as Markdown, so that the outline shows it the same way. */
export function texTitleMarkup(title: string): string {
  // Math keeps its LaTeX, which goes to KaTeX as it is: it is set aside while the text is converted.
  const math: string[] = []
  let text = title
    .replace(/\\\((.*?)\\\)/g, (_, inner: string) => `$${inner}$`)
    .replace(/\$\$[\s\S]*?\$\$|(?<!\\)\$(?:\\.|[^$\\])+\$/g, (span) => `\u0000${math.push(span) - 1}\u0000`)
  // Innermost first, so that nested commands come out too.
  for (let round = 0; round < 5; round++) {
    const before = text
    text = text
      .replace(/\\textbf\{([^{}]*)\}/g, '**$1**')
      .replace(/\\(?:textit|emph)\{([^{}]*)\}/g, '*$1*')
      .replace(/\\texttt\{([^{}]*)\}/g, '`$1`')
      .replace(/\\(?:sout|st)\{([^{}]*)\}/g, '~~$1~~')
    if (text === before) break
  }
  return text.replace(/\u0000(\d+)\u0000/g, (_, index: string) => math[Number(index)])
}

// ------------------------------------------------ Notebooks and PDFs

/**
 * An entry of the outline of a file that is not text, such as a notebook
 * or a PDF: a heading of a Markdown cell, a code cell, or a bookmark.
 */
export interface OutlineItem {
  kind: 'heading' | 'code' | 'bookmark'
  level: number
  /** The text as it reads, for the tooltip. */
  text: string
  /** The Markdown it is written in, to show it formatted; without it, `text` is shown as it is. */
  markup?: string
  /** In a notebook, the cell it is in, counted from 0, and the line in the cell, counted from 1. */
  cell?: number
  line?: number
  /** For a code cell, its execution count. */
  count?: number | null
  /** For a bookmark, the page it leads to, counted from 1, or null if it leads nowhere in the file. */
  page?: number | null
  /** For a bookmark, whether the PDF shows it closed at first, and its style. */
  closed?: boolean
  bold?: boolean
  italic?: boolean
}

/** The longest a code cell's first line is shown in the outline. */
const CODE_LABEL = 80

/**
 * The outline of a notebook: the headings of its Markdown cells, with each
 * code cell, named by its first line, one level under the heading above it.
 */
export function notebookOutline(
  cells: readonly { cell_type: string; source: string; execution_count?: number | null }[],
  includeCode = true
): OutlineItem[] {
  const items: OutlineItem[] = []
  let under = 0
  cells.forEach((cell, index) => {
    if (cell.cell_type === 'markdown') {
      for (const heading of renderedHeadings(cell.source)) {
        items.push({ kind: 'heading', level: heading.level, text: plainHeading(heading.text), markup: heading.text, cell: index, line: heading.line })
        under = heading.level
      }
    } else if (includeCode && cell.cell_type === 'code') {
      const lines = cell.source.split('\n')
      const at = lines.findIndex((line) => line.trim() !== '')
      const first = at === -1 ? '' : lines[at].trim()
      const text = first.length > CODE_LABEL ? first.slice(0, CODE_LABEL - 1) + '…' : first
      items.push({ kind: 'code', level: under + 1, text, cell: index, line: at === -1 ? 1 : at + 1, count: cell.execution_count ?? null })
    }
  })
  return items
}

let parser: ReturnType<typeof noteParser> | null = null

/**
 * The headings of a Markdown cell as the notebook shows them, in the order
 * they appear on the page: `#` headings, underlined ones, and headings in
 * quotes and callouts too, and not those in comments, so that the n-th
 * one is the n-th on the page.
 */
export function renderedHeadings(source: string): Heading[] {
  parser ??= noteParser()
  // As the cell is rendered: without front matter and %%comments%%. Lines then count in what is left.
  const tokens = parser.parse(withoutHidden(source), {})
  const headings: Heading[] = []
  tokens.forEach((token, index) => {
    if (token.type !== 'heading_open') return
    const text = tokens[index + 1]?.type === 'inline' ? tokens[index + 1].content.trim() : ''
    if (text !== '') headings.push({ level: Number(token.tag.slice(1)), text, line: (token.map?.[0] ?? 0) + 1 })
  })
  return headings
}

/** A bookmark of a PDF, as pdf.js reads it, with the page it leads to. */
export interface PdfBookmark {
  title: string
  page: number | null
  bold?: boolean
  italic?: boolean
  /** Negative when the PDF shows the bookmark closed, as the PDF's /Count says. */
  count?: number
  items: PdfBookmark[]
}

/** The bookmarks of a PDF, in order, as outline entries with their depth. */
export function pdfOutline(bookmarks: readonly PdfBookmark[], level = 1): OutlineItem[] {
  return bookmarks.flatMap((bookmark) => [
    {
      kind: 'bookmark' as const,
      level,
      // Titles can hold line breaks and runs of spaces.
      text: bookmark.title.replace(/\s+/g, ' ').trim(),
      page: bookmark.page,
      closed: bookmark.items.length > 0 && (bookmark.count ?? 0) < 0,
      bold: bookmark.bold || undefined,
      italic: bookmark.italic || undefined
    },
    ...pdfOutline(bookmark.items, level + 1)
  ])
}

/**
 * Which entry the reader is at: in a notebook, the first one of the
 * selected cell, or the last one before it; in a PDF, the bookmark with the latest page at or
 * before the page shown, the last of those in order. -1 if none.
 */
export function currentItem(items: readonly OutlineItem[], at: { cell?: number; page?: number }): number {
  let found = -1
  let best = -Infinity
  items.forEach((item, index) => {
    // A cell with several headings is at its first: the cell is selected as a whole.
    if (at.cell !== undefined && item.cell !== undefined && (item.cell < at.cell || (item.cell === at.cell && items[found]?.cell !== at.cell)))
      found = index
    if (at.page !== undefined && typeof item.page === 'number' && item.page <= at.page && item.page >= best) {
      best = item.page
      found = index
    }
  })
  return found
}

/**
 * The cells a notebook's outline entry `index` covers, counted from 0, the
 * last one included: a code cell alone; a heading's cell and those after
 * it, up to the cell of the next heading at its level or above, or to the
 * end. Null if the entry is in no cell.
 */
export function notebookSection(items: readonly OutlineItem[], index: number, cells: number): { first: number; last: number } | null {
  const item = items[index]
  if (item?.cell === undefined || item.cell >= cells) return null
  const first = item.cell
  if (item.kind !== 'heading') return { first, last: first }
  const next = items.slice(index + 1).find((other) => other.kind === 'heading' && other.level <= item.level && other.cell !== undefined)
  if (next?.cell === undefined) return { first, last: cells - 1 }
  // A heading further down the same cell ends the section in that cell.
  return { first, last: Math.max(first, next.cell === first ? first : next.cell - 1) }
}

/** Focus follows the surrounding Markdown heading even when the selected cell is code or raw text. */
export function notebookFocusSection(headings: readonly OutlineItem[], cell: number, cells: number): { first: number; last: number } {
  const section = notebookSection(headings, currentItem(headings, { cell }), cells)
  if (section) return section
  // A preamble is a section of its own. With no headings at all, keep just the selected cell bright.
  const firstHeading = headings[0]?.cell
  return firstHeading === undefined ? { first: cell, last: cell } : { first: 0, last: firstHeading - 1 }
}
