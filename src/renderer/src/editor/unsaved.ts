import { canLeaveIpad } from '../ipad/board'
import { alerts } from '../notifications'
import { baseName } from '../../../shared/paths'
import { t } from '../i18n'
import { getSettings } from '../settings'
import { confirmToolboxesClose } from '../pdfTools/open'
import { discardDocument, flushAllDocuments, hasUnsavedChanges, openElsewhere, saveFile, unsavedDocuments } from './registry'

/**
 * What happens to unsaved edits when saving by itself is off (Settings >
 * General > Save automatically): closing a tab, a window or the folder asks
 * whether to save them first, as other editors do. With it on, edits are
 * saved as they are made, and whatever is left is saved on closing.
 */

/** Whether edits are saved by themselves. */
export function autoSaveOn(): boolean {
  return getSettings().autoSave
}

/** A tab about to close: its id, and the file it shows, if any. */
export interface ClosingTab {
  id: string
  path: string | null
}

/**
 * Asks, when saving by itself is off, whether to save the edits of the
 * files whose last tab is among `tabs`, and saves or gives them up as
 * chosen. Resolves to whether the tabs may close: false if the user
 * cancels, or a file chosen to be saved could not be.
 */
export async function confirmCloseTabs(tabs: readonly ClosingTab[]): Promise<boolean> {
  const closing = new Set(tabs.map((tab) => tab.id))
  // Pages put together in the PDF toolbox are in no file, whatever the setting.
  if (!(await confirmToolboxesClose(closing))) return false
  if (autoSaveOn()) return true
  const files = [
    ...new Set(
      tabs
        .map((tab) => tab.path)
        .filter((path): path is string => path !== null && hasUnsavedChanges(path) && !openElsewhere(path, closing))
    )
  ]
  return settle(files)
}

/** What leaving the folder does with unsaved edits; see `settleBeforeLeaving`. */
export interface Leaving {
  /** The files that could not be saved. */
  unsaved: string[]
  /**
   * The files whose edits the user chose not to save. They stay unsaved
   * until `giveUp` is called, once the folder is really left, so that a
   * switch cancelled or failed afterwards keeps them.
   */
  discarded: string[]
}

/**
 * Before the window closes or another folder opens: asks, when saving by
 * itself is off, about every file with unsaved edits; then saves what is
 * to be kept. Resolves to null if the user cancels.
 */
export async function settleBeforeLeaving(): Promise<Leaving | null> {
  if (!canLeaveIpad() || !(await confirmToolboxesClose())) return null
  let discarded: string[] = []
  if (!autoSaveOn()) {
    const files = [...new Set(unsavedDocuments())]
    if (files.length > 0) {
      const choice = await window.stemma.askUnsaved(files)
      if (choice === 'cancel') return null
      if (choice === 'discard') discarded = files
    }
  }
  // Drawings, structures and the marks on PDFs are saved as they change, whatever the setting.
  const unsaved = await flushAllDocuments(new Set(discarded))
  return { unsaved, discarded }
}

/** Before the window closes: the files that could not be saved, or null to keep it open. Edits not to be saved go with the page. */
export async function settleBeforeClosing(): Promise<string[] | null> {
  return (await settleBeforeLeaving())?.unsaved ?? null
}

/** Gives up the edits of `files`, now that the folder they are in is left: their editors close without saving them. */
export function giveUp(files: readonly string[]): void {
  files.forEach(discardDocument)
}

/** Asks about `files`, then saves or gives them up. Resolves to whether they may close. */
async function settle(files: string[]): Promise<boolean> {
  if (files.length === 0) return true
  const choice = await window.stemma.askUnsaved(files)
  if (choice === 'cancel') return false
  if (choice === 'discard') {
    files.forEach(discardDocument)
    return true
  }
  const failed: string[] = []
  for (const file of files) {
    if (!(await saveFile(file))) failed.push(file)
  }
  if (failed.length > 0) alerts.publish(t('app.unsavedNotice', { files: failed.map(baseName).join(', ') }))
  return failed.length === 0
}
