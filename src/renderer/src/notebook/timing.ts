import type { KernelMessage } from '../../../shared/kernel'
import type { NotebookCell } from '../../../shared/notebook'
import type { CellRun } from './outputStatus'

export type RunScope = 'all' | 'above' | 'to-here' | 'below'
type Outcome = 'ok' | 'error' | 'interrupted'
export type CellTiming = { start: number; end?: undefined } | { start: number; end: number; outcome: Outcome }

interface Batch {
  scope: RunScope
  start: number
  remaining: number
  skipped?: boolean
}

export interface TimingSummary {
  full?: number
  latest: number
  session: number
  active?: { scope: RunScope; start: number }
  failed?: { outcome: 'error' | 'interrupted'; duration: number }
}

interface Request {
  run: CellRun
  batch?: Batch
  interrupted?: boolean
}

/**
 * All times are monotonic milliseconds local to a tab. A new submission can
 * supersede a cell's output while the old request is still executing. Keep
 * accounting for both, but expose only the time belonging to the visible run.
 */
export class NotebookTiming {
  private pending = new Map<string, Request>()
  private full?: number
  private failed?: TimingSummary['failed']
  private session = 0
  private measured = false

  queue(requests: { exec: string; run: CellRun }[], scope: RunScope | undefined, start: number): void {
    const batch = scope && { scope, start, remaining: requests.length }
    for (const { exec, run } of requests) this.pending.set(exec, { run, batch })
  }

  /** Only the executing request is interrupted. Queued requests may be skipped entirely. */
  interrupt(): void {
    const requests = [...this.pending.values()]
    const active = requests.find(({ run }) => run.timing) ?? requests[0]
    if (active) active.interrupted = true
  }

  /** The same first execution event that replaces the old output starts the cell clock. */
  observe(event: Extract<KernelMessage, { id: string | null }>, now: number): void {
    if (!event.id) return
    const request = this.pending.get(event.id)
    if (!request) return
    if (event.type !== 'done') {
      request.run.timing ??= { start: now }
      return
    }
    // Native kernels can cancel the waiting requests before the interrupted
    // one replies. Don't stop the batch clock until the active request ends.
    if (event.status === 'aborted' && !request.run.timing && request.batch && request.batch.remaining > 1) {
      request.batch.skipped = true
      request.batch.remaining--
      this.pending.delete(event.id)
      return
    }
    const outcome = request.interrupted ? 'interrupted' : event.status === 'ok' ? 'ok' : 'error'
    // Renderer messages can be delayed or delivered together after a large
    // output. Prefer the bridge's elapsed time over the gap between callbacks.
    if (event.durationMs !== undefined && event.status !== 'aborted') {
      request.run.timing = { start: now - event.durationMs }
    }
    this.finish(event.id, outcome, now)
  }

  /** Also called for rejected submissions and for kernels that won't reply. */
  finish(exec: string, outcome: Outcome, now: number): void {
    const request = this.pending.get(exec)
    if (!request) return
    this.pending.delete(exec)
    const { run, batch } = request
    if (run.timing) {
      const { start } = run.timing
      run.timing = { start, end: now, outcome }
      this.session += now - start
      this.measured = true
    }
    if (!batch || !batch.remaining) return
    // A failed or aborted request closes the batch immediately. In particular,
    // a pending cancellation must not later promote a partial run to a full one.
    if (outcome !== 'ok') batch.remaining = 0
    else batch.remaining--
    if (batch.remaining || batch.scope !== 'all') return
    const duration = now - batch.start
    if (outcome === 'ok' && !batch.skipped) {
      this.full = duration
      this.failed = undefined
    } else {
      this.failed = { outcome: outcome === 'interrupted' ? outcome : 'error', duration }
    }
  }

  stop(outcome: 'error' | 'interrupted', now: number): void {
    for (const [exec, request] of this.pending) {
      this.finish(exec, request.interrupted ? 'interrupted' : outcome, now)
    }
  }

  summary(cells: readonly NotebookCell[], runs: ReadonlyMap<string, CellRun>): TimingSummary | undefined {
    if (!this.measured && !this.pending.size && this.full === undefined && !this.failed) return undefined
    let latest = 0
    for (const cell of cells) {
      const time = cell.cell_type === 'code' ? runs.get(cell.id)?.timing : undefined
      if (time?.end !== undefined) latest += time.end - time.start
    }
    let active: TimingSummary['active']
    for (const { batch } of this.pending.values()) {
      if (batch?.remaining) {
        active = { scope: batch.scope, start: batch.start }
        break
      }
    }
    return { full: this.full, failed: this.failed, active, latest, session: this.session }
  }
}

export function duration(ms: number, live = false): string {
  if (!live && ms > 0 && ms < 1) return '<1 ms'
  if (!live && Math.round(ms) < 1000) return Math.round(ms) + ' ms'
  const precision = live ? 1 : 2
  const rounded = (ms / 1000).toFixed(precision)
  if (Number(rounded) < 60) return rounded + ' s'
  const seconds = Math.round(ms / 1000)
  const minutes = Math.floor(seconds / 60)
  return (minutes >= 60 ? Math.floor(minutes / 60) + ' h ' : '') + (minutes % 60) + ' min ' + (seconds % 60) + ' s'
}
