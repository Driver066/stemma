import { buildScene, environment } from '../../../shared/plot/scene'
import type { Scene, SceneOptions } from '../../../shared/plot/scene'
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

// A full-size image can take much longer than a preview. Keep a separate
// worker for interactive frames, shared by the plots that need one.
let previews: Worker | null = null
const pending = new Map<number, (scene: Scene | null) => void>()

function previewWorker(): Worker {
  if (previews) return previews
  previews = new Worker(new URL('./domainSceneWorker.ts', import.meta.url), { type: 'module' })
  previews.onmessage = (event: MessageEvent<{ id: number; scene: Scene | null }>) => {
    const { id, scene } = event.data
    const finish = pending.get(id)
    pending.delete(id)
    finish?.(scene)
  }
  previews.onerror = () => {
    previews?.terminate()
    previews = null
    const failed = [...pending.values()]
    pending.clear()
    for (const finish of failed) finish(null)
  }
  return previews
}

/** At most one frame in flight per figure. Inputs continue to update the
 * view and sliders until the next frame starts, even if painting is slow.
 * Keep the axes, overlays and pixels of each displayed frame together.
 */
export function domainRedraw(spec: PlotSpec, options: () => SceneOptions, show: (scene: Scene, values: Record<string, number>) => void) {
  let frame = 0
  let active: number | null = null
  let queued = false
  let fallback = false
  function draw(): void {
    queued = true
    if (frame || active !== null) return
    frame = requestAnimationFrame(() => {
      frame = 0
      queued = false
      const input = options()
      const values = { ...input.values }
      const snapshot = { ...input, values }
      const id = nextId++
      active = id
      const finish = (scene: Scene | null): void => {
        if (active !== id) return
        active = null
        if (!scene) fallback = true
        show(scene ?? buildScene(spec, snapshot), values)
        if (queued) draw()
      }
      if (fallback) return finish(null)
      pending.set(id, finish)
      try {
        previewWorker().postMessage({ id, spec, options: snapshot })
      } catch {
        pending.delete(id)
        finish(null)
      }
    })
  }
  function cancel(): void {
    cancelAnimationFrame(frame)
    frame = 0
    queued = false
    if (active !== null) pending.delete(active)
    active = null
  }
  return { draw, cancel }
}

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

/** Pan, zoom and sliders get a quick image first. When the view
 * settles, replace that image alone, keeping the SVG axes and overlays.
 * Each redraw replaces the image node so a late answer cannot overwrite
 * a newer picture, even if two plots have the same expression.
 */
export function sharpenDomain(figure: HTMLElement, scene: Scene, spec: PlotSpec, values: Record<string, number>): void {
  if (!scene.shapes.some((shape) => shape.kind === 'image')) return
  const snapshot = { ...values }
  for (const image of figure.querySelectorAll<SVGImageElement>('svg > image')) {
    const item = spec.items[Number(image.dataset.plotItem)]
    if (item?.kind !== 'complex') continue
    window.setTimeout(() => {
      if (!image.isConnected) return
      const width = Math.min(1600, Math.ceil(Math.max(scene.width * 1.5, figure.clientWidth * window.devicePixelRatio)))
      const height = Math.round((width * scene.height) / scene.width)
      const id = nextId++
      const request: DomainRequest = { id, item, functions: spec.functions, values: environment(spec, snapshot), view: scene.view, width, height }
      try {
        painter().postMessage(request)
        waiting.set(id, image)
      } catch {
        // Keep the self-contained preview when workers are unavailable.
      }
    }, 120)
  }
}
