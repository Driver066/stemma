import { freePath } from '../../shared/links'
import { isValidName } from '../../shared/paths'
import { describeError } from './errors'
import { diskChanges, notices } from './fileOps'
import { t } from './i18n'

/**
 * Files and folders dragged in from Finder or another file manager, copied
 * into a folder of the workspace. The page reads what was dropped itself, as
 * it does for files dropped into a note, so the main process never copies
 * from a path the page names.
 */

/** What was dropped: a file with its contents, or a folder with what it holds. */
type Dropped = { kind: 'file'; name: string; file: File } | { kind: 'dir'; name: string; children: Dropped[] }

/** Files the system puts in folders, which nobody means to copy. */
const SYSTEM_FILES = new Set(['.DS_Store', 'Thumbs.db', 'desktop.ini'])

/**
 * Whether a dropped file or folder is left out. Names the workspace does not
 * take, such as hidden ones like `.git` or `.obsidian`, cannot be created;
 * the system's own files are not meant to be copied.
 */
function leftOut(name: string): boolean {
  return SYSTEM_FILES.has(name) || !isValidName(name)
}

/** What one import has done so far. */
interface Progress {
  /** The workspace the drop was made in. */
  root: string
  written: string[]
  /** Hidden files and folders, and others whose names cannot be used, that were not copied. */
  skipped: number
  /** Set once the workspace changed, after which nothing more is written. */
  stopped: boolean
}

/** Whether a drag carries files from outside the app. */
export function carriesFiles(transfer: DataTransfer | null): boolean {
  return transfer !== null && [...transfer.types].includes('Files')
}

function fileOf(entry: FileSystemFileEntry): Promise<File> {
  return new Promise((resolve, reject) => entry.file(resolve, reject))
}

async function childrenOf(entry: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = entry.createReader()
  const all: FileSystemEntry[] = []
  // A reader hands out a folder's entries in batches, until an empty one.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject))
    if (batch.length === 0) return all
    all.push(...batch)
  }
}

async function read(entry: FileSystemEntry, progress: Progress): Promise<Dropped | null> {
  if (leftOut(entry.name)) {
    if (!SYSTEM_FILES.has(entry.name)) progress.skipped++
    return null
  }
  if (entry.isFile) return { kind: 'file', name: entry.name, file: await fileOf(entry as FileSystemFileEntry) }
  if (entry.isDirectory) {
    const children = await Promise.all((await childrenOf(entry as FileSystemDirectoryEntry)).map((child) => read(child, progress)))
    return { kind: 'dir', name: entry.name, children: children.filter((child): child is Dropped => child !== null) }
  }
  return null
}

/** A name not taken in a folder: `notes.pdf`, then `notes 1.pdf`; folders are numbered after their whole name. */
function freeName(dir: string, name: string, kind: Dropped['kind'], taken: readonly string[]): string {
  if (kind === 'file') return freePath(dir, name, taken)
  const join = (candidate: string): string => [dir, candidate].filter(Boolean).join('/')
  const lowered = new Set(taken.map((path) => path.toLowerCase()))
  for (let count = 0; ; count++) {
    const candidate = join(count === 0 ? name : `${name} ${count}`)
    if (!lowered.has(candidate.toLowerCase())) return candidate
  }
}

/** Whether the workspace is still the one the drop was made in. */
async function sameWorkspace(progress: Progress): Promise<boolean> {
  if (!progress.stopped && (await window.stemma.workspace.current())?.root !== progress.root) {
    progress.stopped = true
    notices.publish(t('tree.importStopped'))
  }
  return !progress.stopped
}

/**
 * Writes a dropped file or folder at `path`. A file or folder in it that
 * cannot be written is said and passed over; the rest are still written.
 */
async function write(item: Dropped, path: string, progress: Progress): Promise<void> {
  if (!(await sameWorkspace(progress))) return
  try {
    if (item.kind === 'file') {
      const data = new Uint8Array(await item.file.arrayBuffer())
      if (!(await sameWorkspace(progress))) return
      await window.stemma.fs.createBinary(path, data)
    } else {
      await window.stemma.fs.create(path, 'dir')
    }
  } catch (error) {
    notices.publish(t('links.cannotCreate', { file: path, reason: describeError(error) }))
    return
  }
  progress.written.push(path)
  if (item.kind === 'dir') {
    for (const child of item.children) await write(child, `${path}/${child.name}`, progress)
  }
}

/**
 * Copies what a drop carries into `dir`, a folder of the workspace ('' for
 * its top). A name already taken there gets a number, as `notes 1.pdf`.
 * Must be called while the drop event is being handled: the browser only
 * lets the dropped items be read then.
 */
export function importDropped(transfer: DataTransfer, dir: string): Promise<string[]> {
  // A folder can only be read as an entry; a file that has none is read as it is.
  const items = [...transfer.items]
    .filter((item) => item.kind === 'file')
    .map((item) => item.webkitGetAsEntry() ?? item.getAsFile())
    .filter((item): item is FileSystemEntry | File => item !== null)
  return (async () => {
    const root = (await window.stemma.workspace.current())?.root
    if (root === undefined) return []
    const progress: Progress = { root, written: [], skipped: 0, stopped: false }
    const all = await Promise.all(
      items.map(async (item): Promise<Dropped | null> => {
        if (!(item instanceof File)) return read(item, progress)
        if (!leftOut(item.name)) return { kind: 'file', name: item.name, file: item }
        if (!SYSTEM_FILES.has(item.name)) progress.skipped++
        return null
      })
    )
    const dropped = all.filter((item): item is Dropped => item !== null)
    const taken = (await window.stemma.fs.list(dir).catch(() => [])).map((entry) => entry.path)
    for (const item of dropped) {
      await write(item, freeName(dir, item.name, item.kind, [...taken, ...progress.written]), progress)
    }
    if (progress.skipped > 0) notices.publish(t('tree.importSkipped', { count: String(progress.skipped) }))
    if (progress.written.length > 0) diskChanges.publish(progress.written)
    return progress.written
  })()
}
