import type { EntryKind } from '../../shared/api'
import { baseName } from '../../shared/paths'
import type { RevealTarget } from './editor/registry'
import {
  discardDocumentsUnder,
  flushDocumentsUnder,
  moveDocuments,
  pauseDocumentsUnder,
  syncDocuments
} from './editor/registry'
import { describeError } from './errors'
import { createChannel } from './events'
import { t } from './i18n'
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
  movePath(from: string, to: string): void
  closePath(path: string): void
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

/** Opens a file in a tab; see `TabsHandle.openFile`. */
export function openPath(path: string, target?: RevealTarget, awayFrom?: string): void {
  fileOpens.publish(path)
  tabs()?.openFile(path, target, awayFrom)
}

/** Files about to be opened in a tab, as when a link is followed. */
export const fileOpens = createChannel<string>()

/** Messages for the notice bar at the top of the window. */
export const notices = createChannel<string>()

/** Short messages that go away by themselves, for what went as expected. */
export const toasts = createChannel<string>()

/** Paths that changed on disk, whether Stemma or another program changed them. */
export const diskChanges = createChannel<string[]>()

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

export async function movePath(from: string, to: string): Promise<string | null> {
  if (from === to) return null
  await linkUpdates
  // The open documents are saved to the old location first, so that nothing
  // is written there after the move.
  const unsaved = await flushDocumentsUnder(from)
  if (unsaved.length > 0) {
    return t('app.unsavedBeforeMove', { files: unsaved.map(baseName).join(', ') })
  }
  try {
    await window.stemma.fs.move(from, to)
  } catch (error) {
    return describeError(error)
  }
  moveDocuments(from, to)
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

/** Moves a file or folder to the trash after asking, and closes its tabs. */
export async function trashPath(path: string): Promise<void> {
  // A save that is under way, or that starts while the confirmation is
  // showing, could write the file back after it was deleted. So saving stops
  // first and only continues if the file stays.
  const resume = await pauseDocumentsUnder(path)
  let trashed = false
  try {
    trashed = await window.stemma.fs.trash(path)
  } catch (error) {
    notices.publish(describeError(error))
  }
  if (!trashed) {
    resume()
    return
  }
  // Unsaved edits belong to a file that is now in the trash.
  discardDocumentsUnder(path)
  tabs()?.closePath(path)
  diskChanges.publish([path])
}
