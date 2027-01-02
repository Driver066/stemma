import { INK_HEIGHT, INK_WIDTH } from '../../../shared/ipad'
import type { InkAction, InkPoint, InkStroke } from '../../../shared/ipad'
import { clampZoom, fingerGestures } from './gestures'
import { canStraighten, shapePoints } from './geometry'
import type { Shape } from './geometry'
import { drawInk, steadyPoint } from './ink'

interface Tool {
  shape: Shape | null
  straighten: boolean
  smooth: boolean
  strength: number
  dashed: boolean
  twoFinger: boolean
  erase: boolean
  color: string
  width: number
}

interface Handlers {
  send(action: InkAction): void
  preview(stroke: InkStroke | null): void
  busy(active: boolean, erased?: boolean): void
  toggleEraser(): void
  zoom(percent: number): void
  guides(ctx: CanvasRenderingContext2D): void
}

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
  let active: {
    pointer: number | null
    stylus: number | null
    unpaired: 'stylus' | 'pointer' | null
    started: number
    start: InkPoint
    moving: 'pointer' | 'stylus' | null
    movedAt: number
    ink: InkStroke | null
    shape: Shape | null
    last: InkPoint
  } | null = null
  // Only a tool switch arms recovery of a missing down. A hover or an
  // unrelated drag across the page must not start a stroke.
  let awaitingContact = false
  let painted: InkStroke | undefined
  let previewAt = 0

  // The paper does not change size when Safari hides its address bar or rotates the device.
  let rect = canvas.getBoundingClientRect()
  let dpr = 1
  let scale = 1
  let fit = 1
  let reportedZoom = 0
  let left = 0
  let top = 0
  const gestures = fingerGestures(() => ({ left, top, scale, fit }), view, handlers.toggleEraser)
  let frame = 0

  // Dragging a shape replaces its outline on each frame. A transparent
  // layer avoids replaying the rest of a large page with each Pencil move.
  const outline = document.createElement('canvas')
  outline.setAttribute('aria-hidden', 'true')
  outline.style.pointerEvents = 'none'
  outline.hidden = true
  canvas.after(outline)
  let shapeFrame = 0
  let holdTimer = 0
  let restingAt: InkPoint | null = null

  function clearShape() {
    window.clearTimeout(holdTimer)
    restingAt = null
    cancelAnimationFrame(shapeFrame)
    shapeFrame = 0
    outline.hidden = true
  }

  function showShape() {
    shapeFrame = 0
    if (!active?.ink || !active.shape) return
    if (outline.width !== canvas.width) outline.width = canvas.width
    if (outline.height !== canvas.height) outline.height = canvas.height
    const layer = outline.getContext('2d')!
    layer.resetTransform()
    layer.clearRect(0, 0, outline.width, outline.height)
    layer.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * left, dpr * top)
    const { ink, shape, start, last } = active
    ink.points = shapePoints(shape, start, last)
    drawInk(layer, ink)
    outline.hidden = false
    previewStroke(ink)
  }

  function previewStroke(ink: InkStroke) {
    if (performance.now() >= previewAt) {
      previewAt = performance.now() + 70
      handlers.preview(ink)
    }
  }

  function checkHold(next: InkPoint) {
    // Tiny movements at rest must not keep restarting the timer.
    if (restingAt && Math.hypot(next[0] - restingAt[0], next[1] - restingAt[1]) * scale < 4) return
    restingAt = next
    window.clearTimeout(holdTimer)
    holdTimer = window.setTimeout(() => {
      if (!active?.ink || active.start !== active.ink.points[0] || !canStraighten(active.ink.points, active.last, scale)) return
      active.shape = 'line'
      // Remove the original freehand trace once. Keep adjusting the endpoint
      // until lift and commit only the final segment as one undoable edit.
      previewAt = 0
      paint()
    }, 450)
  }

  function paint() {
    cancelAnimationFrame(frame)
    frame = 0
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * left, dpr * top)
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, INK_WIDTH, INK_HEIGHT)
    handlers.guides(ctx)
    for (const stroke of strokes) if (!erased.has(stroke.id)) drawInk(ctx, stroke)
    if (active?.shape) {
      cancelAnimationFrame(shapeFrame)
      showShape()
    } else if (active?.ink) drawInk(ctx, active.ink)
  }

  function view(zoom: number, x: number, y: number) {
    scale = zoom
    const dx = rect.width - INK_WIDTH * scale
    const dy = rect.height - INK_HEIGHT * scale
    left = dx >= 0 ? dx / 2 : Math.max(dx, Math.min(0, x))
    top = dy >= 0 ? dy / 2 : Math.max(dy, Math.min(0, y))
    const percent = Math.round(100 * scale / fit)
    if (percent !== reportedZoom) {
      reportedZoom = percent
      handlers.zoom(percent)
    }
    if (!frame) frame = requestAnimationFrame(paint)
  }

  function setZoom(percent: number) {
    gestures.reset()
    const zoom = clampZoom(percent * fit / 100, fit)
    const cx = rect.width / 2
    const cy = rect.height / 2
    view(zoom, cx - (cx - left) * zoom / scale, cy - (cy - top) * zoom / scale)
  }

  // Keep the area being inspected on each page; new pages always open fitted.
  let page = 0
  const views = new Map<number, ReturnType<typeof locationOnPage>>()
  function locationOnPage() {
    return { zoom: scale / fit, x: (rect.width / 2 - left) / scale, y: (rect.height / 2 - top) / scale }
  }

  function restore(location?: ReturnType<typeof locationOnPage>) {
    gestures.reset()
    const zoom = fit * (location?.zoom ?? 1)
    view(zoom, rect.width / 2 - (location?.x ?? INK_WIDTH / 2) * zoom,
      rect.height / 2 - (location?.y ?? INK_HEIGHT / 2) * zoom)
  }

  function resize() {
    const location = locationOnPage()
    const bounds = canvas.getBoundingClientRect()
    if (!bounds.width || !bounds.height) return
    rect = bounds
    dpr = Math.min(2, devicePixelRatio)
    canvas.width = Math.round(rect.width * dpr)
    canvas.height = Math.round(rect.height * dpr)
    fit = Math.min(rect.width / INK_WIDTH, rect.height / INK_HEIGHT)
    restore(location)
    paint()
  }
  resize()
  new ResizeObserver(resize).observe(canvas)

  // Accept fingers immediately on pen lift, including the first tap after
  // erasing. Reject broad palm contacts and ignore all fingers during a stroke.
  function finger(sample: PointerEvent | Touch, phase: 'start' | 'move' | 'end' | 'cancel') {
    if (!enabled || active) return
    const pointer = 'pointerId' in sample
    const width = pointer ? Math.max(sample.width, sample.height) : 2 * Math.max(sample.radiusX, sample.radiusY)
    if (width > 90) phase = 'cancel'
    gestures.sample(pointer ? 'pointer' : 'touch', phase, pointer ? sample.pointerId : sample.identifier,
      { x: sample.clientX - rect.left, y: sample.clientY - rect.top }, tool.twoFinger)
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

  function point(sample: PointerEvent | Touch): InkPoint {
    const x = (sample.clientX - rect.left - left) / scale
    const y = (sample.clientY - rect.top - top) / scale
    const pressure = ('pressure' in sample ? sample.pressure : sample.force) || active?.last[2] || 0.5
    return [Math.round(x * 100) / 100, Math.round(y * 100) / 100, Math.max(0, Math.min(1, Math.round(pressure * 1000) / 1000))]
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
    const { ink, shape, start, last } = active
    clearShape()
    active = null
    const didErase = erased.size > 0
    if (ink && shape) {
      // The lift can arrive before the next animation frame. For closed
      // shapes and arrows the drag endpoint isn't the last point in the path.
      ink.points = shapePoints(shape, start, last)
      drawInk(ctx, ink)
      commit(ink)
    } else if (ink) {
      // Keep the precise endpoint on short ticks and at corners, without waiting
      // for a future sample. This also covers cancellation and desktop finish.
      const tip = ink.points[ink.points.length - 1]
      if (ink.points.length < 8000 && (tip[0] !== last[0] || tip[1] !== last[1])) {
        ink.points.push(last)
        drawInk(ctx, ink, ink.points.length - 1)
      }
      commit(ink)
    } else {
      const ids = Array.from(erased)
      erased.clear()
      for (let i = 0; i < ids.length; i += 2000) handlers.send({ type: 'erase', ids: ids.slice(i, i + 2000) })
    }
    handlers.busy(false, didErase)
  }

  function move(sample: PointerEvent | Touch, ending = false) {
    if (!active) return
    const next = point(sample)
    if (!inside(next)) return finish()
    const prev = active.last
    // Safari may lift the silent twin first, still at its original down
    // position. Keep the moving stream's endpoint instead of losing a shape.
    if (ending && active.shape && active.moving && active.moving !== ('pointerId' in sample ? 'pointer' : 'stylus')) {
      const [x, y] = active.start
      if (Math.hypot(next[0] - x, next[1] - y) * scale < 4 && Math.hypot(prev[0] - x, prev[1] - y) * scale >= 4) return
    }
    if (prev[0] === next[0] && prev[1] === next[1]) return
    active.last = next
    let ink = active.ink
    if (!ink) return erase(prev, next)
    if (active.shape) {
      if (!shapeFrame) shapeFrame = requestAnimationFrame(showShape)
      return
    }

    // Paint just the new segment synchronously. Neither a network round trip nor a redraw
    // of previous strokes is required for ink to appear under the Pencil.
    if (ink.points.length === 8000) {
      active.ink = { ...ink, id: newId(), points: [ink.points[ink.points.length - 1]] }
      commit(ink)
      if (!active) return
      ink = active.ink
    }
    const tip = ink.points[ink.points.length - 1]
    ink.points.push(tool.smooth ? steadyPoint(tip, next, scale, tool.strength) : next)
    drawInk(ctx, ink, ink.points.length - 1)
    if (tool.straighten && active.start === ink.points[0]) checkHold(next)
    previewStroke(ink)
  }

  function begin(sample: PointerEvent | Touch, eraser: boolean) {
    const isPointer = 'pointerId' in sample
    const pen = !isPointer || sample.pointerType === 'pen'
    if (!enabled || (active && !pen)) return
    // A physical Pencil cannot start a second stroke before it has ended
    // the first. Recover even when iPadOS dropped the previous up/cancel.
    finish()
    awaitingContact = false
    const last = point(sample)
    if (!inside(last)) return
    gestures.reset()
    if (frame) paint()
    const ink: InkStroke | null = tool.erase || eraser ? null : {
      id: newId(), width: tool.width, color: tool.color, points: [last], ...(tool.dashed && tool.shape !== 'arrow' && { dashed: true })
    }
    active = {
      pointer: isPointer ? sample.pointerId : null, stylus: isPointer ? null : sample.identifier,
      unpaired: !pen ? null : isPointer ? 'pointer' : 'stylus', started: performance.now(),
      start: last, moving: null, movedAt: 0, ink, last, shape: ink ? tool.shape : null
    }
    handlers.busy(true)
    if (ink) {
      previewAt = performance.now() + 70
      if (active.shape) showShape()
      else drawInk(ctx, ink)
    } else erase(last, last)
  }

  // If Safari supplies both start events, match them only at the same contact.
  // A new press after a lost pointer capture must never join two separate strokes.
  function sameContact(sample: PointerEvent | Touch): boolean {
    if (!active || performance.now() - active.started > 80) return false
    const [x, y] = point(sample)
    return Math.hypot(x - active.start[0], y - active.start[1]) * scale < 4
  }

  // Take the first moving stream, not necessarily the first down. A paired
  // pointer can be silent for the entire swipe. Avoid drawing backwards from
  // duplicate samples, but let the other stream take over if movement stalls.
  function track(source: 'pointer' | 'stylus', sample: PointerEvent | Touch) {
    if (!active) return
    const now = performance.now()
    if (active.moving && active.moving !== source && now - active.movedAt < 24) return
    const last = active.last
    if ('pointerId' in sample) {
      for (const point of sample.getCoalescedEvents?.() ?? []) move(point)
    }
    move(sample)
    if (active && last !== active.last) {
      active.moving = source
      active.movedAt = now
    }
  }

  canvas.addEventListener('pointerdown', e => {
    if (!enabled) return
    e.preventDefault()
    // Capture can fail for very short contacts. The down and the window's
    // up/cancel still form a valid stroke in that case.
    try { canvas.setPointerCapture(e.pointerId) } catch { /* pointer already released */ }
    if (e.pointerType === 'touch') return finger(e, 'start')
    if (e.pointerType !== 'mouse' && e.pointerType !== 'pen') return
    const eraser = e.pointerType === 'pen' && (e.button === 5 || !!(e.buttons & 32))
    if (!eraser && e.button !== 0) return
    if (active?.unpaired === 'stylus' && e.pointerType === 'pen' && sameContact(e)) {
      active.unpaired = null
      active.pointer = e.pointerId
      return
    }
    begin(e, eraser)
  })

  canvas.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return finger(e, 'move')
    if (!active && awaitingContact && e.pointerType === 'pen' && e.pressure > 0 && (e.buttons & 33)) {
      begin(e, !!(e.buttons & 32))
    }
    if (active?.pointer === e.pointerId) track('pointer', e)
  })

  function release(e: PointerEvent) {
    if (e.pointerType === 'touch') return finger(e, e.type === 'pointerup' ? 'end' : 'cancel')
    if (active?.pointer !== e.pointerId) return
    // Capture can be transferred or released during a live contact. The
    // pointer ID is still valid until up/cancel. A late toolbar up can even
    // carry the same ID as the new contact on the sheet.
    if (e.type === 'lostpointercapture' || (e.target instanceof Element && e.target.closest('header'))) return
    if (e.type === 'pointerup') move(e, true)
    else if (active.stylus !== null) {
      active.pointer = null
      active.moving = null
      return
    }
    finish()
  }
  window.addEventListener('pointerup', release, true)
  window.addEventListener('pointercancel', release, true)
  canvas.addEventListener('lostpointercapture', release)

  // iPadOS can also expose a stylus through Touch Events. Associate both
  // streams with one stroke. Never treat a finger as a Pencil.
  function touchEvent(e: TouchEvent) {
    if (e.cancelable) e.preventDefault()
    const phase = e.type === 'touchstart' ? 'start' : e.type === 'touchmove' ? 'move' : e.type === 'touchend' ? 'end' : 'cancel'
    for (const touch of e.changedTouches) {
      if ((touch as Touch & { touchType?: string }).touchType !== 'stylus') {
        finger(touch, phase)
        continue
      }
      if (e.type === 'touchstart') {
        if (active?.unpaired === 'pointer' && sameContact(touch)) {
          active.unpaired = null
          active.stylus = touch.identifier
        } else begin(touch, false)
      } else if (!active && awaitingContact && phase === 'move' && touch.force > 0) {
        begin(touch, false)
      } else if (active?.stylus === touch.identifier) {
        if (phase === 'cancel' && active.pointer !== null) {
          // WebKit may cancel just the Touch stream. Keep using the Pencil.
          active.stylus = null
          active.moving = null
          continue
        }
        if (phase === 'move') track('stylus', touch)
        if (phase === 'end') move(touch, true)
        if (phase === 'end' || phase === 'cancel') finish()
      }
    }
  }
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
    canvas.addEventListener(type, touchEvent, { passive: false })
  }
  // Prevent a browser-level page zoom competing with the canvas on iPadOS.
  canvas.addEventListener('gesturestart', e => e.preventDefault(), { passive: false })
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  function interrupt() {
    gestures.reset()
    finish()
  }
  window.addEventListener('blur', interrupt)
  document.addEventListener('visibilitychange', () => { if (document.hidden) interrupt() })

  return {
    finish,
    changeTool() {
      finish()
      gestures.reset()
      awaitingContact = true
    },
    redraw: paint,
    setZoom,
    resetView: () => setZoom(100),
    update(ready: boolean, next: readonly InkStroke[], index: number) {
      enabled = ready
      if (page !== index) {
        views.set(page, locationOnPage())
        page = index
        restore(views.get(page))
      }
      if (!ready) {
        gestures.reset()
        awaitingContact = false
      }
      if (!ready && active) {
        clearShape()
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
