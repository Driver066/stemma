import { fillDrawings } from '../drawing/pictures'
import { describeError } from '../errors'
import { t } from '../i18n'
import { readStructureFile, structurePicture } from './indigo'

/**
 * Pictures of structures for notes, their previews and their PDFs: a
 * structure file embedded with `![[name.cdxml]]`, or a line of a ```smiles
 * block. Drawn by Indigo, so each comes a moment after the rest of the page.
 */

/** The picture of a structure file, as it is in this version of the file. */
export function filePicture(path: string, version: number): Promise<string | null> {
  return structurePicture(`file:${path}@${version}`, () => readStructureFile(path, version), path)
}

export function smilesPicture(smiles: string): Promise<string | null> {
  return structurePicture(`smiles:${smiles}`, async () => smiles)
}

/**
 * Puts a picture into `image` once it is drawn, or says in `image`'s place
 * why there is none. Calls `done` either way, as when the size of the
 * page changes.
 */
export function showPicture(image: HTMLImageElement, picture: Promise<string | null>, done: () => void = () => undefined): Promise<void> {
  return picture.then(
    (url) => {
      if (url === null) {
        image.replaceWith(message(t('structure.empty')))
      } else {
        image.src = url
        image.addEventListener('load', done, { once: true })
        return
      }
      done()
    },
    (error: unknown) => {
      image.replaceWith(message(t('structure.cannotDraw', { error: describeError(error) })))
      done()
    }
  )
}

function message(text: string): HTMLElement {
  const note = document.createElement('span')
  note.className = 'structure-note'
  note.textContent = text
  return note
}

/**
 * Draws the structures in HTML made by renderNote: `<img>`s that name a
 * file (`data-structure-file`) or hold SMILES (`data-smiles`), and the
 * drawings it embeds (`data-drawing-file`). Resolves when all are drawn or
 * have failed.
 */
export async function fillStructures(root: ParentNode, versionOf: (path: string) => number = () => 0): Promise<void> {
  await Promise.all([fillStructurePictures(root, versionOf), fillDrawings(root, versionOf)])
}

async function fillStructurePictures(root: ParentNode, versionOf: (path: string) => number): Promise<void> {
  const images = [...root.querySelectorAll<HTMLImageElement>('img[data-structure-file], img[data-smiles]')]
  await Promise.all(
    images.map((image) => {
      const file = image.dataset.structureFile
      const picture = file !== undefined ? filePicture(file, versionOf(file)) : smilesPicture(image.dataset.smiles ?? '')
      return showPicture(image, picture).then(() => (image.complete ? undefined : image.decode().catch(() => undefined)))
    })
  )
}
