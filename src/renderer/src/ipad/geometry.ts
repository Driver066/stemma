import { INK_HEIGHT, INK_WIDTH } from '../../../shared/ipad'
import type { InkPoint } from '../../../shared/ipad'

export type Shape = 'line' | 'arrow' | 'rectangle' | 'ellipse'

function point(x: number, y: number): InkPoint {
  return [Math.max(0, Math.min(INK_WIDTH, x)), Math.max(0, Math.min(INK_HEIGHT, y)), 0.5]
}

/** One ordinary stroke per shape, including the arrowhead. */
export function shapePoints(shape: Shape, start: InkPoint, end: InkPoint): InkPoint[] {
  const a = point(start[0], start[1])
  const b = point(end[0], end[1])
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const length = Math.hypot(dx, dy)
  if (!length) return [a]
  if (shape === 'line' || (shape !== 'arrow' && (!dx || !dy))) return [a, b]

  if (shape === 'ellipse') {
    // Keep the chord error below half a sheet pixel, including on large circles.
    const count = 4 * Math.ceil(Math.max(5, Math.sqrt(Math.max(Math.abs(dx), Math.abs(dy)) / 2)))
    const ring: InkPoint[] = []
    for (let i = 0; i < count; i++) {
      const angle = 2 * Math.PI * i / count
      const x = a[0] + dx * (1 + Math.cos(angle)) / 2
      const y = a[1] + dy * (1 + Math.sin(angle)) / 2
      ring.push(point(Math.round(x * 100) / 100, Math.round(y * 100) / 100))
    }
    return [...ring, ring[0]]
  }

  const points = [a]
  // Excalidraw smooths each freehand sample towards its predecessor. Approach
  // sharp turns in successively shorter steps instead of sampling entire edges.
  function corner(tip: InkPoint) {
    const last = points[points.length - 1]
    const x = last[0] - tip[0]
    const y = last[1] - tip[1]
    const distance = Math.hypot(x, y)
    for (let t = 1 / 16; t * distance >= 0.01; t /= 4) {
      points.push(point(tip[0] + t * x, tip[1] + t * y))
    }
    points.push(tip)
  }
  if (shape === 'rectangle') {
    corner(point(b[0], a[1]))
    corner(b)
    corner(point(a[0], b[1]))
    points.push(a)
  } else {
    const ratio = Math.min(0.3, 24 / length)
    const wing = (side: number) => point(b[0] - ratio * (dx + side * dy), b[1] - ratio * (dy - side * dx))
    corner(b)
    corner(wing(0.45))
    corner(b)
    points.push(wing(-0.45))
  }
  return points
}

/** Only straighten a long, nearly straight, one-way stroke. All tolerances
 * refer to the displayed ink, independent of page zoom and sampling rate. */
export function canStraighten(points: readonly InkPoint[], end: InkPoint, scale: number): boolean {
  if (points.length < 2) return false
  const [x, y] = points[0]
  const dx = end[0] - x
  const dy = end[1] - y
  const length = Math.hypot(dx, dy)
  const pixels = length * scale
  if (pixels < 48) return false
  const deviation = Math.min(8, Math.max(3, pixels * 0.04)) / scale
  const slack = 3 / scale
  let furthest = 0
  for (const [px, py] of points) {
    const along = ((px - x) * dx + (py - y) * dy) / length
    const across = ((px - x) * dy - (py - y) * dx) / length
    if (Math.abs(across) > deviation || along < furthest - slack || along > length + slack) return false
    furthest = Math.max(furthest, along)
  }
  return true
}
