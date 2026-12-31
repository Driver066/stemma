import { isDrawing, isObsidianDrawing } from '../../../shared/drawing'
import { isImage, isStructureFile } from '../../../shared/links'
import { createChannel } from '../events'
import { diskChanges } from '../fileOps'

/**
 * The files of the open workspace, kept at hand so that links can be
 * resolved and completed as the user types. The list follows changes on
 * disk a moment after they happen.
 */

let files: string[] = []
let known = new Set<string>()
/** Counts reloads, so that an answer that arrives late is dropped. */
let generation = 0
let hasWorkspace = false
let timer: ReturnType<typeof setTimeout> | undefined

/** Published after the list of files changed, or a picture or PDF changed on disk. */
export const fileListChanges = createChannel<void>()

/** Counts the changes of each picture, structure file, drawing and PDF seen on disk, so that a changed one is loaded again. */
const versions = new Map<string, number>()
let epoch = 0

/** A number that changes whenever the file at `path` may have changed. */
export function fileVersion(path: string): number {
  return epoch * 1000 + (versions.get(path) ?? 0)
}

/** Every file of the workspace that the file tree shows, as workspace-relative paths. */
export function workspaceFiles(): readonly string[] {
  return files
}

async function reload(): Promise<void> {
  const run = ++generation
  const next = hasWorkspace ? await window.stemma.fs.files().catch(() => null) : []
  if (run !== generation || next === null) return
  const changed = next.length !== files.length || next.some((file, index) => file !== files[index])
  if (!changed) return
  files = next
  known = new Set(next)
  fileListChanges.publish()
}

/** Starts over for another workspace, or none. */
export function resetFiles(workspaceOpen: boolean): void {
  hasWorkspace = workspaceOpen
  // Another folder's files may have the same paths: pictures made of this one's are not shown for them.
  epoch++
  clearTimeout(timer)
  void reload()
}

/**
 * Takes the list of files as given, for a page that has no workspace of its
 * own to watch, such as the one a PDF is printed from.
 */
export function takeFileList(next: string[]): void {
  files = next
  known = new Set(next)
}

/** Whether `path` is in the list of files. */
export function fileExists(path: string): boolean {
  return known.has(path)
}

/** Reloads the list now; resolves when it is up to date. */
export function refreshFiles(): Promise<void> {
  clearTimeout(timer)
  return reload()
}

diskChanges.subscribe((paths) => {
  if (!hasWorkspace) return
  // Structure files and drawings too, which notes show as pictures.
  const pictures = paths.filter((path) => path === '' || isImage(path) || isStructureFile(path) || isDrawing(path) || /\.pdf$/i.test(path))
  if (pictures.length > 0) {
    for (const path of pictures) {
      if (path === '') epoch++
      else versions.set(path, (versions.get(path) ?? 0) + 1)
    }
    // Obsidian's drawings show pictures of the vault, which are drawn into their pictures.
    if (pictures.some((path) => isImage(path))) {
      for (const file of files) if (isObsidianDrawing(file)) versions.set(file, (versions.get(file) ?? 0) + 1)
    }
    fileListChanges.publish()
  }
  // Saving a file that is already listed changes nothing in the list. A
  // change to an unknown path, a folder or everything ('') may.
  const mayChangeList = async (): Promise<boolean> => {
    if (paths.some((path) => path === '' || !known.has(path))) return true
    const times = await Promise.all(paths.map((path) => window.stemma.fs.mtime(path).catch(() => null)))
    return times.some((time) => time === null)
  }
  void mayChangeList().then((may) => {
    if (!may) return
    clearTimeout(timer)
    timer = setTimeout(() => void reload(), 250)
  })
})
