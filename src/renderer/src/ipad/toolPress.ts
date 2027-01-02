function isTool(action: string) {
  return action === 'pen' || action === 'erase' || action === 'dash' ||
    action === 'shapes' || action.startsWith('shape-') || action.startsWith('color-') || action.startsWith('width-')
}

/** WebKit may send a PointerEvent, a TouchEvent, or both followed by a
 * compatibility click. Activate once at contact, even for a short Pencil tap. */
export function bindTools(app: HTMLElement, finishStroke: () => void, activate: (action: string) => void) {
  const clicks = new WeakMap<HTMLButtonElement, number>()
  let unpaired: { button: HTMLButtonElement; stream: string; time: number } | undefined

  function press(e: PointerEvent | TouchEvent, size: number) {
    const button = (e.target as Element).closest('button')
    const action = button?.dataset.action
    // Only consecutive downs can refer to the same physical tap. A tap
    // elsewhere (including on the paper) makes any earlier pairing stale.
    const last = unpaired
    unpaired = undefined
    if (!button || !action || button.disabled || !isTool(action)) return
    if (e.cancelable) e.preventDefault()
    // A shape choice hides its own button on contact. Keep that press on the
    // fixed header so a drag onto the paper cannot look like a missing pen-down.
    if ('pointerId' in e && e.pointerType === 'pen') {
      try { button.closest('header')?.setPointerCapture(e.pointerId) } catch { /* contact already ended */ }
    }
    const now = performance.now()
    if (last?.button === button && last.stream !== e.type && now - last.time < 100) return
    unpaired = { button, stream: e.type, time: now }
    clicks.set(button, now)
    if (size > 80) return
    finishStroke()
    activate(action)
  }

  app.addEventListener('pointerdown', e => {
    if (e.button === 0) press(e, e.pointerType === 'touch' ? Math.max(e.width, e.height) : 0)
  })
  app.addEventListener('touchstart', e => {
    const contact = e.changedTouches[0]
    if (contact) press(e, 2 * Math.max(contact.radiusX, contact.radiusY))
  }, { passive: false })
  app.addEventListener('click', e => {
    const button = (e.target as Element).closest('button')
    const action = button?.dataset.action
    if (!button || !action || button.disabled) return
    if (isTool(action)) {
      const last = clicks.get(button)
      if (e.detail && last !== undefined && performance.now() - last < 900) {
        clicks.delete(button)
        return
      }
      finishStroke()
    }
    activate(action)
  })
}
