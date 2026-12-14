import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { RecoveredFile } from '../shared/api'

/**
 * Keeps the edits that are not saved yet, so that a crash or a forced quit
 * does not lose them, as Fresh's and VS Code's "hot exit" do.
 *
 * Each window's page sends the text of its unsaved documents every few
 * seconds, and it goes to a file of the page's own, named by its session,
 * in a folder for the workspace in the app's data. A window that closes or
 * leaves its folder normally deletes its file. A file still there when the
 * folder is opened again was left by a window that ended without closing,
 * and its edits are offered back.
 */

export type { RecoveredFile }

/** What a session's file holds. */
interface SessionFile {
  /** The workspace, to be sure the file is about it. */
  root: string
  /** When it was written, in milliseconds. */
  time: number
  files: RecoveredFile[]
}

/** Edits left by sessions that are over. */
export interface Leftovers {
  /** The sessions they come from, to forget once they are restored or given up. */
  sessions: string[]
  /** For each file, the latest edits any of them kept. */
  files: RecoveredFile[]
}

/** How long edits that nobody came back for are kept. */
export const KEEP_MS = 30 * 24 * 60 * 60_000

const hash = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 24)

/** A session's name, as it may appear in a file name. */
const SESSION = /^[A-Za-z0-9-]{1,64}$/

export class RecoveryStore {
  /** The writes and deletions of each session's file, one after another. */
  private readonly chains = new Map<string, Promise<void>>()

  constructor(private readonly folder: string) {}

  private workspaceFolder(root: string): string {
    return path.join(this.folder, hash(path.resolve(root)))
  }

  private fileOf(root: string, session: string): string {
    if (!SESSION.test(session)) throw new Error(`Not a session: ${session}`)
    return path.join(this.workspaceFolder(root), `${session}.json`)
  }

  /** Runs `task` on the session's file once what was asked of it before is done. */
  private queue(file: string, task: () => Promise<void>): Promise<void> {
    const next = (this.chains.get(file) ?? Promise.resolve()).then(task, task)
    const settled = next.catch(() => undefined)
    this.chains.set(file, settled)
    void settled.then(() => {
      if (this.chains.get(file) === settled) this.chains.delete(file)
    })
    return next
  }

  /**
   * Keeps `files`, the unsaved edits of the session in the workspace `root`,
   * in place of those it kept before. None deletes its file.
   */
  keep(root: string, session: string, files: readonly RecoveredFile[], now = Date.now()): Promise<void> {
    const file = this.fileOf(root, session)
    if (files.length === 0) return this.queue(file, () => fs.rm(file, { force: true }))
    const content: SessionFile = { root: path.resolve(root), time: now, files: [...files] }
    return this.queue(file, async () => {
      await fs.mkdir(path.dirname(file), { recursive: true })
      // Written beside it first, so that a crash while writing leaves the last whole version.
      const partial = `${file}.partial`
      await fs.writeFile(partial, JSON.stringify(content), 'utf8')
      await fs.rename(partial, file)
    })
  }

  /** Deletes what the session kept, as it ends normally. */
  end(root: string, session: string): Promise<void> {
    const file = this.fileOf(root, session)
    return this.queue(file, () => fs.rm(file, { force: true }))
  }

  /** The sessions' files in the workspace's folder, but for those of the sessions `live`. */
  private async others(root: string, live: ReadonlySet<string>): Promise<string[]> {
    let names: string[]
    try {
      names = await fs.readdir(this.workspaceFolder(root))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    return names
      .map((name) => /^(.+)\.json$/.exec(name)?.[1])
      .filter((session): session is string => session !== undefined && SESSION.test(session) && !live.has(session))
  }

  /** The edits kept in the workspace `root` by sessions that ended without closing, all but `live`. */
  async leftovers(root: string, live: ReadonlySet<string>): Promise<Leftovers> {
    const sessions = await this.others(root, live)
    const latest = new Map<string, RecoveredFile>()
    const read: string[] = []
    for (const session of sessions) {
      const content = await readSession(this.fileOf(root, session))
      read.push(session)
      if (!content || content.root !== path.resolve(root)) continue
      for (const file of content.files) {
        const before = latest.get(file.path)
        if (!before || before.time < file.time) latest.set(file.path, file)
      }
    }
    const files = [...latest.values()].sort((a, b) => a.path.localeCompare(b.path))
    return { sessions: read, files }
  }

  /** Deletes what the `sessions` kept in the workspace `root`. */
  async forget(root: string, sessions: readonly string[]): Promise<void> {
    await Promise.all(sessions.map((session) => this.end(root, session)))
  }

  /** Deletes the files of every workspace that were last written more than `maxAgeMs` ago. */
  async prune(maxAgeMs = KEEP_MS, now = Date.now()): Promise<void> {
    let folders: string[]
    try {
      folders = await fs.readdir(this.folder)
    } catch {
      return
    }
    for (const name of folders) {
      const folder = path.join(this.folder, name)
      let files: string[]
      try {
        files = await fs.readdir(folder)
      } catch {
        continue
      }
      let left = files.length
      for (const file of files) {
        const full = path.join(folder, file)
        const stat = await fs.stat(full).catch(() => null)
        if (stat && now - stat.mtimeMs > maxAgeMs) {
          await fs.rm(full, { force: true })
          left--
        }
      }
      if (left === 0) await fs.rmdir(folder).catch(() => undefined)
    }
  }
}

/** A session's file, or null if it cannot be read or is not one. */
async function readSession(file: string): Promise<SessionFile | null> {
  try {
    const content = JSON.parse(await fs.readFile(file, 'utf8')) as unknown
    if (!content || typeof content !== 'object') return null
    const { root, time, files } = content as Partial<SessionFile>
    if (typeof root !== 'string' || typeof time !== 'number' || !Array.isArray(files)) return null
    return { root, time, files: files.filter(isRecoveredFile) }
  } catch {
    return null
  }
}

/** Whether `value` is a file's edits as the page sends them. */
export function isRecoveredFile(value: unknown): value is RecoveredFile {
  if (!value || typeof value !== 'object') return false
  const file = value as Partial<RecoveredFile>
  return (
    typeof file.path === 'string' &&
    file.path !== '' &&
    typeof file.text === 'string' &&
    typeof file.time === 'number' &&
    (file.diskMtimeMs === null || typeof file.diskMtimeMs === 'number')
  )
}
