import { randomBytes } from 'node:crypto'
import { promises as fs } from 'node:fs'
import type { FileHandle } from 'node:fs/promises'
import path from 'node:path'
import type { DirEntry, EntryKind, FileContent, WriteResult } from '../shared/api'
import { isValidName, splitExtension } from '../shared/paths'

/** Files larger than this are not opened in the editor. */
export const MAX_FILE_BYTES = 5 * 1024 * 1024

/** Folders that are never shown in the file tree. */
const HIDDEN_DIRS = new Set(['node_modules', '__pycache__'])

/** Suffix of the temporary files that saving creates next to the real file. */
const TEMP_SUFFIX = '.stemma-tmp'

export type WorkspaceErrorCode =
  | 'outside-workspace'
  | 'too-large'
  | 'binary'
  | 'not-found'
  | 'exists'
  | 'invalid-name'
  | 'into-itself'

export class WorkspaceError extends Error {
  constructor(
    public readonly code: WorkspaceErrorCode,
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
      // ENOTDIR: a file sits where the path expects a folder.
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'ENOENT' && code !== 'ENOTDIR') throw error
      const parent = path.dirname(existing)
      if (parent === existing) throw error
      existing = parent
    }
  }
}

/** True if `target` is `folder` or inside it, by their paths alone. */
export function isInsideFolder(folder: string, target: string): boolean {
  const relative = path.relative(path.resolve(folder), path.resolve(target))
  return relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative)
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

/**
 * True for paths the file tree never shows: hidden files and folders, a few
 * tool folders, and the temporary files that saving creates.
 */
export function isHiddenPath(relPath: string): boolean {
  if (relPath.endsWith(TEMP_SUFFIX)) return true
  return relPath
    .split(/[\\/]/)
    .some((segment) => segment.startsWith('.') || HIDDEN_DIRS.has(segment))
}

/**
 * Resolves the path of a file or folder that is about to be created, renamed,
 * moved or deleted. Only the containing folder is followed through symlinks,
 * so the operation acts on the entry itself and never on what a link points to.
 */
async function resolveEntry(root: string, relPath: string): Promise<string> {
  const name = path.posix.basename(relPath)
  if (!isValidName(name)) {
    throw new WorkspaceError('invalid-name', 'This name cannot be used')
  }
  const parent = await resolveInside(root, path.posix.dirname(relPath))
  return path.join(parent, name)
}

async function lstatOrNull(target: string) {
  try {
    return await fs.lstat(target)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null
    throw error
  }
}

/** Creates an empty file or a folder. Never replaces something that exists. */
export async function createEntry(root: string, relPath: string, kind: EntryKind): Promise<void> {
  const target = await resolveEntry(root, relPath)
  try {
    if (kind === 'dir') {
      await fs.mkdir(target)
    } else {
      // 'wx' fails if anything is already there, including a dangling link.
      await (await fs.open(target, 'wx')).close()
    }
  } catch (error) {
    throw translateFsError(error)
  }
}

/** Copy beside the original. Exclusive creation also handles concurrent copies. */
export async function duplicateFile(root: string, file: string, suffix: string): Promise<string> {
  const source = await resolveInside(root, file)
  const name = path.posix.basename(file)
  const { stem, extension } = /\.excalidraw\.md$/i.test(name)
    ? { stem: name.slice(0, -14), extension: name.slice(-14) }
    : splitExtension(name)
  if (!(await fs.stat(source)).isFile()) throw new Error('Expected a file')
  for (let i = 1; ; i++) {
    const copy = path.posix.join(path.posix.dirname(file), `${stem} ${suffix}${i === 1 ? '' : ' ' + i}${extension}`)
    const target = await resolveEntry(root, copy)
    try {
      await fs.copyFile(source, target, fs.constants.COPYFILE_EXCL)
      return copy
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw translateFsError(error)
    }
  }
}

/**
 * Creates a file with the given bytes, and the folders it needs. Never
 * replaces something that exists.
 */
export async function createBinaryFile(root: string, relPath: string, data: Uint8Array): Promise<void> {
  const target = await resolveEntry(root, relPath)
  try {
    await fs.mkdir(path.dirname(target), { recursive: true })
    // The folders just made must still be inside the workspace.
    await resolveInside(root, path.posix.dirname(relPath))
    const handle = await fs.open(target, 'wx')
    try {
      await handle.writeFile(data)
    } finally {
      await handle.close()
    }
  } catch (error) {
    if (error instanceof WorkspaceError) throw error
    throw translateFsError(error)
  }
}

/** Renames or moves a file or folder. Never replaces something that exists. */
export async function moveEntry(root: string, relFrom: string, relTo: string): Promise<void> {
  const from = await resolveEntry(root, relFrom)
  const to = await resolveEntry(root, relTo)
  if (from === to) return

  const source = await lstatOrNull(from)
  if (!source) throw new WorkspaceError('not-found', 'File not found')
  const existing = await lstatOrNull(to)
  // On a file system that ignores case, "Notes.md" and "notes.md" are the
  // same file, and changing only the case is a rename, not a collision.
  const sameEntry =
    existing !== null && existing.ino === source.ino && existing.dev === source.dev
  if (sameEntry) {
    await renameRetrying(from, to).catch((error: unknown) => {
      throw translateFsError(error)
    })
    return
  }
  if (!path.relative(from, to).startsWith('..')) {
    throw new WorkspaceError('into-itself', 'A folder cannot be moved into itself')
  }

  // rename() replaces whatever is at the destination, and a check beforehand
  // would leave a gap in which another move or another program could put
  // something there. So the destination is first claimed with an empty
  // placeholder, which fails if anything exists, and the rename then replaces
  // only that placeholder.
  const placeholder = await claimDestination(to, source.isDirectory())
  try {
    await renameRetrying(from, to)
  } catch (error) {
    await placeholder.release()
    throw translateFsError(error)
  }
}

/**
 * fs.rename, tried again for a moment on Windows when the file is busy:
 * there a program that has either file open for a moment, such as a virus
 * scanner, an indexer or the app reading a note, makes the rename fail.
 */
async function renameRetrying(from: string, to: string): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.rename(from, to)
      return
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code
      const busy = code === 'EPERM' || code === 'EACCES' || code === 'EBUSY'
      if (process.platform !== 'win32' || !busy || attempt === 5) throw error
      await new Promise((resolve) => setTimeout(resolve, 40 * attempt))
    }
  }
}

/**
 * Creates an empty placeholder at `target`, failing if anything is there.
 * `release` removes the placeholder again if it is still empty.
 */
async function claimDestination(
  target: string,
  isDirectory: boolean
): Promise<{ release(): Promise<void> }> {
  try {
    if (!isDirectory) {
      await (await fs.open(target, 'wx')).close()
      return {
        async release() {
          const stat = await lstatOrNull(target)
          if (stat?.isFile() && stat.size === 0) await fs.rm(target, { force: true })
        }
      }
    }
    // Windows refuses to rename a folder onto an existing one, so there the
    // rename itself is the guard and a placeholder would only get in the way.
    if (process.platform === 'win32') {
      if (await lstatOrNull(target)) throw Object.assign(new Error('exists'), { code: 'EEXIST' })
      return { release: async () => undefined }
    }
    await fs.mkdir(target)
    // rmdir only removes an empty folder, which is exactly the placeholder.
    return { release: () => fs.rmdir(target).catch(() => undefined) }
  } catch (error) {
    throw translateFsError(error)
  }
}

/** The absolute path of an existing entry, for handing to the system (trash, reveal). */
export async function resolveExistingEntry(root: string, relPath: string): Promise<string> {
  const target = await resolveEntry(root, relPath)
  if (!(await lstatOrNull(target))) throw new WorkspaceError('not-found', 'File not found')
  return target
}

function translateFsError(error: unknown): unknown {
  const code = (error as NodeJS.ErrnoException).code
  if (code === 'EEXIST' || code === 'ENOTEMPTY') {
    return new WorkspaceError('exists', 'Something with that name already exists')
  }
  if (code === 'ENOENT' || code === 'ENOTDIR') {
    return new WorkspaceError('not-found', 'File not found')
  }
  return error
}

/** Lists a folder: folders first, then files, each group sorted by name. */
export async function listDir(root: string, relDir: string): Promise<DirEntry[]> {
  const realRoot = await fs.realpath(root)
  const dir = await resolveInside(root, relDir)
  const dirents = await fs.readdir(dir, { withFileTypes: true })

  const entries: DirEntry[] = []
  for (const dirent of dirents) {
    if (dirent.name.startsWith('.') || dirent.name.endsWith(TEMP_SUFFIX)) continue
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
    throw translateFsError(error)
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

/** The modification time of a file, or null if it does not exist. */
export async function fileMtime(root: string, relPath: string): Promise<number | null> {
  const file = await resolveInside(root, relPath)
  try {
    return (await fs.stat(file)).mtimeMs
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code
    if (code === 'ENOENT' || code === 'ENOTDIR') return null
    throw error
  }
}

/**
 * Writes a text file, or a file of bytes such as a PDF with new marks. If `expectedMtimeMs` is given and the file on disk has a
 * different modification time, nothing is written and a conflict is reported.
 */
export async function writeTextFile(
  root: string,
  relPath: string,
  content: string | Uint8Array,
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
    // The file was open in the editor and has since been deleted or moved
    // away. Writing would quietly bring it back, so report it instead.
    if (expectedMtimeMs !== undefined) return { ok: false, reason: 'conflict', mtimeMs: 0 }
  }

  // Write to a temporary file first so that a crash cannot leave a
  // half-written file. The name is unpredictable and the file is created
  // exclusively: if anything already exists at that path, including a link
  // that points elsewhere, the write fails instead of following it.
  const temp = `${file}.${randomBytes(6).toString('hex')}${TEMP_SUFFIX}`
  let handle: FileHandle | undefined
  let created = false
  try {
    handle = await fs.open(temp, 'wx', mode ?? 0o666)
    created = true
    await (typeof content === 'string' ? handle.writeFile(content, 'utf8') : handle.writeFile(content))
    // The mode given to open() is reduced by the umask, so set it again.
    if (mode !== undefined) await handle.chmod(mode)
    await handle.close()
    handle = undefined
    await renameRetrying(temp, file)
  } catch (error) {
    await handle?.close().catch(() => undefined)
    if (created) await fs.rm(temp, { force: true })
    throw error
  }
  const stat = await fs.stat(file)
  return { ok: true, mtimeMs: stat.mtimeMs }
}
