import type { Dirent } from 'node:fs'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { TextMatch, TextSearchResult } from '../shared/api'
import { isExcluded, isOfKind } from '../shared/fileSearch'
import type { SearchKind } from '../shared/fileSearch'
import { findInText, MAX_QUERY_LENGTH, MAX_REPLACEMENTS_PER_FILE, searchPattern } from '../shared/textSearch'
import { bounded, RegexTooSlow } from './boundedRegex'
import type { TextSearchOptions } from '../shared/textSearch'
import { isHiddenPath } from './workspace'

/** Limits that keep searching a large folder quick and its results readable. */
export const SEARCH_LIMITS = {
  /** Files listed for searching by name. */
  files: 20_000,
  /** Larger files are not searched for text. */
  fileBytes: 1024 * 1024,
  /** Lines returned by one text search. */
  matches: 100,
  /** Lines returned from one file, so that one file cannot crowd out the rest. */
  matchesPerFile: 5,
  /** Longest line preview, in characters. */
  preview: 160,
  /** Matches returned by one search for replacing. */
  replaceMatches: 2000,
  /** Matches returned from one file when replacing. */
  replaceMatchesPerFile: MAX_REPLACEMENTS_PER_FILE,
  /** Longest text that is searched for, in characters. */
  query: MAX_QUERY_LENGTH
} as const

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

/**
 * Lists the files in the workspace, as workspace-relative paths, leaving out
 * what the file tree leaves out. Links are not followed, so a link to a
 * place outside the workspace is neither listed nor searched.
 */
export async function listFiles(
  root: string,
  isCancelled: () => boolean = () => false
): Promise<string[]> {
  const files: string[] = []
  // Folders still to read, as workspace-relative paths. A folder's own files
  // come before the files of its subfolders, each group in name order.
  const pending = ['']
  while (pending.length > 0 && files.length < SEARCH_LIMITS.files) {
    if (isCancelled()) return []
    const dir = pending.shift() as string
    let entries: Dirent[]
    try {
      entries = await fs.readdir(path.join(root, dir), { withFileTypes: true })
    } catch {
      continue // removed or unreadable since it was listed
    }
    entries.sort((a, b) => collator.compare(a.name, b.name))
    const folders: string[] = []
    for (const entry of entries) {
      const relPath = dir === '' ? entry.name : `${dir}/${entry.name}`
      if (isHiddenPath(relPath)) continue
      if (entry.isDirectory()) folders.push(relPath)
      else if (entry.isFile() && files.length < SEARCH_LIMITS.files) files.push(relPath)
    }
    pending.unshift(...folders)
  }
  return files
}

/**
 * Lists the folders in the workspace, as workspace-relative paths, leaving
 * out what the file tree leaves out, parents before what is inside them.
 * Empty folders are listed too, which the list of files cannot show.
 */
export async function listFolders(
  root: string,
  isCancelled: () => boolean = () => false
): Promise<string[]> {
  const folders: string[] = []
  const pending = ['']
  while (pending.length > 0 && folders.length < SEARCH_LIMITS.files) {
    if (isCancelled()) return []
    const dir = pending.shift() as string
    let entries: Dirent[]
    try {
      entries = await fs.readdir(path.join(root, dir), { withFileTypes: true })
    } catch {
      continue // removed or unreadable since it was listed
    }
    entries.sort((a, b) => collator.compare(a.name, b.name))
    const inside: string[] = []
    for (const entry of entries) {
      if (!entry.isDirectory()) continue
      const relPath = dir === '' ? entry.name : `${dir}/${entry.name}`
      if (isHiddenPath(relPath)) continue
      inside.push(relPath)
    }
    folders.push(...inside.slice(0, SEARCH_LIMITS.files - folders.length))
    pending.push(...inside)
  }
  return folders
}

/** The part of a line shown in the results, with the match inside it. */
export function preview(line: string, column: number): Pick<TextMatch, 'preview' | 'previewStart'> {
  const indent = line.length - line.trimStart().length
  // Start at the text, or a little before the match when it is far into the line.
  let start = Math.min(indent, column)
  let prefix = ''
  if (column - start > SEARCH_LIMITS.preview / 2) {
    start = column - 40
    prefix = '…'
  }
  const text = line.slice(start, start + SEARCH_LIMITS.preview - prefix.length)
  return {
    preview: prefix + text + (start + text.length < line.trimEnd().length ? '…' : ''),
    previewStart: prefix.length + (column - start)
  }
}

/** How to search: what counts as a match, and, for replacing, every match with what replaces it. */
export interface MatchOptions extends TextSearchOptions {
  /** Every match, several in a line too, rather than the first in each line. */
  every?: boolean
  /** What replaces each match; each match then says what it turns into. */
  replace?: string
}

/**
 * Finds the lines of one file's text that contain `needle`, ignoring case
 * unless asked not to. `more` is true if the file has more matching lines
 * than are returned. With `every`, each match in a line is its own, and a
 * file gives many more of them, as many as replacing would change. Throws
 * RegexTooSlow when a regular expression takes too long on the file.
 */
export function matchLines(
  relPath: string,
  text: string,
  needle: string,
  options: MatchOptions = {}
): { matches: TextMatch[]; more: boolean } {
  const pattern = searchPattern(needle, options)
  if (pattern === null) return { matches: [], more: false }
  const perFile = options.every ? SEARCH_LIMITS.replaceMatchesPerFile : SEARCH_LIMITS.matchesPerFile
  // One more than is returned, to tell whether there are more.
  const find = (): ReturnType<typeof findInText> =>
    findInText(text, pattern, { replace: options.replace, regex: options.regex, limit: perFile + 1, firstPerLine: !options.every })
  // A pattern the user wrote may backtrack for ever: it gets a time limit.
  const found = options.regex ? bounded(find) : find()
  if (!found.length) return { matches: [], more: false }
  // Only materialize the lines used for previews. Most files either have
  // no hits or reach the limit well before the end.
  const breaks = /[\r\n]/g
  let line = ''
  const matches: TextMatch[] = []
  let lastLine = 0
  for (const match of found) {
    if (!options.every && match.line === lastLine) continue
    if (matches.length === perFile) return { matches, more: true }
    if (match.line !== lastLine) {
      breaks.lastIndex = match.to
      line = text.slice(match.from - match.column, breaks.exec(text)?.index ?? text.length)
      lastLine = match.line
    }
    matches.push({
      path: relPath,
      line: match.line,
      column: match.column,
      length: match.text.length,
      ...preview(line, match.column),
      ...(match.replacement !== undefined ? { text: match.text, replacement: match.replacement } : {})
    })
  }
  return { matches, more: false }
}

/**
 * Searches the text of the files in the workspace for `query`, ignoring
 * case unless asked not to. Binary and very large files are skipped.
 * Resolves to nothing if `isCancelled` turns true along the way.
 */
export async function searchText(
  root: string,
  query: string,
  isCancelled: () => boolean = () => false,
  /** What to leave out, as isExcluded() reads it, which kind of file to search, and how to match. */
  scope: { folder?: string; exclude?: readonly string[]; kind?: SearchKind; options?: MatchOptions } = {}
): Promise<TextSearchResult> {
  const needle = query.slice(0, SEARCH_LIMITS.query)
  // Spaces alone are searched for only when replacing them, or in a pattern.
  if (needle === '' || (needle.trim() === '' && scope.options?.replace === undefined && !scope.options?.regex)) {
    return { matches: [], truncated: false }
  }
  const options = scope.options ?? {}
  const total = options.every ? SEARCH_LIMITS.replaceMatches : SEARCH_LIMITS.matches
  const matches: TextMatch[] = []
  let truncated = false
  for (const relPath of await listFiles(root, isCancelled)) {
    if (isCancelled()) return { matches: [], truncated: false }
    if (scope.folder && !relPath.startsWith(scope.folder + '/')) continue
    if (!isOfKind(relPath, scope.kind ?? 'all') || isExcluded(relPath, scope.exclude ?? [])) continue
    // A notebook's text is JSON: its cells are searched, never replaced in.
    if (options.replace !== undefined && /\.ipynb$/i.test(relPath)) continue
    let text: string
    try {
      const absolute = path.join(root, relPath)
      if ((await fs.stat(absolute)).size > SEARCH_LIMITS.fileBytes) continue
      const bytes = await fs.readFile(absolute)
      // A zero byte near the start means the file is not text.
      if (bytes.subarray(0, 8000).includes(0)) continue
      text = bytes.toString('utf8')
    } catch {
      continue
    }
    let found: ReturnType<typeof matchLines>
    try {
      found = matchLines(relPath, text, needle, options)
    } catch (error) {
      if (error instanceof RegexTooSlow) return { matches, truncated, tooSlow: true }
      throw error
    }
    if (found.more) truncated = true
    for (const match of found.matches) {
      if (matches.length === total) return { matches, truncated: true }
      matches.push(match)
    }
  }
  return { matches, truncated }
}
