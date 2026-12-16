import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { clipboard, shell } from 'electron'
import type { WebContents } from 'electron'
import { OCR_ENGINES } from '../shared/formulaOcr'
import type { OcrAnswer, OcrEngine, OcrEngineChoice, OcrMode, OcrProgress, OcrStatus, ScreenshotAnswer } from '../shared/formulaOcr'
import type { Settings } from '../shared/settings'
import { FORMULA_OCR_BRIDGE } from './formulaOcrBridge'
import { environment, findTools } from './runner'

/**
 * Recognizing math in pictures with a model in Python (formulaOcrBridge.ts),
 * and taking the pictures: a part of the screen, or the clipboard's. The
 * program is started on the first request and kept, with the model it has
 * loaded, for the next ones.
 */

/** How long recognizing one picture may take, once the model is loaded. */
const RECOGNIZE_LIMIT_MS = 180_000
/** How long loading a model may take: the first time, it is downloaded. */
const LOAD_LIMIT_MS = 30 * 60_000

type Message = Record<string, unknown>

interface Bridge {
  child: ChildProcess
  python: string
  /** Settles with what is installed once the program runs, or with why it does not. */
  ready: Promise<{ installed: OcrEngine[] } | { error: string }>
  pending: Map<number, (message: Message) => void>
  /** Told when a request's model starts loading, and when it is loaded. */
  loading: Map<number, (state: OcrProgress) => void>
  stderr: () => string
}

let bridge: Bridge | null = null
let starting: Promise<Bridge> | null = null
let nextId = 1
let programFile: string | null = null

function program(): string {
  if (programFile && existsSync(programFile)) return programFile
  const file = join(mkdtempSync(join(tmpdir(), 'stemma-ocr-')), 'bridge.py')
  writeFileSync(file, FORMULA_OCR_BRIDGE, 'utf8')
  programFile = file
  return file
}

function engines(value: unknown): OcrEngine[] {
  return Array.isArray(value) ? OCR_ENGINES.filter((engine) => value.includes(engine)) : []
}

function start(python: string, env: NodeJS.ProcessEnv): Bridge {
  const child = spawn(python, ['-u', program()], {
    env: { ...env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe']
  })
  const pending = new Map<number, (message: Message) => void>()
  const loading = new Map<number, (state: OcrProgress) => void>()
  let settle: (result: { installed: OcrEngine[] } | { error: string }) => void = () => {}
  const ready = new Promise<{ installed: OcrEngine[] } | { error: string }>((resolve) => (settle = resolve))
  let stderr = ''
  const made: Bridge = { child, python, ready, pending, loading, stderr: () => stderr }
  const decoder = new StringDecoder('utf8')
  let buffer = ''
  child.stdout?.on('data', (chunk: Buffer) => {
    buffer += decoder.write(chunk)
    let newline: number
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline)
      buffer = buffer.slice(newline + 1)
      let message: Message
      try {
        message = JSON.parse(line) as Message
      } catch {
        continue
      }
      if (message.type === 'started') settle({ installed: engines(message.installed) })
      else if ((message.type === 'loading' || message.type === 'loaded') && typeof message.id === 'number') {
        const engine = engines([message.engine])[0]
        if (engine) loading.get(message.id)?.({ state: message.type === 'loading' ? 'loading' : 'recognizing', engine })
      } else if (typeof message.id === 'number') {
        const answer = pending.get(message.id)
        pending.delete(message.id)
        loading.delete(message.id)
        answer?.(message)
      }
    }
  })
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString('utf8')).slice(-4000)
  })
  const ended = (error?: string): void => {
    if (bridge === made) bridge = null
    const why = error ?? lastLine(stderr) ?? 'stopped'
    settle({ error: why })
    for (const answer of pending.values()) answer({ ok: false, reason: 'failed', error: why, ended: true })
    pending.clear()
    loading.clear()
  }
  child.on('error', (error) => ended(error.message))
  child.on('close', () => ended())
  return made
}

/** The last line of an error stream worth showing: a progress bar's line is not. */
function lastLine(text: string): string | null {
  const lines = text
    .split(/[\r\n]+/)
    .map((line) => line.trim())
    .filter((line) => line && !/^\d+%\|/.test(line) && !/it\/s\]$/.test(line))
  return lines.pop() ?? null
}

/** The Python that recognizing math uses: its own setting, or the one code runs with. */
async function pythonFor(settings: Settings): Promise<{ path: string | null; command: string }> {
  const own = settings.formulaOcrPython.trim()
  const { python } = await findTools(own ? { ...settings, pythonPath: own } : settings)
  return python
}

async function running(settings: Settings): Promise<Bridge | { noPython: string }> {
  const python = await pythonFor(settings)
  if (!python.path) return { noPython: python.command }
  if (bridge && bridge.python !== python.path) stopFormulaOcr()
  if (!bridge) {
    const path = python.path
    starting ??= environment().then((env) => {
      starting = null
      bridge = start(path, env)
      return bridge
    })
    await starting
  }
  return bridge as Bridge
}

function ask(current: Bridge, request: Message, onProgress?: (state: OcrProgress) => void): { id: number; answer: Promise<Message> } {
  const id = nextId++
  const answer = new Promise<Message>((resolve) => {
    current.pending.set(id, resolve)
    if (onProgress) current.loading.set(id, onProgress)
    current.child.stdin?.write(JSON.stringify({ ...request, id }) + '\n')
  })
  return { id, answer }
}

/** Which models the Python of the settings has. */
export async function formulaOcrStatus(settings: Settings): Promise<OcrStatus> {
  const current = await running(settings)
  if ('noPython' in current) return { ok: false, noPython: current.noPython }
  const ready = await current.ready
  if ('error' in ready) {
    if (bridge === current) stopFormulaOcr()
    return { ok: false, python: current.python, error: ready.error }
  }
  // Asked anew each time: a model may have been installed meanwhile.
  const { answer } = ask(current, { op: 'installed' })
  const message = await answer
  return { ok: true, python: current.python, installed: engines(message.installed) }
}

/** The request being worked on, which a cancel stops. */
let working: { owner: number | undefined; cancel: () => void } | null = null

/**
 * Recognizes the math in a PNG picture. `progress` hears when the model is
 * loaded and when the picture is read.
 */
export async function recognizeFormula(
  data: Uint8Array,
  mode: OcrMode,
  settings: Settings,
  progress: (state: OcrProgress) => void,
  /** The window that asks, whose cancel stops it. */
  owner?: number
): Promise<OcrAnswer> {
  working?.cancel()
  // Known as the request being worked on from the start, so that a cancel while Python starts stops it too.
  let settleEarly: (answer: OcrAnswer) => void = () => {}
  const early = new Promise<OcrAnswer>((resolve) => (settleEarly = resolve))
  let cancelled = false
  let stopBridge: () => void = () => {}
  const mine = {
    owner,
    cancel: () => {
      cancelled = true
      stopBridge()
      settleEarly({ ok: false, reason: 'cancelled' })
    }
  }
  working = mine
  const done = (answer: OcrAnswer): OcrAnswer => {
    if (working === mine) working = null
    return answer
  }
  const started = await Promise.race([running(settings), early])
  if (cancelled) return done({ ok: false, reason: 'cancelled' })
  const current = started as Exclude<typeof started, OcrAnswer>
  if ('noPython' in current) return done({ ok: false, reason: 'no-python', command: current.noPython })
  // The model is loaded again next time: a program busy in a model cannot be interrupted.
  stopBridge = () => {
    if (bridge === current) stopFormulaOcr()
  }
  const ready = await Promise.race([current.ready, early])
  if (cancelled) return done({ ok: false, reason: 'cancelled' })
  if ('error' in ready) {
    if (bridge === current) stopFormulaOcr()
    return done({ ok: false, reason: 'failed', error: (ready as { error: string }).error })
  }
  const wanted: OcrEngineChoice = settings.formulaOcrEngine
  const folder = mkdtempSync(join(tmpdir(), 'stemma-ocr-image-'))
  const image = join(folder, 'formula.png')
  writeFileSync(image, data)
  let timer: ReturnType<typeof setTimeout> | null = null
  try {
    const arm = (limit: number): void => {
      if (timer) clearTimeout(timer)
      timer = setTimeout(() => {
        if (bridge === current) stopFormulaOcr()
        settleEarly({ ok: false, reason: 'timeout' })
      }, limit)
    }
    arm(RECOGNIZE_LIMIT_MS)
    const { answer } = ask(current, { op: 'recognize', image, mode, engine: wanted }, (state) => {
      // Loading may download the model, which takes as long as it takes.
      arm(state.state === 'loading' ? LOAD_LIMIT_MS : RECOGNIZE_LIMIT_MS)
      progress(state)
    })
    return done(await Promise.race([answer.then((message) => toAnswer(message, current.python, wanted)), early]))
  } finally {
    if (timer) clearTimeout(timer)
    rmSync(folder, { recursive: true, force: true })
  }
}

function toAnswer(message: Message, python: string, wanted: OcrEngineChoice): OcrAnswer {
  if (message.ok === true && typeof message.text === 'string') {
    return { ok: true, text: message.text, engine: engines([message.engine])[0] ?? 'texteller', seconds: Number(message.seconds) || 0 }
  }
  if (message.reason === 'missing-helper') return { ok: false, reason: 'missing-helper', python }
  if (message.reason === 'missing') return { ok: false, reason: 'missing', python, engine: wanted }
  return { ok: false, reason: 'failed', error: String(message.error ?? ''), engine: engines([message.engine])[0] }
}

/** Stops the picture being recognized, if one is: with an `owner`, only when that window asked for it. */
export function cancelFormulaOcr(owner?: number): void {
  if (!working || (owner !== undefined && working.owner !== owner)) return
  working.cancel()
  working = null
}

/** Stops the program, if it runs. */
export function stopFormulaOcr(): void {
  const stopping = bridge
  bridge = null
  if (!stopping) return
  stopping.child.stdin?.end()
  stopping.child.kill('SIGKILL')
}

// ---------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------

/** The picture on the clipboard, as PNG (or as it was copied), or null if it holds none. */
export async function clipboardPicture(): Promise<Uint8Array | null> {
  try {
    for (const item of await clipboard.read()) {
      const type = item.types.find((candidate) => candidate === 'image/png') ?? item.types.find((candidate) => /^image\//.test(candidate))
      if (!type) continue
      const blob = await item.getType(type).catch(() => null)
      if (blob instanceof Blob && blob.size > 0) return new Uint8Array(await blob.arrayBuffer())
    }
  } catch {
    // Unreadable is as good as empty.
  }
  return null
}

function run(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<{ code: number | null; error?: string }> {
  return new Promise((resolve) => {
    execFile(command, args, { env, windowsHide: true, timeout: 5 * 60_000 }, (error, _stdout, stderr) => {
      if (error && (error as NodeJS.ErrnoException).code === 'ENOENT') resolve({ code: null, error: 'ENOENT' })
      else resolve({ code: error ? (typeof error.code === 'number' ? error.code : 1) : 0, error: stderr?.toString().trim() || error?.message })
    })
  })
}

/**
 * Tools that take a part of the screen on Linux, which the system may or
 * may not have, each writing the picture to `file`.
 */
function linuxTools(file: string): { command: string; args: string[] }[] {
  return [
    { command: 'gnome-screenshot', args: ['-a', '-f', file] },
    { command: 'spectacle', args: ['-r', '-b', '-n', '-o', file] },
    { command: 'flameshot', args: ['gui', '-p', file] },
    { command: 'maim', args: ['-s', file] },
    { command: 'scrot', args: ['-s', '-o', file] },
    { command: 'import', args: [file] }
  ]
}

/**
 * Lets the user pick a part of the screen with the system's own tool and
 * gives the picture. On Windows the tool puts the picture on the clipboard,
 * which is watched until a new one comes.
 */
export async function takeScreenshot(): Promise<ScreenshotAnswer> {
  if (process.platform === 'win32') return screenshotOnWindows()
  const folder = mkdtempSync(join(tmpdir(), 'stemma-screenshot-'))
  const file = join(folder, 'screenshot.png')
  try {
    const env = await environment()
    const tools = process.platform === 'darwin' ? [{ command: 'screencapture', args: ['-i', '-x', file] }] : linuxTools(file)
    for (const tool of tools) {
      const result = await run(tool.command, tool.args, env)
      if (result.error === 'ENOENT') continue
      if (existsSync(file)) {
        const data = await readFile(file)
        if (data.length > 0) return { ok: true, data: new Uint8Array(data) }
      }
      // The tool ran and nothing was taken: Esc, or the picture went elsewhere.
      return result.code === 0 || result.code === 1 ? { ok: false, reason: 'cancelled' } : { ok: false, reason: 'failed', error: result.error ?? '' }
    }
    return { ok: false, reason: 'no-tool' }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

/** Whether two pictures are the same, byte for byte. */
function same(a: Uint8Array | null, b: Uint8Array | null): boolean {
  if (a === null || b === null) return a === b
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false
  return true
}

async function screenshotOnWindows(): Promise<ScreenshotAnswer> {
  const before = await clipboardPicture()
  try {
    await shell.openExternal('ms-screenclip:')
  } catch {
    return { ok: false, reason: 'no-tool' }
  }
  const deadline = Date.now() + 120_000
  while (Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const now = await clipboardPicture()
    if (now !== null && !same(now, before)) return { ok: true, data: now }
  }
  return { ok: false, reason: 'cancelled' }
}

/** Tells a page how its picture is coming along, if the page is still there. */
export function progressTo(contents: WebContents, channel: string): (state: OcrProgress) => void {
  return (state) => {
    if (!contents.isDestroyed()) contents.send(channel, state)
  }
}

