/**
 * Reference documentation kept on the computer: the Python documentation
 * and cppreference, downloaded when first wanted, with an index of their
 * names for searching and looking up the word at the cursor.
 */

export type DocsId = 'python' | 'cpp' | 'java'

export const DOCS_IDS: readonly DocsId[] = ['python', 'cpp', 'java']

/** One name in a documentation set, and the page that describes it. */
export interface DocsEntry {
  name: string
  /** What it is, such as `function`, `class`, `module` or `page`. */
  kind: string
  /** The page, relative to the set's folder, with its `#anchor`. */
  path: string
}

/** The language a set is written in. */
export type DocsLanguage = 'en' | 'zh'

/** The language of the documentation that fits an interface language such as `zh-CN`. */
export function docsLanguageFor(locale: string): DocsLanguage {
  return locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

/** A part of a set that can be opened on its own: cppreference's C++ and C references. */
export interface DocsEntrance {
  part: 'cpp' | 'c'
  path: string
}

export interface InstalledDocs {
  version: string
  language: DocsLanguage
  /** The page a set opens at. */
  start: string
  /** Its parts' own start pages, when it has parts. */
  entrances: DocsEntrance[]
  /** Bytes on disk. */
  size: number
  entries: number
}

export interface DocsSource {
  runtimeVersion?: string
  id: DocsId
  installed: InstalledDocs | null
  /** Set while it is downloaded. */
  progress: { received: number; total: number | null } | null
  /** Why the last download failed. */
  error: string | null
}

export type DocsEvent =
  | { id: DocsId; kind: 'progress'; received: number; total: number | null }
  | { id: DocsId; kind: 'extracting' }
  | { id: DocsId; kind: 'done' }
  | { id: DocsId; kind: 'failed'; message: string }

export interface DocsHit extends DocsEntry {
  id: DocsId
}

/** What an installed Python package says about a name, read with `inspect`. */
export interface PackageDoc {
  name: string
  kind: string
  signature: string
  doc: string
  module: string | null
}

// ---------------------------------------------------------------- Python

/**
 * The names of a Sphinx `objects.inv`, after its four header lines have
 * been read and the rest inflated: one line per name, as
 * `name domain:role priority uri display-name`.
 */
export function parseInventory(text: string): DocsEntry[] {
  const entries: DocsEntry[] = []
  for (const line of text.split('\n')) {
    const match = /^(.+?)\s+(\w+):([\w-]+)\s+(-?\d+)\s+(\S*)\s+(.*)$/.exec(line)
    if (!match) continue
    const [, name, domain, role, , uri, display] = match
    let kind: string
    if (domain === 'py') kind = role
    else if (domain === 'std' && role === 'doc') kind = 'page'
    else if (domain === 'c') kind = `c ${role}`
    else continue
    const page = uri.endsWith('$') ? uri.slice(0, -1) + name : uri
    entries.push({ name: kind === 'page' && display !== '-' ? display : name, kind, path: page })
  }
  return entries
}

// ---------------------------------------------------------------- cppreference

/**
 * The names a cppreference page describes, from its title, such as
 * `std::sin, std::sinf, std::sinl - cppreference.com`.
 */
export function cppreferenceNames(title: string): string[] {
  const name = title.replace(/\s*-\s*cppreference\.com\s*$/, '').trim()
  if (!name) return []
  // Commas inside template arguments do not separate names.
  const names: string[] = []
  let depth = 0
  let current = ''
  for (const character of name) {
    if (character === '<' || character === '(') depth++
    else if (character === '>' || character === ')') depth = Math.max(0, depth - 1)
    if (character === ',' && depth === 0) {
      names.push(current.trim())
      current = ''
      continue
    }
    current += character
  }
  names.push(current.trim())
  return names.filter(Boolean)
}

/** The kind of a cppreference page, from where it is. */
export function cppreferenceKind(path: string): string {
  if (/(^|\/)c\//.test(path)) return 'C'
  if (/(^|\/)cpp\//.test(path)) return 'C++'
  return 'page'
}

// ---------------------------------------------------------------- Searching

/** Names written as typed match best, then names that end with it, start with it, or hold it. */
function score(entry: DocsEntry, query: string): number {
  const name = entry.name.toLowerCase()
  const plain = name.replace(/<.*>/g, '')
  if (name === query || plain === query) return 0
  if (plain.endsWith(`.${query}`) || plain.endsWith(`::${query}`)) return 1
  if (entry.kind === 'method') {
    const method = name.slice(0, name.indexOf('('))
    if (method.endsWith('.' + query)) return 1
    if (name.replace(/\s/g, '').endsWith('.' + query.replace(/\s/g, ''))) return 1
  }
  if (plain.startsWith(query)) return 2
  if (/[.:]/.test(plain) && plain.split(/\.|::/).some((part) => part.startsWith(query))) return 3
  if (plain.includes(query)) return 4
  return -1
}

/**
 * The entries whose name holds the query, best first: an exact name, then
 * one whose last part it is, and so on; shorter names before longer ones.
 */
export function searchDocs<T extends DocsEntry>(entries: readonly T[], query: string, limit = 60): T[] {
  const wanted = query.trim().toLowerCase()
  if (wanted === '') return []
  const found: { entry: T; score: number }[] = []
  for (const entry of entries) {
    const value = score(entry, wanted)
    if (value >= 0) found.push({ entry, score: value })
  }
  found.sort(
    (a, b) =>
      a.score - b.score ||
      (a.entry.kind === 'page' ? 1 : 0) - (b.entry.kind === 'page' ? 1 : 0) ||
      a.entry.name.length - b.entry.name.length ||
      a.entry.name.localeCompare(b.entry.name)
  )
  return found.slice(0, limit).map(({ entry }) => entry)
}
