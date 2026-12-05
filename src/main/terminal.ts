import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { IPty } from 'node-pty'
import type { TerminalEvent } from '../shared/terminal'

/**
 * Terminals: the user's shell in a pseudo-terminal, as in a terminal app,
 * so that programs that draw on the screen, ask for passwords or use colors
 * work as they would there.
 */

const terminals = new Map<number, IPty>()
let nextId = 1

/** The user's shell, and the arguments that make it read their login settings. */
function shell(): { file: string; args: string[] } {
  if (process.platform === 'win32') {
    return { file: process.env.COMSPEC && /powershell|pwsh/i.test(process.env.COMSPEC) ? process.env.COMSPEC : 'powershell.exe', args: [] }
  }
  const file = process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash')
  // A login shell reads the profile that sets PATH for conda, Homebrew and the like.
  return { file, args: ['-l'] }
}

function environment(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [key, value] of Object.entries(process.env)) {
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
let helperChecked = false
async function allowSpawnHelper(): Promise<void> {
  if (helperChecked || process.platform !== 'darwin') return
  helperChecked = true
  try {
    const root = path.join(path.dirname(require.resolve('node-pty')), '..')
    for (const dir of [`prebuilds/darwin-${process.arch}`, 'build/Release']) {
      const helper = path.join(root, dir, 'spawn-helper')
      const stat = await fs.stat(helper).catch(() => null)
      if (stat && (stat.mode & 0o111) === 0) await fs.chmod(helper, stat.mode | 0o755)
    }
  } catch (error) {
    console.error('Could not prepare the terminal helper:', error)
  }
}

export interface TerminalOptions {
  cwd: string | null
  cols: number
  rows: number
  send(event: TerminalEvent): void
}

/** Starts a shell. Resolves to its id; what it prints arrives through `send`. */
export async function createTerminal({ cwd, cols, rows, send }: TerminalOptions): Promise<{ id: number; title: string }> {
  // Loaded when first needed, so that the app starts even if the module is missing.
  const pty = await import('node-pty')
  await allowSpawnHelper()
  const { file, args } = shell()
  const id = nextId++
  const process_ = pty.spawn(file, args, {
    name: 'xterm-256color',
    cols: Math.max(2, Math.floor(cols)),
    rows: Math.max(1, Math.floor(rows)),
    cwd: cwd ?? os.homedir(),
    env: environment()
  })
  terminals.set(id, process_)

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
  })
  process_.onExit(({ exitCode }) => {
    if (timer) clearTimeout(timer)
    flush()
    terminals.delete(id)
    send({ kind: 'exit', id, code: exitCode })
  })
  const name = file.split(/[\\/]/).pop() ?? file
  return { id, title: name.replace(/\.exe$/i, '') }
}

export function writeTerminal(id: number, data: string): void {
  terminals.get(id)?.write(data)
}

export function resizeTerminal(id: number, cols: number, rows: number): void {
  const terminal = terminals.get(id)
  if (!terminal || !Number.isFinite(cols) || !Number.isFinite(rows)) return
  try {
    terminal.resize(Math.max(2, Math.floor(cols)), Math.max(1, Math.floor(rows)))
  } catch {
    // The shell may have just exited.
  }
}

export function killTerminal(id: number): void {
  const terminal = terminals.get(id)
  if (!terminal) return
  terminals.delete(id)
  try {
    terminal.kill()
  } catch {
    // Already gone.
  }
}

export function killAllTerminals(): void {
  for (const id of [...terminals.keys()]) killTerminal(id)
}
