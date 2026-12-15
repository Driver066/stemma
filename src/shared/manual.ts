/**
 * Stemma's own manual: chapters written in Markdown under `manual/<language>/`,
 * one file each, named `NN-name.md` so that they sort in reading order. The
 * file's first line is its title, `# Title`. Chapters link to each other with
 * Markdown links such as `[Math](03-math.md#snippets)`, where the part after
 * `#` is a heading's anchor, made by `headingAnchor`.
 */

export type ManualLanguage = 'en' | 'zh-CN'

export interface ManualChapter {
  /** The file name without `.md`, the same in every language, such as `03-math`. */
  id: string
  title: string
  /** The chapter without its title line. */
  text: string
}

export interface ManualHeading {
  level: 2 | 3
  text: string
  anchor: string
}

/** The manual for an interface language: English for any but Chinese. */
export function manualLanguage(locale: string): ManualLanguage {
  return /^zh\b/i.test(locale) ? 'zh-CN' : 'en'
}

/** A chapter from its file: `name` is the file's name, with or without `.md`. */
export function readChapter(name: string, source: string): ManualChapter {
  const id = name.replace(/^.*[\\/]/, '').replace(/\.md$/i, '')
  const text = source.replace(/\r\n?/g, '\n')
  const match = /^#[ \t]+(.+)\n?/.exec(text)
  return match ? { id, title: match[1].trim(), text: text.slice(match[0].length) } : { id, title: id, text }
}

/** Chapters in reading order: by their file names. */
export function sortChapters(chapters: ManualChapter[]): ManualChapter[] {
  return [...chapters].sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }))
}

/**
 * The text a reader sees of a line of Markdown: links as their text, without
 * the marks of emphasis, code and math.
 */
export function plainText(markdown: string): string {
  return markdown
    .replace(/!?\[\[([^\]|]*)\|?([^\]]*)\]\]/g, (_, target: string, alias: string) => alias || target)
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\\([|`*_$[\]#\\])/g, '$1')
    .replace(/(\*\*|__|==|`|\$)/g, '')
    .replace(/(^|\s)[*_]([^*_\s][^*_]*)[*_](?=\s|$|[，。、；：）])/g, '$1$2')
    .trim()
}

/**
 * The anchor of a heading, for links: its text in lower case, with spaces
 * as `-` and without punctuation. Letters of any script are kept.
 */
export function headingAnchor(heading: string): string {
  return plainText(heading)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .trim()
    .replace(/\s+/g, '-')
}

const FENCE = /^\s{0,3}(`{3,}|~{3,})/

/**
 * The fence a line opens, as CommonMark has it: not a run of backticks with
 * another backtick after it, which starts a code span such as ```` ```plot ````.
 */
function openingFence(line: string): string | null {
  const parts = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(line)
  if (!parts || (parts[1][0] === '`' && parts[2].includes('`'))) return null
  return parts[1]
}

/** Each line of `text` with whether it is inside a fenced code block, fences included. */
function linesOutsideCode(text: string): { line: string; code: boolean }[] {
  let open: string | null = null
  return text.split('\n').map((line) => {
    if (open !== null) {
      const closing = /^\s{0,3}(`{3,}|~{3,})\s*$/.exec(line)?.[1]
      if (closing && closing[0] === open[0] && closing.length >= open.length) open = null
      return { line, code: true }
    }
    const marker = openingFence(line)
    if (marker) {
      open = marker
      return { line, code: true }
    }
    return { line, code: false }
  })
}

/**
 * The headings of a chapter, in order, below its title. They are in the
 * order the rendered chapter has them, so that the n-th heading on the
 * page gets the n-th anchor.
 */
export function chapterHeadings(chapter: ManualChapter): ManualHeading[] {
  const headings: ManualHeading[] = []
  for (const { line, code } of linesOutsideCode(chapter.text)) {
    if (code) continue
    const match = /^ {0,3}(#{1,6})[ \t]+(.+?)[ \t#]*$/.exec(line)
    if (!match) continue
    const level = match[1].length
    // Every heading takes its place in the order, also the ones not in the contents.
    headings.push({ level: (level <= 2 ? 2 : 3) as 2 | 3, text: plainText(match[2]), anchor: headingAnchor(match[2]) })
  }
  return headings
}

export interface ManualTarget {
  chapter: string
  /** A heading's anchor, or null for the top of the chapter. */
  anchor: string | null
}

/**
 * Where a link in chapter `from` leads in the manual, or null if it leads
 * out of it: `03-math.md#snippets`, `03-math#snippets` or just `#snippets`.
 */
export function manualTarget(href: string, from: string): ManualTarget | null {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('//')) return null
  const [file, hash] = splitHash(href)
  const decode = (text: string): string => {
    try {
      return decodeURIComponent(text)
    } catch {
      return text
    }
  }
  const name = decode(file).replace(/^\.\//, '')
  if (name.includes('/')) return null
  const chapter = name === '' ? from : name.replace(/\.md$/i, '')
  return { chapter, anchor: hash === null || hash === '' ? null : headingAnchor(decode(hash)) }
}

function splitHash(href: string): [string, string | null] {
  const index = href.indexOf('#')
  return index === -1 ? [href, null] : [href.slice(0, index), href.slice(index + 1)]
}

export interface ManualHit {
  chapter: string
  chapterTitle: string
  /** The section's heading, or null for the part of the chapter before its first heading. */
  heading: string | null
  anchor: string | null
  /** A piece of the section around the first word searched for. */
  snippet: { before: string; match: string; after: string }
}

interface Section {
  heading: string | null
  anchor: string | null
  text: string
}

function sectionsOf(chapter: ManualChapter): Section[] {
  const sections: Section[] = [{ heading: null, anchor: null, text: '' }]
  for (const { line, code } of linesOutsideCode(chapter.text)) {
    const match = code ? null : /^ {0,3}#{1,6}[ \t]+(.+?)[ \t#]*$/.exec(line)
    if (match) sections.push({ heading: plainText(match[1]), anchor: headingAnchor(match[1]), text: '' })
    else if (!(code && FENCE.test(line))) sections[sections.length - 1].text += `${bodyLine(line)}\n`
  }
  return sections
}

/** A line of a section as searched and quoted: without quote marks, callout kinds, list marks and table rules. */
function bodyLine(line: string): string {
  if (/^[\s|:-]+$/.test(line)) return ''
  const text = line
    .replace(/^\s*(>\s*)*/, '')
    .replace(/^\[![^\]]*\][+-]?\s*/, '')
    .replace(/^([-*+]|\d+\.)\s+/, '')
    .replace(/(^|[^\\])\|/g, '$1 ')
  return plainText(text)
}

/** The words of a search: split at spaces, in lower case. */
function wordsOf(query: string): string[] {
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== '')
}

const SNIPPET_BEFORE = 24
const SNIPPET_AFTER = 60

/**
 * The sections of the manual that hold every word of `query`, those whose
 * heading or chapter title holds them first, at most `limit` of them.
 */
export function searchManual(chapters: ManualChapter[], query: string, limit = 50): ManualHit[] {
  const words = wordsOf(query)
  if (words.length === 0) return []
  const ranked: { hit: ManualHit; rank: number; order: number }[] = []
  let order = 0
  for (const chapter of chapters) {
    for (const section of sectionsOf(chapter)) {
      order++
      const heading = (section.heading ?? '').toLowerCase()
      const title = chapter.title.toLowerCase()
      const body = section.text.replace(/\s+/g, ' ').trim()
      const all = `${heading} ${section.heading === null ? title : ''} ${body.toLowerCase()}`
      if (!words.every((word) => all.includes(word))) continue
      const inHeading = words.every((word) => heading.includes(word) || (section.heading === null && title.includes(word)))
      const at = body.toLowerCase().indexOf(words[0])
      const snippet =
        at === -1
          ? { before: '', match: '', after: body.slice(0, SNIPPET_AFTER) + (body.length > SNIPPET_AFTER ? '…' : '') }
          : {
              before: (at > SNIPPET_BEFORE ? '…' : '') + body.slice(Math.max(0, at - SNIPPET_BEFORE), at),
              match: body.slice(at, at + words[0].length),
              after: body.slice(at + words[0].length, at + words[0].length + SNIPPET_AFTER) + (at + words[0].length + SNIPPET_AFTER < body.length ? '…' : '')
            }
      ranked.push({
        hit: { chapter: chapter.id, chapterTitle: chapter.title, heading: section.heading, anchor: section.anchor, snippet },
        rank: inHeading ? 0 : 1,
        order
      })
    }
  }
  return ranked
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .slice(0, limit)
    .map((entry) => entry.hit)
}

/** The words of a search, for marking them on the page. */
export function searchWords(query: string): string[] {
  return wordsOf(query)
}
