import { breakpoints } from './run/breakpoints'
import type { EntryKind, StemmaApi } from '../../shared/api'
import { baseName, isSameOrInside, isValidName, joinPath, parentDir } from '../../shared/paths'
import type { RevealTarget } from './editor/registry'
import {
  discardDocumentsUnder,
  flushDocumentsUnder,
  moveDocuments,
  pauseDocumentsUnder,
  syncDocuments,
  unsavedEditors,
  viewersUnder
} from './editor/registry'
import { describeError } from './errors'
import { createChannel } from './events'
import { t } from './i18n'
import { notices, toasts } from './notifications'
import { updateLinksAfterMove } from './links/linkUpdates'
import { getSettings } from './settings'

/**
 * File operations started in the interface. Each one keeps the three places
 * that know about files in step: the disk, the open tabs and the file tree.
 */

/** The part of the tab area that file operations need. */
export interface TabsHandle {
  /**
   * Opens a file in a tab, or brings its tab to the front if it is already
   * open. With `target`, also goes to that place in the file. With
   * `awayFrom`, a new tab goes in another group than that file's tab, so
   * that it does not cover it.
   */
  openFile(path: string, target?: RevealTarget, awayFrom?: string): void
  /**
   * Opens a file in a split beside the tab of `beside`, leaving that tab in
   * front. A file that is open already is brought to the front of its group.
   */
  openBeside(path: string, beside: string): void
  /**
   * Opens another view of a file that is open in a tab, in a split to the
   * right of it (of the tab `from`, if given), where the same file can be
   * read and edited at another place. With `reuse`, a view of the file in
   * another split is brought to the front instead, if there is one. With
   * `target`, the view goes to that place; else it starts where the tab is.
   * A file that is not open, or not text, just opens.
   */
  openView(path: string, options?: { target?: RevealTarget; reuse?: boolean; from?: string }): void
  movePath(from: string, to: string): void
  closePath(path: string): void
  /** The tab in front: its id, the file it shows if any, and what kind of tab it is. */
  activeTab(): ActiveTab | null
  /** The id of the tab that shows `path`, or null if no tab does. */
  tabOf(path: string): string | null
  /**
   * Shows `path` in the tab `tabId`, in place of the file it shows, as a
   * link followed in the same tab does. If another tab shows `path`
   * already, that tab is brought to the front instead. With `target`, also
   * goes to that place in the file. Returns the id of the tab that shows
   * the file now, which is new if the tab was replaced.
   */
  showInTab(tabId: string, path: string, target?: RevealTarget): string | null
}

export interface ActiveTab {
  id: string
  path: string | null
  /** The kind of tab, such as 'editor', 'pdf' or 'browser'. */
  component: string
}

/** The tab area, for the modules that change which tab shows what. */
export function tabsHandle(): TabsHandle | null {
  return tabs()
}

let tabs: () => TabsHandle | null = () => null

export function bindTabs(getTabs: () => TabsHandle | null): void {
  tabs = getTabs
}

/** Opens a file beside another; see `TabsHandle.openBeside`. */
export function openPathBeside(path: string, beside: string): void {
  fileOpens.publish(path)
  tabs()?.openBeside(path, beside)
}

/** Opens another view of a file; see `TabsHandle.openView`. */
export function openPathInView(path: string, options?: { target?: RevealTarget; reuse?: boolean; from?: string }): void {
  fileOpens.publish(path)
  tabs()?.openView(path, options)
}

/** Opens a file in a tab; see `TabsHandle.openFile`. */
export function openPath(path: string, target?: RevealTarget, awayFrom?: string): void {
  fileOpens.publish(path)
  tabs()?.openFile(path, target, awayFrom)
}

/** Files about to be opened in a tab, as when a link is followed. */
export const fileOpens = createChannel<string>()

export { notices, toasts }

type Mtime = StemmaApi['fs']['mtime']
const changes = createChannel<{ paths: string[]; mtime: Mtime }>()

/** Listeners can share a version check for each path in this notification.
 * A new notification always gets a fresh check, even for the same paths
 * while an earlier check is still pending. */
export const diskChanges = {
  publish(paths: string[]): void {
    const times = new Map<string, ReturnType<Mtime>>()
    changes.publish({
      paths,
      mtime(path) {
        const known = times.get(path)
        if (known) return known
        const pending = window.stemma.fs.mtime(path)
        times.set(path, pending)
        return pending
      }
    })
  },
  subscribe(listener: (paths: string[], mtime: Mtime) => void): () => void {
    return changes.subscribe(({ paths, mtime }) => listener(paths, mtime))
  }
}

/** Files and folders that were renamed or moved from inside Stemma. */
export const moves = createChannel<{ from: string; to: string }>()

window.stemma.onFilesChanged((paths) => diskChanges.publish(paths))
diskChanges.subscribe(syncDocuments)

/** Creates an empty file or a folder. Resolves to an error message, or null on success. */
export async function createPath(path: string, kind: EntryKind): Promise<string | null> {
  try {
    await window.stemma.fs.create(path, kind)
  } catch (error) {
    return describeError(error)
  }
  // Do not wait for the file watcher: show the result at once.
  diskChanges.publish([path])
  return null
}

/**
 * Renames or moves a file or folder, taking open tabs along. Resolves to an
 * error message, or null on success.
 */
/**
 * The link updates of the last move, still running. The next move waits for
 * them: it reads the links as they are after the move before it.
 */
let linkUpdates: Promise<void> = Promise.resolve()

export async function movePath(from: string, to: string, ready?: () => Promise<boolean>): Promise<string | null> {
  if (from === to) return null
  await linkUpdates
  // The open documents are saved to the old location first, so that nothing
  // is written there after the move.
  const unsaved = await flushDocumentsUnder(from)
  if (unsaved.length > 0) {
    return t('app.unsavedBeforeMove', { files: unsaved.map(baseName).join(', ') })
  }
  try {
    if (ready && !(await ready())) return t('code.renameStale')
    await window.stemma.fs.move(from, to)
  } catch (error) {
    return describeError(error)
  }
  moveDocuments(from, to)
  breakpoints.relocate(from, to)
  tabs()?.movePath(from, to)
  moves.publish({ from, to })
  diskChanges.publish([from, to])
  // The move is done; the links follow without holding up whoever moved it.
  if (getSettings().updateLinks) {
    linkUpdates = updateLinksAfterMove(from, to).then(
      ({ updated, skipped }) => {
        if (skipped.length > 0) notices.publish(t('links.notUpdated', { files: skipped.map(baseName).join(', ') }))
        else if (updated.length > 0) toasts.publish(t('links.updated', { count: String(updated.length) }))
      },
      () => undefined
    )
  }
  return null
}

/**
 * Gives a file or folder a new name in the same folder, from what was typed.
 * Resolves to an error message, or null when it is done or nothing changed.
 */
export async function renamePath(path: string, typed: string): Promise<string | null> {
  const name = typed.trim()
  if (name === '' || name === baseName(path)) return null
  if (!isValidName(name)) return t('error.invalid-name')
  return movePath(path, joinPath(parentDir(path), name))
}

/** A request to show a file or folder in the file tree, and maybe rename it there. */
export interface TreeReveal {
  path: string
  kind: EntryKind
  /** Opens the name field once it is shown. */
  rename?: boolean
}

/** Files and folders to show in the file tree, which the sidebar brings up. */
export const treeReveals = createChannel<TreeReveal>()

/** Shows a file or folder in the file tree; see `TreeReveal`. */
export function revealInTree(path: string, kind: EntryKind, rename = false): void {
  treeReveals.publish({ path, kind, rename })
}

let workspaceRoot: string | null = null

/** Remembers the absolute path of the open folder, for copying paths. */
export function setWorkspaceRoot(root: string | null): void {
  workspaceRoot = root
}

/** Move in order so that each move sees the previous one's link updates. */
export async function movePaths(paths: string[], dir: string): Promise<void> {
  const root = workspaceRoot
  for (const path of paths) {
    if (root !== workspaceRoot) return
    const error = await movePath(path, joinPath(dir, baseName(path)))
    if (error !== null) {
      notices.publish(paths.length > 1 ? `${path}: ${error}` : error)
      return
    }
  }
}

/** Copies one workspace path per line, relative to the open folder or absolute. */
export function copyPaths(paths: string[], absolute: boolean): void {
  const windows = window.stemma.platform === 'win32'
  const root = workspaceRoot?.replace(/[\\/]+$/, '')
  const text = paths.map((path) => {
    if (!absolute || root === undefined) return path
    if (path === '') return root
    return windows ? `${root}\\${path.replace(/\//g, '\\')}` : `${root}/${path}`
  }).join('\n')
  void navigator.clipboard.writeText(text).then(
    () => toasts.publish(t('tree.pathCopied')),
    (error: unknown) => notices.publish(describeError(error))
  )
}

let trashPending = false

/** Ask once for the selection. Only discard edits for entries actually trashed. */
export async function trashPaths(paths: string[]): Promise<void> {
  if (trashPending || !paths.length) return
  trashPending = true
  const root = workspaceRoot
  const edited = () => unsavedEditors().filter((doc) => paths.some((entry) => isSameOrInside(doc.path, entry)))
  const viewers = viewersUnder(paths)
  let resume: (() => void)[] = []
  const trashed = new Set<string>()
  try {
    // Stop delayed autosaves while asking. A save already underway can still finish.
    for (const viewer of viewers) viewer.autosave.pause()
    resume = await Promise.all(paths.map(pauseDocumentsUnder))
    await Promise.all(viewers.map((viewer) => viewer.settled()))
    const viewerEdits = new Map(viewers.map((viewer) => [viewer, viewer.revision()]))
    const dirtyViewers = viewers.filter((viewer) => viewerEdits.get(viewer) !== undefined)
    const before = new Map(edited().map((doc) => [doc, doc.saver.editCount]))
    if (root !== workspaceRoot) return
    const unsaved = new Set([...before.keys()].map((doc) => doc.path))
    for (const viewer of dirtyViewers) unsaved.add(viewer.path())
    const choice = await window.stemma.fs.confirmTrash(paths, [...unsaved])
    if (!choice || root !== workspaceRoot) return
    if (choice.save && before.size) {
      resume.forEach((start) => start())
      await Promise.all(paths.map(flushDocumentsUnder))
      if (root !== workspaceRoot) return
      resume = await Promise.all(paths.map(pauseDocumentsUnder))
    }
    const failed = new Set<string>()
    if (choice.save) {
      const results = await Promise.all(dirtyViewers.map((viewer) => viewer.flush().catch(() => [viewer.path()])))
      for (const file of results.flat()) failed.add(file)
    }
    if (root !== workspaceRoot) return
    for (const viewer of viewersUnder(paths)) {
      const revision = viewer.revision()
      if (revision !== undefined && (choice.save || viewerEdits.get(viewer) !== revision)) failed.add(viewer.path())
    }
    // A notebook may have received new output while the confirmation was open.
    for (const doc of edited()) {
      if (choice.save || before.get(doc) !== doc.saver.editCount) failed.add(doc.path)
    }
    if (failed.size) {
      notices.publish(t('dialog.trash.failed', { files: [...failed].join(', ') }))
      return
    }
    const result = await window.stemma.fs.trash(choice.token)
    if (root !== workspaceRoot) return
    for (const path of result.trashed) trashed.add(path)
    if (result.error) notices.publish(result.error)
  } catch (error) {
    notices.publish(describeError(error))
  } finally {
    // Keep successfully trashed viewers paused through tab cleanup, which normally saves.
    for (const viewer of viewers) {
      if ([...trashed].some((entry) => isSameOrInside(viewer.path(), entry))) viewer.autosave.cancel()
      else viewer.autosave.resume()
    }
    paths.forEach((path, index) => {
      if (!trashed.has(path)) {
        resume[index]?.()
        return
      }
      breakpoints.relocate(path)
      discardDocumentsUnder(path)
      tabs()?.closePath(path)
    })
    trashPending = false
    if (trashed.size > 0) diskChanges.publish([...trashed])
  }
}
