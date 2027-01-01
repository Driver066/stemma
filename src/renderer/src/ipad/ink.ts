import type { InkPoint, InkStroke } from '../../../shared/ipad'

/** Pass the first unpainted sample to extend a live stroke without redrawing its earlier segments. */
export function drawInk(context: CanvasRenderingContext2D, stroke: InkStroke, from = 0): void {
  const { points, color, width } = stroke
  if (points.length <= from) return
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
    context.lineWidth = width * (0.5 + (pressure + nextPressure) / 2)
    context.beginPath()
    context.moveTo(x, y)
    context.lineTo(nextX, nextY)
    context.stroke()
    x = nextX
    y = nextY
    pressure = nextPressure
  }
}

/** A short, causal filter. Only damp sub-pixel jitter, never wait for a second
 * sample or drag the tip behind a fast line. Distances are in screen pixels. */
export function steadyPoint(previous: InkPoint, point: InkPoint, scale: number): InkPoint {
  const dx = previous[0] - point[0]
  const dy = previous[1] - point[1]
  const distance = Math.hypot(dx, dy) * scale
  if (!distance || distance >= 10) return point
  const weight = 0.32 * (1 - distance / 10)
  return [Math.round((point[0] + dx * weight) * 100) / 100, Math.round((point[1] + dy * weight) * 100) / 100, point[2]]
}
