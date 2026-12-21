import type { NotebookCell } from '../../../shared/notebook'

/** The source submitted to the kernel, even if edited while the cell was queued. */
export interface CellRun {
  source: string
  /** Zero for saved cells. New runs keep increasing across kernel restarts. */
  sequence: number
}

/** nbformat has execution counts but no record of the source that produced a saved output. */
export function savedRuns(cells: readonly NotebookCell[]): Map<string, CellRun> {
  const runs = new Map<string, CellRun>()
  for (const cell of cells) {
    if (cell.cell_type === 'code' && (cell.execution_count !== null || cell.outputs.length)) {
      runs.set(cell.id, { source: cell.source, sequence: 0 })
    }
  }
  return runs
}

export type OutputWarning = 'edited' | 'above' | 'order' | 'count'

/**
 * Only a change to the cell itself is certain. A change in an earlier cell or
 * an inversion of execution order suggests checking the output, even when
 * that earlier cell (e.g. an assignment) has no output of its own.
 */
export function outputWarnings(cells: readonly NotebookCell[], runs: ReadonlyMap<string, CellRun>): Map<string, OutputWarning> {
  const warnings = new Map<string, OutputWarning>()
  let editedAbove = false
  let latestSequence = 0
  let highestSavedCount = 0
  for (const cell of cells) {
    if (cell.cell_type !== 'code') continue
    const run = runs.get(cell.id)
    if (!run) continue
    const edited = run.source !== cell.source
    const count = cell.execution_count
    if (cell.outputs.length) {
      if (edited) warnings.set(cell.id, 'edited')
      else if (editedAbove) warnings.set(cell.id, 'above')
      else if (run.sequence < latestSequence) warnings.set(cell.id, 'order')
      // Saved execution counts can come from different kernels. Report only what the file shows.
      else if (run.sequence === 0 && count !== null && count < highestSavedCount) warnings.set(cell.id, 'count')
    }
    editedAbove ||= edited
    latestSequence = Math.max(latestSequence, run.sequence)
    if (run.sequence === 0 && count !== null) highestSavedCount = Math.max(highestSavedCount, count)
  }
  return warnings
}
