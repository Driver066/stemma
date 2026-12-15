/**
 * Pictures for the PDF toolbox, such as photos of handwritten work taken
 * with a phone: turned upright by their EXIF orientation, made smaller if
 * they are very large, and, if asked, made to look like a scan.
 */

/** The long side a picture is made no larger than, in pixels: about 220 dpi on Letter. */
const MAX_SIDE = 2400
const JPEG_QUALITY = 0.88

/** The filter that makes a photo of a page look like a scan: grey, with more contrast and a whiter page. */
export const SCAN_FILTER = 'grayscale(1) contrast(1.6) brightness(1.08)'

export interface ToolImage {
  bytes: Uint8Array
  type: 'jpg' | 'png'
  width: number
  height: number
}

const isHeic = (name: string): boolean => /\.(heic|heif)$/i.test(name)

/** Whether the toolbox takes a file by its name: a PDF or a picture. */
export function isToolFile(name: string): 'pdf' | 'image' | null {
  if (/\.pdf$/i.test(name)) return 'pdf'
  if (/\.(png|jpe?g|webp|gif|bmp|heic|heif)$/i.test(name)) return 'image'
  return null
}

function toBytes(canvas: HTMLCanvasElement, type: 'jpg' | 'png'): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('The picture could not be drawn.'))
        else void blob.arrayBuffer().then((buffer) => resolve(new Uint8Array(buffer)), reject)
      },
      type === 'png' ? 'image/png' : 'image/jpeg',
      JPEG_QUALITY
    )
  })
}

/** Draws a picture on white, at most `MAX_SIDE` on its long side, with `filter` if given. */
function draw(bitmap: ImageBitmap, filter?: string): HTMLCanvasElement {
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('The picture could not be drawn.')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  if (filter) context.filter = filter
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  return canvas
}

async function decode(bytes: Uint8Array, name: string): Promise<ImageBitmap> {
  const blob = new Blob([bytes as BlobPart])
  try {
    // Turned upright by the orientation the camera wrote.
    return await createImageBitmap(blob, { imageOrientation: 'from-image' })
  } catch (error) {
    if (!isHeic(name)) throw error
    const jpeg = await window.stemma.pdfTools.convertPhoto(bytes)
    return createImageBitmap(new Blob([jpeg as BlobPart]), { imageOrientation: 'from-image' })
  }
}

/**
 * A picture ready for a page: upright and not too large. A small PNG,
 * such as a screenshot, stays PNG so that its text stays sharp; the rest
 * becomes JPEG.
 */
export async function readImage(bytes: Uint8Array, name: string): Promise<ToolImage> {
  const bitmap = await decode(bytes, name)
  try {
    const small = Math.max(bitmap.width, bitmap.height) <= MAX_SIDE
    const png = /\.png$/i.test(name) && small
    if (png) return { bytes, type: 'png', width: bitmap.width, height: bitmap.height }
    const canvas = draw(bitmap)
    return { bytes: await toBytes(canvas, 'jpg'), type: 'jpg', width: canvas.width, height: canvas.height }
  } finally {
    bitmap.close()
  }
}

/** The picture as a scan: grey and high in contrast, as JPEG. */
export async function scanImage(image: ToolImage): Promise<ToolImage> {
  const bitmap = await createImageBitmap(new Blob([image.bytes as BlobPart]))
  try {
    const canvas = draw(bitmap, SCAN_FILTER)
    return { bytes: await toBytes(canvas, 'jpg'), type: 'jpg', width: canvas.width, height: canvas.height }
  } finally {
    bitmap.close()
  }
}
