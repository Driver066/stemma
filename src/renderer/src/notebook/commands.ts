import type { NotebookAction } from '../../../shared/languageMenu'

/**
 * The notebooks open in tabs, for the Jupyter menu: each notebook panel
 * answers the menu's actions for its own tab.
 */

type Handler = (action: NotebookAction) => void

const byTab = new Map<string, { path: () => string; handle: Handler }>()

/** Has the notebook in tab `tabId` answer the Jupyter menu. Returns the way to stop. */
export function bindNotebook(tabId: string, path: () => string, handle: Handler): () => void {
  const entry = { path, handle }
  byTab.set(tabId, entry)
  return () => {
    if (byTab.get(tabId) === entry) byTab.delete(tabId)
  }
}

/**
 * Hands an action to the notebook in the tab given, or else to one with the
 * path given. Returns whether a notebook took it.
 */
export function notebookCommand(action: NotebookAction, tabId: string | null, path: string | null): boolean {
  const entry = (tabId !== null ? byTab.get(tabId) : undefined) ?? [...byTab.values()].find((each) => each.path() === path)
  if (!entry) return false
  entry.handle(action)
  return true
}
