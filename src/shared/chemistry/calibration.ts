import { readAmount } from './ice'
import { PLOT_COLORS } from '../plot/scene'
import type { Scene, Shape } from '../plot/scene'

/**
 * A calibration curve: standards fitted to a line by least squares, and
 * unknowns read off it, with the uncertainty that the scatter of the
 * standards gives them. Written in a ```calibration block:
 *
 *     x: concentration (mg/L)
 *     y: absorbance
 *     0, 0.002
 *     1.0, 0.101
 *     2.0, 0.198
 *     unknown: 0.150, 0.153, 0.149
 *     unknown B: 0.075
 *
 * Each standard is an x and a y, split by a comma, a tab or spaces. An
 * unknown is one or more measured y, the same sample measured again.
 */

export interface Unknown {
  name: string
  /** The y measured, and their mean. */
  ys: number[]
  y: number
  /** The x it gives, and its standard uncertainty. */
  x: number
  sx: number
  line: number
}

export interface CalibrationFit {
  xLabel: string
  yLabel: string
  points: { x: number; y: number }[]
  slope: number
  intercept: number
  /** Standard uncertainties of the slope and intercept. */
  sSlope: number
  sIntercept: number
  /** The standard deviation of y about the line. */
  sy: number
  rSquared: number
  unknowns: Unknown[]
}

export type CalibrationResult =
  | { kind: 'fit'; fit: CalibrationFit }
  | {
      kind: 'problem'
      problem: 'too-few' | 'same-x' | 'bad-line'
      line: number
      text?: string
    }

const LABEL = /^\s*(x|y)\s*[:：]\s*(.+)$/i
const UNKNOWN = /^\s*(?:unknown|sample|未知|样品)\s*([^:：]*?)\s*[:：]\s*(.+)$/i

function numbers(text: string): number[] | null {
  const parts = text
    .trim()
    .split(/\s*[,，;；\t]\s*|\s+/)
    .filter((part) => part !== '')
  const values = parts.map((part) => readAmount(part))
  return values.every((value): value is number => value !== null) ? values : null
}

export function readCalibration(source: string): CalibrationResult {
  let xLabel = ''
  let yLabel = ''
  const points: { x: number; y: number }[] = []
  const pending: { name: string; ys: number[]; line: number }[] = []
  const lines = source.split('\n')
  for (const [index, raw] of lines.entries()) {
    const line = raw.replace(/(^|\s)#.*$/, '').trim()
    if (line === '') continue
    const label = LABEL.exec(line)
    if (label && !/^[\d.+-]/.test(label[2].trim())) {
      if (label[1].toLowerCase() === 'x') xLabel = label[2].trim()
      else yLabel = label[2].trim()
      continue
    }
    const unknown = UNKNOWN.exec(line)
    if (unknown) {
      const ys = numbers(unknown[2])
      if (!ys || ys.length === 0)
        return {
          kind: 'problem',
          problem: 'bad-line',
          line: index,
          text: line
        }
      pending.push({ name: unknown[1], ys, line: index })
      continue
    }
    const pair = numbers(line)
    if (!pair || pair.length !== 2) return { kind: 'problem', problem: 'bad-line', line: index, text: line }
    points.push({ x: pair[0], y: pair[1] })
  }
  if (points.length < 3) return { kind: 'problem', problem: 'too-few', line: 0 }
  const n = points.length
  const meanX = points.reduce((sum, p) => sum + p.x, 0) / n
  const meanY = points.reduce((sum, p) => sum + p.y, 0) / n
  const sxx = points.reduce((sum, p) => sum + (p.x - meanX) ** 2, 0)
  const sxy = points.reduce((sum, p) => sum + (p.x - meanX) * (p.y - meanY), 0)
  const syy = points.reduce((sum, p) => sum + (p.y - meanY) ** 2, 0)
  if (!(sxx > 0)) return { kind: 'problem', problem: 'same-x', line: 0 }
  const slope = sxy / sxx
  const intercept = meanY - slope * meanX
  const residuals = points.reduce((sum, p) => sum + (p.y - (slope * p.x + intercept)) ** 2, 0)
  const sy = Math.sqrt(residuals / (n - 2))
  const sumX2 = points.reduce((sum, p) => sum + p.x ** 2, 0)
  const sSlope = sy / Math.sqrt(sxx)
  const sIntercept = sy * Math.sqrt(sumX2 / (n * sxx))
  const rSquared = syy > 0 ? 1 - residuals / syy : 1
  const unknowns: Unknown[] = pending.map(({ name, ys, line }) => {
    const k = ys.length
    const y = ys.reduce((sum, value) => sum + value, 0) / k
    const x = (y - intercept) / slope
    // As in Harris, Quantitative Chemical Analysis: s_x = s_y/|m| √(1/k + 1/n + (ȳ − ȳ_std)² / (m² Σ(xᵢ − x̄)²)).
    const sx = slope === 0 ? NaN : (sy / Math.abs(slope)) * Math.sqrt(1 / k + 1 / n + (y - meanY) ** 2 / (slope ** 2 * sxx))
    return { name, ys, y, x, sx, line }
  })
  return {
    kind: 'fit',
    fit: {
      xLabel,
      yLabel,
      points,
      slope,
      intercept,
      sSlope,
      sIntercept,
      sy,
      rSquared,
      unknowns
    }
  }
}

/** The standards, the line and the unknowns, as a plot. */
export function calibrationScene(fit: CalibrationFit, width = 480, height = 300): Scene {
  const xs = [...fit.points.map((p) => p.x), ...fit.unknowns.map((u) => u.x).filter(Number.isFinite), 0]
  const ys = [...fit.points.map((p) => p.y), ...fit.unknowns.map((u) => u.y), 0]
  const pad = (low: number, high: number): [number, number] => {
    const span = high - low || Math.abs(high) || 1
    return [low - span * 0.08, high + span * 0.08]
  }
  const [x0, x1] = pad(Math.min(...xs), Math.max(...xs))
  const [y0, y1] = pad(Math.min(...ys), Math.max(...ys))
  const px = (x: number): number => ((x - x0) / (x1 - x0)) * width
  const py = (y: number): number => height - ((y - y0) / (y1 - y0)) * height
  const r = (value: number): number => Math.round(value * 10) / 10
  const at = (x: number): number => fit.slope * x + fit.intercept
  const shapes: Shape[] = [
    {
      kind: 'path',
      d: `M${r(px(x0))} ${r(py(at(x0)))}L${r(px(x1))} ${r(py(at(x1)))}`,
      color: PLOT_COLORS[0],
      item: 0
    }
  ]
  for (const point of fit.points)
    shapes.push({
      kind: 'point',
      x: px(point.x),
      y: py(point.y),
      color: PLOT_COLORS[0],
      label: null,
      item: 0
    })
  for (const unknown of fit.unknowns) {
    if (!Number.isFinite(unknown.x)) continue
    shapes.push({
      kind: 'point',
      x: px(unknown.x),
      y: py(unknown.y),
      color: PLOT_COLORS[1],
      label: unknown.name || null,
      item: 1
    })
  }
  return {
    width,
    height,
    view: { x0, x1, y0, y1 },
    horizontal: 'x',
    vertical: 'y',
    piX: false,
    piY: false,
    shapes,
    legend: [],
    problems: []
  }
}
