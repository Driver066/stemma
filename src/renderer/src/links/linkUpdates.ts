import { isNote, rewriteLinks } from '../../../shared/links'
import type { LinkMove } from '../../../shared/links'
import { pathAfterMove } from '../../../shared/paths'
import { documentText, setDocumentText } from '../editor/registry'

/** Notes read and written at the same time while links are updated. */
const BATCH = 16

export interface LinkUpdateResult {
  /** Notes whose links were changed. */
  updated: string[]
  /** Notes that needed a change but changed on disk while it was being made. */
  skipped: string[]
}

/**
 * After `from` was renamed or moved to `to`, changes the links in every note
 * that led to it, or to a file inside it, so that they still lead there. The
 * moved notes' own relative links are changed as well. Open notes are
 * changed in their editor and saved from there; others are written directly.
 */
export async function updateLinksAfterMove(from: string, to: string): Promise<LinkUpdateResult> {
  const result: LinkUpdateResult = { updated: [], skipped: [] }
  let after: string[]
  try {
    after = await window.stemma.fs.files()
  } catch {
    return result
  }
  const before = (path: string): string => pathAfterMove(path, to, from) ?? path
  const move: LinkMove = {
    before: after.map(before),
    after,
    moved: (path) => pathAfterMove(path, from, to) ?? path
  }

  const update = async (note: string): Promise<void> => {
    const open = documentText(note)
    if (open !== null) {
      const next = mayHaveLinks(open) ? rewriteLinks(open, before(note), note, move) : null
      if (next !== null && setDocumentText(note, next)) result.updated.push(note)
      return
    }
    let file: Awaited<ReturnType<typeof window.stemma.fs.read>>
    try {
      file = await window.stemma.fs.read(note)
    } catch {
      return // removed or unreadable since it was listed
    }
    if (!mayHaveLinks(file.content)) return
    const next = rewriteLinks(file.content, before(note), note, move)
    if (next === null) return
    // A note that was opened meanwhile is changed in its editor instead.
    const opened = documentText(note)
    if (opened !== null) {
      const fromEditor = rewriteLinks(opened, before(note), note, move)
      if (fromEditor !== null && setDocumentText(note, fromEditor)) result.updated.push(note)
      return
    }
    try {
      const written = await window.stemma.fs.write(note, next, file.mtimeMs)
      if (written.ok) result.updated.push(note)
      else result.skipped.push(note)
    } catch {
      result.skipped.push(note)
    }
  }

  const notes = after.filter(isNote)
  for (let start = 0; start < notes.length; start += BATCH) {
    await Promise.all(notes.slice(start, start + BATCH).map(update))
  }
  return result
}

/** A quick look for anything that could be a link to a file. */
function mayHaveLinks(text: string): boolean {
  return text.includes('[[') || text.includes('](')
}
