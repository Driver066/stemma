import { maskMath } from './footnotes'
import { baseName } from './paths'
import { findMarkdownLinks, findWikiLinks, maskCode, resolveMarkdownAddress, resolveWikiTarget } from './links'

/**
 * The links of a note to other files, by the files they lead to, and the
 * places where a note's name is written without a link: what the backlinks
 * panel lists, as in Obsidian.
 */

/** A run of text, from its first character up to, not including, `to`. */
export type Span = [from: number, to: number]

export interface LinkPlace {
  /** Line number, counted from 1. */
  line: number
  /** The line, cut short around the link if it is long. */
  preview: string
  /** Where the links or mentions are in `preview`. */
  hits: Span[]
  /** Where the first of them is in the line, counted from 0, and its length: what opening the place selects. */
  column: number
  length: number
  /**
   * The lines around the place, as far as the paragraph, list or callout it
   * is in goes (a few lines each way), for showing it with more context.
   */
  context: string
  /** Where the links or mentions are in `context`. */
  contextHits: Span[]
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
/** Lines of context taken on each side of a place, at most. */
export const CONTEXT_LINES = 4
/** The longest context, in characters: past it, only the line is shown, cut around the place. */
export const CONTEXT_LENGTH = 1200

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

/**
 * A line cut to at most `length` characters around `column`, with `…`
 * where it is cut, and the spans of the line moved to where they are in
 * the cut text; spans outside it are left out and those across its ends
 * are shortened.
 */
export function cutLine(line: string, column: number, spans: readonly Span[] = [], length = PREVIEW_LENGTH): { text: string; spans: Span[] } {
  // A tab is one character either way, so offsets stay.
  const text = line.replace(/\t/g, ' ').trimEnd()
  let start = 0
  let end = text.length
  if (text.length > length) {
    start = Math.round(Math.max(0, Math.min(column - length / 3, text.length - length)))
    end = start + length
  }
  const slice = text.slice(start, end)
  const lead = slice.length - slice.trimStart().length
  const shown = slice.trim()
  const before = start > 0 ? '…' : ''
  const after = end < text.length ? '…' : ''
  const shift = before.length - start - lead
  const moved: Span[] = []
  for (const [from, to] of spans) {
    const a = Math.max(from + shift, before.length)
    const b = Math.min(to + shift, before.length + shown.length)
    if (b > a) moved.push([a, b])
  }
  return { text: before + shown + after, spans: moved }
}

/** A line as a preview, centred on `column` if it is too long to show whole. */
export function previewOf(line: string, column: number): string {
  return cutLine(line, column).text
}

/** The line after the front matter's closing `---`, counted from 0, or 0 if the note has none. */
function frontMatterEnd(lines: readonly string[]): number {
  if (!/^---[ \t]*\r?$/.test(lines[0] ?? '')) return 0
  for (let index = 1; index < lines.length; index++) if (/^---[ \t]*\r?$/.test(lines[index])) return index + 1
  return 0
}

/** How many times `pattern` matches the lines from `from` up to, not including, `to`. */
function count(lines: readonly string[], from: number, to: number, pattern: RegExp): number {
  let found = 0
  for (let index = from; index < to; index++) found += lines[index].match(pattern)?.length ?? 0
  return found
}

const FENCE = /^[ \t]*(?:>[ \t]?)*[ \t]*(?:`{3,}|~{3,})/g
const DISPLAY_MATH = /\$\$/g

/**
 * The lines around line `index` (from 0) that make the paragraph it is in:
 * up to the blank lines on either side, at most CONTEXT_LINES each way, and
 * further if that leaves a code fence or `$$` formula open.
 */
function contextLines(lines: readonly string[], index: number, head: number): [number, number] {
  if (index < head) return [index, index + 1]
  // A line with nothing on it, or nothing but the `>` of a quote, ends a paragraph.
  const blank = (at: number): boolean => /^[ \t]*(?:>[ \t]*)*\r?$/.test(lines[at])
  let from = index
  let to = index + 1
  while (from > head && index - from < CONTEXT_LINES && !blank(from - 1)) from--
  while (to < lines.length && to - index - 1 < CONTEXT_LINES && !blank(to)) to++
  // A formula set apart by a blank line just after goes with the paragraph, as in
  // "by Newton's second law,\n\n$$ F = ma $$": the paragraph leads to it.
  const formula = (at: number): boolean => at < lines.length && /^[ \t]*(?:>[ \t]?)*[ \t]*\$\$/.test(lines[at])
  if (to + 1 < lines.length && blank(to) && formula(to + 1)) {
    const close = closingFormula(lines, to + 1)
    if (close !== -1) to = close + 1
  }
  // Whatever is left open is closed by going further, a little.
  for (const pattern of [FENCE, DISPLAY_MATH]) {
    for (let extra = 0; extra < 12 && count(lines, from, to, pattern) % 2 === 1; extra++) {
      if (count(lines, index, to, pattern) % 2 === 1 && to < lines.length) to++
      else if (from > head) from--
      else if (to < lines.length) to++
      else break
    }
  }
  return [from, to]
}

/** The line that closes the `$$` formula starting at line `at`, within CONTEXT_LINES * 2 lines, or -1. */
function closingFormula(lines: readonly string[], at: number): number {
  if (count(lines, at, at + 1, DISPLAY_MATH) % 2 === 0) return at
  for (let index = at + 1; index < lines.length && index - at <= CONTEXT_LINES * 2; index++) {
    if (lines[index].trim() === '') return -1
    if (count(lines, index, index + 1, DISPLAY_MATH) % 2 === 1) return index
  }
  return -1
}

/** A note's lines and where they start, worked out once for all the places in it. */
export interface NoteLines {
  starts: number[]
  lines: string[]
  /** The line after the front matter, counted from 0. */
  head: number
}

export function noteLines(text: string): NoteLines {
  const lines = text.split('\n')
  return { starts: lineStarts(text), lines, head: frontMatterEnd(lines) }
}

/**
 * The places of `spans` (offsets in `text`, in order), one for each line
 * they are on, with each line's spans together. `note` is the note's
 * lines, when they are already worked out.
 */
export function placesOf(text: string, spans: readonly Span[], note: NoteLines = noteLines(text)): LinkPlace[] {
  const { starts, lines, head } = note
  const byLine = new Map<number, Span[]>()
  for (const span of spans) {
    const line = lineAt(starts, span[0])
    const end = Math.min(span[1], starts[line - 1] + lines[line - 1].length)
    const onLine = byLine.get(line)
    if (onLine) onLine.push([span[0], end])
    else byLine.set(line, [[span[0], end]])
  }
  const places: LinkPlace[] = []
  for (const [line, lineSpans] of byLine) {
    const start = starts[line - 1]
    const inLine = lineSpans.map(([from, to]): Span => [from - start, to - start])
    const preview = cutLine(lines[line - 1], inLine[0][0], inLine)
    const [from, to] = contextLines(lines, line - 1, head)
    const written = lines.slice(from, to).join('\n')
    // The \r of Windows line breaks is left out, and offsets move back past those before them.
    let context = written.replace(/\r$/gm, '')
    let contextHits: Span[]
    if (context.length <= CONTEXT_LENGTH) {
      const at = (offset: number): number => {
        const inContext = offset - starts[from]
        return inContext - (written.slice(0, inContext).match(/\r(?=\n)/g)?.length ?? 0)
      }
      contextHits = lineSpans.map(([a, b]): Span => [at(a), at(b)])
    } else {
      const cut = cutLine(lines[line - 1], inLine[0][0], inLine, CONTEXT_LENGTH)
      context = cut.text
      contextHits = cut.spans
    }
    places.push({
      line,
      preview: preview.text,
      hits: preview.spans,
      column: inLine[0][0],
      length: inLine[0][1] - inLine[0][0],
      context,
      contextHits
    })
  }
  return places
}

/**
 * Where the note at `from` links to other files of the workspace: each
 * target path with the spans of its links, in order. Links to the note
 * itself and to files that do not exist are left out.
 */
export function outgoingSpans(text: string, from: string, files: readonly string[]): Map<string, Span[]> {
  const found = new Map<string, Span[]>()
  const add = (target: string | null, span: Span): void => {
    if (target === null || target === from) return
    const spans = found.get(target)
    if (spans) spans.push(span)
    else found.set(target, [span])
  }
  for (const link of findWikiLinks(text)) {
    // `[[#heading]]` leads inside the note itself.
    if (link.target.trim() === '') continue
    add(resolveWikiTarget(link.target, from, files), [link.from, link.to])
  }
  // The whole link is highlighted, not only its address.
  for (const link of findMarkdownLinks(text)) add(resolveMarkdownAddress(link.address, from, files), [link.start, link.end])
  for (const spans of found.values()) spans.sort((a, b) => a[0] - b[0])
  return found
}

/** Where the note at `from` links to other files of the workspace: each target path with the places of its links. */
export function outgoingLinks(text: string, from: string, files: readonly string[]): Map<string, LinkPlace[]> {
  const note = noteLines(text)
  return new Map([...outgoingSpans(text, from, files)].map(([target, spans]) => [target, placesOf(text, spans, note)]))
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Places in `text` that write `name` as a word without a link: not inside
 * links, code, math or front matter. Letters on either side make it part
 * of another word, except in Chinese and other scripts written without
 * spaces.
 */
export function unlinkedMentions(text: string, name: string): LinkPlace[] {
  const wanted = name.trim()
  if (wanted.length < 2) return []
  let masked = maskMath(maskCode(text))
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
  const spans: Span[] = [...masked.matchAll(pattern)].map((match): Span => [match.index, match.index + match[0].length])
  return placesOf(text, spans)
}

// ------------------------------------------------------------------ Showing

/**
 * Put around the links or mentions in text that is shown, to be
 * highlighted: private-use characters, which notes do not hold, and which
 * the Markdown parser does not use itself (it keeps table bars as U+E000).
 */
export const HIT_OPEN = '\uE010'
export const HIT_CLOSE = '\uE011'
export const HIT_MARKERS = /[\uE010\uE011]/g

/** `text` with HIT_OPEN and HIT_CLOSE around each of `spans`. */
export function markHits(text: string, spans: readonly Span[]): string {
  let marked = ''
  let at = 0
  for (const [from, to] of [...spans].sort((a, b) => a[0] - b[0])) {
    if (from < at || to <= from) continue
    marked += text.slice(at, from) + HIT_OPEN + text.slice(from, to) + HIT_CLOSE
    at = to
  }
  return marked + text.slice(at)
}

/**
 * What starts a line and makes it a quote, callout, heading, list item or
 * task: shown in a line's preview as the text alone.
 */
const LINE_START = /^(?:[ \t]*>[ \t]?)*[ \t]*(?:\[![^\]\n]*\][+-]?[ \t]*)?(?:#{1,6}[ \t]+|(?:[-*+]|\d+[.)])[ \t]+(?:\[.\][ \t]+)?)?/

/**
 * A line's preview as Markdown to show inline: without what starts the
 * line, and with its links or mentions marked.
 */
export function previewMarkup(preview: string, hits: readonly Span[]): string {
  const start = preview.startsWith('…') ? 0 : (LINE_START.exec(preview)?.[0].length ?? 0)
  const moved = hits.map(([from, to]): Span => [Math.max(from - start, 0), to - start]).filter(([from, to]) => to > from)
  return markHits(preview.slice(start), moved)
}

/** Places by the note they are in, or for outgoing links the file they lead to. */
export interface PlaceGroup {
  path: string
  places: LinkPlace[]
}

/**
 * The groups that a search keeps: a file whose name has the words keeps
 * all its places, others keep the places whose lines around them, as
 * written, have them. Case does not count.
 */
export function filterGroups<T extends PlaceGroup>(groups: readonly T[], query: string): T[] {
  const words = query.trim().toLowerCase()
  if (words === '') return [...groups]
  const kept: T[] = []
  for (const group of groups) {
    if (baseName(group.path).toLowerCase().includes(words)) kept.push(group)
    else {
      const places = group.places.filter((place) => place.context.toLowerCase().includes(words))
      if (places.length > 0) kept.push({ ...group, places })
    }
  }
  return kept
}
