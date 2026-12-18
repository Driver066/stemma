import type { AnnotationEditorUIManager } from 'pdfjs-dist'
import { recordEvent } from './exercises/facts'

export type PdfTool = 'none' | 'highlight' | 'ink' | 'eraser' | 'select'

/**
 * pdf.js puts each drawing in a separate SVG, with its path in defs and
 * a use element painting it. Test the painted shape so erasing inside
 * a loop leaves the loop alone.
 */
function eraserTargets(layer: HTMLElement, manager: AnnotationEditorUIManager) {
  const page = layer.closest('.page')!
  const targets = []
  for (const mark of layer.querySelectorAll<HTMLElement>('.inkEditor, .highlightEditor')) {
    const editor = manager.getEditor(mark.id)
    if (!editor || !('_drawId' in editor) || typeof editor._drawId !== 'number') continue
    const path = page.querySelector<SVGPathElement>(`#path_${editor._drawId}`)
    const use = path?.ownerSVGElement?.querySelector<SVGUseElement>(':scope > use')
    const matrix = use?.getScreenCTM()
    if (!path || !use || !matrix) continue
    const shape = new Path2D()
    for (const transform of path.transform.baseVal) matrix.multiplySelf(transform.matrix)
    shape.addPath(new Path2D(path.getAttribute('d') ?? ''), matrix)
    targets.push({ editor, shape, filled: mark.classList.contains('highlightEditor'), box: use.getBoundingClientRect() })
  }
  return targets
}

const RADIUS = 5

/** A sweep erases whole marks, including those crossed between pointer samples. */
function startErasing(layer: HTMLElement, manager: AnnotationEditorUIManager, press: PointerEvent, signal: AbortSignal): void {
  const targets = eraserTargets(layer, manager)
  const context = document.createElement('canvas').getContext('2d')!
  context.lineWidth = RADIUS * 2
  context.lineCap = context.lineJoin = 'round'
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
      if (mark && !event.shiftKey && !event.metaKey && !event.ctrlKey) {
        const editor = manager.getEditor(mark.id)
        if (editor) manager.setSelected(editor)
      }
      return
    }
    event.preventDefault()
    event.stopPropagation()
    manager.unselectAll()
    if (tool !== 'eraser') return
    gesture?.abort()
    const ac = new AbortController()
    gesture = ac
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
