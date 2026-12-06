import { promises as fs } from 'node:fs'
import path from 'node:path'
import { formulasInNote } from '../shared/formulas/callout'
import type { Formula } from '../shared/formulas/model'
import { listFiles, SEARCH_LIMITS } from './search'

/**
 * Finds the user's own formulas, theorems and definitions: the `[!formula]`,
 * `[!theorem]`, `[!definition]` and similar callouts in the Markdown notes
 * of the workspace. Resolves to nothing if `isCancelled` turns true.
 */
export async function scanFormulas(
  root: string,
  isCancelled: () => boolean = () => false
): Promise<Formula[]> {
  const formulas: Formula[] = []
  for (const relPath of await listFiles(root, isCancelled)) {
    if (isCancelled()) return []
    if (!/\.(md|markdown)$/i.test(relPath)) continue
    let text: string
    try {
      const absolute = path.join(root, relPath)
      const { size } = await fs.stat(absolute)
      // An empty file holds no formulas; it may be the placeholder of a
      // rename that is under way, which an open handle would hold up on Windows.
      if (size === 0 || size > SEARCH_LIMITS.fileBytes) continue
      text = await fs.readFile(absolute, 'utf8')
    } catch {
      continue
    }
    formulas.push(...formulasInNote(relPath, text))
  }
  return formulas
}
