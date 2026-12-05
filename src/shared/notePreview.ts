import { headingsOf, lineOfSubpath } from './links'

/**
 * What the preview of a link shows of a note: all of it, the section under
 * a heading, or the block that carries a `^id`. Front matter is left out,
 * and so is the `^id` itself.
 */

/** The most text a preview renders; a longer note is cut at a paragraph. */
export const PREVIEW_LIMIT = 12000

export interface PreviewText {
  text: string
  /** True if the text was cut to PREVIEW_LIMIT. */
  cut: boolean
}

const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/

/** The part of `note` that `subpath` names, or null if the note has no such place. */
export function previewSection(note: string, subpath: string | null): string | null {
  const text = note.replace(FRONT_MATTER, '')
  const wanted = subpath?.split('#').filter((part) => part.trim() !== '').pop()?.trim()
  if (!wanted) return text
  const line = lineOfSubpath(text, wanted)
  if (line === null) return null
  const lines = text.split('\n')
  if (wanted.startsWith('^')) {
    // The block: the lines around it up to blank lines.
    let first = line - 1
    while (first > 0 && lines[first - 1].trim() !== '') first--
    let last = line - 1
    while (last + 1 < lines.length && lines[last + 1].trim() !== '') last++
    const id = new RegExp(`(^|\\s)\\^${wanted.slice(1).replace(/[^A-Za-z0-9-]/g, '')}\\s*$`, 'i')
    return lines
      .slice(first, last + 1)
      .map((item) => item.replace(id, ''))
      .filter((item) => item.trim() !== '')
      .join('\n')
  }
  // The heading and what follows it, up to the next heading of the same level or higher.
  const headings = headingsOf(text)
  const heading = headings.find((item) => item.line === line)
  const next = headings.find((item) => item.line > line && heading !== undefined && item.level <= heading.level)
  return lines.slice(line - 1, next ? next.line - 1 : lines.length).join('\n')
}

/** `text` cut to `limit` characters at a blank line, if it is longer. */
export function limitPreview(text: string, limit = PREVIEW_LIMIT): PreviewText {
  if (text.length <= limit) return { text, cut: false }
  const blank = text.lastIndexOf('\n\n', limit)
  const end = blank > limit / 2 ? blank : limit
  // Not inside a block of math or code: count the fences before the cut.
  let cut = text.slice(0, end)
  if ((cut.match(/^\s*\$\$\s*$/gm)?.length ?? 0) % 2 === 1) cut = cut.slice(0, cut.lastIndexOf('$$'))
  if ((cut.match(/^\s*```/gm)?.length ?? 0) % 2 === 1) cut = cut.slice(0, cut.lastIndexOf('```'))
  return { text: cut, cut: true }
}
