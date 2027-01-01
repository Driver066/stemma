import { anchorsOf, headingsOf, lineOfSubpath } from './links'

/**
 * What the preview of a link shows of a note: all of it, the section under
 * a heading, or the block that carries a `^id`. Front matter is left out.
 */

export interface PreviewRange {
  /** Where the shown part starts, and where its last line ends, in the note's text. */
  from: number
  to: number
}

const FRONT_MATTER = /^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/

/**
 * The part of `note` that `subpath` names, or null if the note has no such
 * place. `note` has `\n` line breaks.
 */
export function previewRange(note: string, subpath: string | null): PreviewRange | null {
  const start = FRONT_MATTER.exec(note)?.[0].length ?? 0
  const text = note.slice(start)
  const lines = text.split('\n')
  /** Where line `index` (from 0) starts in `text`. */
  const offsets: number[] = []
  for (let index = 0, at = 0; index < lines.length; index++) {
    offsets.push(at)
    at += lines[index].length + 1
  }
  const range = (first: number, last: number): PreviewRange => {
    // Blank lines at the end are no part of what is shown.
    while (last > first && lines[last].trim() === '') last--
    return { from: start + offsets[first], to: start + offsets[last] + lines[last].length }
  }

  const wanted = subpath?.split('#').filter((part) => part.trim() !== '').pop()?.trim()
  if (!wanted) return range(0, lines.length - 1)
  const anchors = wanted.startsWith('^') ? [] : anchorsOf(text)
  const line = lineOfSubpath(text, wanted, anchors)
  if (line === null) return null
  if (wanted.startsWith('^')) {
    // The block: the lines around it up to blank lines.
    let first = line - 1
    while (first > 0 && lines[first - 1].trim() !== '') first--
    let last = line - 1
    while (last + 1 < lines.length && lines[last + 1].trim() !== '') last++
    return range(first, last)
  }
  // The heading and what follows it, up to the next heading of the same level or higher.
  const headings = headingsOf(text)
  const heading = headings.find((item) => item.line === line)
  const next = headings.find((item) => item.line > line && (!heading || item.level <= heading.level))
  // An anchor can also introduce ordinary prose. Stop before the next marker.
  const nextAnchor = anchors.some((item) => item.id === wanted)
    ? anchors.find((item) => item.marker > line)
    : undefined
  const end = Math.min(next?.line ?? lines.length + 1, nextAnchor?.marker ?? lines.length + 1)
  return range(line - 1, end - 2)
}

/**
 * The section of a document under the heading on `line` (counted from 1):
 * the heading and what follows it, up to the next of `headings` at the same
 * level or higher. `text` has `\n` line breaks. Null if `line` is past the end.
 */
export function sectionRange(text: string, headings: readonly { level: number; line: number }[], line: number): PreviewRange | null {
  const lines = text.split('\n')
  if (line < 1 || line > lines.length) return null
  const offsets: number[] = []
  for (let index = 0, at = 0; index < lines.length; index++) {
    offsets.push(at)
    at += lines[index].length + 1
  }
  const heading = headings.find((item) => item.line === line)
  const next = headings.find((item) => item.line > line && (heading === undefined || item.level <= heading.level))
  let last = next ? next.line - 2 : lines.length - 1
  while (last > line - 1 && lines[last].trim() === '') last--
  return { from: offsets[line - 1], to: offsets[last] + lines[last].length }
}
