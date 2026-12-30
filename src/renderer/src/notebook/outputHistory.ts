import type { NotebookCell } from '../../../shared/notebook'
import type { CellRun } from './outputStatus'

// Bound the whole cache, including records for files that moved or no longer exist.
const KEY = 'stemma.notebookRuns.v1'
const MAX_CHARS = 500_000
type Entry = [index: number, source: string, sequence: number]
interface Snapshot {
  path: string
  file: string
  cells: Entry[]
}

/** A compact change detector for local comparisons. Never cache code or output text. */
function fingerprint(text: string): string {
  let a = 0x811c9dc5
  let b = 0
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    a = Math.imul(a ^ c, 16777619)
    b = (Math.imul(b, 31) + c) | 0
  }
  return [text.length, a >>> 0, b >>> 0].map((n) => n.toString(36)).join('.')
}

export function matchesSource(run: CellRun, text: string): boolean {
  return typeof run.source === 'string' ? run.source === text : run.source.digest === fingerprint(text)
}

function readHistory(): Snapshot[] {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    if (Array.isArray(saved)) return saved.filter((item) => typeof item?.path === 'string' && Array.isArray(item.cells))
  } catch {
    // A missing or corrupt cache leaves the notebook's own counts available.
  }
  return []
}

/** Match the exact file saved in this workspace. A different version may have new outputs even with identical cell ids and counts. */
export function restoreRuns(path: string, content: string, cells: readonly NotebookCell[], runs: Map<string, CellRun>): void {
  const key = fingerprint(path)
  const snapshot = readHistory().find((item) => item.path === key)
  if (!snapshot || snapshot.file !== fingerprint(content)) return
  for (const entry of snapshot.cells) {
    if (!Array.isArray(entry)) continue
    const [index, digest, sequence] = entry
    if (!Number.isInteger(index) || typeof digest !== 'string' || !/^[0-9a-z]+\.[0-9a-z]+\.[0-9a-z]+$/.test(digest) ||
        !Number.isSafeInteger(sequence) || sequence < 0 || sequence > 0xffffffff) continue
    const cell = cells[index]
    if (cell?.cell_type !== 'code') continue
    // Keep normal editing on the fast path. Only stale cells need a digest comparison on undo.
    const source = fingerprint(cell.source) === digest ? cell.source : { digest }
    runs.set(cell.id, { source, sequence })
  }
}

/** Capture the runs paired with the exact bytes about to be written, before another kernel event can replace one. */
export function captureRuns(path: string, content: string, cells: readonly NotebookCell[], runs: ReadonlyMap<string, CellRun>): () => void {
  const entries: Entry[] = []
  // Clearing just an assignment's output does not refresh the results below it.
  const lastOutput = cells.findLastIndex((cell) => cell.outputs.length > 0)
  cells.forEach((cell, index) => {
    if (cell.cell_type !== 'code' || (index > lastOutput && cell.execution_count === null)) return
    const run = runs.get(cell.id)
    // An unchanged imported cell still has no local run. Remember it only if edited.
    if (!run || (!run.sequence && matchesSource(run, cell.source))) return
    const digest = typeof run.source === 'string' ? fingerprint(run.source) : run.source.digest
    entries.push([index, digest, run.sequence])
  })

  // Called only after a successful write. A conflict, discard or failed save leaves the old version intact.
  return () => {
    try {
      const key = fingerprint(path)
      const history = readHistory().filter((item) => item.path !== key)
      if (entries.length) history.unshift({ path: key, file: fingerprint(content), cells: entries })
      let remaining = MAX_CHARS - 2
      const kept = history.filter((item) => {
        const size = JSON.stringify(item).length + 1
        if (size > remaining) return false
        remaining -= size
        return true
      })
      if (kept.length) localStorage.setItem(KEY, JSON.stringify(kept))
      else localStorage.removeItem(KEY)
    } catch {
      // Local storage can be full or unavailable. The notebook was still saved successfully.
    }
  }
}
