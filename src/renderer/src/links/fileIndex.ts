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

/** Published after the list of files changed. */
export const fileListChanges = createChannel<void>()

/** Every file of the workspace that the file tree shows, as workspace-relative paths. */
export function workspaceFiles(): readonly string[] {
  return files
}

async function reload(): Promise<void> {
  const run = ++generation
  const next = hasWorkspace ? await window.stemma.fs.files().catch(() => null) : []
  if (run !== generation || next === null) return
  const changed = next.length !== files.length || next.some((file, index) => file !== files[index])
  files = next
  known = new Set(next)
  if (changed) fileListChanges.publish()
}

/** Starts over for another workspace, or none. */
export function resetFiles(workspaceOpen: boolean): void {
  hasWorkspace = workspaceOpen
  clearTimeout(timer)
  void reload()
}

/** Reloads the list now; resolves when it is up to date. */
export function refreshFiles(): Promise<void> {
  clearTimeout(timer)
  return reload()
}

diskChanges.subscribe((paths) => {
  if (!hasWorkspace) return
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
