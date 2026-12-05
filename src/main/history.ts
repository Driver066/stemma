import { createHash } from 'node:crypto'
import { promises as fs, rmSync } from 'node:fs'
import path from 'node:path'
import type { HistoryFile, Snapshot } from '../shared/api'

/**
 * Snapshots of text files as they were saved, so that text that was deleted
 * or overwritten can be found again, as in Obsidian's File recovery.
 *
 * Each workspace has a folder of its own in the app's data, and each file a
 * folder in that, named by hashes so that no path of the workspace shows.
 * A file's folder holds `path.txt`, the file's path, and one snapshot per
 * file, named by the time it was taken in milliseconds.
 */

export interface HistoryOptions {
  /** The folder all workspaces' history goes in. */
  folder: string
  /** A new snapshot is taken at most this often while a file is edited. */
  intervalMs: number
  /** Snapshots older than this are deleted. */
  keepMs: number
  /** At most this many snapshots are kept of a file. */
  keepCount: number
}

export const DEFAULT_HISTORY = { intervalMs: 5 * 60_000, keepMs: 14 * 24 * 60 * 60_000, keepCount: 100 } as const

/** The largest file that is kept in the history. */
const MAX_SNAPSHOT_BYTES = 2 * 1024 * 1024

export type { HistoryFile, Snapshot }

const hash = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 24)

export class FileHistory {
  constructor(private readonly options: HistoryOptions) {}

  /** Deletes every snapshot of the workspace at `root`, such as a sandbox that is gone. Synchronous, for quitting. */
  forget(root: string): void {
    rmSync(path.join(this.options.folder, hash(path.resolve(root))), { recursive: true, force: true })
  }

  private fileFolder(root: string, relPath: string): string {
    return path.join(this.options.folder, hash(path.resolve(root)), hash(relPath))
  }

  private async times(folder: string): Promise<number[]> {
    let names: string[]
    try {
      names = await fs.readdir(folder)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    return names
      .map((name) => /^(\d+)\.txt$/.exec(name))
      .filter((match): match is RegExpExecArray => match !== null)
      .map((match) => Number(match[1]))
      .sort((a, b) => b - a)
  }

  /**
   * Before a file is written: if it has no snapshot yet, keeps the text it
   * has now, so that the first save of a session can be undone too.
   * `current` reads the file's text and when it was last changed, or gives
   * null if there is no file.
   */
  async beforeWrite(
    root: string,
    relPath: string,
    current: () => Promise<{ text: string; time: number } | null>,
    now = Date.now()
  ): Promise<void> {
    const folder = this.fileFolder(root, relPath)
    if ((await this.times(folder)).length > 0) return
    const before = await current().catch(() => null)
    if (before === null || before.text.length > MAX_SNAPSHOT_BYTES || !Number.isFinite(before.time)) return
    // Named as taken just before the save that follows, in a stretch of its own, so
    // that it is kept as long as any snapshot taken now; its modification time
    // says when the text was last changed.
    const time = now - this.options.intervalMs
    const changed = Math.min(Math.round(before.time), time)
    await fs.mkdir(folder, { recursive: true })
    await fs.writeFile(path.join(folder, 'path.txt'), relPath)
    const file = path.join(folder, `${time}.txt`)
    await fs.writeFile(file, before.text)
    await fs.utimes(file, changed / 1000, changed / 1000)
  }

  /**
   * Records `content` as saved now. A save within `intervalMs` of the start
   * of the newest snapshot replaces its text, so that a file has one
   * snapshot for each stretch of editing.
   */
  async record(root: string, relPath: string, content: string, now = Date.now()): Promise<void> {
    if (content.length > MAX_SNAPSHOT_BYTES) return
    const folder = this.fileFolder(root, relPath)
    const times = await this.times(folder)
    await fs.mkdir(folder, { recursive: true })
    await fs.writeFile(path.join(folder, 'path.txt'), relPath)
    const latest = times[0]
    let name = now
    if (latest !== undefined) {
      const last = await fs.readFile(path.join(folder, `${latest}.txt`), 'utf8').catch(() => null)
      if (last === content) return
      // The text kept from before the session is never replaced.
      if (now - latest < this.options.intervalMs && times.length > 1) name = latest
    }
    await fs.writeFile(path.join(folder, `${name}.txt`), content)
    await this.prune(folder, name === now ? [now, ...times] : times, now)
  }

  private async prune(folder: string, times: number[], now: number): Promise<void> {
    const old = times.filter((time, index) => index >= this.options.keepCount || now - time > this.options.keepMs)
    await Promise.all(old.map((time) => fs.rm(path.join(folder, `${time}.txt`), { force: true })))
  }

  /** The snapshots of a file, newest first. */
  async list(root: string, relPath: string): Promise<Snapshot[]> {
    const folder = this.fileFolder(root, relPath)
    const times = await this.times(folder)
    const snapshots: Snapshot[] = []
    for (const time of times) {
      try {
        const file = path.join(folder, `${time}.txt`)
        const [text, stat] = await Promise.all([fs.readFile(file, 'utf8'), fs.stat(file)])
        snapshots.push({ time, savedAt: Math.round(stat.mtimeMs), size: text.length })
      } catch {
        // Pruned meanwhile.
      }
    }
    return snapshots
  }

  /** Every file of the workspace that has snapshots, with its newest, newest first. */
  async files(root: string): Promise<HistoryFile[]> {
    const workspace = path.join(this.options.folder, hash(path.resolve(root)))
    let names: string[]
    try {
      names = await fs.readdir(workspace)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
      throw error
    }
    const found = await Promise.all(
      names.map(async (name): Promise<HistoryFile | null> => {
        const folder = path.join(workspace, name)
        const relPath = await fs.readFile(path.join(folder, 'path.txt'), 'utf8').catch(() => null)
        // A folder left from a path that is now another file's would name it twice.
        if (relPath === null || hash(relPath) !== name) return null
        const latest = (await this.times(folder))[0]
        return latest === undefined ? null : { path: relPath, latest }
      })
    )
    return found.filter((file): file is HistoryFile => file !== null).sort((a, b) => b.latest - a.latest)
  }

  async read(root: string, relPath: string, time: number): Promise<string> {
    if (!Number.isSafeInteger(time) || time < 0) throw new Error('No such snapshot')
    return fs.readFile(path.join(this.fileFolder(root, relPath), `${time}.txt`), 'utf8')
  }

  /** Moves a file's history along when the file is renamed or moved. */
  async move(root: string, from: string, to: string): Promise<void> {
    const source = this.fileFolder(root, from)
    const target = this.fileFolder(root, to)
    try {
      await fs.rm(target, { recursive: true, force: true })
      await fs.rename(source, target)
      await fs.writeFile(path.join(target, 'path.txt'), to)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}
