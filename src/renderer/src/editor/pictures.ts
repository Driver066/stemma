import type { EditorView } from '@codemirror/view'
import { workspaceFileUrl } from '../../../shared/api'
import { showActions } from '../actions'
import { formulaPicture } from '../drawing/formulaPicture'
import { describeError } from '../errors'
import { recognizeImage } from '../fileActions'
import { notices, openPath, revealInTree } from '../fileOps'
import { t } from '../i18n'
import { fileVersion } from '../links/fileIndex'
import { isToolFile } from '../pdfTools/images'
import { openPdfTools } from '../pdfTools/open'
import { imageEditAction } from './imageEdit'

async function copyPicture(url: string, scale = 1): Promise<void> {
  const image = new Image()
  if (!url.startsWith('data:')) image.crossOrigin = 'anonymous'
  image.src = url
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth * scale
  canvas.height = image.naturalHeight * scale
  const context = canvas.getContext('2d')
  if (!context) throw new Error(t('ctx.pictureFailed'))
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  const png = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve))
  if (!png) throw new Error(t('ctx.pictureFailed'))
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })])
}

export function copyFormula(latex: string): void {
  void formulaPicture(latex).then((picture) => copyPicture(picture.dataURL, 3))
    .catch((error) => notices.publish(describeError(error)))
}

export function pictureMenu(event: Pick<Event, 'preventDefault' | 'stopPropagation'>, path: string, embedded?: { view: EditorView; wrap: HTMLElement }): void {
  const url = workspaceFileUrl(path, fileVersion(path))
  void showActions(event, [
    embedded ? imageEditAction(embedded.view, embedded.wrap, path, url) : null,
    { label: t('menu.ocr'), run: () => recognizeImage(url) },
    { label: t('browser.copyImage'), run: () => copyPicture(url) },
    embedded ? { label: t('tree.openInNewTab'), run: () => openPath(path) } : null,
    isToolFile(path) ? { label: t('tree.openInPdfTools'), run: () => openPdfTools([path]) } : null,
    null,
    { label: t('tabMenu.showInTree'), run: () => revealInTree(path, 'file') },
    { label: t(window.stemma.platform === 'darwin' ? 'tree.revealMac' : 'tree.reveal'), run: () => window.stemma.fs.reveal(path) }
  ])
}
