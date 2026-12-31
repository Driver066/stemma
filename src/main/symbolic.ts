import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { existsSync, mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { Settings } from '../shared/settings'
import type { SymbolicAnswer, SymbolicRequest } from '../shared/symbolic'
import { environment, findTool } from './runner'
import { SYMBOLIC_BRIDGE } from './symbolicBridge'

/**
 * Symbolic math with SymPy in the configured Python. Formulas and plot
 * intersections each start the same program on demand. Each process is
 * reused until it times out, exits or the interpreter changes.
 */

/** How long a request may take before the program is stopped. */
const TIME_LIMIT_MS = 20_000

interface Bridge {
  child: ChildProcess
  python: string
  /** Settles once SymPy is loaded, or with why it could not be. */
  ready: Promise<SymbolicAnswer | null>
  pending: Map<number, (answer: SymbolicAnswer) => void>
}

// Plot inspection runs in the background. Its time limit must never stop a
// calculation the user started, even on Windows where SIGALRM is unavailable.
interface Session {
  current?: Bridge
  generation: number
}
const formulas: Session = { generation: 0 }
const intersections: Session = { generation: 0 }
let nextId = 1

let programFile: string | null = null

/**
 * The program, written once to a folder of its own: it is longer than a
 * Windows command line may be (32767 characters), so it cannot go with -c.
 */
function program(): string {
  // A long-running app may outlive the system's cleaning of its temp folder.
  if (programFile && existsSync(programFile)) return programFile
  const file = join(mkdtempSync(join(tmpdir(), 'stemma-sympy-')), 'bridge.py')
  writeFileSync(file, SYMBOLIC_BRIDGE, 'utf8')
  programFile = file
  return file
}

function start(session: Session, python: string, env: NodeJS.ProcessEnv): Bridge {
  const child = spawn(python, ['-u', program()], {
    env: { ...env, PYTHONUNBUFFERED: '1', PYTHONIOENCODING: 'utf-8' },
    windowsHide: true,
    stdio: ['pipe', 'pipe', 'pipe']
  })
  const pending = new Map<number, (answer: SymbolicAnswer) => void>()
  let settle: (failure: SymbolicAnswer | null) => void = () => {}
  const ready = new Promise<SymbolicAnswer | null>((resolve) => (settle = resolve))
  const made: Bridge = { child, python, ready, pending }
  const startup = setTimeout(() => {
    settle({ ok: false, timeout: true })
    if (session.current === made) stop(session)
  }, TIME_LIMIT_MS)
  void ready.then(() => clearTimeout(startup))
  const decoder = new StringDecoder('utf8')
  let buffer = ''
  let stderr = ''
  child.stdout?.on('data', (chunk: Buffer) => {
    buffer += decoder.write(chunk)
    let newline: number
    while ((newline = buffer.indexOf('\n')) !== -1) {
      const line = buffer.slice(0, newline)
      buffer = buffer.slice(newline + 1)
      let message: Record<string, unknown>
      try {
        message = JSON.parse(line)
      } catch {
        continue
      }
      if (message.type === 'started') settle(null)
      else if (message.type === 'fail') settle({ ok: false, missing: Boolean(message.missing), python, error: String(message.message ?? '') })
      else if (typeof message.id === 'number') {
        const answer = pending.get(message.id)
        pending.delete(message.id)
        const { id: _id, ...rest } = message
        answer?.(rest as SymbolicAnswer)
      }
    }
  })
  child.stderr?.on('data', (chunk: Buffer) => {
    stderr = (stderr + chunk.toString('utf8')).slice(-2000)
  })
  const ended = (error?: string): void => {
    if (session.current === made) session.current = undefined
    const failure: SymbolicAnswer = { ok: false, python, error: error ?? (stderr.trim().split('\n').pop() || 'stopped') }
    settle(failure)
    for (const answer of pending.values()) answer(failure)
    pending.clear()
  }
  child.on('error', (error) => ended(error.message))
  child.stdin?.on('error', (error) => ended(error.message))
  child.on('close', () => ended())
  return made
}

/** Works out `request` with SymPy. */
export async function symbolic(request: SymbolicRequest, settings: Settings): Promise<SymbolicAnswer> {
  const session = request.op === 'plotIntersections' ? intersections : formulas
  const generation = session.generation
  const python = await findTool('python', settings.pythonPath)
  if (!python.path) return { ok: false, noPython: python.command }
  const env = await environment()
  if (generation !== session.generation) return { ok: false, error: 'stopped' }
  if (session.current && session.current.python !== python.path) stop(session)
  const current = session.current ??= start(session, python.path, env)
  const failure = await current.ready
  if (failure) {
    // Tried afresh next time: SymPy may have been installed meanwhile.
    if (session.current === current) stop(session)
    return failure
  }
  if (session.current !== current) return { ok: false, error: 'stopped' }
  const id = nextId++
  return new Promise<SymbolicAnswer>((resolve) => {
    const timer = setTimeout(() => {
      current.pending.delete(id)
      if (session.current === current) stop(session)
      resolve({ ok: false, timeout: true })
    }, session === intersections ? 6000 : TIME_LIMIT_MS)
    current.pending.set(id, (answer) => {
      clearTimeout(timer)
      resolve(answer)
    })
    current.child.stdin?.write(JSON.stringify({ ...request, id }) + '\n')
  })
}

function stop(session: Session): void {
  const stopping = session.current
  session.current = undefined
  session.generation++
  if (!stopping) return
  stopping.child.stdin?.end()
  stopping.child.kill('SIGKILL')
}

/** Stops both SymPy programs, if running. */
export function stopSymbolic(): void {
  stop(formulas)
  stop(intersections)
}
