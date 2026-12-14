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
