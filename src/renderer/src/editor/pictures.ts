import { isolateHistory } from '@codemirror/commands'
import { tapeText } from '../../../shared/imageTape'
import { pictureEdits } from '../cards/PictureTape'
import { sendToCard } from '../cards/selection'
import { recognizeFormula } from '../formulaOcr/request'
import { embedAt } from './imageResize'
import { afterImage } from './imageMasks'
import { notePath } from './notePath'
import type { Action } from '../actions'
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

function maskingActions(view: EditorView, wrap: HTMLElement, path: string, url: string): Action[] {
  const node = embedAt(view, wrap)
  if (!node) return []
  const { state } = view
  const { from, to, regions } = afterImage(state, node.to)
  const source = state.facet(notePath)()
  const check = () => view.dom.isConnected && view.state.doc === state.doc && !view.state.readOnly
  if (wrap.closest('.card-editor')) return [{
    label: t('cards.convert'), run: async () => {
      const response = await fetch(url)
      if (!response.ok) throw new Error(t('cards.imageFailed'))
      const file = await response.blob()
      recognizeFormula({ kind: 'picture', type: file.type, data: new Uint8Array(await file.arrayBuffer()) }, null, undefined, (markdown) => {
        if (!check()) return notices.publish(t('imageEdit.stale'))
        view.dispatch({ changes: { from: node.from, to, insert: markdown }, userEvent: 'input.ocr', annotations: isolateHistory.of('full') })
      })
    }
  }]
  return [
    { label: t('cards.maskMenu'), enabled: !state.readOnly, run: () => pictureEdits.publish({
      url, regions, change: (next) => {
        if (!check()) throw new Error(t('imageEdit.stale'))
        if (regions === next) return
        view.dispatch({ changes: { from, to, insert: tapeText(next) }, userEvent: 'input.tape', annotations: isolateHistory.of('full') })
      }
    }) },
    { label: t('cards.makeMask'), run: () => sendToCard.publish({
      face: 'front', source, text: '', picture: { path, regions }
    }) }
  ]
}

export function pictureMenu(event: Pick<Event, 'preventDefault' | 'stopPropagation'>, path: string, embedded?: { view: EditorView; wrap: HTMLElement }): void {
  if (embedded && /^https?:\/\//i.test(path)) {
    void showActions(event, maskingActions(embedded.view, embedded.wrap, path, path))
    return
  }
  const url = workspaceFileUrl(path, fileVersion(path))
  void showActions(event, [
    ...(embedded ? maskingActions(embedded.view, embedded.wrap, path, url) : []),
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
