import { INK_HEIGHT, INK_WIDTH } from '../../../shared/ipad'
import type { InkAction, InkPoint, InkStroke } from '../../../shared/ipad'
import { drawInk } from './ink'

interface Tool {
  erase: boolean
  color: string
  width: number
}

interface Handlers {
  send(action: InkAction): void
  preview(stroke: InkStroke | null): void
  busy(active: boolean): void
}

interface Position { x: number; y: number }

function newId(): string {
  // randomUUID is unavailable over plain HTTP.
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('')
}

/** In board coordinates, so an eraser can find a stroke even between widely spaced pencil samples. */
function hitPath(stroke: InkStroke) {
  const [[x, y]] = stroke.points
  const path = new Path2D()
  path.moveTo(x, y)
  let left = x, right = x, top = y, bottom = y
  for (const [px, py] of stroke.points) {
    path.lineTo(px, py)
    left = Math.min(left, px)
    right = Math.max(right, px)
    top = Math.min(top, py)
    bottom = Math.max(bottom, py)
  }
  return { path, left, right, top, bottom }
}

export function mountPaper(canvas: HTMLCanvasElement, tool: Tool, handlers: Handlers) {
  const ctx = canvas.getContext('2d', { desynchronized: true })!
  const hit = document.createElement('canvas').getContext('2d')!
  hit.lineCap = hit.lineJoin = 'round'
  const paths = new WeakMap<InkStroke, ReturnType<typeof hitPath>>()
  const erased = new Set<string>()
  let enabled = false
  let strokes: readonly InkStroke[] = []
  let active: { pointer: number; ink: InkStroke | null; last: InkPoint } | null = null
  let painted: InkStroke | undefined
  let previewAt = 0
  let penUntil = 0

  // The paper does not change size when Safari hides its address bar or rotates the device.
  let rect = canvas.getBoundingClientRect()
  let dpr = 1
  let scale = 1
  let fit = 1
  let left = 0
  let top = 0
  const touches = new Map<number, Position>()
  let pinch: { span: number; scale: number; anchor: Position } | null = null
  let frame = 0

  function paint() {
    cancelAnimationFrame(frame)
    frame = 0
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * left, dpr * top)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, INK_WIDTH, INK_HEIGHT)
    for (const stroke of strokes) if (!erased.has(stroke.id)) drawInk(ctx, stroke)
    if (active?.ink) drawInk(ctx, active.ink)
  }

  function view(zoom: number, x: number, y: number) {
    scale = zoom
    const dx = rect.width - INK_WIDTH * scale
    const dy = rect.height - INK_HEIGHT * scale
    left = dx >= 0 ? dx / 2 : Math.max(dx, Math.min(0, x))
    top = dy >= 0 ? dy / 2 : Math.max(dy, Math.min(0, y))
    if (!frame) frame = requestAnimationFrame(paint)
  }

  function resize() {
    const zoom = scale / fit
    const cx = (rect.width / 2 - left) / scale
    const cy = (rect.height / 2 - top) / scale
    rect = canvas.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    pinch = null
    dpr = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)
    fit = Math.min(rect.width / INK_WIDTH, rect.height / INK_HEIGHT)
    view(fit * zoom, rect.width / 2 - cx * fit * zoom, rect.height / 2 - cy * fit * zoom)
    paint()
  }
  resize()
  new ResizeObserver(resize).observe(canvas)

  function gesture(event: PointerEvent) {
    if (active || performance.now() < penUntil || Math.max(event.width, event.height) > 48) return
    touches.set(event.pointerId, { x: event.clientX - rect.left, y: event.clientY - rect.top })
    if (touches.size !== 2) {
      pinch = null
      return
    }
    const [a, b] = touches.values()
    const span = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2
    if (!pinch) {
      pinch = { span, scale, anchor: { x: (x - left) / scale, y: (y - top) / scale } }
      return
    }
    const zoom = Math.min(fit * 8, Math.max(fit, pinch.scale * span / pinch.span))
    view(zoom, x - pinch.anchor.x * zoom, y - pinch.anchor.y * zoom)
  }

  function erase([x, y]: InkPoint, [toX, toY]: InkPoint) {
    const radius = 9 / scale
    const steps = Math.max(1, Math.ceil(Math.hypot(toX - x, toY - y) / radius))
    for (const stroke of strokes) {
      if (erased.has(stroke.id)) continue
      const box = paths.get(stroke) ?? hitPath(stroke)
      paths.set(stroke, box)
      const reach = radius + stroke.width * 0.75
      if (Math.max(x, toX) < box.left - reach || Math.min(x, toX) > box.right + reach ||
          Math.max(y, toY) < box.top - reach || Math.min(y, toY) > box.bottom + reach) continue
      hit.lineWidth = 2 * reach
      for (let i = 1; i <= steps; i++) {
        const px = x + (toX - x) * i / steps
        const py = y + (toY - y) * i / steps
        // WebKit gives a zero-length path no hit area, even with round caps.
        const touched = stroke.points.length === 1
          ? Math.hypot(px - box.left, py - box.top) <= reach
          : hit.isPointInStroke(box.path, px, py)
        if (!touched) continue
        erased.add(stroke.id)
        if (!frame) frame = requestAnimationFrame(paint)
        break
      }
    }
  }

  function point(event: PointerEvent): InkPoint {
    const x = (event.clientX - rect.left - left) / scale
    const y = (event.clientY - rect.top - top) / scale
    return [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.round((event.pressure || 0.5) * 1000) / 1000]
  }

  function inside([x, y]: InkPoint): boolean {
    return x >= 0 && x <= INK_WIDTH && y >= 0 && y <= INK_HEIGHT
  }

  function commit(ink: InkStroke) {
    // send applies the stroke synchronously. The canvas already shows its final pixels.
    painted = ink
    handlers.send({ type: 'draw', stroke: ink })
    painted = undefined
  }

  function finish() {
    if (!active) return
    const { ink } = active
    active = null
    penUntil = performance.now() + 180
    if (ink) {
      commit(ink)
    } else {
      const ids = Array.from(erased)
      erased.clear()
      for (let i = 0; i < ids.length; i += 2000) handlers.send({ type: 'erase', ids: ids.slice(i, i + 2000) })
    }
    handlers.busy(false)
  }

  function move(e: PointerEvent) {
    if (!active || active.pointer !== e.pointerId) return
    const next = point(e)
    if (!inside(next)) return finish()
    const prev = active.last
    if (prev[0] === next[0] && prev[1] === next[1]) return
    active.last = next
    let ink = active.ink
    if (!ink) return erase(prev, next)

    // Paint just the new segment synchronously. Neither a network round trip nor a redraw
    // of previous strokes is required for ink to appear under the Pencil.
    if (ink.points.length === 8000) {
      active.ink = { ...ink, id: newId(), points: [prev] }
      commit(ink)
      if (!active) return
      ink = active.ink
    }
    ink.points.push(next)
    drawInk(ctx, ink, ink.points.length - 1)
    if (performance.now() >= previewAt) {
      previewAt = performance.now() + 70
      handlers.preview(ink)
    }
  }

  canvas.addEventListener('pointerdown', e => {
    if (!enabled || active) return
    e.preventDefault()
    if (e.isTrusted) canvas.setPointerCapture(e.pointerId)
    if (e.pointerType === 'touch') return gesture(e)
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
    if (e.button !== 0 && e.button !== 5) return
    const last = point(e)
    if (!inside(last)) return
    touches.clear()
    pinch = null
    if (frame) paint()
    const ink = tool.erase || e.button === 5 ? null : { id: newId(), width: tool.width, color: tool.color, points: [last] }
    active = { pointer: e.pointerId, ink, last }
    handlers.busy(true)
    if (ink) {
      drawInk(ctx, ink)
      previewAt = performance.now() + 70
    } else erase(last, last)
  })

  canvas.addEventListener('pointermove', e => {
    if (touches.has(e.pointerId)) return gesture(e)
    if (active?.pointer !== e.pointerId) return
    // Safari may omit coalesced events for a local HTTP page.
    for (const sample of e.getCoalescedEvents?.() ?? []) move(sample)
    move(e)
  })
  function release(e: PointerEvent) {
    if (touches.delete(e.pointerId)) pinch = null
    if (active?.pointer === e.pointerId) finish()
  }
  canvas.addEventListener('pointerup', e => { move(e); release(e) })
  canvas.addEventListener('pointercancel', release)
  canvas.addEventListener('lostpointercapture', release)
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  function interrupt() {
    pinch = null
    touches.clear()
    finish()
  }
  window.addEventListener('blur', interrupt)
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt() })

  return {
    finish,
    resetView: () => view(fit, 0, 0),
    update(ready: boolean, next: readonly InkStroke[]) {
      enabled = ready
      if (!ready && active) {
        active = null
        erased.clear()
        handlers.preview(null)
        handlers.busy(false)
        paint()
      }
      if (next === strokes) return
      const appended = next.length === strokes.length + 1 && next[next.length - 1] === painted
      strokes = next
      if (!appended) paint()
    }
  }
}
