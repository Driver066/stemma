import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { TagSummary, TextMatch } from '../shared/api'
import { isExcluded, isOfKind } from '../shared/fileSearch'
import { tagsIn } from '../shared/tags'
import { listFiles, preview, SEARCH_LIMITS } from './search'

/** Places listed for one tag; the count goes on past them. */
export const PLACES_PER_TAG = 200

/**
 * The tags of the notes in the workspace, as tagsIn() reads them, each with
 * how often it is used and where, most used first. Tags that differ only in
 * case are one, as in Obsidian, written as they are first met. Resolves to
 * nothing if `isCancelled` turns true along the way.
 */
export async function listTags(
  root: string,
  isCancelled: () => boolean = () => false,
  exclude: readonly string[] = []
): Promise<TagSummary[]> {
  const byName = new Map<string, TagSummary>()
  for (const relPath of await listFiles(root, isCancelled)) {
    if (isCancelled()) return []
    if (!isOfKind(relPath, 'notes') || isExcluded(relPath, exclude)) continue
    let text: string
    try {
      const absolute = path.join(root, relPath)
      if ((await fs.stat(absolute)).size > SEARCH_LIMITS.fileBytes) continue
      text = await fs.readFile(absolute, 'utf8')
    } catch {
      continue
    }
    const places = tagsIn(text)
    if (places.length === 0) continue
    const lines = text.split(/\r?\n/)
    for (const place of places) {
      const key = place.tag.toLowerCase()
      let summary = byName.get(key)
      if (!summary) {
        summary = { tag: place.tag, count: 0, places: [] }
        byName.set(key, summary)
      }
      summary.count++
      if (summary.places.length >= PLACES_PER_TAG) continue
      const match: TextMatch = {
        path: relPath,
        line: place.line,
        column: place.column,
        length: place.length,
        ...preview(lines[place.line - 1] ?? '', place.column)
      }
      summary.places.push(match)
    }
  }
  return [...byName.values()].sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag))
}
