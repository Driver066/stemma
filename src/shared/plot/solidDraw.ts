import type { SolidScene } from './solid'
import { plainName } from './svg'

/**
 * A scene in three dimensions as seen from a direction: the marks to paint,
 * back to front, so that what is nearer covers what is behind it. The
 * editor paints them on a canvas while the picture is turned; svg.ts-like
 * `solidSvg` writes them for print and for pictures in exports.
 */

export interface Camera {
  /** About the z axis, from the x axis, in radians. */
  azimuth: number
  /** Above the xy plane, in radians. */
  elevation: number
  /** 1 to fit the box. */
  zoom: number
  /** Every surface seen through, so that what is inside shows. */
  clear?: boolean
}

export const DEFAULT_CAMERA: Camera = { azimuth: (-60 * Math.PI) / 180, elevation: (24 * Math.PI) / 180, zoom: 1 }
export const SOLID_WIDTH = 640
export const SOLID_HEIGHT = 480

/** How a mark is colored: a color as written, or the text's color, as SVG's `currentColor`, at an opacity. */
export type Ink = { color: string } | { text: number }

export type Mark =
  /** A triangle of a surface; `item` is the solid it is of, `index` the triangle. */
  | {
      kind: 'triangle'
      points: [number, number, number, number, number, number]
      color: string
      shade: number
      /** 1, or less for a surface seen through. */
      alpha: number
      item: number
      index: number
      depth: number
    }
  /** `segment`: of a curve, which of the scene's lines it is part of, and where in its points it starts. */
  | { kind: 'line'; points: number[]; ink: Ink; width: number; dash?: 'dashed' | 'dotted'; item: number | null; depth: number; segment?: [number, number] }
  | { kind: 'point'; x: number; y: number; color: string; label: string | null; item: number; depth: number }
  /** A wall of the box behind what is drawn. */
  | { kind: 'pane'; points: number[] }
  /** `color`: a point's name is in its color; the rest are in the text's. */
  | { kind: 'text'; x: number; y: number; text: string; anchor: 'start' | 'middle' | 'end'; name?: boolean; color?: string }

export interface View3 {
  width: number
  height: number
  /** Screen x and y of a point in the box's coordinates, and how near it is: larger is nearer. */
  project: (p: readonly number[]) => [number, number, number]
  /** Toward the viewer, in the box's coordinates. */
  toward: [number, number, number]
}

export function viewOf(scene: SolidScene, camera: Camera, width: number, height: number): View3 {
  const { azimuth: a, elevation: e } = camera
  const toward: [number, number, number] = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]
  const right = [-Math.sin(a), Math.cos(a), 0]
  const up = [-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)]
  // The same size however it is turned: across, the box is never wider than its diagonal across the floor; up and
  // down, never taller than the ball round it. Room is left for the numbers and names around it.
  const across = Math.hypot(scene.scale[0], scene.scale[1])
  const radius = Math.hypot(...scene.scale)
  const size = Math.min((width / 2 - 50) / across, (height / 2 - 34) / radius) * camera.zoom
  const [cx, cy] = [width / 2, height / 2]
  return {
    width,
    height,
    toward,
    project: (p) => [
      cx + size * (p[0] * right[0] + p[1] * right[1]),
      cy - size * (p[0] * up[0] + p[1] * up[1] + p[2] * up[2]),
      p[0] * toward[0] + p[1] * toward[1] + p[2] * toward[2]
    ]
  }
}

/** How much of a surface seen through shows. */
export const CLEAR = 0.4

/** Light from over the viewer's left shoulder, the same however the picture is turned. */
function lightOf(camera: Camera): [number, number, number] {
  const { azimuth: a, elevation: e } = camera
  const toward = [Math.cos(e) * Math.cos(a), Math.cos(e) * Math.sin(a), Math.sin(e)]
  const right = [-Math.sin(a), Math.cos(a), 0]
  const up = [-Math.sin(e) * Math.cos(a), -Math.sin(e) * Math.sin(a), Math.cos(e)]
  const l = [0, 1, 2].map((i) => 0.75 * toward[i] + 0.55 * up[i] - 0.35 * right[i])
  const size = Math.hypot(l[0], l[1], l[2])
  return [l[0] / size, l[1] / size, l[2] / size]
}

/** The marks of the scene, in the order to paint them. */
export function solidMarks(scene: SolidScene, camera: Camera, width = SOLID_WIDTH, height = SOLID_HEIGHT): { marks: Mark[]; view: View3 } {
  const view = viewOf(scene, camera, width, height)
  const { project, toward } = view
  const [sx, sy, sz] = scene.scale
  const marks: Mark[] = []

  // The three walls of the box behind, with the grid of the ticks on them.
  const normalOf = (value: number, axis: 0 | 1 | 2): number => {
    const [from, to] = axis === 0 ? [scene.box.x0, scene.box.x1] : axis === 1 ? [scene.box.y0, scene.box.y1] : [scene.box.z0, scene.box.z1]
    return ((2 * (value - from)) / (to - from) - 1) * scene.scale[axis]
  }
  const half = [sx, sy, sz]
  // The far side along each axis: where the wall across it stands.
  const far = [0, 1, 2].map((axis) => (toward[axis] > 0 ? -half[axis] : half[axis]))
  const near = far.map((value) => -value)
  const corner = (axis: number, u: number, v: number, a: number, b: number): number[] => {
    const p = [0, 0, 0]
    p[axis] = far[axis]
    p[a] = u
    p[b] = v
    return p
  }
  const gridLines: Mark[] = []
  for (const axis of [0, 1, 2] as const) {
    const [a, b] = [0, 1, 2].filter((other) => other !== axis) as (0 | 1 | 2)[]
    const quad = [
      corner(axis, -half[a], -half[b], a, b),
      corner(axis, half[a], -half[b], a, b),
      corner(axis, half[a], half[b], a, b),
      corner(axis, -half[a], half[b], a, b)
    ].flatMap((p) => project(p).slice(0, 2))
    marks.push({ kind: 'pane', points: quad })
    for (const [along, other] of [
      [a, b],
      [b, a]
    ] as const) {
      for (const tick of scene.ticks[(['x', 'y', 'z'] as const)[along]]) {
        const at = normalOf(tick.value, along)
        if (Math.abs(at) > half[along] + 1e-9) continue
        const p = [0, 0, 0]
        const q = [0, 0, 0]
        p[axis] = q[axis] = far[axis]
        p[along] = q[along] = at
        p[other] = -half[other]
        q[other] = half[other]
        gridLines.push({ kind: 'line', points: [...project(p).slice(0, 2), ...project(q).slice(0, 2)], ink: { text: 0.13 }, width: 1, item: null, depth: -Infinity })
      }
    }
  }
  for (const mark of gridLines) marks.push(mark)

  // Ticks' numbers and the axes' names, along edges of the box toward the viewer.
  const labels: Mark[] = []
  const centre = project([0, 0, 0])
  const along = (axis: 0 | 1 | 2, edge: number[]): void => {
    const name = (['x', 'y', 'z'] as const)[axis]
    const p0 = [...edge]
    const p1 = [...edge]
    p0[axis] = -half[axis]
    p1[axis] = half[axis]
    const [a, b] = [project(p0), project(p1)]
    // Away from the middle of the picture, across the edge.
    const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
    let [ox, oy] = [mid[0] - centre[0], mid[1] - centre[1]]
    const length = Math.hypot(ox, oy) || 1
    ;[ox, oy] = [ox / length, oy / length]
    const anchor = (dx: number): 'start' | 'middle' | 'end' => (dx > 0.35 ? 'start' : dx < -0.35 ? 'end' : 'middle')
    for (const tick of scene.ticks[name]) {
      const at = normalOf(tick.value, axis)
      if (Math.abs(at) > half[axis] + 1e-9) continue
      const p = [...edge]
      p[axis] = at
      const [x, y] = project(p)
      labels.push({ kind: 'text', x: x + ox * 14, y: y + oy * 14 + 4, text: tick.label, anchor: anchor(ox) })
    }
    labels.push({ kind: 'text', x: mid[0] + ox * 34, y: mid[1] + oy * 34 + 5, text: name, anchor: anchor(ox), name: true })
  }
  // x and y along the bottom edges nearest the viewer; z up the edge furthest to the left.
  const bottom = toward[2] >= 0 ? -half[2] : half[2]
  along(0, [0, near[1], bottom])
  along(1, [near[0], 0, bottom])
  const verticals = [
    [-half[0], -half[1]],
    [half[0], -half[1]],
    [half[0], half[1]],
    [-half[0], half[1]]
  ]
    // Not the corner nearest the viewer, which would put the numbers over what is drawn.
    .filter(([x, y]) => !(x === near[0] && y === near[1]))
    .map(([x, y]) => ({ x, y, screen: project([x, y, 0])[0] }))
    .sort((p, q) => p.screen - q.screen)
  along(2, [verticals[0].x, verticals[0].y, 0])

  // What is drawn: triangles, lines and points by how near they are, the furthest first.
  const drawn: Mark[] = []
  const light = lightOf(camera)
  const { triangles, normals, triangleItem } = scene
  const count = triangleItem.length
  for (let t = 0; t < count; t++) {
    const o = t * 9
    const a = project([triangles[o], triangles[o + 1], triangles[o + 2]])
    const b = project([triangles[o + 3], triangles[o + 4], triangles[o + 5]])
    const c = project([triangles[o + 6], triangles[o + 7], triangles[o + 8]])
    const n = [normals[t * 3], normals[t * 3 + 1], normals[t * 3 + 2]]
    // Lit on either side.
    const lambert = Math.abs(n[0] * light[0] + n[1] * light[1] + n[2] * light[2])
    const item = triangleItem[t]
    drawn.push({
      kind: 'triangle',
      points: [a[0], a[1], b[0], b[1], c[0], c[1]],
      color: scene.colors[item],
      shade: 0.42 + 0.58 * lambert,
      alpha: camera.clear || scene.clear?.[item] ? CLEAR : 1,
      item,
      index: t,
      depth: (a[2] + b[2] + c[2]) / 3
    })
  }
  for (const [index, line] of scene.lines.entries()) {
    const { points } = line
    // Lines of a mesh lie on their surface: a little nearer, so that the triangles beside them do not hide them.
    const lift = line.mesh ? 0.03 : 0.01
    const width = line.mesh ? 0.8 : line.width === 'thick' ? 3.6 : line.width === 'thin' ? 1.4 : 2.4
    const ink: Ink = line.mesh ? { text: 0.28 } : { color: line.color }
    for (let i = 0; i + 5 < points.length; i += 3) {
      if (Number.isNaN(points[i]) || Number.isNaN(points[i + 3])) continue
      const a = project([points[i], points[i + 1], points[i + 2]])
      const b = project([points[i + 3], points[i + 4], points[i + 5]])
      drawn.push({
        kind: 'line',
        points: [a[0], a[1], b[0], b[1]],
        ink,
        width,
        dash: line.dash,
        item: line.item,
        depth: (a[2] + b[2]) / 2 + lift,
        segment: line.mesh ? undefined : [index, i]
      })
    }
  }
  for (const arrow of scene.arrows) {
    const a = project(arrow.from)
    const b = project(arrow.to)
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
    const length = Math.hypot(dx, dy)
    const head = Math.min(7, length * 0.4)
    const [ux, uy] = length > 0 ? [dx / length, dy / length] : [0, 0]
    const points = [a[0], a[1], b[0], b[1], b[0] - head * (ux - 0.5 * uy), b[1] - head * (uy + 0.5 * ux), b[0], b[1], b[0] - head * (ux + 0.5 * uy), b[1] - head * (uy - 0.5 * ux)]
    drawn.push({ kind: 'line', points, ink: { color: arrow.color }, width: 1.4, item: arrow.item, depth: (a[2] + b[2]) / 2 })
  }
  for (const point of scene.points) {
    const [x, y, depth] = project(point.at)
    drawn.push({ kind: 'point', x, y, color: point.color, label: point.label, item: point.item, depth: depth + 0.08 })
  }
  drawn.sort((p, q) => (p as { depth: number }).depth - (q as { depth: number }).depth)
  // Points' names over everything, as long as the point itself shows: not under a triangle nearer than it.
  const names: Mark[] = []
  drawn.forEach((mark, index) => {
    if (mark.kind !== 'point' || !mark.label) return
    const hidden = drawn.slice(index + 1).some((other) => other.kind === 'triangle' && other.alpha === 1 && covers(other.points, mark.x, mark.y))
    if (!hidden) names.push({ kind: 'text', x: mark.x + 8, y: mark.y - 7, text: plainName(mark.label), anchor: 'start', name: true, color: mark.color })
  })
  // A family of surfaces gives more marks than a call can take as arguments: append one at a time.
  for (const list of [drawn, labels, names]) for (const mark of list) marks.push(mark)
  return { marks, view }
}

/** Whether a triangle on the screen covers a point. */
function covers([ax, ay, bx, by, cx, cy]: readonly number[], x: number, y: number): boolean {
  const side = (px: number, py: number, qx: number, qy: number): number => (qx - px) * (y - py) - (qy - py) * (x - px)
  const [d1, d2, d3] = [side(ax, ay, bx, by), side(bx, by, cx, cy), side(cx, cy, ax, ay)]
  return (d1 > 0 && d2 > 0 && d3 > 0) || (d1 < 0 && d2 < 0 && d3 < 0)
}

/** `#rrggbb` or `rgb(r, g, b)` as numbers, or null. */
export function rgbOf(color: string): [number, number, number] | null {
  const hex = /^#([0-9a-f]{6})$/i.exec(color.trim())
  if (hex) {
    const n = parseInt(hex[1], 16)
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  }
  const short = /^#([0-9a-f]{3})$/i.exec(color.trim())
  if (short) return short[1].split('').map((digit) => parseInt(digit + digit, 16)) as [number, number, number]
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(color.trim())
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  return null
}

/** A color made darker by a share of light, from 0 to 1. */
export function shaded(color: string, shade: number): string {
  const rgb = rgbOf(color)
  if (!rgb) return color
  const [r, g, b] = rgb.map((channel) => Math.round(channel * shade))
  return `rgb(${r},${g},${b})`
}

const escape = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)
const FONT = `font-family="-apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif"`
const NAME_FONT = `font-family="'Latin Modern Math', 'STIX Two Math', 'Cambria Math', 'Times New Roman', serif" font-style="italic"`

/** The scene as SVG, seen from the camera: text and the box in `currentColor`, so it reads on a dark page too. */
export function solidSvg(scene: SolidScene, camera: Camera = DEFAULT_CAMERA, width = SOLID_WIDTH, height = SOLID_HEIGHT): string {
  const { marks } = solidMarks(scene, camera, width, height)
  const r = (value: number): number => Math.round(value * 10) / 10
  const path = (points: number[], close: boolean): string => {
    let d = ''
    for (let i = 0; i + 1 < points.length; i += 2) d += `${i === 0 ? 'M' : 'L'}${r(points[i])} ${r(points[i + 1])}`
    return close ? d + 'Z' : d
  }
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" class="plot-svg plot-svg-3d" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" ` +
      `role="img" overflow="hidden" ${FONT} font-size="11">`
  ]
  for (const mark of marks) {
    switch (mark.kind) {
      case 'pane':
        parts.push(`<path d="${path(mark.points, true)}" fill="currentColor" fill-opacity="0.035" stroke="currentColor" stroke-opacity="0.25" stroke-width="1"/>`)
        break
      case 'triangle': {
        const fill = shaded(mark.color, mark.shade)
        // Edged in its own color, so that no seams show between triangles; seen through, not, which would show its grid.
        if (mark.alpha < 1) parts.push(`<path d="${path(mark.points, true)}" fill="${fill}" fill-opacity="${mark.alpha}"/>`)
        else parts.push(`<path d="${path(mark.points, true)}" fill="${fill}" stroke="${fill}" stroke-width="1" stroke-linejoin="round"/>`)
        break
      }
      case 'line': {
        const stroke = 'text' in mark.ink ? `stroke="currentColor" stroke-opacity="${mark.ink.text}"` : `stroke="${mark.ink.color}"`
        const dash = mark.dash === 'dashed' ? ' stroke-dasharray="7 5"' : mark.dash === 'dotted' ? ' stroke-dasharray="0.1 4.5"' : ''
        parts.push(`<path d="${path(mark.points, false)}" fill="none" ${stroke} stroke-width="${mark.width}"${dash} stroke-linecap="round" stroke-linejoin="round"/>`)
        break
      }
      case 'point':
        parts.push(`<circle cx="${r(mark.x)}" cy="${r(mark.y)}" r="4.5" fill="${mark.color}" stroke="#ffffff" stroke-width="1.2"/>`)
        break
      case 'text':
        parts.push(
          mark.name
            ? `<text x="${r(mark.x)}" y="${r(mark.y)}" text-anchor="${mark.anchor}" fill="${mark.color ?? 'currentColor'}" font-size="${mark.color ? 14 : 15}" ${NAME_FONT}>${escape(mark.text)}</text>`
            : `<text x="${r(mark.x)}" y="${r(mark.y)}" text-anchor="${mark.anchor}" fill="currentColor" fill-opacity="0.7">${escape(mark.text)}</text>`
        )
        break
    }
  }
  parts.push('</svg>')
  return parts.join('')
}

/** A point of the box's coordinates in the block's own: x, y and z as written. */
export function worldOf(scene: SolidScene, p: readonly number[]): [number, number, number] {
  const { box, scale } = scene
  const spans: [number, number][] = [
    [box.x0, box.x1],
    [box.y0, box.y1],
    [box.z0, box.z1]
  ]
  return spans.map(([from, to], axis) => from + ((p[axis] / scale[axis] + 1) / 2) * (to - from)) as [number, number, number]
}

/**
 * What is under a point of the picture: the nearest surface, curve or
 * point there that is not hidden, and where on it, in x, y and z.
 */
export function solidAt(scene: SolidScene, marks: readonly Mark[], x: number, y: number, opaqueOnly = false): { item: number; at: [number, number, number] } | null {
  for (let m = marks.length - 1; m >= 0; m--) {
    const mark = marks[m]
    if (opaqueOnly && (mark.kind !== 'triangle' || mark.alpha < 1)) continue
    if (mark.kind === 'point') {
      if (Math.hypot(mark.x - x, mark.y - y) > 6) continue
      const point = scene.points.find((each) => each.item === mark.item)
      if (point) return { item: mark.item, at: worldOf(scene, point.at) }
    } else if (mark.kind === 'line' && mark.item !== null && mark.segment) {
      const [ax, ay, bx, by] = mark.points
      const length = (bx - ax) ** 2 + (by - ay) ** 2
      const s = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / length))
      if (Math.hypot(ax + s * (bx - ax) - x, ay + s * (by - ay) - y) > 4) continue
      const [line, i] = mark.segment
      const points = scene.lines[line].points
      return { item: mark.item, at: worldOf(scene, [0, 1, 2].map((k) => points[i + k] + s * (points[i + 3 + k] - points[i + k]))) }
    } else if (mark.kind === 'triangle') {
      const [ax, ay, bx, by, cx, cy] = mark.points
      const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
      if (Math.abs(d) < 1e-12) continue
      const l1 = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d
      const l2 = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d
      const l3 = 1 - l1 - l2
      if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue
      const o = mark.index * 9
      const t = scene.triangles
      const p = [0, 1, 2].map((i) => l1 * t[o + i] + l2 * t[o + 3 + i] + l3 * t[o + 6 + i])
      return { item: mark.item, at: worldOf(scene, p) }
    }
  }
  return null
}
