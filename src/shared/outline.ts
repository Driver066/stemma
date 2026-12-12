import { headingsOf } from './links'
import type { Heading } from './links'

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

/** The outline of a file, by its kind; empty for kinds that have none. */
export function outlineOf(path: string, text: string): OutlineHeading[] {
  if (/\.(md|markdown)$/i.test(path)) {
    // Front matter is not part of the text.
    const front = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
    const skipped = front ? front[0].split('\n').length - 1 : 0
    const body = front ? '\n'.repeat(skipped) + text.slice(front[0].length) : text
    return headingsOf(body).map((heading) => ({ ...heading, text: plainHeading(heading.text), markup: heading.text }))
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
  if (text[at] === '$') {
    if (text[at + 1] === '$') {
      const close = text.indexOf('$$', at + 2)
      return close === -1 ? -1 : close + 2
    }
    // As in Obsidian: no space just inside the dollars, and no digit right after the closing one.
    if (text[at + 1] === undefined || /\s/.test(text[at + 1])) return -1
    for (let index = at + 1; index < text.length; index++) {
      if (text[index] === '\\') index++
      else if (text[index] === '$') {
        if (/\s/.test(text[index - 1]) || /\d/.test(text[index + 1] ?? '')) continue
        return index + 1
      }
    }
  }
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
