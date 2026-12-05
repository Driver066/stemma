import { freePath } from '../../shared/links'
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

async function read(entry: FileSystemEntry): Promise<Dropped | null> {
  if (SYSTEM_FILES.has(entry.name)) return null
  if (entry.isFile) return { kind: 'file', name: entry.name, file: await fileOf(entry as FileSystemFileEntry) }
  if (entry.isDirectory) {
    const children = await Promise.all((await childrenOf(entry as FileSystemDirectoryEntry)).map(read))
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

/** Writes a dropped file or folder at `path`; resolves to the files written. */
async function write(item: Dropped, path: string): Promise<string[]> {
  if (item.kind === 'file') {
    await window.stemma.fs.createBinary(path, new Uint8Array(await item.file.arrayBuffer()))
    return [path]
  }
  await window.stemma.fs.create(path, 'dir')
  const written: string[] = [path]
  for (const child of item.children) written.push(...(await write(child, `${path}/${child.name}`)))
  return written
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
    const all = await Promise.all(
      items.map((item): Promise<Dropped | null> | Dropped | null =>
        item instanceof File ? (SYSTEM_FILES.has(item.name) ? null : { kind: 'file', name: item.name, file: item }) : read(item)
      )
    )
    const dropped = all.filter((item): item is Dropped => item !== null)
    const taken = (await window.stemma.fs.list(dir).catch(() => [])).map((entry) => entry.path)
    const written: string[] = []
    for (const item of dropped) {
      const path = freeName(dir, item.name, item.kind, [...taken, ...written])
      try {
        written.push(...(await write(item, path)))
      } catch (error) {
        notices.publish(t('links.cannotCreate', { file: path, reason: describeError(error) }))
      }
    }
    if (written.length > 0) diskChanges.publish(written)
    return written
  })()
}
