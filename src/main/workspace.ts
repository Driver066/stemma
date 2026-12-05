import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'
import path from 'node:path'
import type { DirEntry, FileContent, WriteResult } from '../shared/api'

/** Files larger than this are not opened in the editor. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024

/** Folders that are never shown in the file tree. */
const HIDDEN_DIRS = new Set(['node_modules', '__pycache__'])

export class WorkspaceError extends Error {
  constructor(
    public readonly code: 'outside-workspace' | 'too-large' | 'binary' | 'not-found',
    message: string
  ) {
    super(message)
    this.name = 'WorkspaceError'
  }
}

/**
 * Resolves a workspace-relative path to an absolute one and guarantees that
 * the result stays inside the workspace, including after symlinks are followed.
 */
export async function resolveInside(root: string, relPath: string): Promise<string> {
  const realRoot = await fs.realpath(root)
  const target = path.resolve(realRoot, relPath)
  assertInside(realRoot, target)

  // Follow symlinks on the deepest part of the path that exists, so that a
  // link pointing out of the workspace cannot be used to escape it.
  let existing = target
  for (;;) {
    try {
      const real = await fs.realpath(existing)
      assertInside(realRoot, real)
      return path.join(real, path.relative(existing, target))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      const parent = path.dirname(existing)
      if (parent === existing) throw error
      existing = parent
    }
  }
}

function assertInside(realRoot: string, target: string): void {
  const relative = path.relative(realRoot, target)
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new WorkspaceError('outside-workspace', 'Path is outside the workspace')
  }
}

function toPosix(relPath: string): string {
  return relPath.split(path.sep).join('/')
}

/** Lists a folder: folders first, then files, each group sorted by name. */
export async function listDir(root: string, relDir: string): Promise<DirEntry[]> {
  const realRoot = await fs.realpath(root)
  const dir = await resolveInside(root, relDir)
  const dirents = await fs.readdir(dir, { withFileTypes: true })

  const entries: DirEntry[] = []
  for (const dirent of dirents) {
    if (dirent.name.startsWith('.')) continue
    const absolute = path.join(dir, dirent.name)
    let isDir = dirent.isDirectory()
    if (dirent.isSymbolicLink()) {
      try {
        isDir = (await fs.stat(absolute)).isDirectory()
      } catch {
        continue // broken link
      }
    } else if (!isDir && !dirent.isFile()) {
      continue // sockets, devices and the like
    }
    if (isDir && HIDDEN_DIRS.has(dirent.name)) continue
    entries.push({
      name: dirent.name,
      path: toPosix(path.relative(realRoot, absolute)),
      kind: isDir ? 'dir' : 'file'
    })
  }

  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return entries.sort((a, b) =>
    a.kind === b.kind ? collator.compare(a.name, b.name) : a.kind === 'dir' ? -1 : 1
  )
}

/** Reads a text file. Refuses files that are too large or look binary. */
export async function readTextFile(root: string, relPath: string): Promise<FileContent> {
  const file = await resolveInside(root, relPath)
  let stat
  try {
    stat = await fs.stat(file)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new WorkspaceError('not-found', 'File not found')
    }
    throw error
  }
  if (stat.size > MAX_FILE_BYTES) {
    throw new WorkspaceError('too-large', 'File is too large to open')
  }
  const buffer = await fs.readFile(file)
  if (buffer.includes(0)) {
    throw new WorkspaceError('binary', 'File is not a text file')
  }
  return { content: buffer.toString('utf8'), mtimeMs: stat.mtimeMs }
}

/**
 * Writes a text file. If `expectedMtimeMs` is given and the file on disk has a
 * different modification time, nothing is written and a conflict is reported.
 */
export async function writeTextFile(
  root: string,
  relPath: string,
  content: string,
  expectedMtimeMs?: number
): Promise<WriteResult> {
  const file = await resolveInside(root, relPath)

  // Permissions of the file being replaced, so that for example a script
  // stays executable and a private file stays private.
  let mode: number | undefined
  try {
    const current = await fs.stat(file)
    if (expectedMtimeMs !== undefined && current.mtimeMs !== expectedMtimeMs) {
      return { ok: false, reason: 'conflict', mtimeMs: current.mtimeMs }
    }
    mode = current.mode & 0o777
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }

  // Write to a temporary file first so that a crash cannot leave a
  // half-written file. The name is unpredictable and the file is created
  // exclusively: if anything already exists at that path, including a link
  // that points elsewhere, the write fails instead of following it.
  const temp = `${file}.${randomBytes(6).toString('hex')}.stemma-tmp`
  let handle: FileHandle | undefined
  let created = false
  try {
    handle = await fs.open(temp, 'wx', mode ?? 0o666)
    created = true
    await handle.writeFile(content, 'utf8')
    // The mode given to open() is reduced by the umask, so set it again.
    if (mode !== undefined) await handle.chmod(mode)
    await handle.close()
    handle = undefined
    await fs.rename(temp, file)
  } catch (error) {
    await handle?.close().catch(() => undefined)
    if (created) await fs.rm(temp, { force: true })
    throw error
  }
  const stat = await fs.stat(file)
  return { ok: true, mtimeMs: stat.mtimeMs }
}
