import { applyInk, emptyInk, isInkAction } from '../../../shared/ipad'
import type { InkAction, InkStroke, IpadPhase, IpadRequest, IpadResponse } from '../../../shared/ipad'

export interface TabletState {
  phase: IpadPhase
  ready: boolean
  pending: number
  volatile: boolean
  strokes: readonly InkStroke[]
  canUndo: boolean
  canRedo: boolean
}

interface Edit {
  seq: number
  action: InkAction
}

/** One key per Safari tab. Reloads can recover the queue even when the last reply was lost. */
function journal() {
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

  // Store only the new operation. A long outage must not make lifting the pen
  // rewrite every previous stroke. Once storage is full, never persist a gap.
  function append(edit: Edit) {
    queue.push(edit)
    if (!durable) return
    try { sessionStorage.setItem(key + '.' + edit.seq, JSON.stringify(edit.action)) }
    catch { durable = false }
  }
  function acknowledge(ack: number) {
    while (queue.length && queue[0].seq <= ack) {
      const edit = queue.shift()!
      try { sessionStorage.removeItem(key + '.' + edit.seq) }
      catch { durable = false }
    }
  }
  return { key, token, queue, append, acknowledge, volatile: () => !durable && queue.length > 0 }
}

/**
 * Only one request at a time may advance the sequence. Retries use the original
 * number even for undo/redo. In-progress pen previews are disposable and coalesce
 * behind the latest request; they never block local drawing or enter the journal.
 */
export function connect(render: (state: TabletState) => void, finishStroke: () => void) {
  const { key, token, queue, append, acknowledge, volatile } = journal()
  let board = emptyInk()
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
    render({
      phase, ready: ready && !finishing, pending: queue.length, volatile: volatile(), strokes: board.strokes,
      canUndo: board.undo.length > 0, canRedo: board.redo.length > 0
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
      const result: IpadResponse | null = response.ok ? await response.json() : null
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
    } else if (finishing) {
      request.finish = true
    } else {
      request.preview = preview
      preview = undefined
    }
    try {
      const response = await post('/sync', request, 4000)
      if (stopped()) return
      if (response.status === 413) return stop('full')
      if (response.status === 403 || response.status === 400) return stop('closed')
      const result = response.result
      if (!result) throw new Error('Unavailable')
      lastSeen = Date.now()
      delay = 300
      const previous = phase
      if (result.phase === 'closed') return stop('closed')
      phase = result.phase
      if (phase === 'online') {
        const count = queue.length
        acknowledge(result.ack)
        if (!ready && result.history) {
          seq = queue.length ? queue[queue.length - 1].seq : result.ack
          board = queue.reduce((value, item) => applyInk(value, item.action), result.history)
          ready = true
        }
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
      if (!ready) return
      preview = undefined
      board = applyInk(board, action)
      append({ seq: ++seq, action })
      display()
      if (phase === 'online') retry()
    },
    preview(stroke: InkStroke | null): void {
      if (phase !== 'online') return
      preview = stroke
      if (!busy) retry()
    }
  }
}
