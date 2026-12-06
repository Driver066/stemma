import type { DiagramArrow } from '../../shared/diagram'

/**
 * Draws the arrows of a commutative diagram made by `diagramHtml`, once
 * the page has laid its cells out: each arrow runs from the edge of the
 * math it starts at to the edge of the math it ends at, and its labels sit
 * beside it. Used in notes and in print.
 */

type Point = [number, number]

interface Box {
  center: Point
  /** Half the width and half the height, with a little room. */
  half: Point
}

const GAP = 4
const SVG = 'http://www.w3.org/2000/svg'

const add = (a: Point, b: Point): Point => [a[0] + b[0], a[1] + b[1]]
const sub = (a: Point, b: Point): Point => [a[0] - b[0], a[1] - b[1]]
const times = (a: Point, k: number): Point => [a[0] * k, a[1] * k]
const length = (a: Point): number => Math.hypot(a[0], a[1])
const unit = (a: Point): Point => {
  const size = length(a)
  return size === 0 ? [1, 0] : [a[0] / size, a[1] / size]
}
/** The left of a way, as one going that way sees it; y grows down the page. */
const left = (u: Point): Point => [u[1], -u[0]]
const rotate = (u: Point, degrees: number): Point => {
  const angle = (degrees * Math.PI) / 180
  const n = left(u)
  return add(times(u, Math.cos(angle)), times(n, Math.sin(angle)))
}
const f = (value: number): string => (Math.round(value * 10) / 10).toString()
const at = (p: Point): string => `${f(p[0])} ${f(p[1])}`

/** Where a ray from the middle of a box, going way `u`, leaves it. */
function edge(box: Box, u: Point): Point {
  if (box.half[0] === 0 && box.half[1] === 0) return box.center
  const across = Math.abs(u[0]) < 1e-9 ? Infinity : box.half[0] / Math.abs(u[0])
  const down = Math.abs(u[1]) < 1e-9 ? Infinity : box.half[1] / Math.abs(u[1])
  return add(box.center, times(u, Math.min(across, down)))
}

function bezier(p: [Point, Point, Point, Point], t: number): Point {
  const s = 1 - t
  return [
    s * s * s * p[0][0] + 3 * s * s * t * p[1][0] + 3 * s * t * t * p[2][0] + t * t * t * p[3][0],
    s * s * s * p[0][1] + 3 * s * s * t * p[1][1] + 3 * s * t * t * p[2][1] + t * t * t * p[3][1]
  ]
}

function tangent(p: [Point, Point, Point, Point], t: number): Point {
  const s = 1 - t
  return unit([
    3 * s * s * (p[1][0] - p[0][0]) + 6 * s * t * (p[2][0] - p[1][0]) + 3 * t * t * (p[3][0] - p[2][0]),
    3 * s * s * (p[1][1] - p[0][1]) + 6 * s * t * (p[2][1] - p[1][1]) + 3 * t * t * (p[3][1] - p[2][1])
  ])
}

/** An arrowhead at `tip`, pointing way `u`: two strokes swept back. */
function head(tip: Point, u: Point, size: number): string {
  const n = left(u)
  const back = times(u, -size)
  const a = add(add(tip, back), times(n, size * 0.62))
  const b = add(add(tip, back), times(n, -size * 0.62))
  const bendA = add(tip, add(times(u, -size * 0.35), times(n, size * 0.12)))
  const bendB = add(tip, add(times(u, -size * 0.35), times(n, -size * 0.12)))
  return `M${at(a)}Q${at(bendA)} ${at(tip)}Q${at(bendB)} ${at(b)}`
}

function boxOf(element: Element | null, origin: DOMRect, fallback: Element): Box {
  const rect = (element ?? fallback).getBoundingClientRect()
  const center: Point = [rect.left + rect.width / 2 - origin.left, rect.top + rect.height / 2 - origin.top]
  if (!element) return { center, half: [0, 0] }
  return { center, half: [rect.width / 2 + GAP, rect.height / 2 + GAP * 0.6] }
}

/** Draws the arrows of the diagram `root`, again each time its size changes. */
export function layoutDiagram(root: HTMLElement): void {
  root.querySelector(':scope > svg.diagram-arrows')?.remove()
  let arrows: DiagramArrow[]
  try {
    arrows = JSON.parse(root.dataset.arrows ?? '[]') as DiagramArrow[]
  } catch {
    return
  }
  const origin = root.getBoundingClientRect()
  if (origin.width === 0) return
  const cell = (place: [number, number]): Box | null => {
    const found = root.querySelector(`[data-cell="${place[0]},${place[1]}"]`)
    return found ? boxOf(found.querySelector('.diagram-node'), origin, found) : null
  }
  const svg = document.createElementNS(SVG, 'svg')
  svg.setAttribute('class', 'diagram-arrows')
  svg.setAttribute('width', String(origin.width))
  svg.setAttribute('height', String(origin.height))
  svg.setAttribute('aria-hidden', 'true')
  const parts: string[] = []
  arrows.forEach((arrow, index) => {
    const from = cell(arrow.from)
    const to = cell(arrow.to)
    if (!from || !to) return
    let u = unit(sub(to.center, from.center))
    // Arrows side by side, as with `shift left`, keep apart.
    const shift = times(left(u), arrow.shift * 4)
    const startWay = rotate(u, arrow.bend)
    const endWay = rotate(u, -arrow.bend)
    const start = add(edge(from, startWay), shift)
    const end = add(edge(to, times(endWay, -1)), shift)
    const span = length(sub(end, start))
    if (span < 2) return
    u = unit(sub(end, start))
    const reach = arrow.bend === 0 ? span / 3 : span * 0.4 / Math.cos((arrow.bend * Math.PI) / 180 / 2)
    const curve: [Point, Point, Point, Point] = [start, add(start, times(startWay, reach)), sub(end, times(endWay, reach)), end]
    const tip = tangent(curve, 1)
    const double = arrow.line === 'double'
    const headSize = double ? 7 : 5.5
    // The line stops short of a double arrow's head, which covers its end.
    const lineEnd = arrow.head === 'double' ? sub(end, times(tip, 2.5)) : end
    const path = (offset: number): string => {
      const n = times(left(u), offset)
      const [a, b, c] = [add(start, n), add(curve[1], n), add(curve[2], n)]
      const d = add(lineEnd, n)
      return arrow.bend === 0 ? `M${at(a)}L${at(d)}` : `M${at(a)}C${at(b)} ${at(c)} ${at(d)}`
    }
    const dash = arrow.line === 'dashed' ? ' stroke-dasharray="4 3"' : arrow.line === 'dotted' ? ' stroke-dasharray="0.6 2.6"' : ''
    if (arrow.line === 'double') parts.push(`<path d="${path(1.6)}${path(-1.6)}"/>`)
    else if (arrow.line !== 'none') parts.push(`<path d="${path(0)}"${dash}/>`)
    if (arrow.head === 'arrow' || arrow.head === 'double') parts.push(`<path d="${head(end, tip, headSize)}"/>`)
    if (arrow.head === 'two heads') parts.push(`<path d="${head(end, tip, headSize)}${head(sub(end, times(tip, 3.5)), tip, headSize)}"/>`)
    const way = tangent(curve, 0)
    const side = left(way)
    if (arrow.tail === 'hook' || arrow.tail === 'hook-other') {
      const n = times(side, arrow.tail === 'hook' ? 5.5 : -5.5)
      parts.push(`<path d="M${at(start)}C${at(sub(start, times(way, 4.5)))} ${at(add(sub(start, times(way, 4.5)), n))} ${at(add(start, n))}"/>`)
    } else if (arrow.tail === 'tail') {
      parts.push(`<path d="${head(add(start, times(way, 4)), way, headSize)}"/>`)
    } else if (arrow.tail === 'mapsto') {
      parts.push(`<path d="M${at(add(start, times(side, 4)))}L${at(sub(start, times(side, 4)))}"/>`)
    }
    // Labels beside the arrow, on its left unless swapped, or on it.
    arrow.labels.forEach((label, number) => {
      const element = root.querySelector<HTMLElement>(`[data-label="${index},${number}"]`)
      if (!element) return
      const width = element.offsetWidth
      const height = element.offsetHeight
      const point = bezier(curve, label.at)
      let center = point
      // A phantom arrow's label stands where its line would be, as a pullback's corner does.
      if (!label.description && arrow.line !== 'none') {
        const n = times(left(tangent(curve, label.at)), label.swap ? -1 : 1)
        const away = (Math.abs(n[0]) * width) / 2 + (Math.abs(n[1]) * height) / 2 + 2.5
        center = add(point, times(n, away))
      }
      element.style.left = `${f(center[0] - width / 2)}px`
      element.style.top = `${f(center[1] - height / 2)}px`
    })
  })
  svg.innerHTML = `<g fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round">${parts.join('')}</g>`
  root.prepend(svg)
}

/** Lays out every diagram in `container`. */
export function layoutDiagrams(container: ParentNode): void {
  for (const root of container.querySelectorAll<HTMLElement>('.diagram')) layoutDiagram(root)
}

/** Lays out a diagram now and whenever its size changes, as when its fonts come in; returns what stops that. */
export function watchDiagram(root: HTMLElement): () => void {
  let frame = 0
  const again = (): void => {
    cancelAnimationFrame(frame)
    frame = requestAnimationFrame(() => layoutDiagram(root))
  }
  const observer = new ResizeObserver(again)
  observer.observe(root)
  again()
  return () => {
    observer.disconnect()
    cancelAnimationFrame(frame)
  }
}
