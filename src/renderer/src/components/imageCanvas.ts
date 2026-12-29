import { turned, type Crop } from '../editor/imageCrop'
import { t } from '../i18n'
import { SCAN_FILTER } from '../pdfTools/images'

/** The two previews and the output share one transform. Only the previews and OCR shrink. */
export function drawCrop(canvas: HTMLCanvasElement, image: HTMLImageElement, turns: number, box: Crop, scan: boolean, limit: number): void {
  const scale = Math.min(1, limit / Math.max(box.width, box.height))
  canvas.width = Math.max(1, Math.round(box.width * scale))
  canvas.height = Math.max(1, Math.round(box.height * scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error(t('imageEdit.failed'))
  if (scan) {
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.filter = SCAN_FILTER
  }
  const size = turned(image, turns)
  ctx.scale(canvas.width / box.width, canvas.height / box.height)
  ctx.translate(size.width / 2 - box.x, size.height / 2 - box.y)
  ctx.rotate(turns * Math.PI / 2)
  ctx.drawImage(image, -image.naturalWidth / 2, -image.naturalHeight / 2)
}

/** Never re-encode the original in place. PNG also keeps text sharp and preserves transparency. */
export async function cropPng(image: HTMLImageElement, turns: number, box: Crop, scan: boolean, limit: number): Promise<Uint8Array> {
  const canvas = document.createElement('canvas')
  try {
    drawCrop(canvas, image, turns, box, scan, limit)
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
    if (!blob) throw new Error(t('imageEdit.failed'))
    return new Uint8Array(await blob.arrayBuffer())
  } finally {
    canvas.width = 0
  }
}
