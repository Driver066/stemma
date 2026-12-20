import { environment } from '../../../shared/plot/scene'
import type { Scene } from '../../../shared/plot/scene'
import type { Item, PlotSpec } from '../../../shared/plot/read'

export interface DomainRequest {
  id: number
  item: Extract<Item, { kind: 'complex' }>
  functions: PlotSpec['functions']
  values: Record<string, number>
  view: Scene['view']
  width: number
  height: number
}

let worker: Worker | null = null
let nextId = 0
const waiting = new Map<number, SVGImageElement>()

function painter(): Worker {
  if (worker) return worker
  worker = new Worker(new URL('./domainWorker.ts', import.meta.url), { type: 'module' })
  worker.onmessage = (event: MessageEvent<{ id: number; blob: Blob | null }>) => {
    const { id, blob } = event.data
    const image = waiting.get(id)
    waiting.delete(id)
    if (!blob || !image?.isConnected) return
    const reader = new FileReader()
    reader.onload = () => {
      if (image.isConnected && typeof reader.result === 'string') image.setAttribute('href', reader.result)
    }
    reader.readAsDataURL(blob)
  }
  worker.onerror = () => {
    waiting.clear()
    worker?.terminate()
    worker = null
  }
  return worker
}

/** Pan, zoom and sliders get a quick image immediately. When the view
 * settles, replace that image alone, keeping the SVG axes and overlays.
 * Each redraw replaces the image node so a late answer cannot overwrite
 * a newer picture, even if two plots have the same expression.
 */
export function sharpenDomain(figure: HTMLElement, scene: Scene, spec: PlotSpec, values: Record<string, number>): void {
  if (!scene.shapes.some((shape) => shape.kind === 'image')) return
  for (const image of figure.querySelectorAll<SVGImageElement>('svg > image')) {
    const item = spec.items[Number(image.dataset.plotItem)]
    if (item?.kind !== 'complex') continue
    window.setTimeout(() => {
      if (!image.isConnected) return
      const width = Math.min(1600, Math.ceil(Math.max(scene.width * 1.5, figure.clientWidth * window.devicePixelRatio)))
      const height = Math.round((width * scene.height) / scene.width)
      const id = nextId++
      const request: DomainRequest = { id, item, functions: spec.functions, values: environment(spec, values), view: scene.view, width, height }
      painter().postMessage(request)
      waiting.set(id, image)
    }, 120)
  }
}
