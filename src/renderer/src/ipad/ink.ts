import type { InkPoint, InkStroke } from '../../../shared/ipad'

/** Measured on the sheet, so zooming or changing the sampling rate never moves the dashes. */
export function dashPattern(width: number): [number, number] {
  return [Math.max(9, width * 4), Math.max(6, width * 3)]
}

// Live strokes are append-only. Remember the distance to the next segment
// without adding local state to the ink that crosses the wire.
const progress = new WeakMap<InkStroke, { next: number; distance: number }>()

/** Pass the first unpainted sample to extend a live stroke without redrawing its earlier segments. */
export function drawInk(context: CanvasRenderingContext2D, stroke: InkStroke, from = 0): void {
  const { points, color, width } = stroke
  if (points.length <= from) return
  let distance = 0
  let cycle = 0
  if (stroke.dashed) {
    const cursor = progress.get(stroke)
    if (cursor?.next === from) distance = cursor.distance
    else {
      for (let i = 1; i < from; i++) {
        distance += Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1])
      }
    }
    const pattern = dashPattern(width)
    cycle = pattern[0] + pattern[1]
    context.save()
    context.setLineDash(pattern)
  }
  context.strokeStyle = context.fillStyle = color
  context.lineCap = 'round'
  let [x, y, pressure] = points[Math.max(0, from - 1)]
  if (from === 0) {
    context.beginPath()
    context.arc(x, y, width * (0.5 + pressure) / 2, 0, 2 * Math.PI)
    context.fill()
  }
  for (let i = Math.max(1, from); i < points.length; i++) {
    const [nextX, nextY, nextPressure] = points[i]
    // Pressure needs a separate canvas path per segment. Keep the dash
    // phase continuous through corners and even sub-pixel samples.
    if (stroke.dashed) {
      context.lineDashOffset = distance % cycle
      distance += Math.hypot(nextX - x, nextY - y)
    }
    context.lineWidth = width * (0.5 + (pressure + nextPressure) / 2)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(nextX, nextY)
    context.stroke()
    x = nextX
    y = nextY
    pressure = nextPressure
  }
  if (stroke.dashed) {
    progress.set(stroke, { next: points.length, distance })
    context.restore()
  }
}

export const DEFAULT_STRENGTH = 65

/** The full previous range fits into 0–55. Above 55, raise both damping
 * and the cutoff for fast strokes. The correction peaks at damping × cutoff
 * / 4, at most 7.68 screen pixels at any zoom, without waiting for more samples. */
export function steadyPoint(previous: InkPoint, point: InkPoint, scale: number, strength = DEFAULT_STRENGTH): InkPoint {
  if (!(strength > 0)) return point
  const amount = Math.min(55, strength) / 55 * 2
  const boost = Math.max(0, amount - 1)
  const extra = Math.min(1, Math.max(0, (strength - 55) / 45))
  const cutoff = 10 + 8 * boost + 14 * extra
  const dx = previous[0] - point[0]
  const dy = previous[1] - point[1]
  const distance = Math.hypot(dx, dy) * scale
  if (!distance || distance >= cutoff) return point
  const damping = 0.56 * Math.min(1, amount) + 0.28 * boost + 0.12 * extra
  const weight = damping * (1 - distance / cutoff)
  return [Math.round((point[0] + dx * weight) * 100) / 100, Math.round((point[1] + dy * weight) * 100) / 100, point[2]]
}
