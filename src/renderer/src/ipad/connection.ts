import { applyBook, emptyBook, inkView, isInkAction, MAX_INK_BATCH } from '../../../shared/ipad'
import type { InkAction, InkStroke, IpadPhase, IpadRequest, IpadResponse } from '../../../shared/ipad'

export interface TabletState {
  phase: IpadPhase
  ready: boolean
  pending: number
  volatile: boolean
  page: number
  pages: InkStroke[][]
  strokes: readonly InkStroke[]
  canUndo: boolean
  canRedo: boolean
}

interface Edit {
  seq: number
  action: InkAction
}

/** One key per Safari tab. Reloads can recover the queue even when the last reply was lost. */
function journal(onStorageFailure: () => void) {
  const invitation = location.hash.slice(1)
  let key = ''
  let token = invitation
  const queue: Edit[] = []
  const slot = 'stemma.ink'
  let durable = true
  try {
    const saved = JSON.parse(sessionStorage.getItem(slot) || 'null')
    if (saved && (!invitation || saved.token === invitation) && /^[a-f0-9]{32}$/.test(saved.key)) {
      key = saved.key
      token = saved.token
      for (let i = 0; i < sessionStorage.length; i++) {
        const name = sessionStorage.key(i)!
        if (!name.startsWith(key + '.')) continue
        const seq = Number(name.slice(key.length + 1))
        const action = JSON.parse(sessionStorage.getItem(name)!)
        if (Number.isSafeInteger(seq) && isInkAction(action)) queue.push({ seq, action })
      }
      queue.sort((a, b) => a.seq - b.seq)
    }
  } catch { durable = false }
  if (!key) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    key = Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join('')
  }
  try {
    sessionStorage.setItem(slot, JSON.stringify({ key, token }))
    if (location.hash) history.replaceState(null, '', '/')
  } catch { durable = false }

  // Keep synchronous storage and serialization off the pointer-up path.
  // Flush immediately if the user backgrounds or reloads the tab. Stop at
  // the first storage failure so a reload never sees a gap in the journal.
  let flushTimer = 0
  let written = queue[queue.length - 1]?.seq ?? 0
  const removals: number[] = []
  function flush() {
    window.clearTimeout(flushTimer)
    flushTimer = 0
    try {
      for (const seq of removals) sessionStorage.removeItem(key + '.' + seq)
      removals.length = 0
      if (!durable) return
      // Walk back only as far as the unsaved suffix, even during a long outage.
      let first = queue.length
      while (first && queue[first - 1].seq > written) first--
      for (let i = first; i < queue.length; i++) {
        const edit = queue[i]
        sessionStorage.setItem(key + '.' + edit.seq, JSON.stringify(edit.action))
        written = edit.seq
      }
    } catch {
      removals.length = 0
      durable = false
      onStorageFailure()
    }
  }
  function scheduleFlush() {
    if (!flushTimer) flushTimer = window.setTimeout(flush, 0)
  }
  window.addEventListener('pagehide', flush)
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush() })
  function append(edit: Edit) {
    queue.push(edit)
    if (durable) scheduleFlush()
  }
  function acknowledge(ack: number) {
    while (queue.length && queue[0].seq <= ack) {
      const edit = queue.shift()!
      if (edit.seq <= written) removals.push(edit.seq)
    }
    if (removals.length) scheduleFlush()
  }
  return { key, token, queue, append, acknowledge, volatile: () => !durable && queue.length > 0 }
}

/** A single slow round trip may cover several fast pen strokes. Limit by
 * sample count as well as edit count, and send large erasures on their own. */
function nextBatch(queue: Edit[]): InkAction[] {
  let points = 0
  const actions: InkAction[] = []
  for (const edit of queue) {
    if (actions.length === MAX_INK_BATCH || edit.seq !== queue[0].seq + actions.length) break
    const action = edit.action
    if (action.type === 'erase') break
    if (action.type === 'draw') points += action.stroke.points.length
    if (points > 8000) break
    actions.push(action)
  }
  return actions
}

/** Preview only. Send the complete, full-resolution stroke on lift. */
function liveInk(stroke: InkStroke | null | undefined) {
  if (!stroke || stroke.points.length <= 512) return stroke
  const stride = (stroke.points.length - 1) / 511
  return { ...stroke, points: Array.from({ length: 512 }, (_, i) => stroke.points[Math.round(i * stride)]) }
}

/**
 * Only one request at a time may advance the sequence. Retries use the original
 * number even for undo/redo. In-progress pen previews are disposable and coalesce
 * behind the latest request; they never block local drawing or enter the journal.
 */
export function connect(render: (state: TabletState) => void, finishStroke: () => void) {
  const { key, token, queue, append, acknowledge, volatile } = journal(display)
  let board = emptyBook()
  let seq = 0
  let ready = false
  let finishing = false
  let phase: IpadPhase = token ? 'pairing' : 'closed'
  let preview: InkStroke | null | undefined
  let timer = 0
  let busy = false
  let watching = false
  let delay = 300
  let lastSeen = Date.now()

  function display(): void {
    const sheet = board.pages[board.page]
    render({
      phase, ready: ready && !finishing, pending: queue.length, volatile: volatile(), ...inkView(board),
      canUndo: sheet.undo.length > 0, canRedo: sheet.redo.length > 0
    })
  }

  function stop(reason: 'closed' | 'full'): void {
    if (ready) finishStroke()
    window.clearTimeout(timer)
    phase = reason
    ready = false
    display()
  }

  // Finalize even a stroke still under the Pencil and pause input until the
  // desktop has acknowledged the last edit or cancelled its end request.
  function prepareEnd(): void {
    if (!ready || finishing) return
    finishStroke()
    finishing = true
    display()
    schedule(0)
  }

  async function post(path: string, data: object, timeout: number) {
    const controller = new AbortController()
    const alarm = window.setTimeout(() => controller.abort(), timeout)
    try {
      const response = await fetch(path, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data), signal: controller.signal, redirect: 'error', credentials: 'same-origin'
      })
      // Keep the timeout active while reading the body too. A signal can drop
      // after the headers (especially for the long poll).
      // Quota replies carry an acknowledgement (and history on resume).
      // A rejected oversized HTTP body also returns 413, without any JSON.
      const quota = response.status === 413 && response.headers.get('content-type')?.startsWith('application/json')
      const result: IpadResponse | null = response.ok || quota ? await response.json() : null
      return { status: response.status, result }
    } finally {
      clearTimeout(alarm)
    }
  }

  // The long poll lets a connected iPad distinguish an intentional shutdown
  // from a Wi-Fi interruption. Regular acknowledgements handle lost polls.
  async function watch(): Promise<void> {
    if (watching || !ready || finishing) return
    watching = true
    try {
      const { result } = await post('/watch', { key }, 32000)
      if (result?.phase === 'closed') stop('closed')
      else if (result?.finish) prepareEnd()
      else if (result) window.setTimeout(watch, 0)
    } catch {
      // The next successful sync will renew the watch.
    } finally {
      watching = false
    }
  }

  function schedule(wait: number): void {
    window.clearTimeout(timer)
    timer = window.setTimeout(sync, wait)
  }

  function stopped(): boolean {
    return phase === 'closed' || phase === 'full'
  }

  async function sync(): Promise<void> {
    if (busy || stopped()) return
    busy = true
    const edit = ready ? queue[0] : undefined
    const request: IpadRequest = { key, pending: queue.length }
    if (!ready) {
      request.resume = true
      request.token = token
    } else if (edit) {
      request.seq = edit.seq
      request.action = edit.action
      const actions = nextBatch(queue)
      if (actions.length > 1) request.more = actions.slice(1)
    } else if (finishing) {
      request.finish = true
    } else {
      request.preview = liveInk(preview)
      preview = undefined
    }
    try {
      const response = await post('/sync', request, 4000)
      if (stopped()) return
      if (response.status === 413 && response.result?.phase !== 'full') return stop('full')
      if (response.status === 403 || response.status === 400) return stop('closed')
      const result = response.result
      if (!result) throw new Error('Unavailable')
      lastSeen = Date.now()
      delay = 300
      const previous = phase
      if (result.phase === 'closed') return stop('closed')
      phase = result.phase
      if (phase === 'online' || phase === 'full') {
        const count = queue.length
        acknowledge(result.ack)
        if (!ready && result.history) {
          seq = queue.length ? queue[queue.length - 1].seq : result.ack
          board = queue.reduce((value, item) => applyBook(value, item.action), result.history)
          ready = phase === 'online'
        }
        if (phase === 'full') return stop('full')
        if (result.finish) prepareEnd()
        if (request.finish && !result.finish) {
          finishing = false
          display()
        }
        if (previous !== phase || count !== queue.length) display()
        void watch()
        schedule(queue.length || preview !== undefined || finishing ? 0 : 2000)
      } else {
        if (previous !== phase) display()
        schedule(500)
      }
    } catch {
      if (stopped()) return
      if (Date.now() - lastSeen > (ready ? 15 : 2) * 60_000) return stop('closed')
      phase = 'offline'
      display()
      schedule(delay)
      delay = Math.min(5000, 2 * delay)
    } finally {
      busy = false
    }
  }

  const retry = () => schedule(0)
  window.addEventListener('online', retry)
  window.addEventListener('pageshow', retry)
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) retry()
  })
  display()
  if (!stopped()) retry()

  return {
    retry,
    send(action: InkAction): void {
      if (!ready || finishing) return
      const next = applyBook(board, action)
      if (next === board) return
      preview = undefined
      board = next
      append({ seq: ++seq, action })
      display()
      if (phase === 'online' && !busy) retry()
    },
    preview(stroke: InkStroke | null): void {
      if (phase !== 'online') return
      preview = stroke
      if (!busy) retry()
    }
  }
}
