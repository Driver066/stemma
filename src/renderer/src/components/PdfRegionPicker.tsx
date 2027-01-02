import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { PDFPageProxy } from 'pdfjs-dist'
import { t } from '../i18n'

/**
 * A box drawn over the pages of a PDF, whose part of a page is drawn again
 * sharply and given as a PNG: for recognizing the math in it. The box
 * belongs to the page its middle is on.
 */

/** What of pdf.js's page view the picker uses. */
export interface RegionPageView {
  div: HTMLElement
  viewport: { scale: number; rotation: number }
  pdfPage?: PDFPageProxy
}

/** How many pixels a PDF point is drawn with: enough for small print to be read. */
const POINT_PIXELS = 3
/** The longest side of the picture. */
const MAX_SIDE = 3000

interface Box {
  x: number
  y: number
  width: number
  height: number
}

function boxOf(from: { x: number; y: number }, to: { x: number; y: number }): Box {
  return { x: Math.min(from.x, to.x), y: Math.min(from.y, to.y), width: Math.abs(to.x - from.x), height: Math.abs(to.y - from.y) }
}

/** Draws the part `box` (in the page's CSS pixels, inside its border) of a page again, sharply, as a PNG. */
export async function drawPart(view: Omit<RegionPageView, 'div'>, box: Box, signal?: AbortSignal): Promise<Uint8Array | null> {
  const page = view.pdfPage
  if (!page) return null
  const shownScale = view.viewport.scale
  // pdf.js's scale counts CSS pixels at 96 dpi, 4/3 of a point.
  let factor = Math.max(1, (POINT_PIXELS * 0.75 * 96) / 72 / shownScale)
  factor = Math.min(factor, MAX_SIDE / Math.max(box.width, box.height))
  const viewport = page.getViewport({ scale: shownScale * factor, rotation: view.viewport.rotation })
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(box.width * factor))
  canvas.height = Math.max(1, Math.round(box.height * factor))
  const context = canvas.getContext('2d')
  if (!context) return null
  context.fillStyle = '#fff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  signal?.throwIfAborted()
  const render = page.render({
    canvas: null,
    canvasContext: context,
    viewport,
    transform: [1, 0, 0, 1, -box.x * factor, -box.y * factor],
    background: '#fff'
  })
  const cancel = (): void => render.cancel()
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    await render.promise
  } finally {
    signal?.removeEventListener('abort', cancel)
  }
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'))
  return blob ? new Uint8Array(await blob.arrayBuffer()) : null
}

/** Use the whole rotated page in PDF coordinates, independent of zoom and text layers. */
export async function drawWholePage(page: PDFPageProxy, rotation: number, signal: AbortSignal): Promise<Uint8Array | null> {
  const viewport = page.getViewport({ scale: 1, rotation: (page.rotate + rotation) % 360 })
  return drawPart({ pdfPage: page, viewport }, { x: 0, y: 0, width: viewport.width, height: viewport.height }, signal)
}

/**
 * Covers the pages while a box is drawn. `pageView` gives pdf.js's view of
 * a page by its number; `onPicked` gets the picture, or null when the box
 * was too small or on no page.
 */
export function PdfRegionPicker(props: {
  pageView(pageNumber: number): RegionPageView | undefined
  onPicked(selection: { data: Uint8Array; page: number } | null): void
}) {
  const [start, setStart] = useState<{ x: number; y: number } | null>(null)
  const [end, setEnd] = useState<{ x: number; y: number } | null>(null)
  const layer = useRef<HTMLDivElement>(null)

  const local = (event: ReactPointerEvent): { x: number; y: number } => {
    const rect = layer.current!.getBoundingClientRect()
    return { x: event.clientX - rect.left, y: event.clientY - rect.top }
  }

  const finish = async (from: { x: number; y: number }, to: { x: number; y: number }): Promise<void> => {
    const rect = layer.current!.getBoundingClientRect()
    const box = boxOf(from, to)
    if (box.width < 4 || box.height < 4) return props.onPicked(null)
    // The page under the middle of the box, found under the layer.
    const middle = { x: rect.left + box.x + box.width / 2, y: rect.top + box.y + box.height / 2 }
    const pageDiv = layer.current!.parentElement
      ?.querySelector('.pdf-container')
      ?.querySelectorAll<HTMLElement>('.page[data-page-number]')
    const page = [...(pageDiv ?? [])].find((div) => {
      const r = div.getBoundingClientRect()
      return middle.x >= r.left && middle.x <= r.right && middle.y >= r.top && middle.y <= r.bottom
    })
    const pageNumber = Number(page?.dataset.pageNumber)
    const view = page ? props.pageView(pageNumber) : undefined
    if (!page || !view) return props.onPicked(null)
    const pageBox = page.getBoundingClientRect()
    const left = pageBox.left + page.clientLeft
    const top = pageBox.top + page.clientTop
    // The box cut to the page, in the page's own pixels.
    const x0 = Math.max(0, rect.left + box.x - left)
    const y0 = Math.max(0, rect.top + box.y - top)
    const x1 = Math.min(page.clientWidth, rect.left + box.x + box.width - left)
    const y1 = Math.min(page.clientHeight, rect.top + box.y + box.height - top)
    if (x1 - x0 < 4 || y1 - y0 < 4) return props.onPicked(null)
    const data = await drawPart(view, { x: x0, y: y0, width: x1 - x0, height: y1 - y0 }).catch(() => null)
    if (layer.current) props.onPicked(data ? { data, page: pageNumber } : null)
  }

  const shown = start && end ? boxOf(start, end) : null
  return (
    <div
      ref={layer}
      className="pdf-region-picker"
      title={t('viewer.pickFormula.hint')}
      onPointerDown={(event) => {
        if (event.button !== 0) return
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        const point = local(event)
        setStart(point)
        setEnd(point)
      }}
      onPointerMove={(event) => {
        if (start) setEnd(local(event))
      }}
      onPointerUp={(event) => {
        if (!start) return
        const to = local(event)
        setStart(null)
        setEnd(null)
        void finish(start, to)
      }}
      onWheel={(event) => {
        // Scrolling still moves the pages under the layer.
        const container = layer.current?.parentElement?.querySelector<HTMLElement>('.pdf-container')
        if (container) {
          container.scrollTop += event.deltaY
          container.scrollLeft += event.deltaX
        }
      }}
    >
      {shown && <div className="pdf-region-box" style={{ left: shown.x, top: shown.y, width: shown.width, height: shown.height }} />}
    </div>
  )
}
