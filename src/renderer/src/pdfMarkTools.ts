import type { AnnotationEditorUIManager } from 'pdfjs-dist'
import { paintedPath, startLasso } from './pdfInkLasso'
import { recordEvent } from './exercises/facts'

export type PdfTool = 'none' | 'highlight' | 'ink' | 'eraser' | 'select'

/** Use the painted line for both erasing and deciding where a lasso can start. */
function targetOf(mark: HTMLElement, manager: AnnotationEditorUIManager) {
  const editor = manager.getEditor(mark.id)
  const drawing = paintedPath(mark, editor)
  if (!drawing) return null
  const { path, matrix, box } = drawing
  const shape = new Path2D()
  shape.addPath(new Path2D(path.getAttribute('d') ?? ''), matrix)
  return { editor, shape, filled: mark.classList.contains('highlightEditor'), box }
}

const RADIUS = 5

function hitContext(): CanvasRenderingContext2D {
  const context = document.createElement('canvas').getContext('2d')!
  context.lineWidth = RADIUS * 2
  context.lineCap = context.lineJoin = 'round'
  return context
}

/** A sweep erases whole marks, including those crossed between pointer samples. */
function startErasing(layer: HTMLElement, manager: AnnotationEditorUIManager, press: PointerEvent, signal: AbortSignal): void {
  const marks = layer.querySelectorAll<HTMLElement>('.inkEditor, .highlightEditor')
  const targets = Array.from(marks, (mark) => targetOf(mark, manager)).filter((target) => target !== null)
  const context = hitContext()
  let previous = press
  const erase = (event: PointerEvent): void => {
    if (event.pointerId !== press.pointerId) return
    const dx = event.clientX - previous.clientX
    const dy = event.clientY - previous.clientY
    const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / RADIUS))
    for (let i = 1; i <= steps; i++) {
      const x = previous.clientX + dx * i / steps
      const y = previous.clientY + dy * i / steps
      for (const { editor, shape, filled, box } of targets) {
        if (x < box.left - RADIUS || x > box.right + RADIUS || y < box.top - RADIUS || y > box.bottom + RADIUS) continue
        if (!editor.div?.isConnected) continue
        if (!context.isPointInStroke(shape, x, y) && !(filled && context.isPointInPath(shape, x, y, 'evenodd'))) continue
        manager.setSelected(editor)
        manager.delete()
        recordEvent('pdf-erase')
      }
    }
    previous = event
  }
  layer.setPointerCapture(press.pointerId)
  layer.addEventListener('pointermove', erase, { signal })
  layer.addEventListener('pointerup', erase, { signal })
  erase(press)
}

/** Select and erase share the enabled ink layer, but never start a drawing. */
export function handleMarkTools(container: HTMLElement, tool: PdfTool, getManager: () => AnnotationEditorUIManager | null): () => void {
  const scope = new AbortController()
  let gesture: AbortController | undefined
  const down = (event: PointerEvent): void => {
    const manager = getManager()
    const target = event.target
    if (!manager || !(target instanceof Element)) return
    const layer = target.closest<HTMLElement>('.annotationEditorLayer')
    if (!layer) return
    if (event.button !== 0 || !event.isPrimary) {
      event.stopPropagation()
      return
    }
    if (tool === 'select' && target !== layer) {
      // pdf.js only starts a drag if the pen mark is already selected.
      const mark = target.closest<HTMLElement>('.inkEditor:not(.selectedEditor)')
      if (!mark || event.shiftKey || event.metaKey || event.ctrlKey) return
      const hit = targetOf(mark, manager)
      if (!hit) return
      if (hitContext().isPointInStroke(hit.shape, event.clientX, event.clientY)) {
        manager.setSelected(hit.editor)
        return
      }
      // Empty space inside a stroke's rectangular editor still starts a lasso.
    }
    event.preventDefault()
    event.stopPropagation()
    manager.unselectAll()
    gesture?.abort()
    const ac = new AbortController()
    gesture = ac
    if (tool === 'select') {
      startLasso(layer, manager, event, ac.signal)
      return
    }
    layer.addEventListener('lostpointercapture', () => ac.abort(), { once: true, signal: ac.signal })
    startErasing(layer, manager, event, ac.signal)
  }
  if (tool === 'ink') {
    // pdf.js finishes the line on window.pointerup. Register after its
    // pointerdown handler so each lift commits one independently erasable mark.
    container.addEventListener('pointerdown', (event) => {
      if (!(event.target instanceof Element) || !event.target.matches('.annotationEditorLayer.drawing')) return
      const page = event.target.closest<HTMLElement>('.page')
      const layer = getManager()?.getLayer(Number(page?.dataset.pageNumber) - 1)
      gesture?.abort()
      const ac = new AbortController()
      gesture = ac
      const finish = (end: PointerEvent): void => {
        if (end.pointerId !== event.pointerId) return
        ac.abort()
        if (end.type === 'pointerup') layer?.endDrawingSession()
      }
      window.addEventListener('pointerup', finish, { signal: ac.signal })
      window.addEventListener('pointercancel', finish, { signal: ac.signal })
    }, { signal: scope.signal })
  }
  if (tool === 'select' || tool === 'eraser') {
    container.addEventListener('pointerdown', down, { capture: true, signal: scope.signal })
  }
  return () => {
    gesture?.abort()
    scope.abort()
  }
}
