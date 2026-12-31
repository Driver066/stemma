import { promises as fs } from 'node:fs'
import path from 'node:path'
import { formulasInNote } from '../shared/formulas/callout'
import type { Formula } from '../shared/formulas/model'
import { listFiles, SEARCH_LIMITS } from './search'

interface NoteFormulas {
  mtimeMs: number
  ctimeMs: number
  size: number
  ino: number
  formulas: Formula[]
}

/** One per open workspace. Keep only parsed callouts, never the full text. */
export class FormulaIndex {
  private entries = new Map<string, NoteFormulas>()
  private revision = 0

  constructor(private readonly root: string) {}

  invalidate(paths: readonly string[]): void {
    this.revision++
    for (const path of paths) {
      if (!path) this.entries.clear()
      else this.entries.delete(path)
    }
  }

  async scan(cancelled: () => boolean = () => false): Promise<Formula[]> {
    const revision = this.revision
    const next = new Map<string, NoteFormulas>()
    const formulas = await scanFormulas(this.root, cancelled, this.entries, next)
    // A slow read must not put invalidated entries back.
    if (!cancelled() && revision === this.revision) this.entries = next
    return formulas
  }
}

/**
 * Finds the user's own formulas, theorems and definitions: the `[!formula]`,
 * `[!theorem]`, `[!definition]` and similar callouts in the Markdown notes
 * of the workspace. Resolves to nothing if `isCancelled` turns true.
 */
export async function scanFormulas(
  root: string,
  isCancelled: () => boolean = () => false,
  previous?: ReadonlyMap<string, NoteFormulas>,
  next?: Map<string, NoteFormulas>
): Promise<Formula[]> {
  const formulas: Formula[] = []
  for (const relPath of await listFiles(root, isCancelled)) {
    if (isCancelled()) return []
    if (!/\.(md|markdown)$/i.test(relPath)) continue
    let stat: Omit<NoteFormulas, 'formulas'>
    let text: string
    try {
      const absolute = path.join(root, relPath)
      const { size, mtimeMs, ctimeMs, ino } = await fs.stat(absolute)
      // An empty file holds no formulas; it may be the placeholder of a
      // rename that is under way, which an open handle would hold up on Windows.
      if (size === 0 || size > SEARCH_LIMITS.fileBytes) continue
      const known = previous?.get(relPath)
      if (known && known.size === size && known.mtimeMs === mtimeMs && known.ctimeMs === ctimeMs && known.ino === ino) {
        next?.set(relPath, known)
        formulas.push(...known.formulas)
        continue
      }
      stat = { size, mtimeMs, ctimeMs, ino }
      text = await fs.readFile(absolute, 'utf8')
    } catch {
      continue
    }
    const parsed = formulasInNote(relPath, text)
    next?.set(relPath, { ...stat, formulas: parsed })
    formulas.push(...parsed)
  }
  return formulas
}
