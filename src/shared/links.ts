/**
 * Links between notes, as Obsidian writes them: `[[note]]`, `[[note#heading]]`,
 * `[[note|shown text]]`, embeds such as `![[picture.png]]`, and Markdown links
 * to files such as `[text](folder/note.md)`. Paths are workspace-relative
 * with forward slashes, as everywhere else.
 */

import { CUSTOM_ANCHOR } from './inlineHtml'
import { baseName, parentDir } from './paths'

export interface WikiLink {
  /** Where `[[` or `![[` starts and where `]]` ends. */
  from: number
  to: number
  embed: boolean
  /** The note or file named, as written: no heading and no shown text. */
  target: string
  /** Where the target is written. */
  targetFrom: number
  targetTo: number
  /** What follows `#`, such as a heading or `^block`, or null. */
  heading: string | null
  /** What follows `|`, or null. */
  alias: string | null
}

/**
 * `[[target#heading|alias]]`, with `!` in front for an embed. In a table the
 * bar may be escaped, `[[target\|alias]]`, as Obsidian asks.
 */
const WIKI_LINK = /(!?)\[\[([^[\]\n|#]*?)(?:#([^[\]\n|]*?))?(?:\\?\|([^[\]\n]*))?\]\]/g

/**
 * Outside code, consume escaped backslashes and backticks in pairs. Inside
 * a span, only a run of the same length closes it. An unmatched run stays
 * literal, and a span may cross a line break but never a blank line.
 */
export function replaceCodeSpans(text: string, replace: (code: string) => string): string {
  return text.replace(
    /\\[\\`]|(`+)(?!`)(?:[^\n]|\n(?![ \t]*\r?\n))*?(?<!`)\1(?!`)|`+/g,
    (match, ticks) => ticks ? replace(match) : match
  )
}

/**
 * Replaces code (fenced blocks, indented blocks and inline spans) with
 * spaces of the same length, so that links written as code are not taken
 * for links.
 */
export function maskCode(text: string): string {
  const blank = (match: string): string => match.replace(/[^\n]/g, ' ')
  const fenced = text.replace(/^([ \t]*)(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1?\2[ \t]*$|(?![\s\S]))/gm, blank)
  return replaceCodeSpans(maskIndentedCode(fenced), blank)
}

/**
 * Masks blocks indented by four spaces or a tab that follow a blank line,
 * unless they continue a list item, where such lines are part of the item.
 */
export function maskIndentedCode(text: string): string {
  const lines = text.split('\n')
  const indented = (line: string): boolean => /^(?: {4}|\t)/.test(line)
  const listItem = /^[ \t]*(?:[-*+]|\d+[.)])[ \t]/
  let inCode = false
  let inList = false
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const empty = line.trim() === ''
    if (inCode && (indented(line) || empty)) {
      lines[index] = line.replace(/[^\n]/g, ' ')
      continue
    }
    inCode = false
    const previous = index > 0 ? lines[index - 1] : ''
    if (indented(line) && !empty && previous.trim() === '' && !inList) {
      inCode = true
      lines[index] = line.replace(/[^\n]/g, ' ')
      continue
    }
    if (!empty) inList = listItem.test(line) || (inList && /^[ \t]/.test(line))
    else if (inList && index + 1 < lines.length && !/^[ \t]/.test(lines[index + 1]) && !listItem.test(lines[index + 1])) inList = false
  }
  return lines.join('\n')
}

/** Replaces `$math$` and `$$math$$` with spaces, preserving source offsets. */
export function maskMath(text: string): string {
  const blank = (match: string): string => match.replace(/[^\n]/g, ' ')
  return text
    .replace(/\$\$[\s\S]*?\$\$/g, blank)
    .replace(/\$(?=\S)(?:\\.|[^$\\\n])+?\$(?!\d)/g, blank)
}

/** Hide code, `%%comments%%` and math without changing line or character offsets. */
export function maskCodeCommentsAndMath(text: string): string {
  const uncommented = maskCode(text).replace(/%%[\s\S]*?%%/g, (match) => match.replace(/[^\n]/g, ' '))
  return maskMath(uncommented)
}

/** The wiki links and embeds in a note, outside code. */
export function findWikiLinks(text: string): WikiLink[] {
  const links: WikiLink[] = []
  for (const match of maskCode(text).matchAll(WIKI_LINK)) {
    const from = match.index
    const embed = match[1] === '!'
    const targetFrom = from + match[1].length + 2
    const target = match[2]
    links.push({
      from,
      to: from + match[0].length,
      embed,
      target,
      targetFrom,
      targetTo: targetFrom + target.length,
      heading: match[3] ?? null,
      alias: match[4] ?? null
    })
  }
  return links
}

export interface MarkdownLink {
  /** Where the address is written, without its angle brackets. */
  from: number
  to: number
  /** Where the whole link is written, from its `[` (or `!`) to its `)`. */
  start: number
  end: number
  /** The address as written. */
  address: string
}

/** `[text](address)` and `![text](address)`, with the address in angle brackets or not. */
const MARKDOWN_LINK = /!?\[[^\]\n]*\]\((<[^>\n]*>|[^)\s]*)(?:\s+"[^"\n]*")?\)/dg

/** Markdown links to workspace files. Navigation also follows fragments in the current note. */
export function findMarkdownLinks(text: string, includeAnchors = false): MarkdownLink[] {
  const links: MarkdownLink[] = []
  for (const match of maskCode(text).matchAll(MARKDOWN_LINK)) {
    const written = match[1]
    const bracketed = written.startsWith('<')
    const address = bracketed ? written.slice(1, -1) : written
    if (address === '' || (!includeAnchors && address.startsWith('#')) || /^[a-z][a-z0-9+.-]*:/i.test(address)) continue
    const from = (match.indices as [number, number][])[1][0] + (bracketed ? 1 : 0)
    links.push({ from, to: from + address.length, start: match.index, end: match.index + match[0].length, address })
  }
  return links
}

/**
 * The address of a picture on the web written as `![alt](https://…)`, or
 * null if `text` is not one. The address may be in angle brackets and be
 * followed by a title.
 */
export function webImageAddress(text: string): string | null {
  const match = /^!\[[^\]\n]*\]\(\s*(?:<(https?:\/\/[^>\n]+)>|(https?:\/\/[^)\s]+))(?:\s+"[^"\n]*")?\s*\)$/i.exec(text)
  return match ? (match[1] ?? match[2]) : null
}

const lower = (text: string): string => text.toLowerCase()

/** True for a picture that a note can show. */
export function isImage(path: string): boolean {
  return /\.(png|jpe?g|gif|svg|webp|bmp|avif|ico)$/i.test(path)
}

/** Whether a file holds a chemical structure that the structure editor opens and notes draw. */
export function isStructureFile(path: string): boolean {
  return /\.(ket|mol|rxn|sdf|cdxml|cdx)$/i.test(path)
}

/** Whether a structure file is bytes rather than text: ChemDraw's CDX. */
export function isBinaryStructure(path: string): boolean {
  return /\.cdx$/i.test(path)
}

/**
 * The size written with an embedded picture, as Obsidian writes it:
 * `![[a.png|300]]`, `![[a.png|300x200]]` or `![alt|300](a.png)`.
 */
export function imageSize(text: string | null): { width: number; height: number | null } | null {
  const match = /(?:^|\|)\s*(\d{1,5})(?:\s*x\s*(\d{1,5}))?\s*$/.exec(text ?? '')
  return match ? { width: Number(match[1]), height: match[2] ? Number(match[2]) : null } : null
}

/**
 * An embedded picture's source, `![[a.png|…]]` or `![alt|…](a.png)`, with its
 * width set to `width` as Obsidian writes it: a size already there is
 * replaced (a height with it, so that the picture keeps its shape), and
 * shown text is kept. In a table a new bar is written `\\|`, as Obsidian
 * asks there. Null if `source` is not an embedded picture.
 */
export function withImageWidth(source: string, width: number, inTable = false): string | null {
  const size = String(Math.max(1, Math.round(width)))
  const bar = inTable ? '\\|' : '|'
  const sized = (written: string | null): string => {
    if (written === null) return bar + size
    if (imageSize(written) !== null) return written.replace(/(^|\|)\s*\d{1,5}(?:\s*x\s*\d{1,5})?\s*$/, (_match, before: string) => before + size)
    // Shown text, such as `alt`: the size goes after it.
    return written + bar + size
  }
  const wiki = /^!\[\[([^[\]\n|]*?)(\\?\|([^[\]\n]*))?\]\]$/.exec(source)
  if (wiki) {
    const alias = wiki[3]
    if (alias === undefined) return `![[${wiki[1]}${sized(null)}]]`
    // The bar as written before the alias, `|` or `\\|`.
    const before = wiki[2].slice(0, wiki[2].length - alias.length)
    return `![[${wiki[1]}${before}${sized(alias)}]]`
  }
  const markdown = /^!\[([^\]\n]*)\](\([\s\S]*\))$/.exec(source)
  if (markdown) {
    const alt = markdown[1]
    return `![${alt === '' ? sized(null) : sized(alt)}]${markdown[2]}`
  }
  return null
}

/** Retarget one image, keeping its link syntax, caption, width, and optional title.
 * After cropping or turning, an explicit height would stretch it back out of shape. */
export function withImagePath(source: string, path: string, note: string, files: readonly string[], reshape: boolean): string | null {
  const [wiki] = findWikiLinks(source)
  const [markdown] = findMarkdownLinks(source)
  let text: string
  let size: ReturnType<typeof imageSize>
  if (wiki?.embed && wiki.from === 0 && wiki.to === source.length) {
    text = source.slice(0, wiki.targetFrom) + wikiTargetFor(path, files) + source.slice(wiki.targetTo)
    size = imageSize(wiki.alias)
  } else if (source.startsWith('![') && markdown?.start === 0 && markdown.end === source.length) {
    const address = markdownAddressFor(path, note).replace(/\(/g, '%28').replace(/\)/g, '%29')
    const anchor = markdown.address.match(/#.*/)?.[0] ?? ''
    text = source.slice(0, markdown.from) + address + anchor + source.slice(markdown.to)
    size = imageSize(source.slice(2, source.indexOf(']')))
  } else return null
  return reshape && size?.height != null ? withImageWidth(text, size.width) : text
}

/** True for a note: a Markdown file. */
export function isNote(path: string): boolean {
  return /\.(md|markdown)$/i.test(path)
}

/** Resolves `../` and `./` in a path. Null if it leaves the workspace. */
function normalize(path: string): string | null {
  const parts: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') {
      if (parts.length === 0) return null
      parts.pop()
    } else parts.push(part)
  }
  return parts.join('/')
}

// The workspace and backlink indexes replace their readonly lists when the
// paths change. Keep candidates in listing order for ties and release the
// index with its list, including the separate lists before and after a move.
// Most names occur just once. Allocate a bucket only for duplicates.
type NameIndex = Map<string, string | string[]>
const nameIndexes = new WeakMap<readonly string[], NameIndex>()

function namesOf(files: readonly string[]): NameIndex {
  let names = nameIndexes.get(files)
  if (!names) {
    names = new Map()
    for (const file of files) {
      const key = lower(baseName(file))
      const match = names.get(key)
      if (match === undefined) names.set(key, file)
      else if (typeof match === 'string') names.set(key, [match, file])
      else match.push(file)
    }
    nameIndexes.set(files, names)
  }
  return names
}

/**
 * The file a wiki link names, as Obsidian finds it: a path from the
 * workspace root, or else a file of that name anywhere, the one closest to
 * the note first. Without an extension, a note is meant. An empty target
 * is the note itself, as in `[[#heading]]`. Letter case does not matter.
 */
export function resolveWikiTarget(target: string, from: string, files: readonly string[]): string | null {
  const wanted = target.trim().replace(/\\/g, '/')
  if (wanted === '') return from
  const names = [lower(wanted), lower(wanted) + '.md']
  let relative: string | null = null
  if (wanted.startsWith('./') || wanted.startsWith('../')) {
    relative = normalize(`${parentDir(from)}/${wanted}`)
    if (relative === null) return null
  }
  // Both "name" and "name.md" may exist. In that case keep the original
  // list order even across the two sets of candidates.
  const index = namesOf(files)
  const key = lower(baseName(relative ?? wanted))
  const direct = index.get(key)
  const note = index.get(key + '.md')
  const found = direct !== undefined && note !== undefined ? files : direct ?? note
  if (found === undefined) return null
  if (typeof found === 'string' && !wanted.includes('/')) return found
  const candidates = typeof found === 'string' ? [found] : found
  // A path from the root that names a file exactly wins over the same path deeper down.
  if (relative === null && wanted.includes('/')) {
    const exact = candidates.find((file) => names.includes(lower(file)))
    if (exact) return exact
  }
  const matches = candidates.filter((file) => {
    const path = lower(file)
    if (relative !== null) return path === lower(relative) || path === lower(relative) + '.md'
    if (wanted.includes('/')) return names.some((name) => path === name || path.endsWith('/' + name))
    return names.includes(lower(baseName(file)))
  })
  if (matches.length <= 1) return matches[0] ?? null
  const folder = parentDir(from)
  return [...matches].sort(
    (a, b) =>
      Number(parentDir(b) === folder) - Number(parentDir(a) === folder) ||
      a.split('/').length - b.split('/').length ||
      a.length - b.length ||
      a.localeCompare(b)
  )[0]
}

/**
 * How a wiki link names `path`: by its name alone when no other file has
 * that name, else by its path from the workspace root. Notes go without
 * their extension, other files with it.
 */
export function wikiTargetFor(path: string, files: readonly string[]): string {
  const name = baseName(path)
  const shown = (text: string): string => (/\.md$/i.test(text) ? text.slice(0, -3) : text)
  return shown(Array.isArray(namesOf(files).get(lower(name))) ? path : name)
}

/** A Markdown destination relative to the workspace, before checking whether it exists. */
export function markdownPath(address: string, from: string): string | null {
  let decoded: string
  try {
    // Each part on its own, so that `%23` and `%2F` in a name stay in that name.
    decoded = address
      .split('#')[0]
      .split('/')
      .map((part) => decodeURIComponent(part).replace(/\//g, '\u0000'))
      .join('/')
  } catch {
    return null
  }
  if (decoded.includes('\u0000')) return null
  if (decoded === '') return null
  return decoded.startsWith('/') ? normalize(decoded) : normalize(`${parentDir(from)}/${decoded}`)
}

/** The file a Markdown link in `from` points to, or null if it is not a file of the workspace. */
export function resolveMarkdownAddress(address: string, from: string, files: readonly string[]): string | null {
  if (address.startsWith('#')) return from
  const path = markdownPath(address, from)
  if (path === null) return null
  const key = lower(path)
  const found = namesOf(files).get(baseName(key))
  if (typeof found === 'string') return lower(found) === key ? found : null
  return found?.find((file) => lower(file) === key) ?? null
}

/** A relative address from the note at `from` to `path`, written as Obsidian writes them. */
export function markdownAddressFor(path: string, from: string): string {
  const fromParts = parentDir(from) === '' ? [] : parentDir(from).split('/')
  const toParts = path.split('/')
  let common = 0
  while (common < fromParts.length && common < toParts.length - 1 && fromParts[common] === toParts[common]) common++
  const relative = [...fromParts.slice(common).map(() => '..'), ...toParts.slice(common)].join('/')
  return relative.split('/').map((part) => encodeURIComponent(part).replace(/%2B/g, '+')).join('/')
}

export interface LinkMove {
  /** Every file before and after the move. */
  before: readonly string[]
  after: readonly string[]
  /** Where a file of `before` is after the move. */
  moved(path: string): string
}

/**
 * The text of the note now at `notePath`, formerly at `notePathBefore`,
 * with its links changed to still lead where they led before the move.
 * Null when nothing changes.
 */
export function rewriteLinks(
  text: string,
  notePathBefore: string,
  notePath: string,
  move: LinkMove
): string | null {
  const edits: { from: number; to: number; insert: string }[] = []
  for (const link of findWikiLinks(text)) {
    if (link.target.trim() === '') continue
    const before = resolveWikiTarget(link.target, notePathBefore, move.before)
    if (before === null) continue
    const expected = move.moved(before)
    if (resolveWikiTarget(link.target, notePath, move.after) === expected) continue
    // Only `.md` may be left out: the resolver adds no other extension.
    const pathForm = expected.replace(/\.md$/i, '')
    // A link that named a file by its path keeps doing so.
    let target = link.target.includes('/') ? pathForm : wikiTargetFor(expected, move.after)
    if (resolveWikiTarget(target, notePath, move.after) !== expected) target = pathForm
    edits.push({ from: link.targetFrom, to: link.targetTo, insert: target })
  }
  for (const link of findMarkdownLinks(text)) {
    const before = resolveMarkdownAddress(link.address, notePathBefore, move.before)
    if (before === null) continue
    const expected = move.moved(before)
    if (resolveMarkdownAddress(link.address, notePath, move.after) === expected) continue
    const anchor = link.address.includes('#') ? link.address.slice(link.address.indexOf('#')) : ''
    edits.push({ from: link.from, to: link.to, insert: markdownAddressFor(expected, notePath) + anchor })
  }
  if (edits.length === 0) return null
  edits.sort((a, b) => b.from - a.from)
  let result = text
  for (const edit of edits) result = result.slice(0, edit.from) + edit.insert + result.slice(edit.to)
  return result
}

/**
 * `text`, a piece of the note at `notePath`, with its links to places in
 * that note, as `[[#Definitions]]` and `[see](#definitions)`, made to name
 * the note, so that they lead there from wherever the piece goes.
 */
export function qualifyLocalLinks(text: string, notePath: string, files: readonly string[]): string {
  const edits: { from: number; to: number; insert: string }[] = []
  for (const link of findWikiLinks(text)) {
    if (link.target.trim() !== '' || link.heading === null) continue
    edits.push({ from: link.targetFrom, to: link.targetTo, insert: wikiTargetFor(notePath, files) })
  }
  const masked = maskCode(text)
  for (const match of masked.matchAll(MARKDOWN_LINK)) {
    const written = match[1]
    const bracketed = written.startsWith('<')
    const address = bracketed ? written.slice(1, -1) : written
    if (!address.startsWith('#') || address.length < 2) continue
    const from = (match.indices as [number, number][])[1][0] + (bracketed ? 1 : 0)
    edits.push({ from, to: from, insert: markdownAddressFor(notePath, notePath) })
  }
  if (edits.length === 0) return text
  edits.sort((a, b) => b.from - a.from)
  let result = text
  for (const edit of edits) result = result.slice(0, edit.from) + edit.insert + result.slice(edit.to)
  return result
}

export interface Heading {
  /** 1 for `#`, up to 6. */
  level: number
  /** The heading as shown: without the `#` marks around it. */
  text: string
  /** Line number, counted from 1. */
  line: number
}

/** The headings of a note, outside code, in order. */
export function headingsOf(text: string): Heading[] {
  const headings: Heading[] = []
  maskCode(text)
    .split('\n')
    .forEach((line, index) => {
      const match = /^ {0,3}(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/.exec(line.replace(/\r$/, ''))
      if (match && match[2] !== '') headings.push({ level: match[1].length, text: match[2], line: index + 1 })
    })
  return headings
}

/** The line after the front matter's closing `---` or `...`, counted from 0, or 0 if the note has none. */
export function frontMatterEnd(lines: readonly string[]): number {
  if (!/^---[ \t]*\r?$/.test(lines[0] ?? '')) return 0
  for (let index = 1; index < lines.length; index++) if (/^(---|\.\.\.)[ \t]*\r?$/.test(lines[index])) return index + 1
  return 0
}

/** Block ids in document order. A link to an id on its own line goes to the block above. */
export function blocksOf(text: string): { id: string; line: number }[] {
  const blocks: { id: string; line: number }[] = []
  const lines = text.split('\n')
  const start = frontMatterEnd(lines)
  const body = start ? lines.slice(start).join('\n') : text
  const masked = maskCodeCommentsAndMath(body).split('\n')
  let previous = 0
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].trimEnd()
    if (!line) continue
    // Check the original line for the boundary: masking trailing code can create a false line ending.
    const match = /(?:^|\s)\^(\S+)$/.exec(line)
    if (match && masked[i - start].trimEnd().endsWith('^' + match[1])) {
      const standalone = line.trimStart() === '^' + match[1]
      blocks.push({ id: match[1], line: standalone && previous ? previous : i + 1 })
    }
    previous = i + 1
  }
  return blocks
}

export interface NoteAnchor {
  id: string
  /** One-based line of the tag and the first content it introduces. */
  marker: number
  line: number
}

/** Empty anchors on lines of their own introduce the next nonblank line. */
export function anchorsOf(text: string): NoteAnchor[] {
  if (!/<a[ \t]/i.test(text)) return []
  const lines = text.split('\n')
  const start = frontMatterEnd(lines)
  const body = lines.slice(start).join('\n')
  const masked = maskCodeCommentsAndMath(body)
    .replace(/<!--[\s\S]*?(?:-->|$)/g, (comment) => comment.replace(/[^\n]/g, ' '))
    .split('\n')
  const pattern = new RegExp(CUSTOM_ANCHOR.source, 'giu')
  const anchors: NoteAnchor[] = []
  let pending = 0
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) continue
    const content = line.replace(pattern, (tag, _quote, id: string, at: number) => {
      if (!masked[i - start].startsWith(tag, at)) return tag
      let before = at
      while (line[before - 1] === '\\') before--
      if ((at - before) % 2) return tag
      anchors.push({ id, marker: i + 1, line: i + 1 })
      return ''
    })
    if (content.trim()) {
      while (pending < anchors.length) anchors[pending++].line = i + 1
    }
  }
  return anchors
}

/**
 * The line a link's `#` part leads to: an anchor, a heading, or with `^id` the block
 * that carries that id. As in Obsidian, `a#b` means heading b under a, and
 * only the last part has to match. Null if the note has no such place.
 */
export function lineOfSubpath(text: string, subpath: string, anchors?: readonly NoteAnchor[]): number | null {
  const wanted = subpath.split('#').filter((part) => part.trim() !== '').pop()?.trim()
  if (!wanted) return null
  if (wanted.startsWith('^')) {
    const id = wanted.slice(1).toLowerCase()
    return blocksOf(text).find((block) => block.id.toLowerCase() === id)?.line ?? null
  }
  const anchor = (anchors ?? anchorsOf(text)).find((item) => item.id === wanted)
  if (anchor) return anchor.line
  const simple = (heading: string): string => heading.replace(/\s+/g, ' ').trim().toLowerCase()
  return headingsOf(text).find((heading) => simple(heading.text) === simple(wanted))?.line ?? null
}

/**
 * The files to offer for a link as `query` is typed: those whose name or
 * path contains it, ignoring case. Names that start with it come first,
 * then other names that contain it, then paths; notes before other files,
 * and shorter paths first.
 */
export function suggestLinkTargets(query: string, files: readonly string[], limit = 200): string[] {
  const wanted = lower(query.trim().replace(/\\/g, '/'))
  const ranked: { file: string; rank: number }[] = []
  for (const file of files) {
    const path = lower(file)
    const name = lower(baseName(file))
    const rank =
      wanted === '' || name.startsWith(wanted)
        ? 0
        : name.includes(wanted)
          ? 1
          : path.includes(wanted)
            ? 2
            : -1
    if (rank >= 0) ranked.push({ file, rank: rank * 2 + (isNote(file) ? 0 : 1) })
  }
  return ranked
    .sort(
      (a, b) =>
        a.rank - b.rank ||
        a.file.split('/').length - b.file.split('/').length ||
        a.file.length - b.file.length ||
        a.file.localeCompare(b.file)
    )
    .slice(0, limit)
    .map(({ file }) => file)
}

/**
 * The folder where a picture pasted into the note at `notePath` goes, from
 * Obsidian's attachment setting: `/` or nothing for the root, `./` for the
 * note's folder, `./name` for a folder beside the note, anything else for
 * that folder from the root.
 */
export function attachmentFolder(setting: string, notePath: string): string {
  const value = setting.trim().replace(/\\/g, '/')
  const join = (a: string, b: string): string => [a, b].filter(Boolean).join('/')
  if (value === '' || value === '/') return ''
  if (value === '.' || value.startsWith('./')) {
    return normalize(join(parentDir(notePath), value.slice(2))) ?? parentDir(notePath)
  }
  return normalize(value) ?? ''
}

/**
 * A name that wiki links can carry: `#`, `|`, `^`, brackets and characters
 * that file systems refuse become `-`, as in `graph#1.png` → `graph-1.png`.
 */
export function attachmentName(name: string): string {
  const cleaned = name.replace(/[#|^[\]\\/:*?"<>\u0000-\u001f]/g, '-').trim()
  return cleaned === '' || cleaned.startsWith('.') ? `file${cleaned}` : cleaned
}

/** `name` in `folder`, with a number added if a file of that name is there, as in `a 1.png`. */
export function freePath(folder: string, name: string, files: readonly string[]): string {
  const taken = new Set(files.map(lower))
  const dot = name.lastIndexOf('.')
  const stem = dot > 0 ? name.slice(0, dot) : name
  const extension = dot > 0 ? name.slice(dot) : ''
  for (let count = 0; ; count++) {
    const candidate = [folder, count === 0 ? name : `${stem} ${count}${extension}`].filter(Boolean).join('/')
    if (!taken.has(lower(candidate))) return candidate
  }
}

/** The name Obsidian gives a pasted picture, such as `Pasted image 20261205143000.png`. */
export function pastedImageName(date: Date, extension: string, prefix = 'Pasted image'): string {
  const two = (value: number): string => String(value).padStart(2, '0')
  const stamp =
    String(date.getFullYear()) +
    two(date.getMonth() + 1) +
    two(date.getDate()) +
    two(date.getHours()) +
    two(date.getMinutes()) +
    two(date.getSeconds())
  return `${prefix} ${stamp}.${extension}`
}

/** The name of a new or pasted structure, such as `Structure 20261205143000.ket`. */
export function structureName(date: Date, extension: string): string {
  return pastedImageName(date, extension, 'Structure')
}
