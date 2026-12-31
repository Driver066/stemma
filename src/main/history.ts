import { createHash } from 'node:crypto'
import { promises as fs, rmSync } from 'node:fs'
import type { Stats } from 'node:fs'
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

// Keep only the character counts and their disk versions. The existing
// snapshot files remain the sole source of truth, including after a restart.
const MAX_LENGTHS = 4096

export class FileHistory {
  private readonly lengths = new Map<string, { stat: Stats; length: number }>()
  private readonly writing = new Map<string, { pending: number; overlapping: boolean }>()

  constructor(private readonly options: HistoryOptions) {}

  private remember(file: string, stat: Stats, length: number): void {
    this.lengths.delete(file)
    if (this.lengths.size >= MAX_LENGTHS) this.lengths.delete(this.lengths.keys().next().value!)
    this.lengths.set(file, { stat, length })
  }

  /** Cache only after the write (and any adjustment of the timestamp) succeeded. */
  private async writeSnapshot(file: string, text: string, changed?: number): Promise<void> {
    this.lengths.delete(file)
    // If two windows write the same time slot, neither can reliably
    // associate its text with the final stat. Recount on the next list.
    const writes = this.writing.get(file) ?? { pending: 0, overlapping: false }
    this.writing.set(file, writes)
    if (++writes.pending > 1) writes.overlapping = true
    try {
      await fs.writeFile(file, text)
      if (changed !== undefined) await fs.utimes(file, changed / 1000, changed / 1000)
      const stat = await fs.stat(file).catch(() => null)
      if (stat && !writes.overlapping) this.remember(file, stat, text.length)
    } finally {
      if (--writes.pending === 0) this.writing.delete(file)
    }
  }

  /** Deletes every snapshot of the workspace at `root`, such as a sandbox that is gone. Synchronous, for quitting. */
  forget(root: string): void {
    const folder = path.join(this.options.folder, hash(path.resolve(root)))
    rmSync(folder, { recursive: true, force: true })
    for (const file of this.lengths.keys()) if (file.startsWith(folder + path.sep)) this.lengths.delete(file)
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
    await this.writeSnapshot(file, before.text, changed)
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
    await this.writeSnapshot(path.join(folder, `${name}.txt`), content)
    await this.prune(folder, name === now ? [now, ...times] : times, now)
  }

  private async prune(folder: string, times: number[], now: number): Promise<void> {
    const old = times.filter((time, index) => index >= this.options.keepCount || now - time > this.options.keepMs)
    await Promise.all(old.map((time) => {
      const file = path.join(folder, `${time}.txt`)
      this.lengths.delete(file)
      return fs.rm(file, { force: true })
    }))
  }

  private async snapshot(folder: string, time: number): Promise<Snapshot | null> {
    const file = path.join(folder, `${time}.txt`)
    try {
      const stat = await fs.stat(file)
      const known = this.lengths.get(file)
      const savedAt = Math.round(stat.mtimeMs)
      if (known && known.stat.mtimeMs === stat.mtimeMs && known.stat.ctimeMs === stat.ctimeMs &&
          known.stat.ino === stat.ino && known.stat.size === stat.size) {
        return { time, savedAt, size: known.length }
      }
      // UTF-8 byte counts can differ from the length the history displays.
      const size = (await fs.readFile(file, 'utf8')).length
      if (!this.writing.has(file) && known === this.lengths.get(file)) this.remember(file, stat, size)
      return { time, savedAt, size }
    } catch {
      // Pruned meanwhile.
      this.lengths.delete(file)
      return null
    }
  }

  /** The snapshots of a file, newest first. Bound simultaneous reads of uncached files. */
  async list(root: string, relPath: string): Promise<Snapshot[]> {
    const folder = this.fileFolder(root, relPath)
    const times = await this.times(folder)
    const snapshots: Snapshot[] = []
    const batch = 4
    for (let i = 0; i < times.length; i += batch) {
      const group = await Promise.all(times.slice(i, i + batch).map((time) => this.snapshot(folder, time)))
      for (const item of group) if (item) snapshots.push(item)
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
      for (const file of this.lengths.keys()) {
        if (file.startsWith(source + path.sep) || file.startsWith(target + path.sep)) this.lengths.delete(file)
      }
      await fs.rm(target, { recursive: true, force: true })
      await fs.rename(source, target)
      await fs.writeFile(path.join(target, 'path.txt'), to)
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
    }
  }
}
