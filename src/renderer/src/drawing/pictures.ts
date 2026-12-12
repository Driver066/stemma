import { isEmptyScene } from '../../../shared/drawing'
import type { DrawingScene } from '../../../shared/drawing'
import { describeError } from '../errors'
import { t } from '../i18n'
import { loadExcalidraw, readDrawing } from './excalidraw'

/**
 * Pictures of drawings, for the notes that embed them, their previews and
 * their PDFs: SVG drawn by Excalidraw, with no background so that the page
 * shows through. A picture is made once for each version of the file, in
 * the light colours: the dark look turns it as Excalidraw turns its own
 * board (styles.css), which an SVG cannot do to itself inside an `<img>`.
 */

/** What a drawing looks like: the address of its picture, or null if nothing is drawn. */
type Picture = string | null

const pictures = new Map<string, Promise<Picture>>()
/** The pictures that are made, which alone may be let go. */
const made = new Set<Promise<Picture>>()
/** Pictures kept at once: older ones are let go, and made again if wanted. */
const KEPT = 60
/** How long a picture let go stays readable, for the `<img>`s still loading it. */
const LET_GO_MS = 30_000

function remember(key: string, picture: Promise<Picture>): Promise<Picture> {
  pictures.set(key, picture)
  picture.then(
    () => made.add(picture),
    () => pictures.delete(key)
  )
  // The oldest made pictures go first; one still being made is wanted by someone.
  for (const [oldest, kept] of pictures) {
    if (pictures.size <= KEPT) break
    if (!made.has(kept)) continue
    pictures.delete(oldest)
    made.delete(kept)
    void kept.then((url) => url && setTimeout(() => URL.revokeObjectURL(url), LET_GO_MS))
  }
  return picture
}

/** The SVG of a scene, as text. */
export async function sceneSvg(scene: DrawingScene): Promise<string> {
  const { exportToSvg } = await loadExcalidraw()
  const svg = await exportToSvg({
    elements: scene.elements as never,
    appState: { ...scene.appState, exportBackground: false, exportWithDarkMode: false, exportEmbedScene: false } as never,
    files: scene.files as never,
    exportPadding: 8
  })
  return new XMLSerializer().serializeToString(svg)
}

/** The picture of a scene, as an address to show in an `<img>`. */
export async function scenePicture(scene: DrawingScene): Promise<Picture> {
  if (isEmptyScene(scene)) return null
  return URL.createObjectURL(new Blob([await sceneSvg(scene)], { type: 'image/svg+xml' }))
}

/** The picture of the drawing at `path`, as it is in this version of the file. */
export function filePicture(path: string, version: number): Promise<Picture> {
  const key = `${path}@${version}`
  const known = pictures.get(key)
  if (known) {
    // Kept as the newest.
    pictures.delete(key)
    pictures.set(key, known)
    return known
  }
  return remember(
    key,
    readDrawing(path, version).then(({ scene }) => scenePicture(scene))
  )
}

/**
 * Puts a drawing's picture into `image` once it is drawn, or says in
 * `image`'s place why there is none. Calls `done` either way.
 */
export function showDrawing(image: HTMLImageElement, picture: Promise<Picture>, done: () => void = () => undefined): Promise<void> {
  return picture.then(
    (url) => {
      if (url === null) {
        image.replaceWith(message(t('drawing.empty')))
        done()
        return
      }
      image.addEventListener('load', done, { once: true })
      image.addEventListener('error', done, { once: true })
      image.src = url
    },
    (error: unknown) => {
      image.replaceWith(message(t('drawing.cannotShow', { error: describeError(error) })))
      done()
    }
  )
}

function message(text: string): HTMLElement {
  const note = document.createElement('span')
  note.className = 'drawing-note'
  note.textContent = text
  return note
}

/**
 * Draws the drawings in HTML made by renderNote: `<img>`s that name a
 * drawing file (`data-drawing-file`). Resolves when all are drawn or have
 * failed.
 */
export async function fillDrawings(root: ParentNode, versionOf: (path: string) => number): Promise<void> {
  const images = [...root.querySelectorAll<HTMLImageElement>('img[data-drawing-file]')]
  await Promise.all(
    images.map((image) =>
      showDrawing(image, filePicture(image.dataset.drawingFile ?? '', versionOf(image.dataset.drawingFile ?? ''))).then(() =>
        image.isConnected && !image.complete ? image.decode().catch(() => undefined) : undefined
      )
    )
  )
}
