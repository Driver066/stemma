/**
 * Opens the PDF toolbox from anywhere, such as the file tree's menu or a
 * PDF's toolbar: the window's tabs register how, once they are there.
 */

type Opener = (paths: string[]) => void

let opener: Opener | null = null

/** Sets how the toolbox opens; returns a function that unsets it. */
export function setPdfToolsOpener(open: Opener): () => void {
  opener = open
  return () => {
    if (opener === open) opener = null
  }
}

/** Opens the toolbox with the workspace files `paths`, if any. */
export function openPdfTools(paths: string[] = []): void {
  opener?.(paths)
}

/** The toolbox tabs open, by tab id: whether each has pages put together and not saved. */
const toolboxes = new Map<string, () => boolean>()

/** Registers a toolbox tab's unsaved work; returns a function that unregisters it. */
export function registerToolbox(id: string, unsaved: () => boolean): () => void {
  toolboxes.set(id, unsaved)
  return () => {
    if (toolboxes.get(id) === unsaved) toolboxes.delete(id)
  }
}

/** Forgets a toolbox tab once it is gone, whether or not its panel has unmounted yet. */
export function forgetToolbox(id: string): void {
  toolboxes.delete(id)
}

/**
 * Before toolbox tabs close (those of `ids`, or all, as when the window
 * closes or another folder opens): if any has work not saved, asks whether
 * to throw it away. Resolves to whether they may close.
 */
export async function confirmToolboxesClose(ids?: ReadonlySet<string>): Promise<boolean> {
  const count = [...toolboxes].filter(([id, unsaved]) => (!ids || ids.has(id)) && unsaved()).length
  if (count === 0) return true
  return window.stemma.pdfTools.confirmDiscard(count)
}
