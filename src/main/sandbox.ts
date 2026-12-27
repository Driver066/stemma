import { promises as fs, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { isInsideFolder } from './workspace'

/**
 * The sandbox: a folder of sample notes, code and files, one subfolder per
 * feature, copied from the app into a temporary folder when it is opened
 * and deleted when it is left, so that features can be tried without
 * touching the user's own files.
 *
 * Each sandbox lives in a folder of its own in the system's temporary
 * folder, `stemma-sandbox-<random>`, which holds a marker file with the
 * process id of the app that made it and, inside it, the workspace folder
 * itself, named for the title bar. A sandbox left behind by an app that
 * did not quit cleanly is deleted the next time the app starts.
 */

/** Begins the name of the folder each sandbox is made in. */
const PREFIX = 'stemma-sandbox-'

/** The marker in that folder, holding the process id of the app that made it. */
const MARKER = 'stemma-sandbox.json'

/** The languages the sandbox is written in. Any other uses English. */
export type SandboxLanguage = 'en' | 'zh-CN'

export function sandboxLanguage(locale: string): SandboxLanguage {
  return locale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
}

/** The name of the workspace folder, which the title bar shows. */
const FOLDER_NAME: Record<SandboxLanguage, string> = {
  en: 'Stemma Sandbox',
  'zh-CN': 'Stemma 测试沙盒'
}

/** The note that opens first, which says what the sandbox holds. */
export const START_NOTE: Record<SandboxLanguage, string> = {
  en: 'Start here.md',
  'zh-CN': '从这里开始.md'
}

/** The note that lists the exercises in the order to do them. */
export const LEARNING_PATH: Record<SandboxLanguage, string> = {
  en: 'Learning path.md',
  'zh-CN': '学习路线.md'
}

// A language change while practising must not change the names in the existing copy.
export function sandboxStart(root: string, start: unknown): string {
  const language = path.basename(root) === FOLDER_NAME['zh-CN'] ? 'zh-CN' : 'en'
  return (start === 'learning-path' ? LEARNING_PATH : START_NOTE)[language]
}

/** Always make a fresh directory so an earlier copy or another project is never overwritten. */
export async function copySandbox(root: string, destination: string): Promise<string> {
  const [source, parent] = await Promise.all([fs.realpath(root), fs.realpath(destination)])
  // Reject aliases before creating anything. The holder is deleted along with the workspace.
  if (isInsideFolder(isSandbox(source) ? path.dirname(source) : source, parent)) {
    throw new Error('Choose a folder outside the sandbox.')
  }
  const copy = await fs.mkdtemp(path.join(parent, path.basename(source) + ' - '))
  // fs.cp normally makes relative links absolute, pointing back into the temporary
  // directory. Recreate links without traversing them, including dangling links.
  const filter = async (from: string, to: string): Promise<boolean> => {
    if (!(await fs.lstat(from)).isSymbolicLink()) return true
    const link = await fs.readlink(from)
    const target = path.resolve(path.dirname(from), link)
    // Outside the sandbox, keep the original target even when the new parent
    // is different. The default non-dereferencing copy already does this.
    if (!isInsideFolder(source, target)) return true
    const mapped = path.join(copy, path.relative(source, target))
    const folder = path.dirname(to)
    const relative = path.resolve(folder, link) === mapped ? link : path.relative(folder, mapped) || '.'
    // Windows distinguishes directory links. Like fs.cp, only inspect the type.
    const directory = process.platform === 'win32' && await fs.stat(from).then((stat) => stat.isDirectory(), () => false)
    await fs.symlink(relative, to, directory ? 'dir' : 'file')
    return false
  }
  try {
    // The destination itself already exists. Fail on any collision inside it.
    for (const name of await fs.readdir(source)) {
      await fs.cp(path.join(source, name), path.join(copy, name), { recursive: true, force: false, errorOnExist: true, filter })
    }
    return copy
  } catch (error) {
    await fs.rm(copy, { recursive: true, force: true }).catch(() => {})
    throw error
  }
}

export interface SandboxOptions {
  /** Where the sample files are, with a folder per language. */
  source: string
  /** Where sandboxes are made. The system's temporary folder by default. */
  temp?: string
}

/**
 * Copies the samples in `language` into a new temporary folder and returns
 * the workspace folder in it, with symlinks resolved so that its path is
 * the one that programs run in it report.
 */
export async function createSandbox(language: SandboxLanguage, options: SandboxOptions): Promise<string> {
  const temp = options.temp ?? os.tmpdir()
  const holder = await fs.realpath(await fs.mkdtemp(path.join(temp, PREFIX)))
  await fs.writeFile(path.join(holder, MARKER), JSON.stringify({ pid: process.pid }), 'utf8')
  const root = path.join(holder, FOLDER_NAME[language])
  await fs.cp(path.join(options.source, language), root, { recursive: true })
  return root
}

/** True if `root` is the workspace folder of a sandbox. */
export function isSandbox(root: string | null): boolean {
  if (root === null) return false
  const holder = path.dirname(root)
  return path.basename(holder).startsWith(PREFIX) && hasMarker(holder)
}

function hasMarker(holder: string): boolean {
  try {
    readFileSync(path.join(holder, MARKER), 'utf8')
    return true
  } catch {
    return false
  }
}

/**
 * Deletes the sandbox whose workspace folder is `root`, and nothing else:
 * a folder that is not a sandbox is left alone. Synchronous, so that it
 * also finishes while the app quits.
 */
export function removeSandbox(root: string): void {
  if (!isSandbox(root)) return
  try {
    rmSync(path.dirname(root), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
  } catch (error) {
    // A program started in it may still hold a file open on Windows. The
    // next start of the app deletes what is left.
    console.error('Could not delete the sandbox', root, error)
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as NodeJS.ErrnoException).code === 'EPERM'
  }
}

/**
 * Deletes the sandboxes that apps no longer running left behind, and
 * returns the workspace folders they held, whose file history is to go
 * too. Those of another copy of the app that is still open are kept.
 */
export function removeLeftSandboxes(folder: string = os.tmpdir()): string[] {
  const removed: string[] = []
  let temp: string
  let names: string[]
  try {
    // As sandboxes are made, so that the paths match their history's.
    temp = realpathSync(folder)
    names = readdirSync(temp)
  } catch {
    return removed
  }
  for (const name of names) {
    if (!name.startsWith(PREFIX)) continue
    const holder = path.join(temp, name)
    let pid: unknown
    try {
      pid = (JSON.parse(readFileSync(path.join(holder, MARKER), 'utf8')) as { pid?: unknown }).pid
    } catch {
      // Not made by Stemma, or made so recently that the marker is not written yet.
      continue
    }
    if (typeof pid === 'number' && (pid === process.pid || isRunning(pid))) continue
    try {
      const roots = readdirSync(holder, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => path.join(holder, entry.name))
      rmSync(holder, { recursive: true, force: true })
      removed.push(...roots)
    } catch {
      // Tried again at the next start.
    }
  }
  return removed
}
