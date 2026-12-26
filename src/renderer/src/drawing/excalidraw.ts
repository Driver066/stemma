import { FILE_SCHEME, workspaceFileUrl } from '../../../shared/api'
import { drawingFileIds, embeddedFormula, embeddedTarget, parseDrawing } from '../../../shared/drawing'
import type { DrawingDocument, DrawingImage, DrawingScene } from '../../../shared/drawing'
import { resolveWikiTarget } from '../../../shared/links'
import { workspaceFiles } from '../links/fileIndex'
import { formulaPicture } from './formulaPicture'

/**
 * Excalidraw, loaded the first time a drawing is opened or shown: it is
 * large, and most notes have no drawing. Its fonts come from the app, not
 * from the web, so that drawings look the same offline.
 */

export type ExcalidrawModule = typeof import('@excalidraw/excalidraw')

let loading: Promise<ExcalidrawModule> | null = null

export function loadExcalidraw(): Promise<ExcalidrawModule> {
  if (!loading) {
    ;(window as unknown as { EXCALIDRAW_ASSET_PATH: string }).EXCALIDRAW_ASSET_PATH = `${FILE_SCHEME}://excalidraw/`
    loading = Promise.all([import('@excalidraw/excalidraw'), import('@excalidraw/excalidraw/index.css')]).then(([module]) => module)
    loading.catch(() => (loading = null))
  }
  return loading
}

/** A picture as a data: URL, as Excalidraw keeps the pictures on a board. */
function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error ?? new Error('Cannot read the picture'))
    reader.readAsDataURL(blob)
  })
}

const MIME_TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  svg: 'image/svg+xml',
  webp: 'image/webp',
  bmp: 'image/bmp',
  avif: 'image/avif'
}

export function mimeTypeOf(path: string): string | null {
  return MIME_TYPES[/\.([a-z0-9]+)$/i.exec(path)?.[1].toLowerCase() ?? ''] ?? null
}

/**
 * The pictures of an Obsidian drawing that are files of the vault, read
 * into the scene, and its formulas (`$$…$$`), set as pictures. A picture
 * that is missing, or an entry that names a note, is left out: the board
 * shows its place empty.
 */
async function withEmbeddedFiles(path: string, document: DrawingDocument): Promise<DrawingScene> {
  const used = drawingFileIds(document.scene)
  const embedded = document.obsidian?.embedded.filter(({ id }) => used.has(id)) ?? []
  if (embedded.length === 0) return document.scene
  // Asked for directly while the index is not filled yet, as when tabs come back at startup.
  const known = workspaceFiles()
  const files = known.length > 0 ? known : await window.stemma.fs.files().catch(() => [])
  const loaded: Record<string, DrawingImage> = { ...document.scene.files }
  await Promise.all(
    embedded.map(async ({ id, written }) => {
      const formula = embeddedFormula(written)
      if (formula !== null) {
        try {
          loaded[id] = { id, mimeType: 'image/svg+xml', dataURL: (await formulaPicture(formula)).dataURL, created: 0 }
        } catch {
          // Shown as a missing picture.
        }
        return
      }
      const target = embeddedTarget(written)
      const resolved = target === null ? null : resolveWikiTarget(target, path, files)
      const mimeType = resolved === null ? null : mimeTypeOf(resolved)
      if (resolved === null || mimeType === null) return
      try {
        const response = await fetch(workspaceFileUrl(resolved))
        if (!response.ok) return
        loaded[id] = { id, mimeType, dataURL: await dataUrl(await response.blob()), created: 0 }
      } catch {
        // Shown as a missing picture.
      }
    })
  )
  return { ...document.scene, files: loaded }
}

export interface LoadedDrawing {
  document: DrawingDocument
  /** The scene with the vault's pictures read into it. */
  scene: DrawingScene
}

/** Reads the drawing at `path` (in the open folder), as it is in `version` of the file. */
export async function readDrawing(path: string, version = 0): Promise<LoadedDrawing> {
  const response = await fetch(workspaceFileUrl(path, version || Date.now()))
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}`)
  return fromText(path, await response.text())
}

/** A drawing from its file's text. */
export async function fromText(path: string, text: string): Promise<LoadedDrawing> {
  const document = parseDrawing(path, text)
  return { document, scene: await withEmbeddedFiles(path, document) }
}
