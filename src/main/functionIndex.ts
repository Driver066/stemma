import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { FileFunctions } from '../shared/api'
import { functionSourceOf, functionsOf, MAX_FUNCTION_FILE_BYTES } from '../shared/functions'
import type { FunctionEntry } from '../shared/functions'
import { listFiles } from './search'

/**
 * The functions of every Python, notebook, C and C++ file in the open
 * folder. A file is read again only when it changed since the last scan.
 */

const cache = new Map<string, { mtimeMs: number; size: number; entries: FunctionEntry[] }>()
let cacheRoot: string | null = null

/** Resolves to nothing if `isCancelled` turns true. */
export async function scanFunctions(root: string, isCancelled: () => boolean = () => false): Promise<FileFunctions[]> {
  if (cacheRoot !== root) {
    cache.clear()
    cacheRoot = root
  }
  const found: FileFunctions[] = []
  const seen = new Set<string>()
  for (const relPath of await listFiles(root, isCancelled)) {
    if (isCancelled()) return []
    if (functionSourceOf(relPath) === null) continue
    seen.add(relPath)
    const absolute = path.join(root, relPath)
    try {
      const { mtimeMs, size } = await fs.stat(absolute)
      if (size === 0 || size > MAX_FUNCTION_FILE_BYTES) continue
      let known = cache.get(relPath)
      if (!known || known.mtimeMs !== mtimeMs || known.size !== size) {
        known = { mtimeMs, size, entries: functionsOf(relPath, await fs.readFile(absolute, 'utf8')) }
        cache.set(relPath, known)
      }
      if (known.entries.length > 0) found.push({ path: relPath, functions: known.entries })
    } catch {
      continue // removed or unreadable since it was listed
    }
  }
  for (const relPath of cache.keys()) if (!seen.has(relPath)) cache.delete(relPath)
  return found
}
