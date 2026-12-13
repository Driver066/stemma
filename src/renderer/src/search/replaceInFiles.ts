import type { TextMatch } from '../../../shared/api'
import { applyReplacements, findInText, searchPattern } from '../../../shared/textSearch'
import type { FoundText, TextSearchOptions } from '../../../shared/textSearch'
import { documentText, editDocumentInPlace, flushDocument } from '../editor/registry'

/**
 * Replacing what the search box found across the folder's files. A file
 * open in an editor is changed there, as an edit that Undo in that editor
 * takes back; any other file is written on disk, never over a version that
 * changed since it was read. The last replacement can be undone as a whole.
 */

/** Which matches of a file to replace. */
export interface ReplaceTarget {
  path: string
  /** Only these matches, as the search found them; without it, every match. */
  only?: readonly TextMatch[]
  /** Matches to leave, by `matchKey`. */
  skip?: ReadonlySet<string>
}

/** A file that was changed, for undoing it. */
export interface ReplacedFile {
  path: string
  before: string
  after: string
}

export interface ReplaceOutcome {
  files: ReplacedFile[]
  /** How many matches were replaced. */
  count: number
  /** Files that could not be changed: they changed meanwhile, or could not be read or written. */
  failed: string[]
}

/** Names a match of a file, to leave it out of replacing. */
export function matchKey(path: string, match: { line: number; column: number }): string {
  return `${path}:${match.line}:${match.column}`
}

async function readText(path: string): Promise<{ text: string; mtimeMs: number | null } | null> {
  const open = documentText(path)
  if (open !== null) return { text: open, mtimeMs: null }
  try {
    const file = await window.stemma.fs.read(path)
    return { text: file.content, mtimeMs: file.mtimeMs }
  } catch {
    return null
  }
}

/**
 * Puts `next` in place of `expected` in the file at `path`: in its editor if
 * it is open, else on disk. False if the file no longer holds `expected`.
 */
async function writeText(path: string, expected: string, next: string, stretches?: readonly { from: number; to: number; insert: string }[]): Promise<boolean> {
  if (documentText(path) !== null) {
    let done = false
    editDocumentInPlace(path, (state) => {
      if (state.doc.toString() !== expected) return null
      done = true
      return {
        changes: stretches ? [...stretches] : differingPart(expected, next),
        userEvent: 'input.replace'
      }
    })
    return done
  }
  try {
    const file = await window.stemma.fs.read(path)
    if (file.content !== expected) return false
    const result = await window.stemma.fs.write(path, next, file.mtimeMs)
    return result.ok
  } catch {
    return false
  }
}

/** The one change that turns `current` into `next`, touching only the part between what they share at both ends. */
function differingPart(current: string, next: string): { from: number; to: number; insert: string } {
  let start = 0
  const shorter = Math.min(current.length, next.length)
  while (start < shorter && current.charCodeAt(start) === next.charCodeAt(start)) start++
  let currentEnd = current.length
  let nextEnd = next.length
  while (currentEnd > start && nextEnd > start && current.charCodeAt(currentEnd - 1) === next.charCodeAt(nextEnd - 1)) {
    currentEnd--
    nextEnd--
  }
  return { from: start, to: currentEnd, insert: next.slice(start, nextEnd) }
}

/** Replaces the matches of `query` in each target file with `replacement`. */
export async function replaceInFiles(
  query: string,
  replacement: string,
  options: TextSearchOptions,
  targets: readonly ReplaceTarget[]
): Promise<ReplaceOutcome> {
  const outcome: ReplaceOutcome = { files: [], count: 0, failed: [] }
  for (const target of targets) {
    const pattern = searchPattern(query, options)
    if (pattern === null) break
    const read = await readText(target.path)
    if (read === null) {
      outcome.failed.push(target.path)
      continue
    }
    const found = findInText(read.text, pattern, { replace: replacement, regex: options.regex })
    const chosen = found.filter((match) => {
      if (target.skip?.has(matchKey(target.path, match))) return false
      if (!target.only) return true
      // A match as the search found it, if the file still has it there.
      return target.only.some((wanted) => wanted.line === match.line && wanted.column === match.column && (wanted.text ?? match.text) === match.text)
    })
    if (chosen.length === 0) continue
    const stretches = chosen.map((match: FoundText) => ({ from: match.from, to: match.to, replacement: match.replacement ?? '' }))
    const after = applyReplacements(read.text, stretches)
    const written = await writeText(
      target.path,
      read.text,
      after,
      stretches.map(({ from, to, replacement: insert }) => ({ from, to, insert }))
    )
    if (!written) {
      outcome.failed.push(target.path)
      continue
    }
    outcome.files.push({ path: target.path, before: read.text, after })
    outcome.count += chosen.length
  }
  await saveOpen(outcome.files)
  return outcome
}

/**
 * Takes back a replacement: each file goes back to what it was, unless it
 * changed since. Resolves to the files that could not be taken back.
 */
export async function undoReplace(files: readonly ReplacedFile[]): Promise<string[]> {
  const failed: string[] = []
  for (const file of files) {
    if (!(await writeText(file.path, file.after, file.before))) failed.push(file.path)
  }
  await saveOpen(files)
  return failed
}

/** Saves the changed files that are open, so that a new search reads what they hold now. */
async function saveOpen(files: readonly ReplacedFile[]): Promise<void> {
  await Promise.all(files.filter((file) => documentText(file.path) !== null).map((file) => flushDocument(file.path).catch(() => undefined)))
}
