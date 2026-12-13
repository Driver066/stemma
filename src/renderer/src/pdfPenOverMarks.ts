/**
 * Lets the pen draw over the marks already on a page.
 *
 * pdf.js gives each mark a box that takes the pointer: a stroke begun
 * inside the box of a mark (one drawn before, or one in the file when it
 * was opened again) only selects that mark, and nothing new is drawn or
 * saved. With the pen, a press on a mark that is not selected is held back
 * here: if the pointer moves, the stroke starts on the page under it, where
 * it began; if it does not, the mark is selected as before, so that a click
 * still picks a mark to recolour or delete. A mark picked that way is left
 * to pdf.js while it stays selected, so that dragging it moves it. pdf.js
 * also selects each mark as the pen's strokes become one, after a pause:
 * that mark was not picked, and a stroke begun on it draws too.
 */

/** How far, in pixels, the pointer moves before a press on a mark is a stroke. */
const STROKE_START_PX = 3

export function letPenDrawOverMarks(container: HTMLElement, penInUse: () => boolean): () => void {
  /** The press held back, until it is a stroke or a click. */
  let held: { event: PointerEvent; mark: HTMLElement; layer: HTMLElement; stop: () => void } | null = null
  /** The marks picked with a click, which move when dragged while selected. */
  const picked = new WeakSet<Element>()

  const onPointerDown = (event: PointerEvent): void => {
    if (!event.isTrusted || event.button !== 0 || !penInUse()) return
    const target = event.target as Element | null
    const layer = target?.closest<HTMLElement>('.annotationEditorLayer')
    if (!target || !layer || !container.contains(layer)) return
    // The mark itself: a box straight inside the layer.
    let mark: Element | null = target
    while (mark && mark.parentElement !== layer) mark = mark.parentElement
    if (!(mark instanceof HTMLElement) || target === layer) return
    // Its handles and toolbar, and a mark picked to move, work as pdf.js has them.
    if (target.closest('.resizer, .editToolbar')) return
    if (mark.classList.contains('selectedEditor') && picked.has(mark)) return
    // Neither the mark nor the page sees this press yet; no focus moves to the mark.
    event.stopPropagation()
    event.preventDefault()
    held?.stop()
    const ac = new AbortController()
    const options = { capture: true, signal: ac.signal }
    const press = event
    const now: NonNullable<typeof held> = { event: press, mark, layer, stop: () => ac.abort() }
    held = now
    window.addEventListener(
      'pointermove',
      (move) => {
        if (move.pointerId !== press.pointerId) return
        if (Math.hypot(move.clientX - press.clientX, move.clientY - press.clientY) < STROKE_START_PX) return
        finish()
        // The stroke starts where the press was, on the page under the mark.
        layer.dispatchEvent(
          new PointerEvent('pointerdown', {
            bubbles: true,
            cancelable: true,
            composed: true,
            clientX: press.clientX,
            clientY: press.clientY,
            screenX: press.screenX,
            screenY: press.screenY,
            button: 0,
            buttons: 1,
            pointerId: press.pointerId,
            pointerType: press.pointerType,
            isPrimary: press.isPrimary,
            pressure: press.pressure
          })
        )
      },
      options
    )
    const click = (end: PointerEvent): void => {
      if (end.pointerId !== press.pointerId) return
      finish()
      // A click, not a stroke: the mark is selected, as pdf.js selects a mark that takes the focus.
      if (end.type !== 'pointerup' || !now.mark.isConnected) return
      picked.add(now.mark)
      now.mark.focus({ preventScroll: true })
    }
    window.addEventListener('pointerup', click, options)
    window.addEventListener('pointercancel', click, options)
    function finish(): void {
      now.stop()
      if (held === now) held = null
    }
  }

  container.addEventListener('pointerdown', onPointerDown, { capture: true })
  return () => {
    held?.stop()
    held = null
    container.removeEventListener('pointerdown', onPointerDown, { capture: true })
  }
}
