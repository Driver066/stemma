/**
 * Makes a picture ready for a model that reads math: on white, with dark
 * ink, and a margin round it. A screenshot of a dark page, light writing on
 * dark, is turned round; a picture with see-through parts gets a white
 * ground, since the models read only colour and would see black.
 */

/** The longest side a picture keeps: the models shrink pictures anyway. */
export const OCR_MAX_SIDE = 2400
/** A picture smaller than this is enlarged: the models read small print badly. */
const MIN_HEIGHT = 48
const MARGIN = 12

export interface PreparedPicture {
  png: Uint8Array
  /** For showing it. */
  url: string
  width: number
  height: number
}

/** Whether the picture is mostly dark, as a screenshot of a page in a dark theme. */
function mostlyDark(data: Uint8ClampedArray): boolean {
  let sum = 0
  let count = 0
  // Every 16th pixel is enough to tell.
  for (let i = 0; i < data.length; i += 64) {
    const alpha = data[i + 3] / 255
    // See-through counts as the white ground it will be put on.
    const luminance = (0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]) * alpha + 255 * (1 - alpha)
    sum += luminance
    count++
  }
  return count > 0 && sum / count < 110
}

/** Decodes a picture; an SVG, which `createImageBitmap` does not take, through an image element. */
async function decode(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob)
  } catch (error) {
    const url = URL.createObjectURL(blob.type ? blob : new Blob([blob], { type: 'image/svg+xml' }))
    try {
      const image = new Image()
      image.src = url
      await image.decode()
      // An SVG without a size of its own is drawn at a readable one.
      const width = image.naturalWidth || 600
      const height = image.naturalHeight || 150
      const scale = Math.max(1, 96 / height)
      return await createImageBitmap(image, { resizeWidth: Math.round(width * scale), resizeHeight: Math.round(height * scale) })
    } catch {
      throw error
    } finally {
      URL.revokeObjectURL(url)
    }
  }
}

export async function preparePicture(data: Uint8Array | Blob, type = ''): Promise<PreparedPicture> {
  const blob = data instanceof Blob ? data : new Blob([data as BlobPart], type ? { type } : {})
  const bitmap = await decode(blob)
  try {
    let scale = Math.min(1, OCR_MAX_SIDE / Math.max(bitmap.width, bitmap.height))
    if (bitmap.height * scale < MIN_HEIGHT) scale = MIN_HEIGHT / bitmap.height
    const width = Math.max(1, Math.round(bitmap.width * scale))
    const height = Math.max(1, Math.round(bitmap.height * scale))

    // The picture as it is, to see whether it is dark.
    const probe = new OffscreenCanvas(width, height)
    const probeContext = probe.getContext('2d')!
    probeContext.drawImage(bitmap, 0, 0, width, height)
    const dark = mostlyDark(probeContext.getImageData(0, 0, width, height).data)

    const canvas = new OffscreenCanvas(width + 2 * MARGIN, height + 2 * MARGIN)
    const context = canvas.getContext('2d')!
    context.fillStyle = dark ? '#000' : '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, MARGIN, MARGIN, width, height)
    if (dark) {
      // Light on dark becomes dark on light.
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height)
      const values = pixels.data
      for (let i = 0; i < values.length; i += 4) {
        values[i] = 255 - values[i]
        values[i + 1] = 255 - values[i + 1]
        values[i + 2] = 255 - values[i + 2]
      }
      context.putImageData(pixels, 0, 0)
    }
    const png = await canvas.convertToBlob({ type: 'image/png' })
    return {
      png: new Uint8Array(await png.arrayBuffer()),
      url: URL.createObjectURL(png),
      width: canvas.width,
      height: canvas.height
    }
  } finally {
    bitmap.close()
  }
}
