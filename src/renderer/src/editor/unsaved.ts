import { baseName } from '../../../shared/paths'
import { notices } from '../fileOps'
import { t } from '../i18n'
import { getSettings } from '../settings'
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
  if (autoSaveOn()) return true
  const closing = new Set(tabs.map((tab) => tab.id))
  const files = [
    ...new Set(
      tabs
        .map((tab) => tab.path)
        .filter((path): path is string => path !== null && hasUnsavedChanges(path) && !openElsewhere(path, closing))
    )
  ]
  return settle(files)
}

/**
 * Before the window closes or another folder opens: asks, when saving by
 * itself is off, about every file with unsaved edits; then saves what is
 * to be kept. Resolves to the files still not saved, or null if the user
 * cancels.
 */
export async function settleBeforeLeaving(): Promise<string[] | null> {
  if (!autoSaveOn()) {
    const files = [...new Set(unsavedDocuments())]
    if (files.length > 0) {
      const choice = await window.stemma.askUnsaved(files)
      if (choice === 'cancel') return null
      if (choice === 'discard') files.forEach(discardDocument)
    }
  }
  // Drawings, structures and the marks on PDFs are saved as they change, whatever the setting.
  return flushAllDocuments()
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
  if (failed.length > 0) notices.publish(t('app.unsavedNotice', { files: failed.map(baseName).join(', ') }))
  return failed.length === 0
}
