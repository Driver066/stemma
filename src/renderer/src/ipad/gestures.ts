type Source = 'pointer' | 'touch'
type Phase = 'start' | 'move' | 'end' | 'cancel'
interface Position { x: number; y: number }
interface PaperView { left: number; top: number; scale: number; fit: number }

export function clampZoom(scale: number, fit: number): number {
  return Math.min(fit * 8, Math.max(fit / 2, scale))
}

/** Safari can report each finger twice, with unrelated identifiers. Prefer the
 * Touch stream once it starts, since it survives loss of pointer capture. */
export function fingerGestures(
  current: () => PaperView,
  view: (scale: number, left: number, top: number) => void,
  toggle: () => void
) {
  const fingers = new Map<number, Position>()
  let source: Source | null = null
  let pinch: { span: number; scale: number; anchor: Position } | null = null
  let tap: { start: number; origins: Map<number, Position> } | null = null

  function reset() {
    source = null
    fingers.clear()
    pinch = tap = null
  }

  function sample(stream: Source, phase: Phase, id: number, pos: Position, allowTap: boolean) {
    if (phase === 'start') {
      if (stream === 'pointer' && source === 'touch') return
      if (source !== stream || fingers.has(id)) reset()
      source = stream
      if (allowTap && !fingers.size) tap = { start: performance.now(), origins: new Map() }
      if (tap && (tap.origins.size >= 2 || performance.now() - tap.start > 240)) tap = null
      tap?.origins.set(id, pos)
    } else if (source !== stream || !fingers.has(id)) return

    const start = tap?.origins.get(id)
    if (!start || phase === 'cancel' || Math.hypot(pos.x - start.x, pos.y - start.y) > 11) tap = null
    if (phase === 'cancel' || phase === 'end') {
      fingers.delete(id)
      pinch = null
      if (!fingers.size) {
        const tapped = allowTap && tap?.origins.size === 2 && performance.now() - tap.start <= 420
        reset()
        if (tapped) toggle()
      }
      return
    }
    fingers.set(id, pos)
    if (fingers.size !== 2) {
      pinch = null
      return
    }
    const [a, b] = fingers.values()
    const span = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y))
    const x = (a.x + b.x) / 2
    const y = (a.y + b.y) / 2
    const { scale, fit, left, top } = current()
    if (!pinch) {
      pinch = { span, scale, anchor: { x: (x - left) / scale, y: (y - top) / scale } }
      return
    }
    // Slight drift is common on lift. An intentional change in spacing or
    // movement of either finger commits to navigation for the whole gesture.
    if (tap && Math.abs(span - pinch.span) <= 12) return
    tap = null
    const next = clampZoom(pinch.scale * span / pinch.span, fit)
    view(next, x - pinch.anchor.x * next, y - pinch.anchor.y * next)
  }
  return { reset, sample }
}
