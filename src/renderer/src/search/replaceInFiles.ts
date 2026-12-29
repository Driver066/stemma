import { parentDir } from '../../../shared/paths'
import type { movePath } from '../fileOps'
import type { RenameFile } from '../../../shared/symbolRename'
import { hasUnsavedChanges } from '../editor/registry'
import type { TextMatch } from '../../../shared/api'
import { applyReplacements, findInText, MAX_REPLACEMENTS_PER_FILE, searchPattern } from '../../../shared/textSearch'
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
  /**
   * Where the matches that were not replaced moved to, by `matchKey` before
   * and after, so that matches left out of replacing stay left out.
   */
  moves: [string, string][]
  /** Which folder it is in, as `folderChanged` counts them. */
  folder: number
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

export async function readText(path: string): Promise<{ text: string; mtimeMs: number | null } | null> {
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
  // An editor holds a file with \n line breaks whatever the file has on disk;
  // a file opened or closed since `expected` was read compares by its lines.
  if (documentText(path) !== null) {
    let done = false
    editDocumentInPlace(path, (state) => {
      const current = state.doc.toString()
      if (current === expected) {
        done = true
        return { changes: stretches ? [...stretches] : differingPart(expected, next), userEvent: 'input.replace' }
      }
      if (current !== lineBreaks(expected, '\n')) return null
      done = true
      return { changes: differingPart(current, lineBreaks(next, '\n')), userEvent: 'input.replace' }
    })
    return done
  }
  try {
    const file = await window.stemma.fs.read(path)
    if (file.content !== expected && lineBreaks(file.content, '\n') !== lineBreaks(expected, '\n')) return false
    // The file keeps the line breaks it has on disk.
    const content = file.content === expected ? next : lineBreaks(next, /\r\n/.test(file.content) ? '\r\n' : '\n')
    const result = await window.stemma.fs.write(path, content, file.mtimeMs)
    return result.ok
  } catch {
    return false
  }
}

function lineBreaks(text: string, lineBreak: string): string {
  return text.replace(/\r\n?|\n/g, lineBreak)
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

/** Line number and column, counted from 1 and 0, of each place in `text`. */
function placer(text: string): (offset: number) => { line: number; column: number } {
  const starts = [0]
  for (const lineBreak of text.matchAll(/\r\n|\r|\n/g)) starts.push((lineBreak.index ?? 0) + lineBreak[0].length)
  return (offset) => {
    let low = 0
    let high = starts.length - 1
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (starts[middle] <= offset) low = middle
      else high = middle - 1
    }
    return { line: low + 1, column: offset - starts[low] }
  }
}

/** Where each match that was not replaced is in the text after replacing. */
function movesOf(
  path: string,
  after: string,
  found: readonly FoundText[],
  chosen: readonly FoundText[],
  /** The keys whose moves are wanted: the matches left out of replacing. */
  tracked: ReadonlySet<string>
): [string, string][] {
  const moves: [string, string][] = []
  if (tracked.size === 0) return moves
  const replaced = new Set(chosen)
  const place = placer(after)
  let shift = 0
  for (const match of found) {
    if (replaced.has(match)) {
      shift += (match.replacement ?? '').length - (match.to - match.from)
      continue
    }
    const from = matchKey(path, match)
    if (!tracked.has(from)) continue
    const to = matchKey(path, place(match.from + shift))
    if (from !== to) moves.push([from, to])
  }
  return moves
}

/**
 * Moves the keys of `skipped` as the files changed: forward after replacing,
 * or back again after undoing.
 */
export function moveKeys(skipped: ReadonlySet<string>, files: readonly ReplacedFile[], back = false): Set<string> {
  const moves = new Map<string, string>()
  for (const file of files) for (const [from, to] of file.moves) moves.set(back ? to : from, back ? from : to)
  if (moves.size === 0) return new Set(skipped)
  return new Set([...skipped].map((key) => moves.get(key) ?? key))
}

/**
 * The paths here are the open folder's: a replacement must finish before
 * another folder opens, and its files cannot be undone in another folder.
 */
let folder = 0
const running = new Set<Promise<unknown>>()

/** Called once another folder is open: what was replaced before stays as it is. */
export function folderChanged(): void {
  folder++
}

/** Resolves once every replacement or undo that is under way has finished. */
export async function replacementsSettled(): Promise<void> {
  await Promise.allSettled([...running])
}

function tracked<T>(work: Promise<T>): Promise<T> {
  running.add(work)
  void work.finally(() => running.delete(work)).catch(() => undefined)
  return work
}

/** Replaces the matches of `query` in each target file with `replacement`. */
export function replaceInFiles(
  query: string,
  replacement: string,
  options: TextSearchOptions,
  targets: readonly ReplaceTarget[],
  /** Keys of matches left out, whose new places the outcome says. */
  leftOut: ReadonlySet<string> = new Set()
): Promise<ReplaceOutcome> {
  return tracked(replaceAll(query, replacement, options, targets, leftOut))
}

async function replaceAll(
  query: string,
  replacement: string,
  options: TextSearchOptions,
  targets: readonly ReplaceTarget[],
  leftOut: ReadonlySet<string>
): Promise<ReplaceOutcome> {
  const outcome: ReplaceOutcome = { files: [], count: 0, failed: [] }
  const startedIn = folder
  for (const target of targets) {
    // Another folder opened meanwhile: its files are not the ones that were found.
    if (folder !== startedIn) {
      outcome.failed.push(target.path)
      continue
    }
    const pattern = searchPattern(query, options)
    if (pattern === null) break
    const read = await readText(target.path)
    if (read === null) {
      outcome.failed.push(target.path)
      continue
    }
    // A regular expression is matched where it can be stopped if it takes too long.
    const found = options.regex
      ? await window.stemma.fs.findText(read.text, query, options, replacement)
      : findInText(read.text, pattern, { replace: replacement, regex: false, limit: MAX_REPLACEMENTS_PER_FILE })
    if (found === null) {
      outcome.failed.push(target.path)
      continue
    }
    // The matches as the search found them, if the file still has them there.
    const wanted = target.only && new Map(target.only.map((match) => [matchKey(target.path, match), match.text]))
    const chosen = found.filter((match) => {
      const key = matchKey(target.path, match)
      if (target.skip?.has(key)) return false
      if (!wanted) return true
      return wanted.has(key) && (wanted.get(key) ?? match.text) === match.text
    })
    if (chosen.length === 0) continue
    const stretches = chosen.map((match: FoundText) => ({ from: match.from, to: match.to, replacement: match.replacement ?? '' }))
    const after = applyReplacements(read.text, stretches)
    if (folder !== startedIn) {
      outcome.failed.push(target.path)
      continue
    }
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
    outcome.files.push({ path: target.path, before: read.text, after, moves: movesOf(target.path, after, found, chosen, leftOut), folder: startedIn })
    outcome.count += chosen.length
  }
  await saveOpen(outcome.files)
  return outcome
}

/**
 * Takes back a replacement: each file goes back to what it was, unless it
 * changed since. Resolves to the files that could not be taken back.
 */
export function undoReplace(files: readonly ReplacedFile[]): Promise<string[]> {
  return tracked(undoAll(files))
}

async function undoAll(files: readonly ReplacedFile[]): Promise<string[]> {
  const failed: string[] = []
  const undone: ReplacedFile[] = []
  for (const file of files) {
    // A file of a folder that is no longer open is not this folder's file of that name.
    if (file.folder !== folder || !(await writeText(file.path, file.after, file.before))) failed.push(file.path)
    else undone.push(file)
  }
  await saveOpen(undone)
  return failed
}

/** Saves the changed files that are open, so that a new search reads what they hold now. */
async function saveOpen(files: readonly ReplacedFile[]): Promise<void> {
  await Promise.all(files.filter((file) => documentText(file.path) !== null).map((file) => flushDocument(file.path).catch(() => undefined)))
}

/** Check at preview and again before writing. The final move also refuses to overwrite. */
export async function renameCollision(file?: Pick<RenameFile, 'path' | 'renameTo'>): Promise<string | null> {
  const to = file?.renameTo
  if (!file || !to) return null
  if (documentText(to) !== null) return to
  if (file.path.toLowerCase() === to.toLowerCase()) {
    // stat alone cannot distinguish a case-only rename from an existing sibling.
    const siblings = await window.stemma.fs.list(parentDir(to))
    return siblings.some((entry) => entry.path === to) ? to : null
  }
  return await window.stemma.fs.mtime(to) === null ? null : to
}

/**
 * Use the same compare-before-write and shutdown barrier as folder replace.
 * A preview is indivisible. Check all documents before the first write,
 * then check again at each write and undo earlier files on a late failure.
 */
export function applySymbolRename(plan: RenameFile[], valid: () => boolean, move?: typeof movePath): Promise<string[]> {
  return tracked(commitRename(plan, valid, move))
}

async function commitRename(plan: RenameFile[], valid: () => boolean, move?: typeof movePath): Promise<string[]> {
  const started = folder
  const written: ReplacedFile[] = []
  const source = plan.find((file) => file.renameTo)
  if (source?.renameTo && (!move || await renameCollision(source))) return [source.renameTo]
  for (const file of plan) {
    if (folder !== started || !valid() || (await readText(file.path))?.text !== file.before) return [file.path]
  }
  for (const file of plan) {
    const { path, before, after, changes } = file
    if (folder !== started || !valid() || !(await writeText(path, before, after, changes))) {
      return [path, ...await undoAll(written)]
    }
    written.push({ path, before, after, moves: [], folder: started })
  }
  await saveOpen(written)
  const dirty = written.filter((file) => hasUnsavedChanges(file.path))
  if (dirty.length) return [...new Set([...dirty.map((file) => file.path), ...await undoAll(written)])]
  if (source?.renameTo && move) {
    // Move last so every earlier write can still be undone at its original path.
    // Pending link updates or saves can yield before the actual filesystem call.
    const ready = async () => {
      if (folder !== started || !valid()) return false
      const disk = await window.stemma.fs.read(source.path)
      return folder === started && valid() && !hasUnsavedChanges(source.path) &&
        lineBreaks(disk.content, '\n') === lineBreaks(source.after, '\n')
    }
    const failed = await move(source.path, source.renameTo, ready).catch(() => source.renameTo)
    if (failed) return [source.renameTo, ...await undoAll(written)]
  }
  return []
}
