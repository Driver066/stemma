import type { AnnotationEditorUIManager } from 'pdfjs-dist'
import { recordEvent } from './exercises/facts'
import { translate } from './i18n'

type Editor = ReturnType<AnnotationEditorUIManager['getEditor']>

/** pdf.js paints a path in defs through a use element. Include both transforms. */
export function paintedPath(mark: HTMLElement, editor: Editor) {
  if (!editor || !('_drawId' in editor) || typeof editor._drawId !== 'number') return null
  const path = mark.closest('.page')?.querySelector<SVGPathElement>(`#path_${editor._drawId}`)
  const use = path?.ownerSVGElement?.querySelector<SVGUseElement>(':scope > use')
  const matrix = use?.getScreenCTM()
  if (!path || !use || !matrix) return null
  for (const transform of path.transform.baseVal) matrix.multiplySelf(transform.matrix)
  return { path, matrix, box: use.getBoundingClientRect() }
}

/** Test the centre line against the actual loop, including its concave parts. */
function enclosed(mark: HTMLElement, editor: Editor, loop: SVGPolygonElement, bounds: DOMRect): boolean {
  const drawing = paintedPath(mark, editor)
  if (!drawing) return false
  const { path, matrix, box } = drawing
  if (box.left < bounds.left || box.top < bounds.top || box.right > bounds.right || box.bottom > bounds.bottom) return false
  const toLoop = loop.getScreenCTM()!.inverse().multiply(matrix)
  const length = path.getTotalLength()
  const scale = Math.max(Math.hypot(toLoop.a, toLoop.b), Math.hypot(toLoop.c, toLoop.d))
  // Sample at most three screen pixels apart, also checking both ends and dots.
  const steps = Math.max(1, Math.ceil(length * scale / 3))
  for (let i = 0; i <= steps; i++) {
    const point = path.getPointAtLength(length * i / steps).matrixTransform(toLoop)
    if (!loop.isPointInFill(point)) return false
  }
  return true
}

/** One drag command for the selection. Clamp the whole group before any
 * individual editor can cross the page edge and change its neighbours' spacing. */
function dragGroup(frame: HTMLElement, layer: HTMLElement, manager: AnnotationEditorUIManager, press: PointerEvent, signal: AbortSignal): void {
  const page = layer.getBoundingClientRect()
  const anchor: Editor = manager.firstSelectedEditor
  const box = frame.getBoundingClientRect()
  let dx = 0
  let dy = 0
  const move = (event: PointerEvent): void => {
    if (event.pointerId !== press.pointerId) return
    const x = Math.max(page.left - box.left, Math.min(page.right - box.right, event.clientX - press.clientX))
    const y = Math.max(page.top - box.top, Math.min(page.bottom - box.bottom, event.clientY - press.clientY))
    if (x === dx && y === dy) return
    const [tx, ty] = anchor.screenToPageTranslation(x - dx, y - dy)
    manager.dragSelectedEditors(tx, ty)
    dx = x
    dy = y
  }
  frame.setPointerCapture(press.pointerId)
  manager.setUpDragSession()
  const ac = new AbortController()
  const finish = (): void => {
    ac.abort()
    signal.removeEventListener('abort', finish)
    manager.endDragSession()
  }
  signal.addEventListener('abort', finish, { once: true })
  frame.addEventListener('pointermove', move, { signal: ac.signal })
  frame.addEventListener('pointerup', move, { signal: ac.signal })
  frame.addEventListener('lostpointercapture', finish, { once: true, signal: ac.signal })
}

/** Give the selected strokes one movable frame and one set of controls. */
function showGroup(layer: HTMLElement, marks: HTMLElement[], manager: AnnotationEditorUIManager, signal: AbortSignal): void {
  const page = layer.closest<HTMLElement>('.page')!
  const group = new AbortController()
  const frame = document.createElement('div')
  frame.className = 'pdf-ink-group'
  const bar = document.createElement('div')
  bar.className = 'pdf-ink-group-bar'
  bar.textContent = String(marks.length)
  const remove = translate(document.createElement('button'), {
    title: 'viewer.deleteStrokes', 'aria-label': 'viewer.deleteStrokes'
  })
  const clear = translate(document.createElement('button'), {
    title: 'viewer.deselectMark', 'aria-label': 'viewer.deselectMark'
  })
  remove.type = clear.type = 'button'
  remove.className = 'deleteButton'
  clear.className = 'deselectButton'
  remove.onclick = () => manager.delete()
  clear.onclick = () => manager.unselectAll()
  bar.append(remove, clear)
  frame.append(bar)
  page.append(frame)
  layer.classList.add('pdf-grouped')
  frame.addEventListener('pointerdown', (event) => {
    if (event.target !== frame || event.button !== 0 || !event.isPrimary) return
    event.preventDefault()
    dragGroup(frame, layer, manager, event, group.signal)
  })
  const cleanup = (): void => {
    observer.disconnect()
    group.abort()
    layer.classList.remove('pdf-grouped')
    frame.remove()
    signal.removeEventListener('abort', cleanup)
  }
  const update = (): void => {
    if (layer.querySelectorAll('.selectedEditor').length !== marks.length ||
        marks.some((mark) => !layer.contains(mark) || !mark.classList.contains('selectedEditor'))) {
      cleanup()
      return
    }
    const rect = layer.getBoundingClientRect()
    if (!rect.width || !rect.height) return
    const boxes = marks.map((mark) => mark.getBoundingClientRect())
    const x = Math.min(...boxes.map((box) => box.left)) - rect.left
    const y = Math.min(...boxes.map((box) => box.top)) - rect.top
    const right = Math.max(...boxes.map((box) => box.right)) - rect.left
    const bottom = Math.max(...boxes.map((box) => box.bottom)) - rect.top
    frame.style.left = `${100 * x / rect.width}%`
    frame.style.top = `${100 * y / rect.height}%`
    frame.style.width = `${100 * (right - x) / rect.width}%`
    frame.style.height = `${100 * (bottom - y) / rect.height}%`
    bar.classList.toggle('above', bottom + 42 > rect.height && y > 42)
    bar.classList.toggle('align-left', right < 110)
  }
  // pdf.js can also move or remove strokes with the keyboard or undo.
  const observer = new MutationObserver(update)
  observer.observe(layer, { childList: true, subtree: true, attributeFilter: ['class', 'style'] })
  signal.addEventListener('abort', cleanup, { once: true })
  update()
}

export function startLasso(layer: HTMLElement, manager: AnnotationEditorUIManager, press: PointerEvent, signal: AbortSignal): void {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  const loop = document.createElementNS('http://www.w3.org/2000/svg', 'polygon')
  svg.classList.add('pdf-ink-lasso')
  svg.setAttribute('aria-hidden', 'true')
  svg.append(loop)
  layer.closest('.page')!.append(svg)
  layer.focus({ preventScroll: true })
  layer.setPointerCapture(press.pointerId)
  const ac = new AbortController()
  const cleanup = (): void => {
    ac.abort()
    svg.remove()
    signal.removeEventListener('abort', cleanup)
  }
  const add = (event: PointerEvent): void => {
    if (event.pointerId !== press.pointerId) return
    const rect = svg.getBoundingClientRect()
    const point = svg.createSVGPoint()
    point.x = event.clientX - rect.left
    point.y = event.clientY - rect.top
    loop.points.appendItem(point)
  }
  add(press)
  signal.addEventListener('abort', cleanup, { once: true })
  layer.addEventListener('lostpointercapture', (event) => {
    if (event.pointerId === press.pointerId) cleanup()
  }, { signal: ac.signal })
  layer.addEventListener('pointermove', add, { signal: ac.signal })
  layer.addEventListener('pointerup', (event) => {
    if (event.pointerId !== press.pointerId) return
    add(event)
    const bounds = loop.getBoundingClientRect()
    const marks: HTMLElement[] = []
    if (bounds.width >= 4 && bounds.height >= 4) {
      for (const mark of layer.querySelectorAll<HTMLElement>('.inkEditor')) {
        if (enclosed(mark, manager.getEditor(mark.id), loop, bounds)) marks.push(mark)
      }
    }
    cleanup()
    for (const mark of marks) manager.toggleSelected(manager.getEditor(mark.id))
    if (marks.length > 1) {
      showGroup(layer, marks, manager, signal)
      recordEvent('pdf-lasso')
    }
  }, { signal: ac.signal })
}
