import type { InkStroke } from '../../../shared/ipad'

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
