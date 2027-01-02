import { randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import { applyBook, emptyBook, inkView, isInkAction, isInkStroke, MAX_INK_BATCH } from '../shared/ipad'
import type { InkStroke, IpadPhase, IpadRequest, IpadResponse, IpadStatus } from '../shared/ipad'

function privateAddress(address: string): boolean {
  const [a, b] = address.split('.').map(Number)
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)
}

/** A listener is bound to one selected LAN address, never a wildcard or a public interface. */
export function ipadAddresses(): string[] {
  const addresses = new Set<string>()
  for (const entries of Object.values(networkInterfaces())) {
    for (const { family, internal, address } of entries ?? []) {
      if (!internal && family === 'IPv4' && privateAddress(address)) addresses.add(address)
    }
  }
  return [...addresses]
}

export interface IpadServer {
  status(): IpadStatus
  approve(): void
  finish(): Promise<boolean>
  close(): void
}

const PAIR_MS = 120_000
const DISCONNECTED_MS = 8_000
const IDLE_MS = 15 * 60_000
const MAX_BODY = 768 * 1024
const MAX_POINTS = 250_000
const MAX_STROKES = 2_000

function isRequest(body: unknown): body is IpadRequest {
  if (typeof body !== 'object' || !body) return false
  const req = body as IpadRequest
  return (
    typeof req.key === 'string' && /^[a-f0-9]{32}$/.test(req.key) &&
    (req.token === undefined || typeof req.token === 'string') &&
    Number.isSafeInteger(req.pending) && req.pending >= 0 &&
    (req.resume === undefined || typeof req.resume === 'boolean') &&
    (req.finish === undefined || typeof req.finish === 'boolean') &&
    (req.preview == null || isInkStroke(req.preview)) &&
    (req.action === undefined
      ? req.seq === undefined && req.more === undefined
      : typeof req.seq === 'number' && Number.isSafeInteger(req.seq) && req.seq > 0 && isInkAction(req.action)
        && (req.more === undefined || (Array.isArray(req.more) && req.more.length < MAX_INK_BATCH &&
          Number.isSafeInteger(req.seq + req.more.length) && req.more.every(isInkAction))))
  )
}

function reject(res: ServerResponse, code: number): void {
  res.writeHead(code, { Connection: 'close' }).end()
}

function readRequest(req: IncomingMessage, res: ServerResponse, accept: (body: unknown) => void): void {
  if (Number(req.headers['content-length']) > MAX_BODY) return reject(res, 413)
  const chunks: Buffer[] = []
  let size = 0
  req.on('data', (chunk: Buffer) => {
    if (res.writableEnded) return
    size += chunk.length
    if (size > MAX_BODY) return reject(res, 413)
    chunks.push(chunk)
  })
  req.on('end', () => {
    if (res.writableEnded || res.destroyed) return
    let body: unknown
    try {
      body = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    } catch {
      return reject(res, 400)
    }
    accept(body)
  })
}

/**
 * One temporary, empty board, with no file or editor API. The QR fragment binds
 * the first tab's random key; after approval the tab can reconnect with that key
 * even if its IP changes. The invitation and the key travel over trusted LAN HTTP.
 */
export async function startIpadServer(
  host: string,
  assets: { html: string; js: string; css: string },
  notify: (state: IpadStatus) => void,
  allowLoopback = false
): Promise<IpadServer> {
  const loopback = allowLoopback && host === '127.0.0.1'
  if (!loopback && !ipadAddresses().includes(host)) throw new Error('Unavailable LAN address')

  const token = randomBytes(24).toString('hex')
  let phase: IpadPhase = 'pairing'
  let peer: string | undefined
  let key: string | undefined
  let lastSeen = Date.now()
  const expires = lastSeen + PAIR_MS
  let pending = 0
  let ack = 0
  let history = emptyBook()
  let preview: InkStroke | null = null
  const ids = new Set<string>()
  let totalPoints = 0
  let watcher: ServerResponse | undefined
  let ending: Promise<boolean> | undefined
  let complete: (() => void) | undefined

  const server = createServer({ headersTimeout: 5_000, requestTimeout: 10_000, connectionsCheckingInterval: 2_000 }, (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'same-origin')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('Content-Security-Policy',
      "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; " +
      "frame-ancestors 'none'; base-uri 'none'; form-action 'none'"
    )
    const peerAddress = req.socket.remoteAddress
    if (req.headers.host !== authority || !peerAddress || !(loopback ? peerAddress === host : privateAddress(peerAddress))) {
      return reject(res, 403)
    }
    if (req.method === 'GET') {
      if (req.url === '/') return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(assets.html)
      if (req.url === '/page.js') return res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }).end(assets.js)
      if (req.url === '/page.css') return res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' }).end(assets.css)
    }
    if (req.method !== 'POST' || (req.url !== '/sync' && req.url !== '/watch')) return reject(res, 404)
    if (req.headers.origin !== origin) return reject(res, 403)
    if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') return reject(res, 415)
    readRequest(req, res, (body) => {
      if (req.url === '/watch') {
        if (phase !== 'online' || !key || !body || typeof body !== 'object' || !('key' in body) || body.key !== key) {
          return reject(res, 403)
        }
        return watch(res)
      }
      if (!isRequest(body)) return reject(res, 400)
      const result = sync(body, peerAddress)
      if (!result) return reject(res, 403)
      if (result.phase === 'closed') {
        const request = ending
        res.once('finish', () => {
          if (request && ending === request) close()
        })
      }
      res.writeHead(result.phase === 'full' ? 413 : 200, { 'Content-Type': 'application/json' }).end(JSON.stringify(result))
    })
  })
  server.maxConnections = 16
  server.setTimeout(10_000)
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, host, () => {
      server.off('error', reject)
      resolve()
    })
  })
  const bound = server.address()
  if (!bound || typeof bound === 'string') throw new Error('Missing LAN socket')
  const authority = host + ':' + bound.port
  const origin = 'http://' + authority
  const timer = setInterval(checkConnection, 1_000)
  server.on('error', close)

  function status(): IpadStatus {
    const url = phase === 'pairing' || phase === 'waiting' ? origin + '/#' + token : ''
    return { url, address: host, peer, phase, ...inkView(history), preview, pending }
  }

  /** Advisory long poll so Safari can tell an intentional stop from a Wi-Fi outage.
   * This never updates lastSeen; the tablet still needs to send its heartbeat. */
  function watch(res: ServerResponse): void {
    if (ending) {
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ phase: 'online', finish: true }))
      return
    }
    if (watcher) return reject(res, 409)
    watcher = res
    res.setTimeout(30_000)
    res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' })
    res.flushHeaders()
    const timeout = setTimeout(() => res.end(JSON.stringify({ phase: 'online' })), 25_000)
    res.once('close', () => {
      clearTimeout(timeout)
      watcher = undefined
      if (phase === 'closed') server.closeAllConnections()
    })
  }

  /** Ask the pen page to finish the active stroke and flush its queue. Ending is
   * advisory until the tablet confirms; a timeout leaves this session usable. */
  function finish(): Promise<boolean> {
    if (phase !== 'online') {
      close()
      return Promise.resolve(true)
    }
    if (ending) return ending
    ending = new Promise<boolean>((resolve) => {
      const timeout = setTimeout(() => {
        ending = complete = undefined
        resolve(false)
      }, 5_000)
      complete = () => {
        clearTimeout(timeout)
        resolve(true)
      }
    })
    if (watcher && !watcher.writableEnded) watcher.end(JSON.stringify({ phase: 'online', finish: true }))
    return ending
  }

  function close(): void {
    if (phase === 'closed') return
    phase = 'closed'
    preview = null
    clearInterval(timer)
    server.close()
    // Give the final reply a chance to flush before destroying any other sockets.
    if (watcher && !watcher.writableEnded) watcher.end(JSON.stringify({ phase: 'closed' }))
    else server.closeAllConnections()
    complete?.()
    ending = complete = undefined
    notify(status())
  }

  function checkConnection(): void {
    const now = Date.now()
    if (phase === 'pairing' || phase === 'waiting') {
      if (now >= expires) close()
    } else if (now - lastSeen >= IDLE_MS) {
      close()
    } else if (phase === 'online' && now - lastSeen >= DISCONNECTED_MS) {
      phase = 'offline'
      preview = null
      notify(status())
    }
  }

  function approve(): void {
    if (phase !== 'waiting') return
    if (Date.now() >= expires) return close()
    phase = Date.now() - lastSeen < DISCONNECTED_MS ? 'online' : 'offline'
    notify(status())
  }

  function sync(req: IpadRequest, address: string): IpadResponse | null {
    const now = Date.now()
    if (phase === 'closed' || now - lastSeen >= IDLE_MS) return null
    if ((phase === 'pairing' || phase === 'waiting') && now >= expires) return null
    if (phase === 'pairing') {
      if (req.token !== token) return null
      key = req.key
      peer = address
      phase = 'waiting'
      notify(status())
    }
    if (req.key !== key) return null
    // A full board stays read-only, but the paired tab can still restore
    // the accepted pages and replay its own unsent edits for PNG export.
    if (phase === 'full') return { phase, ack, history: req.resume ? history : undefined }
    lastSeen = now
    if (phase === 'waiting') return { phase, ack }

    const { seq, action } = req
    const actions = action ? [action, ...(req.more ?? [])] : []
    // Validate the entire new suffix before mutating the board. A lost reply
    // can cause the same prefix to appear again together with newer strokes.
    if (seq !== undefined && seq <= ack + 1) {
      const fresh = new Set<string>()
      let pages = history.pages.length
      for (let i = Math.max(0, ack + 1 - seq); i < actions.length; i++) {
        const edit = actions[i]
        if (edit.type === 'page') {
          if (edit.page > pages) return null
          if (edit.page === pages) pages++
        }
        if (edit.type !== 'draw') continue
        const id = edit.stroke.id
        if (ids.has(id) || fresh.has(id)) return null
        fresh.add(id)
      }
    }
    const before = { phase, history, preview, pending }
    phase = 'online'
    pending = req.pending
    if (ending && req.finish && !action && !req.preview && !pending) return { phase: 'closed', ack }
    if (action && seq !== undefined) {
      for (const [index, edit] of actions.entries()) {
        const number = seq + index
        if (number > ack + 1) break
        if (number <= ack) continue
        if (edit.type === 'draw') {
          const { stroke } = edit
          if (ids.size >= MAX_STROKES || totalPoints + stroke.points.length > MAX_POINTS) {
            phase = 'full'
            preview = null
            break // Deduct the accepted prefix from pending before notifying the desktop.
          }
          totalPoints += stroke.points.length
          ids.add(stroke.id)
        }
        history = applyBook(history, edit)
        ack = number
        preview = null
      }
      const received = Math.min(actions.length, Math.max(0, ack - seq + 1))
      pending = Math.max(0, pending - received)
    } else if (req.resume) {
      // A reloaded page has no in-progress pointer. Don't leave a ghost of an
      // interrupted stroke on the desktop while the tablet is idle.
      preview = null
    } else if (req.preview !== undefined) {
      preview = req.preview && !ids.has(req.preview.id) ? req.preview : null
    }
    if (phase !== before.phase || history !== before.history || preview !== before.preview || pending !== before.pending) {
      notify(status())
    }
    return { phase, ack, history: req.resume ? history : undefined, finish: ending ? true : undefined }
  }

  return { approve, status, finish, close }
}
