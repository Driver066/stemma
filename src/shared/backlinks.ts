import { findMarkdownLinks, findWikiLinks, maskCode, resolveMarkdownAddress, resolveWikiTarget } from './links'

/**
 * The links of a note to other files, by the files they lead to, and the
 * places where a note's name is written without a link: what the backlinks
 * panel lists, as in Obsidian.
 */

export interface LinkPlace {
  /** Line number, counted from 1. */
  line: number
  /** The line, cut short around the link if it is long. */
  preview: string
}

export interface Backlink extends LinkPlace {
  /** The note the link is in. */
  path: string
}

export interface BacklinkResult {
  /** Links to the note, by the notes they are in, in path order. */
  linked: Backlink[]
  /** Places in other notes that write the note's name without linking to it. */
  unlinked: Backlink[]
}

/** The longest line preview, in characters. */
export const PREVIEW_LENGTH = 140

/** Lines start at these offsets. */
function lineStarts(text: string): number[] {
  const starts = [0]
  for (let index = text.indexOf('\n'); index !== -1; index = text.indexOf('\n', index + 1)) starts.push(index + 1)
  return starts
}

function lineAt(starts: number[], offset: number): number {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const middle = (low + high + 1) >> 1
    if (starts[middle] <= offset) low = middle
    else high = middle - 1
  }
  return low + 1
}

/** A line as a preview, centred on `column` if it is too long to show whole. */
export function previewOf(line: string, column: number): string {
  const text = line.replace(/\t/g, ' ').trimEnd()
  if (text.length <= PREVIEW_LENGTH) return text.trim()
  const start = Math.max(0, Math.min(column - PREVIEW_LENGTH / 3, text.length - PREVIEW_LENGTH))
  const shown = text.slice(Math.round(start), Math.round(start) + PREVIEW_LENGTH).trim()
  return (start > 0 ? '…' : '') + shown + (start + PREVIEW_LENGTH < text.length ? '…' : '')
}

/**
 * Where the note at `from` links to other files of the workspace: each
 * target path with the places of its links. Links to the note itself and
 * to files that do not exist are left out.
 */
export function outgoingLinks(text: string, from: string, files: readonly string[]): Map<string, LinkPlace[]> {
  const starts = lineStarts(text)
  const lines = text.split('\n')
  const found = new Map<string, LinkPlace[]>()
  const add = (target: string | null, offset: number): void => {
    if (target === null || target === from) return
    const line = lineAt(starts, offset)
    const places = found.get(target) ?? []
    // One place per line is enough to find it.
    if (places.at(-1)?.line !== line) places.push({ line, preview: previewOf(lines[line - 1], offset - starts[line - 1]) })
    found.set(target, places)
  }
  for (const link of findWikiLinks(text)) {
    // `[[#heading]]` leads inside the note itself.
    if (link.target.trim() === '') continue
    add(resolveWikiTarget(link.target, from, files), link.from)
  }
  for (const link of findMarkdownLinks(text)) add(resolveMarkdownAddress(link.address, from, files), link.from)
  return found
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Places in `text` that write `name` as a word without a link: not inside
 * links, code or front matter. Letters on either side make it part of
 * another word, except in Chinese and other scripts written without spaces.
 */
export function unlinkedMentions(text: string, name: string): LinkPlace[] {
  const wanted = name.trim()
  if (wanted.length < 2) return []
  let masked = maskCode(text)
  // Links and front matter are blanked too, keeping offsets.
  const blank = (match: string): string => match.replace(/[^\n]/g, ' ')
  masked = masked
    .replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/, blank)
    .replace(/!?\[\[[^\]\n]*\]\]/g, blank)
    .replace(/!?\[[^\]\n]*\]\([^)\n]*\)/g, blank)
  const latin = /^[\p{L}\p{N}]/u.test(wanted) && !/[\p{Script=Han}]/u.test(wanted)
  const pattern = new RegExp(
    latin ? `(?<![\\p{L}\\p{N}_])${escapeRegExp(wanted)}(?![\\p{L}\\p{N}_])` : escapeRegExp(wanted),
    'giu'
  )
  const starts = lineStarts(text)
  const lines = text.split('\n')
  const places: LinkPlace[] = []
  for (const match of masked.matchAll(pattern)) {
    const line = lineAt(starts, match.index)
    if (places.at(-1)?.line === line) continue
    places.push({ line, preview: previewOf(lines[line - 1], match.index - starts[line - 1]) })
  }
  return places
}
