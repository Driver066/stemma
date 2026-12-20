import { PLOT_COLORS } from '../../../shared/plot/scene'
import type { SolidScene } from '../../../shared/plot/solid'
import type { SolidIntersections } from '../../../shared/plot/solidIntersections'
import { shaded, solidMarks } from '../../../shared/plot/solidDraw'
import type { Camera, Mark, View3 } from '../../../shared/plot/solidDraw'

/**
 * A plot in three dimensions painted on a canvas, as the editor shows it
 * while it is turned, in the colors of the page: its text color for the box
 * and numbers, and the color theme's plot colors (`--plot-1` …) for the
 * palette.
 */

export interface Paint {
  text: string
  /** A color of the drawing as the page shows it. */
  color: (color: string) => string
}

/** The page's colors where the canvas is. */
export function paintOf(element: Element): Paint {
  const style = getComputedStyle(element)
  const text = style.getPropertyValue('--text').trim() || style.color || '#222222'
  const palette = PLOT_COLORS.map((color, index) => style.getPropertyValue(`--plot-${index + 1}`).trim() || color)
  return {
    text,
    color: (color) => {
      const index = PLOT_COLORS.indexOf(color)
      return index < 0 ? color : palette[index]
    }
  }
}

const FONT = `11px -apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif`
const NAME_FONT = `italic 15px 'Latin Modern Math', 'STIX Two Math', 'Cambria Math', 'Times New Roman', serif`

/** Paints the scene, seen from the camera, on the canvas at its size in CSS pixels; gives what was painted. */
export function paintSolid(canvas: HTMLCanvasElement, scene: SolidScene, camera: Camera, width: number, height: number, paint: Paint, cuts?: SolidIntersections): { marks: Mark[]; view: View3 } {
  const ratio = window.devicePixelRatio || 1
  if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
    canvas.width = Math.round(width * ratio)
    canvas.height = Math.round(height * ratio)
  }
  const context = canvas.getContext('2d')
  const painted = solidMarks(scene, camera, width, height)
  if (!context) return painted
  context.setTransform(ratio, 0, 0, ratio, 0, 0)
  context.clearRect(0, 0, width, height)
  context.lineJoin = 'round'
  context.lineCap = 'round'
  const shape = (points: readonly number[], close: boolean): void => {
    context.beginPath()
    context.moveTo(points[0], points[1])
    for (let i = 2; i + 1 < points.length; i += 2) context.lineTo(points[i], points[i + 1])
    if (close) context.closePath()
  }
  for (const mark of painted.marks) {
    context.globalAlpha = 1
    context.setLineDash([])
    switch (mark.kind) {
      case 'pane':
        shape(mark.points, true)
        context.fillStyle = paint.text
        context.globalAlpha = 0.035
        context.fill()
        context.globalAlpha = 0.25
        context.strokeStyle = paint.text
        context.lineWidth = 1
        context.stroke()
        break
      case 'triangle': {
        const fill = shaded(paint.color(mark.color), mark.shade)
        shape(mark.points, true)
        context.fillStyle = fill
        context.globalAlpha = cuts ? 0.13 : mark.alpha
        context.fill()
        // Edged in its own color, so that no seams show between triangles; seen through, not, which would show its grid.
        if (cuts || mark.alpha < 1) break
        context.strokeStyle = fill
        context.lineWidth = 1
        context.stroke()
        break
      }
      case 'line':
        if (cuts && mark.item !== null && !mark.segment) break
        shape(mark.points, false)
        if ('text' in mark.ink) {
          context.strokeStyle = paint.text
          context.globalAlpha = mark.ink.text
        } else context.strokeStyle = paint.color(mark.ink.color)
        context.lineWidth = mark.width
        if (mark.dash === 'dashed') context.setLineDash([7, 5])
        else if (mark.dash === 'dotted') context.setLineDash([0.1, 4.5])
        context.stroke()
        break
      case 'point': {
        const color = paint.color(mark.color)
        context.beginPath()
        context.arc(mark.x, mark.y, 4.5, 0, 2 * Math.PI)
        context.fillStyle = color
        context.fill()
        context.strokeStyle = '#ffffff'
        context.lineWidth = 1.2
        context.stroke()
        break
      }
      case 'text':
        context.fillStyle = mark.color ? paint.color(mark.color) : paint.text
        context.textAlign = mark.anchor === 'start' ? 'left' : mark.anchor === 'end' ? 'right' : 'center'
        if (mark.name) context.font = mark.color ? NAME_FONT.replace('15px', '14px') : NAME_FONT
        else {
          context.font = FONT
          context.globalAlpha = 0.7
        }
        context.fillText(mark.text, mark.x, mark.y)
        break
    }
  }
  context.globalAlpha = 1
  if (cuts) {
    // A contrasting halo makes the locus legible over either surface or the page.
    const { project } = painted.view
    context.setLineDash([])
    context.beginPath()
    for (const [a, b] of cuts.segments) {
      const [x, y] = project(a), [u, v] = project(b)
      context.moveTo(x, y)
      context.lineTo(u, v)
    }
    context.strokeStyle = '#ffffff'
    context.lineWidth = 5
    context.stroke()
    context.strokeStyle = '#bb255c'
    context.lineWidth = 2.8
    context.stroke()
    for (const point of cuts.points) {
      const [x, y] = project(point)
      context.beginPath()
      context.arc(x, y, 4.5, 0, 2 * Math.PI)
      context.fillStyle = '#bb255c'
      context.fill()
      context.strokeStyle = '#ffffff'
      context.lineWidth = 1.5
      context.stroke()
    }
  }
  return painted
}
