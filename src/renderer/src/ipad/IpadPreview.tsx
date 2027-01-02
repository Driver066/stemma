import { Maximize, Minus, Plus } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent } from 'react'
import { INK_HEIGHT, INK_WIDTH } from '../../../shared/ipad'
import type { IpadStatus } from '../../../shared/ipad'
import { t } from '../i18n'
import { drawInk } from './ink'

interface View {
  zoom: number
  /** Offset in units of the fitted page, so resizing or expanding keeps the same area in view. */
  x: number
  y: number
}

const fit: View = { zoom: 1, x: 0, y: 0 }
const minZoom = 0.5
const maxZoom = 8

/** Allow panning at any zoom, but keep at least a corner of the page within reach. */
function move(view: View, dx: number, dy: number): View {
  const limit = view.zoom / 2 + 0.25
  return {
    zoom: view.zoom,
    x: Math.max(-limit, Math.min(limit, view.x + dx)),
    y: Math.max(-limit, Math.min(limit, view.y + dy))
  }
}

function scale(view: View, factor: number, x = 0, y = 0): View {
  const zoom = Math.max(minZoom, Math.min(maxZoom, view.zoom * factor))
  const delta = 1 - zoom / view.zoom
  return move({ ...view, zoom }, (x - view.x) * delta, (y - view.y) * delta)
}

function pageSize(width: number, height: number) {
  const ratio = Math.min(width / INK_WIDTH, height / INK_HEIGHT)
  return { width: ratio * INK_WIDTH, height: ratio * INK_HEIGHT }
}

/** The desktop view is local. Zooming and dragging never send anything to the tablet or change saved ink. */
export function IpadPreview({ strokes, preview, blank }: Pick<IpadStatus, 'strokes' | 'preview'> & { blank: string }) {
  const viewport = useRef<HTMLDivElement>(null)
  const paper = useRef<HTMLCanvasElement>(null)
  const live = useRef<HTMLCanvasElement>(null)
  const drawn = useRef<IpadStatus['strokes']>([])
  const drag = useRef<{ id: number; x: number; y: number } | null>(null)
  const [view, setView] = useState(fit)
  const [page, setPage] = useState(() => pageSize(0, 0))
  useLayoutEffect(() => {
    const area = viewport.current!
    const resize = () => {
      if (area.clientWidth && area.clientHeight) setPage(pageSize(area.clientWidth, area.clientHeight))
    }
    const wheel = (event: WheelEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (!event.deltaY) return
      const rect = area.getBoundingClientRect()
      const { width, height } = pageSize(rect.width, rect.height)
      if (!width || !height) return
      const x = (event.clientX - rect.left - rect.width / 2) / width
      const y = (event.clientY - rect.top - rect.height / 2) / height
      // Trackpad pinch gestures are exposed as small Ctrl+wheel deltas by Chromium.
      const rate = event.deltaMode ? 0.08 : event.ctrlKey ? 0.01 : 0.002
      setView(current => scale(current, Math.exp(-event.deltaY * rate), x, y))
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(area)
    area.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      area.removeEventListener('wheel', wheel)
    }
  }, [])

  // Use a denser raster on Retina screens and when magnified. Cap both
  // layers at 2× regardless of zoom, and pan without rerasterizing.
  const density = page.width * view.zoom * window.devicePixelRatio > INK_WIDTH ? 2 : 1
  useLayoutEffect(() => {
    drawn.current = []
  }, [density])
  useLayoutEffect(() => {
    const ctx = paper.current!.getContext('2d')!
    ctx.setTransform(density, 0, 0, density, 0, 0)
    // Keep the rasterized sheet on append. Only erasing or reordering needs a full repaint.
    const last = drawn.current
    const extend = last.length <= strokes.length && last.every((line, index) => strokes[index] === line)
    if (!extend) ctx.clearRect(0, 0, INK_WIDTH, INK_HEIGHT)
    for (let i = extend ? last.length : 0; i < strokes.length; i++) drawInk(ctx, strokes[i])
    drawn.current = strokes
  }, [strokes, density])
  useLayoutEffect(() => {
    const ctx = live.current!.getContext('2d')!
    ctx.setTransform(density, 0, 0, density, 0, 0)
    ctx.clearRect(0, 0, INK_WIDTH, INK_HEIGHT)
    if (preview) drawInk(ctx, preview)
  }, [preview, density])

  function start(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || drag.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
  }

  function pan(event: PointerEvent<HTMLDivElement>) {
    const last = drag.current
    if (last?.id !== event.pointerId || !page.width) return
    const dx = (event.clientX - last.x) / page.width
    const dy = (event.clientY - last.y) / page.height
    setView(current => move(current, dx, dy))
    last.x = event.clientX
    last.y = event.clientY
  }

  function stop(event: PointerEvent<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = null
  }

  function navigate(event: KeyboardEvent<HTMLDivElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey) return
    switch (event.key) {
      case '+':
      case '=': setView(current => scale(current, 1.25)); break
      case '-': setView(current => scale(current, 0.8)); break
      case '0': setView(fit); break
      case 'ArrowLeft': setView(current => move(current, 0.08, 0)); break
      case 'ArrowRight': setView(current => move(current, -0.08, 0)); break
      case 'ArrowUp': setView(current => move(current, 0, 0.08)); break
      case 'ArrowDown': setView(current => move(current, 0, -0.08)); break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
  }

  const percent = Math.round(view.zoom * 100)
  return (
    <>
      <div ref={viewport} className="ipad-preview" data-strokes={strokes.length} data-preview={!!preview} data-zoom={percent}
        tabIndex={0} role="img" aria-label={t('ipad.pan')} title={t('ipad.pan')}
        onPointerDown={start} onPointerMove={pan} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}
        onDoubleClick={() => setView(fit)} onKeyDown={navigate}>
        <div className="ipad-sheet" style={{
          width: page.width * view.zoom,
          height: page.height * view.zoom,
          transform: `translate(-50%, -50%) translate(${view.x * page.width}px, ${view.y * page.height}px)`
        }}>
          <canvas ref={paper} width={INK_WIDTH * density} height={INK_HEIGHT * density} />
          <canvas ref={live} width={INK_WIDTH * density} height={INK_HEIGHT * density} />
        </div>
        {!strokes.length && !preview && <span>{blank}</span>}
      </div>
      <div className="ipad-zoom">
        <button type="button" className="icon-button ipad-zoom-out" disabled={view.zoom <= minZoom}
          title={t('viewer.zoomOut')} aria-label={t('viewer.zoomOut')} onClick={() => setView(current => scale(current, 0.8))}>
          <Minus size={15} />
        </button>
        <button type="button" className="ipad-fit" title={t('ipad.fit')} aria-label={t('ipad.fit')} onClick={() => setView(fit)}>
          <Maximize size={13} />{percent}%
        </button>
        <button type="button" className="icon-button ipad-zoom-in" disabled={view.zoom >= maxZoom}
          title={t('viewer.zoomIn')} aria-label={t('viewer.zoomIn')} onClick={() => setView(current => scale(current, 1.25))}>
          <Plus size={15} />
        </button>
      </div>
    </>
  )
}
