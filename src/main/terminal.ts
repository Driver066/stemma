import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app } from 'electron'
import { loginShell } from './runner'
import { isInsideFolder } from './workspace'
import type { IPty } from 'node-pty'
import type { TerminalEvent } from '../shared/terminal'

/**
 * Terminals: the user's shell in a pseudo-terminal, as in a terminal app,
 * so that programs that draw on the screen, ask for passwords or use colors
 * work as they would there.
 */

interface Running {
  pty: IPty
  /** Output sent to the page that it has not yet drawn, in characters. */
  unacknowledged: number
  paused: boolean
  /** The folder it started in. */
  cwd: string
  /** The window whose page shows it. */
  owner: number | null
}

const terminals = new Map<number, Running>()
let nextId = 1

/**
 * A program that prints without end, such as `yes`, is paused while the
 * page is this far behind in drawing its output, and goes on once the page
 * has caught up to the lower mark. Without this its output would pile up
 * faster than it is drawn.
 */
const PAUSE_AT = 1_000_000
const RESUME_AT = 100_000

/** The user's shell, and the arguments that make it read their login settings. */
function shell(env: Record<string, string>, toolPath?: string): { file: string; args: string[] } {
  if (process.platform === 'win32') {
    return { file: process.env.COMSPEC && /powershell|pwsh/i.test(process.env.COMSPEC) ? process.env.COMSPEC : 'powershell.exe', args: [] }
  }
  const file = loginShell()
  let args = ['-l']
  if (!toolPath) return { file, args }

  const scripts = app.isPackaged ? path.join(process.resourcesPath, 'shell') : path.join(__dirname, '../../scripts/shell')
  const name = path.basename(file)
  if (name === 'zsh') {
    if (env.ZDOTDIR !== undefined) env.STEMMA_ZDOTDIR = env.ZDOTDIR
    else delete env.STEMMA_ZDOTDIR
    env.ZDOTDIR = scripts
  } else if (name === 'bash') {
    args = ['--rcfile', path.join(scripts, 'bash.sh')]
  } else if (name === 'fish') {
    args.push('-C', 'set -gx PATH (string split : "$STEMMA_TOOL_PATH") $PATH; set -e STEMMA_TOOL_PATH')
  } else if ((name === 'sh' || name === 'dash') && !env.ENV) {
    env.ENV = path.join(scripts, 'env.sh')
  } else {
    // Other shells get the selected PATH directly. Don't replace a custom ENV.
    return { file, args }
  }
  // Let profiles set up conda, Homebrew, etc. on the inherited PATH first.
  // Pass tool directories as data, never as commands typed into the PTY.
  env.PATH = process.env.PATH ?? ''
  env.STEMMA_TOOL_PATH = toolPath
  return { file, args }
}

function environment(source = process.env): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(source)) {
    if (value !== undefined && !key.startsWith('ELECTRON_')) env[key] = value
  }
  env.TERM = 'xterm-256color'
  env.COLORTERM = 'truecolor'
  env.TERM_PROGRAM = 'Stemma'
  // An app opened from the Finder has no language set, which garbles text that is not ASCII.
  if (!env.LANG && process.platform !== 'win32') env.LANG = 'en_US.UTF-8'
  return env
}

/**
 * On macOS, node-pty starts shells through a small helper program that its
 * package ships without the permission to run, so that no shell starts.
 * The permission is given once here.
 */
let helperReady: Promise<void> | null = null
function allowSpawnHelper(): Promise<void> {
  // Shared, so that a second terminal started meanwhile waits for it too.
  helperReady ??= prepareSpawnHelper()
  return helperReady
}

async function prepareSpawnHelper(): Promise<void> {
  if (process.platform !== 'darwin') return
  try {
    // In a packaged app the helper is the unpacked copy beside app.asar, as node-pty itself finds it.
    const root = path.join(path.dirname(require.resolve('node-pty')), '..').replace(/app\.asar(?=[\\/])/, 'app.asar.unpacked')
    for (const dir of [`prebuilds/darwin-${process.arch}`, 'build/Release']) {
      const helper = path.join(root, dir, 'spawn-helper')
      const stat = await fs.stat(helper).catch(() => null)
      // The packaged app is given it when built; this is for running from the source.
      if (stat && (stat.mode & 0o111) === 0) await fs.chmod(helper, stat.mode | 0o755).catch(() => undefined)
    }
  } catch (error) {
    console.error('Could not prepare the terminal helper:', error)
  }
}

// Jupyter starts the kernel in a separate session on Unix. A PTY hangup
// alone would leave it running. Let its own manager reap it even when
// closing the tab during startup, or when the console exits unexpectedly.
const CONSOLE = String.raw`
import signal
from jupyter_console.app import ZMQTerminalIPythonApp

app = ZMQTerminalIPythonApp.instance()
closing = False
running = False

def close(*args):
    global closing
    closing = True
    if running:
        raise SystemExit(0)

for sig in (signal.SIGTERM, getattr(signal, 'SIGHUP', None)):
    if sig is not None:
        signal.signal(sig, close)
try:
    app.initialize()
    running = True
    if not closing:
        app.start()
finally:
    running = False
    manager = app.kernel_manager
    if manager is not None and manager.has_kernel:
        manager.shutdown_kernel(now=True)
`

export interface TerminalOptions {
  env?: NodeJS.ProcessEnv
  toolPath?: string
  console?: { program: string; env: NodeJS.ProcessEnv; kernel: string; label: string }
  python?: string
  jshell?: { jdk: string; classpath: string }
  cwd: string | null
  cols: number
  rows: number
  /** The window whose page shows it, which ends it on closing. */
  owner?: number
  send(event: TerminalEvent): void
}

/** Starts a shell. Resolves to its id; what it prints arrives through `send`. */
export async function createTerminal({ cwd, cols, rows, owner, send, env, toolPath, python, jshell, console: prompt }: TerminalOptions): Promise<{ id: number; title: string }> {
  // Loaded when first needed, so that the app starts even if the module is missing.
  const pty = await import('node-pty')
  await allowSpawnHelper()
  const childEnv = prompt ? { ...environment(prompt.env), PYTHONSAFEPATH: '1', PROMPT_TOOLKIT_NO_CPR: '1' } : environment(env)
  const { file, args } = prompt ? {
    file: prompt.program,
    args: ['-c', CONSOLE, '--kernel=' + prompt.kernel, '--no-confirm-exit']
  } : python ? {
    file: python, args: ['-i']
  } : jshell ? {
    file: path.join(jshell.jdk, 'bin', process.platform === 'win32' ? 'jshell.exe' : 'jshell'),
    args: jshell.classpath ? ['--class-path', jshell.classpath] : []
  } : shell(childEnv, toolPath)
  const id = nextId++
  const process_ = pty.spawn(file, args, {
    name: 'xterm-256color',
    cols: Math.max(2, Math.floor(cols)),
    rows: Math.max(1, Math.floor(rows)),
    cwd: cwd ?? os.homedir(),
    env: childEnv
  })
  const running: Running = { pty: process_, unacknowledged: 0, paused: false, cwd: cwd ?? os.homedir(), owner: owner ?? null }
  terminals.set(id, running)

  // Output is passed on in batches, so that a flood of it does not flood the page.
  let pending = ''
  let timer: NodeJS.Timeout | null = null
  const flush = (): void => {
    timer = null
    if (pending === '') return
    send({ kind: 'data', id, data: pending })
    pending = ''
  }
  process_.onData((data) => {
    pending += data
    timer ??= setTimeout(flush, 8)
    running.unacknowledged += data.length
    if (!running.paused && running.unacknowledged > PAUSE_AT) {
      running.paused = true
      process_.pause()
    }
  })
  process_.onExit(({ exitCode }) => {
    if (timer) clearTimeout(timer)
    flush()
    terminals.delete(id)
    send({ kind: 'exit', id, code: exitCode })
  })
  const name = file.split(/[\\/]/).pop() ?? file
  return { id, title: prompt?.label ?? name.replace(/\.exe$/i, '') }
}

export function writeTerminal(id: number, data: string): void {
  terminals.get(id)?.pty.write(data)
}

/** The page has drawn `length` more characters of a terminal's output. */
export function acknowledgeTerminal(id: number, length: number): void {
  const running = terminals.get(id)
  if (!running || !Number.isFinite(length)) return
  running.unacknowledged = Math.max(0, running.unacknowledged - length)
  if (running.paused && running.unacknowledged < RESUME_AT) {
    running.paused = false
    running.pty.resume()
  }
}

export function resizeTerminal(id: number, cols: number, rows: number): void {
  const terminal = terminals.get(id)
  if (!terminal || !Number.isFinite(cols) || !Number.isFinite(rows)) return
  try {
    terminal.pty.resize(Math.max(2, Math.floor(cols)), Math.max(1, Math.floor(rows)))
  } catch {
    // The shell may have just exited.
  }
}

export function killTerminal(id: number): void {
  const terminal = terminals.get(id)
  if (!terminal) return
  terminals.delete(id)
  try {
    terminal.pty.kill()
  } catch {
    // Already gone.
  }
}

export function killAllTerminals(): void {
  for (const id of [...terminals.keys()]) killTerminal(id)
}

/** Ends the shells shown in the page of the window `owner`. */
export function killTerminalsOf(owner: number): void {
  for (const [id, terminal] of [...terminals]) {
    if (terminal.owner === owner) killTerminal(id)
  }
}

/** Ends the shells that were started in `folder` or a folder inside it. */
export function killTerminalsIn(folder: string): void {
  for (const [id, terminal] of [...terminals]) {
    if (isInsideFolder(folder, terminal.cwd)) killTerminal(id)
  }
}
