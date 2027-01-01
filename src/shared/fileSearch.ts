import { baseName } from './paths'

/**
 * Picks the files that match what was typed in the search field, best first.
 *
 * The query is split at spaces and every part has to match. A part matches
 * if the path contains it, or if its characters appear in the file name in
 * the same order ("hw3" finds "homework-3.md"). Matches in the file name
 * count for more than matches in the folders above it.
 */
export function rankFiles(paths: readonly string[], query: string, limit = 20): string[] {
  const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (terms.length === 0) return paths.slice(0, limit)

  const scored: { path: string; score: number }[] = []
  for (const path of paths) {
    const lowerPath = path.toLowerCase()
    const name = baseName(lowerPath)
    let score = 0
    for (const term of terms) {
      const part = scoreTerm(lowerPath, name, term)
      if (part === 0) {
        score = 0
        break
      }
      score += part
    }
    if (score > 0) scored.push({ path, score })
  }
  return scored
    .sort(
      (a, b) =>
        b.score - a.score || a.path.length - b.path.length || (a.path < b.path ? -1 : 1)
    )
    .slice(0, limit)
    .map((entry) => entry.path)
}

function scoreTerm(path: string, name: string, term: string): number {
  if (name === term) return 100
  // "notes.md" typed as "notes".
  if (name.startsWith(`${term}.`)) return 95
  if (name.startsWith(term)) return 80
  if (name.includes(term)) return 60
  if (path.includes(term)) return 40
  // Only in the name: across a whole path nearly any few letters appear in order.
  if (inOrder(name, term)) return 20
  return 0
}

/** True if the characters of `term` appear in `text` in the same order. */
function inOrder(text: string, term: string): boolean {
  let position = 0
  for (const character of term) {
    position = text.indexOf(character, position)
    if (position === -1) return false
    position += character.length
  }
  return true
}

/** The kinds of file the search box can be narrowed to. */
export type SearchKind = 'all' | 'notes' | 'pdf' | 'images' | 'code'

export const SEARCH_KINDS: readonly SearchKind[] = ['all', 'notes', 'pdf', 'images', 'code']

const KIND_PATTERNS: Record<Exclude<SearchKind, 'all'>, RegExp> = {
  notes: /\.(md|markdown)$/i,
  pdf: /\.pdf$/i,
  images: /\.(png|jpe?g|gif|svg|webp|bmp|avif|ico|heic)$/i,
  code: /\.(py|pyi|ipynb|c|h|cc|cpp|cxx|hh|hpp|hxx|tex|ltx|latex|sty|cls|bib|js|ts|jsx|tsx|json|ya?ml|toml|sh|m|jl|r|rs|go|java|sql)$/i
}

/** Whether the file at `path` is of the kind searched for. */
export function isOfKind(path: string, kind: SearchKind): boolean {
  return kind === 'all' || KIND_PATTERNS[kind].test(path)
}

/**
 * Whether `path` is left out of searches by one of `patterns`, written as
 * Obsidian's "Excluded files" are: a folder or file path (`Attachments`,
 * `Attachments/`), a path with `*` standing for any part of a name
 * (`*.png`, `Archive/*`), or a regular expression between slashes
 * (`/^Pasted image/`). A pattern without a slash matches a name anywhere.
 */
export function isExcluded(path: string, patterns: readonly string[]): boolean {
  for (const raw of patterns) {
    const pattern = raw.trim()
    if (pattern === '' || pattern.startsWith('#')) continue
    const regex = /^\/(.+)\/([a-z]*)$/.exec(pattern)
    if (regex) {
      try {
        if (new RegExp(regex[1], regex[2].replace(/[gy]/g, '')).test(path)) return true
      } catch {
        // Not a valid expression: it excludes nothing.
      }
      continue
    }
    const clean = pattern.replace(/^\.?\/+/, '').replace(/\/+$/, '')
    if (clean === '') continue
    if (clean.includes('*')) {
      const source = clean
        .split('*')
        .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
        .join('[^/]*')
      const anywhere = clean.includes('/') ? '^' : '(?:^|/)'
      if (new RegExp(`${anywhere}${source}(?:/|$)`, 'i').test(path)) return true
      continue
    }
    const lowerPath = path.toLowerCase()
    const lowerClean = clean.toLowerCase()
    if (lowerPath === lowerClean || lowerPath.startsWith(`${lowerClean}/`)) return true
    // A bare name, such as `Archive`, is a folder or file of that name anywhere.
    if (!clean.includes('/') && (lowerPath.includes(`/${lowerClean}/`) || lowerPath.endsWith(`/${lowerClean}`))) return true
  }
  return false
}

/** A file name followed by a line, and maybe a column: `notes.md:42`, `notes:42:5`. Null without them. */
export function fileAtLine(query: string): { name: string; line: number; column?: number } | null {
  const match = /^(.*?\S)\s*[:：](\d+)(?:[:：](\d+))?\s*$/.exec(query.trim())
  if (!match || Number(match[2]) < 1) return null
  const column = match[3] === undefined ? undefined : Number(match[3])
  return { name: match[1], line: Number(match[2]), ...(column !== undefined && column >= 1 ? { column } : {}) }
}
