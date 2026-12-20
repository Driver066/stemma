import { complexFunction, domainPixels } from '../../../shared/plot/domain'
import type { DomainRequest } from './domainPreview'

/** Evaluate the complex function and encode the large image away from
 * the editor. OffscreenCanvas compresses the PNG before we send it back.
 */
self.onmessage = async (event: MessageEvent<DomainRequest>) => {
  const { id, item, functions, values, view, width, height } = event.data
  try {
    const fn = complexFunction(item.expr, item.variable, functions, values)
    const canvas = new OffscreenCanvas(width, height)
    const context = canvas.getContext('2d')!
    context.putImageData(new ImageData(domainPixels(fn, view, width, height), width), 0, 0)
    self.postMessage({ id, blob: await canvas.convertToBlob() })
  } catch {
    // Keep the preview if the full image could not be made.
    self.postMessage({ id, blob: null })
  }
}
