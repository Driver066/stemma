import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { KernelEvent, KernelMessage, KernelSpecInfo, KernelStart, KernelState } from '../shared/kernel'
import type { Settings } from '../shared/settings'
import { KERNEL_BRIDGE } from './kernelBridge'
import { environment, findTools, killTree } from './runner'
import { isInsideFolder } from './workspace'

/**
 * The Jupyter kernels of open notebooks. Each runs behind a small Python
 * program (kernelBridge.ts) in the Python of the settings, started when the
 * notebook first runs a cell and stopped when it closes.
 */

export interface KernelContext {
  /** The absolute path of the notebook, which must exist. */
  resolve(relPath: string): Promise<string>
  settings: Settings
  messages: {
    notFound(command: string): string
    missing(python: string): string
    failedToStart(message: string): string
  }
  send(event: KernelEvent): void
}

interface Session {
  child: ChildProcess
  /** The notebook it runs. */
  file: string
  send: (event: KernelEvent) => void
  state: KernelState | null
}

const sessions = new Map<string, Session>()
/** Starts still looking for the notebook and Python; stopping a session cancels its start. */
const starting = new Map<string, symbol>()

function write(session: Session, command: object): void {
  const input = session.child.stdin
  if (input && !input.destroyed && input.writable) input.write(JSON.stringify(command) + '\n')
}

/** Starts the kernel of a notebook. Resolves once its bridge runs; the kernel's own start comes as an event. */
export async function startKernel(request: KernelStart, context: KernelContext): Promise<void> {
  stopKernel(request.session)
  const { session: id } = request
  const emit = (event: KernelMessage): void => context.send({ ...event, session: id })
  const token = Symbol(id)
  starting.set(id, token)
  // The notebook can close, or start again, while this one is still looking.
  const cancelled = (): boolean => starting.get(id) !== token

  let file: string
  let pythonPath: string
  let env: NodeJS.ProcessEnv
  try {
    file = await context.resolve(request.path)
    if (cancelled()) return
    if (request.python) {
      pythonPath = request.python
    } else {
      const { python } = await findTools(context.settings)
      if (cancelled()) return
      if (!python.path) {
        starting.delete(id)
        emit({ type: 'fail', message: context.messages.notFound(python.command) })
        emit({ type: 'exit' })
        return
      }
      pythonPath = python.path
    }
    env = await environment()
    if (cancelled()) return
  } catch (error) {
    if (!cancelled()) starting.delete(id)
    throw error
  }
  starting.delete(id)
  const folder = request.inFolder ? file : path.dirname(file)
  const args = ['-u', '-c', KERNEL_BRIDGE, request.kernelName, folder, ...(request.python ? ['own'] : [])]
  const child = spawn(pythonPath, args, {
    cwd: folder,
    env: { ...env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
    // Its own process group, so that stopping it reaches the kernel too.
    detached: process.platform !== 'win32',
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe']
  })
  const session: Session = { child, file, send: context.send, state: 'starting' }
  sessions.set(id, session)
  emit({ type: 'status', state: 'starting' })

  const decoder = new StringDecoder('utf8')
  let pending = ''
  let stderr = ''
  child.stdout?.on('data', (chunk: Buffer) => {
    pending += decoder.write(chunk)
    let newline: number
    while ((newline = pending.indexOf('\n')) !== -1) {
      const line = pending.slice(0, newline)
      pending = pending.slice(newline + 1)
      let message: { type?: string; [key: string]: unknown }
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }
      if (sessions.get(id) !== session) return
      if (message.type === 'fail') {
        const text = String(message.message ?? '')
        emit({
          type: 'fail',
          message: message.missing ? context.messages.missing(pythonPath) : context.messages.failedToStart(text)
        })
        continue
      }
      if (message.type === 'status') {
        // The bridge says "dead" for as long as the kernel is gone; once is enough.
        if (message.state === session.state && message.state === 'dead') continue
        session.state = message.state as KernelState
      }
      emit(message as KernelMessage)
    }
  })
  // Kept for when the bridge fails before it can say why.
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString('utf8')).slice(-4000)
  })
  child.on('error', (error) => {
    if (sessions.get(id) !== session) return
    emit({ type: 'fail', message: context.messages.failedToStart(error.message) })
  })
  child.on('close', (code) => {
    if (sessions.get(id) !== session) return
    sessions.delete(id)
    if (code !== 0 && code !== null && session.state === 'starting') {
      const last = stderr.trim().split('\n').slice(-3).join('\n')
      if (last) emit({ type: 'fail', message: context.messages.failedToStart(last) })
    }
    // A kernel that never started is not a stopped one: the next run tries again.
    if (session.state !== 'starting') emit({ type: 'status', state: 'dead' })
    emit({ type: 'exit' })
  })
}

export function executeCell(session: string, id: string, code: string): boolean {
  const running = sessions.get(session)
  if (!running) return false
  write(running, { op: 'execute', id, code })
  return true
}

export function sendKernelInput(session: string, value: string): void {
  const running = sessions.get(session)
  if (running) write(running, { op: 'input', value })
}

export function interruptKernel(session: string): void {
  const running = sessions.get(session)
  if (running) write(running, { op: 'interrupt' })
}

export function restartKernel(session: string): void {
  const running = sessions.get(session)
  if (running) write(running, { op: 'restart' })
}

/** Stops a notebook's kernel: asks its bridge to shut it down, and ends them both if that takes long. */
export function stopKernel(session: string): void {
  starting.delete(session)
  const running = sessions.get(session)
  if (!running) return
  sessions.delete(session)
  write(running, { op: 'shutdown' })
  running.child.stdin?.end()
  const timer = setTimeout(() => killTree(running.child), 3000)
  running.child.once('close', () => clearTimeout(timer))
  running.send({ session, type: 'status', state: 'dead' })
  running.send({ session, type: 'exit' })
}

/** Stops the kernels of notebooks in `folder` or a folder inside it. */
export function stopKernelsIn(folder: string): void {
  for (const [session, running] of [...sessions]) {
    if (!isInsideFolder(folder, running.file)) continue
    sessions.delete(session)
    write(running, { op: 'shutdown' })
    killTree(running.child)
  }
}

export function stopAllKernels(): void {
  starting.clear()
  for (const [session, running] of [...sessions]) {
    sessions.delete(session)
    write(running, { op: 'shutdown' })
    killTree(running.child)
  }
}

const LIST_SPECS = String.raw`
import json
from jupyter_client.kernelspec import KernelSpecManager
found = []
for name, entry in sorted(KernelSpecManager().get_all_specs().items()):
    spec = entry.get("spec", {})
    argv = spec.get("argv") or [""]
    found.append({"name": name, "display": spec.get("display_name") or name, "language": spec.get("language") or "", "program": argv[0]})
print(json.dumps(found))
`

/**
 * The Jupyter kernel specs installed, as the Python of the settings sees
 * them; none when it has no jupyter_client.
 */
export async function kernelSpecs(settings: Settings): Promise<KernelSpecInfo[]> {
  const { python } = await findTools(settings)
  if (!python.path) return []
  const env = await environment()
  return new Promise((resolve) => {
    execFile(python.path as string, ['-c', LIST_SPECS], { env, timeout: 20_000, encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      if (error) return resolve([])
      try {
        const found = JSON.parse(stdout.trim().split('\n').pop() ?? '[]') as KernelSpecInfo[]
        resolve(Array.isArray(found) ? found.filter((spec) => typeof spec?.name === 'string') : [])
      } catch {
        resolve([])
      }
    })
  })
}
