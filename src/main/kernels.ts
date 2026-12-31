import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { KernelEvent, KernelMessage, KernelSpecInfo, KernelStart, KernelState, NativeKernelStatus } from '../shared/kernel'
import type { Settings } from '../shared/settings'
import { JSHELL_SPEC } from '../shared/notebook'
import { findJdk } from './jdk'
import { javaCommand, javaEvents, javaKernelSource } from './javaKernel'
import { KernelQueue } from './kernelQueue'
import { nativeLanguage } from '../shared/nativeKernel'
import { KERNEL_BRIDGE } from './kernelBridge'
import { environment, findTool, killTree, locate } from './runner'
import { isInsideFolder } from './workspace'

/**
 * Open notebooks use a Jupyter bridge or their own JShell. Each session
 * starts on the first run and stops when its notebook closes.
 */

export interface KernelContext {
  /** The absolute path of the notebook, which must exist. */
  resolve(relPath: string): Promise<string>
  settings: Settings
  messages: {
    notFound(command: string): string
    javaMissing?: string
    unavailable?(name: string): string
    lost?: string
    missing(python: string): string
    failedToStart(message: string): string
  }
  send(event: KernelEvent): void
}

interface Session {
  child: ChildProcess
  jshell: boolean
  queue?: KernelQueue
  /** The notebook it runs. */
  file: string
  send: (event: KernelEvent) => void
  state: KernelState | null
}

const sessions = new Map<string, Session>()
/** Starts still looking for the notebook and Python; stopping a session cancels its start. */
const starting = new Map<string, symbol>()

function write(session: Session, command: Parameters<typeof javaCommand>[0]): void {
  const input = session.child.stdin
  if (input && !input.destroyed && input.writable) input.write((session.jshell ? javaCommand(command) : JSON.stringify(command)) + '\n')
}

/** Starts the kernel of a notebook. Resolves once its bridge runs; the kernel's own start comes as an event. */
export async function startKernel(request: KernelStart, context: KernelContext): Promise<void> {
  stopKernel(request.session)
  const { session: id } = request
  const emit = (event: KernelMessage): void => context.send({ ...event, session: id })
  const native = request.native ?? nativeLanguage('', request.kernelName)
  const unavailable = (): void => {
    const name = request.kernelName || (native === 'cpp' ? 'C++' : 'C')
    emit({ type: 'fail', message: context.messages.unavailable?.(name) ?? context.messages.notFound(name) })
  }
  if (native && (!request.kernelName || request.python || request.kernelName === JSHELL_SPEC.name)) {
    unavailable()
    emit({ type: 'exit' })
    return
  }
  const token = Symbol(id)
  starting.set(id, token)
  // The notebook can close, or start again, while this one is still looking.
  const cancelled = (): boolean => starting.get(id) !== token

  let file: string
  const jshell = request.kernelName === JSHELL_SPEC.name && !request.python
  let javaSource: Awaited<ReturnType<typeof javaKernelSource>> | undefined
  let program: string
  let env: NodeJS.ProcessEnv
  try {
    file = await context.resolve(request.path)
    if (cancelled()) return
    env = await environment()
    if (cancelled()) return
    if (jshell) {
      const jdk = await findJdk(context.settings.javaHome, env)
      if (cancelled()) return
      if (!jdk.path || Number(jdk.version?.match(/\d+/)?.[0] ?? 0) < 17) {
        starting.delete(id)
        emit({ type: 'fail', message: context.messages.javaMissing ?? context.messages.notFound('JDK 17+') })
        emit({ type: 'exit' })
        return
      }
      javaSource = await javaKernelSource()
      if (cancelled()) return javaSource.cleanup()
      program = path.join(jdk.path, 'bin', process.platform === 'win32' ? 'java.exe' : 'java')
    } else if (native) {
      const runtime = await nativeRuntime(context.settings, env)
      if (cancelled()) return
      if (!runtime) {
        starting.delete(id)
        unavailable()
        emit({ type: 'exit' })
        return
      }
      program = runtime.program
      env = runtime.env
    } else if (request.python) {
      program = request.python
    } else {
      const python = await findTool('python', context.settings.pythonPath)
      if (cancelled()) return
      if (!python.path) {
        starting.delete(id)
        emit({ type: 'fail', message: context.messages.notFound(python.command) })
        emit({ type: 'exit' })
        return
      }
      program = python.path
    }
  } catch (error) {
    if (!cancelled()) starting.delete(id)
    throw error
  }
  starting.delete(id)
  const folder = request.inFolder ? file : path.dirname(file)
  const args = javaSource
    ? ['-Dfile.encoding=UTF-8', '--add-modules', 'jdk.jshell', javaSource.file]
    : ['-u', '-c', KERNEL_BRIDGE, request.kernelName, folder, ...(request.python ? ['own'] : [])]
  const child = spawn(program, args, {
    cwd: folder,
    env: jshell ? { ...env, STEMMA_JAVA_CLASSPATH: context.settings.javaClasspath.trim() } : { ...env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
    // Its own process group, so that stopping it reaches the kernel too.
    detached: process.platform !== 'win32',
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe']
  })
  if (javaSource) child.once('close', javaSource.cleanup)
  // A closing bridge can exit between checking writable and flushing the pipe.
  child.stdin?.on('error', () => undefined)
  const decode = jshell ? javaEvents() : JSON.parse
  const session: Session = { jshell, child, file, send: context.send, state: 'starting' }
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
        message = decode(line)
        if (!message) continue
      } catch {
        continue
      }
      if (sessions.get(id) !== session) return
      if (message.type === 'started') {
        const info = message.kernel as KernelSpecInfo
        const language = nativeLanguage(info.language)
        if (native && language !== native) {
          unavailable()
          return stopKernel(id)
        }
        if (language) session.queue = new KernelQueue((command) => write(session, command), emit)
      }
      if (message.type === 'fail') {
        if (message.unavailable || (native && message.missing)) {
          unavailable()
          continue
        }
        const text = String(message.message ?? '')
        emit({
          type: 'fail',
          ...(message.missing ? { missingPythonPackagesAt: program } : {}),
          message: message.missing ? context.messages.missing(program) : context.messages.failedToStart(text)
        })
        if (session.queue) return stopKernel(id)
        continue
      }
      if (message.type === 'status') {
        if (session.queue && message.state === 'dead') {
          if (context.messages.lost) emit({ type: 'fail', message: context.messages.lost })
          return stopKernel(id)
        }
        // The bridge says "dead" for as long as the kernel is gone; once is enough.
        if (message.state === session.state && message.state === 'dead') continue
        session.state = message.state as KernelState
      }
      emit(message as KernelMessage)
      if (message.type === 'done') session.queue?.finish(String(message.id), String(message.status))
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
  const request = { op: 'execute' as const, id, code }
  if (running.queue) running.queue.execute(request)
  else write(running, request)
  return true
}

export function sendKernelInput(session: string, value: string): void {
  const running = sessions.get(session)
  if (running) write(running, { op: 'input', value })
}

export function interruptKernel(session: string): void {
  const running = sessions.get(session)
  running?.queue?.cancel()
  if (running) write(running, { op: 'interrupt' })
}

export function restartKernel(session: string): void {
  const running = sessions.get(session)
  running?.queue?.reset()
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
import json, sys, pathlib
from jupyter_client.kernelspec import KernelSpecManager
found = []
for name, entry in sorted(KernelSpecManager().get_all_specs().items()):
    spec = entry.get("spec", {})
    argv = spec.get("argv") or [""]
    provider = ""
    if pathlib.Path(argv[0]).stem == "xcpp":
        meta = pathlib.Path(sys.prefix) / "conda-meta"
        for package in ("xeus-cpp", "xeus-cling"):
            if any(meta.glob(package + "-*.json")) and pathlib.Path(sys.prefix) in pathlib.Path(argv[0]).parents:
                provider = package
                break
    found.append({"provider": provider, "name": name, "display": spec.get("display_name") or name, "language": spec.get("language") or "", "program": argv[0]})
print(json.dumps(found))
`

export async function nativeRuntime(settings: Settings, base: NodeJS.ProcessEnv) {
  const command = settings.nativeKernelPython.trim()
  const program = command ? await locate(command, base.PATH ?? '') : (await findTool('python', settings.pythonPath)).path
  if (!program) return null
  const dir = path.dirname(program)
  const env = { ...base }
  const dirs = [dir]
  if (process.platform === 'win32') {
    const library = path.join(dir, 'Library')
    dirs.push(path.join(library, 'bin'), path.join(dir, 'Scripts'))
    env.JUPYTER_PATH = [path.join(library, 'share', 'jupyter'), base.JUPYTER_PATH].filter(Boolean).join(path.delimiter)
  }
  env.PATH = [...dirs, base.PATH].filter(Boolean).join(path.delimiter)
  return { program, env }
}

export async function kernelSpecs(settings: Settings): Promise<KernelSpecInfo[]> {
  const env = await environment()
  const python = await findTool('python', settings.pythonPath)
  const runtime = await nativeRuntime(settings, env)
  if (runtime && runtime.program === python.path) return listSpecs(runtime.program, runtime.env)
  const [regular, native] = await Promise.all([
    python.path ? listSpecs(python.path, env) : [],
    runtime ? listSpecs(runtime.program, runtime.env) : []
  ])
  return [
    ...regular.filter((spec) => !nativeLanguage(spec.language, spec.name)),
    ...native.filter((spec) => nativeLanguage(spec.language, spec.name))
  ]
}

/** Check only the environment the C/C++ notebook would use, without starting a kernel. */
export async function nativeKernelStatus(settings: Settings): Promise<NativeKernelStatus> {
  const runtime = await nativeRuntime(settings, await environment())
  if (!runtime) return { path: null, kernels: [] }
  const specs = await readSpecs(runtime.program, runtime.env)
  const kernels = specs?.filter((spec) => nativeLanguage(spec.language, spec.name)).map((spec) => spec.display)
  return { path: runtime.program, kernels: kernels ?? null }
}

export async function listSpecs(program: string, env: NodeJS.ProcessEnv): Promise<KernelSpecInfo[]> {
  return (await readSpecs(program, env)) ?? []
}

function readSpecs(program: string, env: NodeJS.ProcessEnv): Promise<KernelSpecInfo[] | null> {
  return new Promise((resolve) => {
    execFile(program, ['-c', LIST_SPECS], { env, timeout: 20_000, encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      if (error) return resolve(null)
      try {
        const found = JSON.parse(stdout.trim().split('\n').pop() ?? '') as KernelSpecInfo[]
        resolve(Array.isArray(found) ? found.filter((spec) => typeof spec?.name === 'string') : null)
      } catch {
        resolve(null)
      }
    })
  })
}
