import { get } from 'node:http'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { connect } from '../../src/renderer/src/ipad/connection'
import type { TabletState } from '../../src/renderer/src/ipad/connection'
import { ipadAddresses, startIpadServer } from '../../src/main/ipadServer'
import type { IpadServer } from '../../src/main/ipadServer'
import { applyBook, inkView, ipadUpdate, MAX_INK_PAGES } from '../../src/shared/ipad'
import type { InkAction, InkBook, InkStroke, IpadStatus } from '../../src/shared/ipad'

vi.mock('node:os', () => ({
  networkInterfaces: () => ({
    loopback: [{ family: 'IPv4', internal: true, address: '127.0.0.1' }],
    ethernet: ['10.0.0.2', '10.0.0.2', '192.168.4.55', '172.16.0.2', '172.31.3.1', '169.254.1.2', '172.32.0.1', '192.0.2.1'].map(
      (address) => ({ family: 'IPv4', internal: false, address })
    )
  })
}))

const assets = { html: '<div id="app"></div>', js: '/* offline */', css: 'body {}' }
const stroke: InkStroke = { id: 'a', color: '#225566', width: 3, points: [[10, 11, 0.1], [24, 31, 0.8]] }
const key = '12345678'.repeat(4)
let board: IpadServer

async function open() {
  const changes: IpadStatus[] = []
  board = await startIpadServer('127.0.0.1', assets, (s) => changes.push(s), true)
  const { hash, origin } = new URL(board.status().url)
  const token = hash.slice(1)
  const send = (data: object = {}, from = origin) => fetch(origin + '/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: from },
    body: JSON.stringify({ key, pending: 0, ...data })
  })
  const watch = (client = key, from = origin) => fetch(origin + '/watch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: from },
    body: JSON.stringify({ key: client })
  })
  async function pair() {
    expect(await (await send({ token })).json()).toEqual({ phase: 'waiting', ack: 0 })
    board.approve()
    expect(board.status().phase).toBe('online')
  }
  return { changes, send, watch, pair, token, origin }
}

afterEach(() => {
  board?.close()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('temporary iPad board', () => {
  it('offers only private IPv4 addresses and refuses to listen on a wildcard or loopback by default', async () => {
    expect(ipadAddresses()).toEqual(['10.0.0.2', '192.168.4.55', '172.16.0.2', '172.31.3.1', '169.254.1.2'])
    for (const addr of ['0.0.0.0', '127.0.0.1', '192.0.2.1', '10.0.0.99']) {
      await expect(startIpadServer(addr, assets, vi.fn())).rejects.toThrow('Unavailable LAN address')
    }
  })

  it('serves only the three offline assets, checks Host and refuses foreign origins', async () => {
    const { origin, send, token } = await open()
    for (const [path, content] of [['/', assets.html], ['/page.js', assets.js], ['/page.css', assets.css]]) {
      const res = await fetch(origin + path)
      expect(res.headers.get('cache-control')).toBe('no-store')
      expect(res.headers.get('content-security-policy')).toContain("connect-src 'self'")
      expect(await res.text()).toBe(content)
    }
    expect((await fetch(origin + '/workspace')).status).toBe(404)
    const status = await new Promise<number | undefined>((resolve, reject) => {
      get(origin, { headers: { Host: 'another.invalid' } }, (res) => {
        res.resume()
        resolve(res.statusCode)
      }).on('error', reject)
    })
    expect(status).toBe(403)
    expect((await send({ token }, 'https://another.invalid')).status).toBe(403)
    expect((await fetch(origin + '/sync', { method: 'POST', headers: { Origin: origin }, body: '{}' })).status).toBe(415)
    expect(board.status().phase).toBe('pairing')
  })

  it('gates a single tab on the QR and explicit approval, then closes the socket and clears the invitation', async () => {
    const { origin, send, token } = await open()
    const other = 'b'.repeat(32)
    board.approve()
    expect((await send()).status).toBe(403)
    expect((await send({ token: 'bad' })).status).toBe(403)
    const waiting = await send({ token, action: { type: 'draw', stroke }, seq: 1, resume: true })
    expect(await waiting.json()).toEqual({ phase: 'waiting', ack: 0 })
    expect(board.status()).toMatchObject({ peer: '127.0.0.1', strokes: [] })
    expect((await send({ token, key: other })).status).toBe(403)
    board.approve()
    expect(board.status().url).toBe('')
    expect((await send({ token, key: other })).status).toBe(403)
    expect((await send()).status).toBe(200)
    board.close()
    expect(board.status().phase).toBe('closed')
    await expect(fetch(origin)).rejects.toThrow()
  })

  it('delivers an intentional stop to the approved tablet and immediately stops accepting new connections', async () => {
    const { watch, pair, origin } = await open()
    expect((await watch()).status).toBe(403)
    await pair()
    expect((await watch('f'.repeat(32))).status).toBe(403)
    expect((await watch(key, 'https://another.invalid')).status).toBe(403)
    const response = await watch()
    expect(response.status).toBe(200)
    expect((await watch()).status).toBe(409)
    board.close()
    await expect(response.json()).resolves.toEqual({ phase: 'closed' })
    await expect(fetch(origin)).rejects.toThrow()
  })

  it('waits for the last stroke and flushes its final acknowledgement before closing', async () => {
    const { watch, send, pair, origin, changes } = await open()
    await pair()
    await send({ preview: stroke })
    const response = await watch()
    const done = board.finish()
    expect(board.finish()).toBe(done)
    await expect(response.json()).resolves.toEqual({ phase: 'online', finish: true })
    expect(await (await send()).json()).toEqual({ phase: 'online', ack: 0, finish: true })
    expect((await send({ key: 'f'.repeat(32), finish: true })).status).toBe(403)
    await send({ pending: 1, finish: true })
    expect(board.status().phase).toBe('online')
    const last = await send({ seq: 1, pending: 1, action: { type: 'draw', stroke } })
    expect(await last.json()).toEqual({ phase: 'online', ack: 1, finish: true })
    expect(board.status()).toMatchObject({ phase: 'online', strokes: [stroke], preview: null })
    expect(await (await send({ finish: true })).json()).toEqual({ phase: 'closed', ack: 1 })
    await expect(done).resolves.toBe(true)
    expect(changes.at(-1)).toMatchObject({ phase: 'closed', strokes: [stroke], pending: 0 })
    await expect(fetch(origin)).rejects.toThrow()
  })

  it('cancels an unanswered finish, ignores late confirmation and permits another attempt or forced stop', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const { send, pair, watch, changes } = await open()
    await pair()
    const done = board.finish()
    expect(await (await watch()).json()).toEqual({ phase: 'online', finish: true })
    vi.advanceTimersByTime(5_000)
    await expect(done).resolves.toBe(false)
    expect(await (await send({ finish: true })).json()).toEqual({ phase: 'online', ack: 0 })
    await send({ seq: 1, pending: 1, action: { type: 'draw', stroke } })
    expect(board.status().strokes).toEqual([stroke])
    const retry = board.finish()
    board.close()
    await expect(retry).resolves.toBe(true)
    vi.advanceTimersByTime(6_000)
    expect(changes.filter((s) => s.phase === 'closed')).toHaveLength(1)
  })

  it('can end immediately before a tablet has been approved', async () => {
    await open()
    await expect(board.finish()).resolves.toBe(true)
    expect(board.status().phase).toBe('closed')
  })

  it('times out the long poll without keeping a silent tablet online', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout'] })
    const { watch, pair } = await open()
    await pair()
    const response = await watch()
    vi.advanceTimersByTime(25_000)
    await expect(response.json()).resolves.toEqual({ phase: 'online' })
    expect(board.status().phase).toBe('offline')
  })

  it('previews without committing, skips gaps and handles a lost acknowledgement without repeating undo', async () => {
    const { changes, send, pair } = await open()
    await pair()
    const draw = { action: { type: 'draw', stroke }, seq: 1, pending: 2 }
    const undo = { action: { type: 'undo' }, seq: 2, pending: 1 }
    const events = changes.length
    await send()
    expect(changes).toHaveLength(events)
    expect(await (await send({ preview: stroke })).json()).toEqual({ phase: 'online', ack: 0 })
    expect(board.status()).toMatchObject({ strokes: [], preview: stroke })
    expect(await (await send({ resume: true })).json()).toMatchObject({ ack: 0, history: { page: 0, pages: [{ strokes: [] }] } })
    expect(board.status().preview).toBeNull()
    expect(await (await send(undo)).json()).toMatchObject({ ack: 0 })
    expect(await (await send(draw)).json()).toEqual({ phase: 'online', ack: 1 })
    expect(board.status()).toMatchObject({ strokes: [stroke], preview: null, pending: 1 })
    await send(draw)
    await send(undo)
    await send(undo)
    const resumed = await (await send({ resume: true })).json()
    expect(resumed).toMatchObject({
      ack: 2, history: { page: 0, pages: [{ strokes: [], undo: [], redo: [{ added: [stroke] }] }] }
    })
    await send({ seq: 3, pending: 1, action: { type: 'redo' } })
    board.close()
    expect(board.status()).toMatchObject({ strokes: [stroke], pending: 0 })
  })

  it('acknowledges a batch once, accepts a repeated prefix, and rejects malformed suffixes atomically', async () => {
    const { pair, send, changes } = await open()
    await pair()
    const draw = (id: string) => ({ type: 'draw', stroke: { ...stroke, id } })
    const first = { seq: 1, action: draw('a'), more: [draw('b'), { type: 'undo' }], pending: 3 }
    const previous = changes.length
    expect(await (await send(first)).json()).toMatchObject({ ack: 3 })
    expect(changes).toHaveLength(previous + 1)
    expect(board.status().strokes.map(s => s.id)).toEqual(['a'])
    const retry = { ...first, pending: 6, more: [...first.more, { type: 'redo' }, draw('c')] }
    expect(await (await send(retry)).json()).toMatchObject({ ack: 5 })
    expect(board.status().pending).toBe(1)
    expect(board.status().strokes.map(s => s.id)).toEqual(['a', 'b', 'c'])
    for (const more of [[draw('a')], [draw('d')], [null], Array(16).fill({ type: 'undo' })]) {
      expect((await send({ seq: 6, action: draw('d'), more })).status).toBeGreaterThanOrEqual(400)
    }
    expect(await (await send({ seq: 7, action: draw('e'), more: [draw('f')] })).json()).toMatchObject({ ack: 5 })
    expect(board.status().strokes.map(s => s.id)).toEqual(['a', 'b', 'c'])
    expect((await send({ more: [draw('x')] })).status).toBe(400)
  })

  it('switches pages in sequence and recovers undoable clears across lost replies and reloads', async () => {
    const { pair, send, changes } = await open()
    await pair()
    const initial = board.status()
    const dashed = { ...stroke, id: 'b', dashed: true }
    const other = { ...stroke, id: 'c' }
    const first = {
      seq: 1, action: { type: 'draw', stroke },
      more: [
        { type: 'draw', stroke: dashed }, { type: 'page', page: 1 },
        { type: 'draw', stroke: other }, { type: 'page', page: 0 }
      ]
    }
    expect(await (await send(first)).json()).toEqual({ phase: 'online', ack: 5 })
    const drawn = board.status()
    expect(drawn).toMatchObject({ page: 0, strokes: [stroke, dashed], pages: [[stroke, dashed], [other]] })
    expect(ipadUpdate(drawn, initial.pages).changes).toEqual([
      { page: 0, strokes: [stroke, dashed], order: ['a', 'b'] },
      { page: 1, strokes: [other], order: ['c'] }
    ])
    // First reply lost. Retry with extra edits while the tablet is on a different page.
    const retry = { ...first, more: [...first.more, { type: 'clear' }, { type: 'page', page: 1 }] }
    expect(await (await send(retry)).json()).toMatchObject({ ack: 7 })
    const cleared = board.status()
    expect(cleared).toMatchObject({ page: 1, strokes: [other], pages: [[], [other]] })
    expect(ipadUpdate(cleared, drawn.pages).changes).toEqual([{ page: 0, strokes: [], order: [] }])
    const { history } = await (await send({ resume: true })).json()
    const queued: InkAction[] = [
      { type: 'undo' }, { type: 'page', page: 0 }, { type: 'undo' },
      { type: 'page', page: 1 }, { type: 'redo' }
    ]
    const local = queued.reduce<InkBook>(applyBook, history)
    expect(inkView(local)).toEqual({ page: 1, strokes: [other], pages: [[stroke, dashed], [other]] })
    const offline = { seq: 8, action: queued[0], more: queued.slice(1) }
    await send(offline)
    expect(await (await send(offline)).json()).toEqual({ phase: 'online', ack: 12 })
    expect((await (await send({ resume: true })).json()).history).toEqual(local)
    const previous = board.status()
    await send({ preview: { ...stroke, id: 'd' } })
    expect(ipadUpdate(board.status(), previous.pages).changes).toBeUndefined()
    await send({ seq: 13, action: { type: 'page', page: 0 } })
    expect(ipadUpdate(board.status(), previous.pages).changes).toBeUndefined()
    expect(board.status()).toMatchObject({ page: 0, preview: null, strokes: [stroke, dashed] })
    await send({ seq: 14, action: { type: 'redo' } })
    board.close()
    expect(changes.at(-1)).toMatchObject({ phase: 'closed', page: 0, pages: [[], [other]] })
  })

  it('publishes appended empty pages and rejects gaps before modifying any page in a batch', async () => {
    const { pair, send, changes } = await open()
    await pair()
    const previous = board.status()
    const first = { seq: 1, action: { type: 'page', page: 1 } }
    const bad = { ...first, more: [{ type: 'draw', stroke }, { type: 'page', page: 3 }] }
    expect((await send(bad)).status).toBe(403)
    expect(board.status()).toEqual(previous)
    await send({ ...first, more: [{ type: 'page', page: 2 }, { type: 'page', page: 0 }] })
    expect(changes.at(-1)).toMatchObject({ page: 0, pages: [[], [], []] })
    expect(ipadUpdate(board.status(), previous.pages).changes).toEqual([
      { page: 1, strokes: [], order: [] }, { page: 2, strokes: [], order: [] }
    ])
  })

  it('rejects malformed strokes, paths and oversized bodies before touching the scene', async () => {
    const { send, pair } = await open()
    await pair()
    for (const bad of [
      { seq: 0, action: { type: 'undo' } },
      { action: { type: 'redo' } },
      { seq: 1, action: { type: 'draw', stroke: { ...stroke, file: 'note.md' } } },
      { seq: 1, action: { type: 'draw', stroke: { ...stroke, dashed: 1 } } },
      { seq: 1, action: { type: 'draw', stroke: { ...stroke, dashed: true, path: 'note.md' } } },
      { seq: 1, action: { type: 'clear', page: 0 } },
      { seq: 1, action: { type: 'page', page: -1 } },
      { seq: 1, action: { type: 'page', page: 0.5 } },
      { seq: 1, action: { type: 'page', page: MAX_INK_PAGES } },
      { preview: { ...stroke, points: [[0, 0, 10]] } },
      { pending: -1 }
    ]) expect((await send(bad)).status).toBe(400)
    expect((await send({ data: 'x'.repeat(800_000) })).status).toBe(413)
    expect(board.status()).toMatchObject({ strokes: [], preview: null })
  })

  it('holds the last complete drawing when the session reaches its point limit', async () => {
    const { send, pair } = await open()
    await pair()
    for (let seq = 1; seq <= 32; seq++) {
      const line = { ...stroke, id: String(seq), points: Array(8000).fill([0, 0, 0.2]) }
      const res = await send({ seq, pending: 1, action: { type: 'draw', stroke: line } })
      expect(res.status).toBe(seq === 32 ? 413 : 200)
      expect(await res.json()).toMatchObject({ ack: Math.min(seq, 31) })
    }
    expect(board.status().strokes).toHaveLength(31)
    expect(board.status().phase).toBe('full')
  })

  it('recovers every page for PNG export after a partially accepted batch fills the board and Safari reloads', async () => {
    const { send, pair, origin, token } = await open()
    await pair()
    const draw = (id: number) => ({ type: 'draw', stroke: { ...stroke, id: String(id) } })
    for (let seq = 1; seq < 2000; seq += 16) {
      const pending = Math.min(16, 2000 - seq)
      const more = Array.from({ length: pending - 1 }, (_, i) => draw(seq + i + 1))
      const reply = await send({ seq, pending, action: draw(seq), more })
      expect(await reply.json()).toMatchObject({ ack: seq + pending - 1 })
    }
    const batch = [{ type: 'page', page: 1 }, draw(2000), draw(2001), { type: 'page', page: 2 }, draw(2002)]
    const reply = await send({ seq: 2000, pending: batch.length, action: batch[0], more: batch.slice(1) })
    expect(reply.status).toBe(413)
    expect(await reply.json()).toEqual({ phase: 'full', ack: 2001 })
    expect(board.status().pending).toBe(3)
    expect((await send({ resume: true, key: 'f'.repeat(32) })).status).toBe(403)

    // The reply never reached Safari. Its reload journal still has the entire batch.
    const storage = new Map([['stemma.ink', JSON.stringify({ key, token })]])
    batch.forEach((action, i) => storage.set(key + '.' + (2000 + i), JSON.stringify(action)))
    vi.stubGlobal('sessionStorage', {
      getItem: storage.get.bind(storage), setItem: storage.set.bind(storage), removeItem: storage.delete.bind(storage),
      get length() { return storage.size }, key: (i: number) => Array.from(storage.keys())[i]
    })
    vi.stubGlobal('location', { hash: '' })
    vi.stubGlobal('window', { setTimeout, clearTimeout, addEventListener: vi.fn() })
    vi.stubGlobal('document', new EventTarget())
    const http = fetch
    vi.stubGlobal('fetch', (path: string, init: RequestInit) =>
      http(origin + path, { ...init, headers: { ...init.headers, Origin: origin } }))
    let state: TabletState | undefined
    const tablet = connect(next => { state = next }, vi.fn())
    await vi.waitFor(() => {
      expect(state?.phase).toBe('full')
      expect(storage.has(key + '.2001')).toBe(false)
    })
    expect(storage.has(key + '.2002')).toBe(true)
    expect(state).toMatchObject({ ready: false, page: 2, pending: 3 })
    expect(state!.pages[0]).toHaveLength(1999)
    expect(state!.pages.slice(1).map(page => page.map(line => line.id))).toEqual([['2000', '2001'], ['2002']])
    tablet.send({ type: 'clear' })
    expect(state!.strokes).toHaveLength(1)
    expect(board.status().pages).toHaveLength(2)
  })

  it('expires a pending invitation even if a device has asked to join', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const { send, token } = await open()
    await send({ token })
    vi.advanceTimersByTime(120_000)
    board.approve()
    expect(board.status().phase).toBe('closed')
  })

  it('retains acknowledged ink through a dropout and revokes an abandoned session', async () => {
    vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
    const { pair, send } = await open()
    await pair()
    await send({ seq: 1, pending: 1, action: { type: 'draw', stroke } })
    await send({ preview: { ...stroke, id: 'b' } })
    vi.advanceTimersByTime(12_000)
    expect(board.status()).toMatchObject({ phase: 'offline', strokes: [stroke], preview: null })
    expect(await (await send({ resume: true })).json()).toMatchObject({
      phase: 'online', ack: 1, history: { page: 0, pages: [{ strokes: [stroke] }] }
    })
    vi.advanceTimersByTime(15 * 60_000)
    expect(board.status().phase).toBe('closed')
  })
})
