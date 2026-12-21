import { themedPlotColor } from './scene'
import type { Scene } from './scene'

/**
 * A scene as SVG: a light grid, the axes with their numbers and names, and
 * what is drawn. Lines and text of the frame are in `currentColor`, so the
 * picture takes the color of the text around it, on a dark page too.
 */

/**
 * A fill or stroke of a color. A color of the plot palette also goes in a
 * style, where the color theme's variable can reach it; the attribute stays
 * for whatever reads the SVG without styles.
 */
function paint(property: 'fill' | 'stroke', color: string): string {
  const themed = themedPlotColor(color)
  return themed === color ? `${property}="${color}"` : `${property}="${color}" style="${property}: ${themed}"`
}

export interface Tick {
  value: number
  label: string
}

const SUPERSCRIPT: Record<string, string> = { '-': '⁻', '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹' }

/** The step between ticks: 1, 2 or 5 times a power of ten, near `span / count`. */
function niceStep(span: number, count: number): number {
  const raw = span / Math.max(1, count)
  const power = Math.pow(10, Math.floor(Math.log10(raw)))
  for (const step of [1, 2, 5]) if (step * power >= raw) return step * power
  return 10 * power
}

/** A number for a tick, with as many decimals as the step needs, and powers of ten for very large or small ones. */
export function tickLabel(value: number, step: number): string {
  if (Math.abs(value) < step * 1e-6) return '0'
  const size = Math.abs(value)
  if (size >= 1e5 || size < 1e-3) {
    const exponent = Math.floor(Math.log10(size))
    let mantissa = value / Math.pow(10, exponent)
    mantissa = Math.round(mantissa * 100) / 100
    const power = String(exponent)
      .split('')
      .map((char) => SUPERSCRIPT[char] ?? char)
      .join('')
    return `${mantissa === 1 ? '' : mantissa === -1 ? '−' : String(mantissa).replace('-', '−') + '×'}10${power}`
  }
  const decimals = Math.max(0, -Math.floor(Math.log10(step) + 1e-9))
  return value.toFixed(decimals).replace('-', '−')
}

/** π/2, 3π/4, −π and the like. */
function piLabel(multiple: number, denominator: number): string {
  const numerator = Math.round(multiple * denominator)
  if (numerator === 0) return '0'
  const divisor = gcd(Math.abs(numerator), denominator)
  const [n, d] = [numerator / divisor, denominator / divisor]
  const sign = n < 0 ? '−' : ''
  const top = Math.abs(n) === 1 ? 'π' : `${Math.abs(n)}π`
  return sign + (d === 1 ? top : `${top}/${d}`)
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b)
}

export function ticks(from: number, to: number, count: number, pi = false): Tick[] {
  const span = to - from
  if (!(span > 0)) return []
  const out: Tick[] = []
  if (pi) {
    const raw = span / Math.max(1, count) / Math.PI
    const steps: [number, number][] = [
      [1, 12],
      [1, 6],
      [1, 4],
      [1, 2],
      [1, 1],
      [2, 1],
      [5, 1],
      [10, 1]
    ]
    const [n, d] = steps.find(([a, b]) => a / b >= raw) ?? steps[steps.length - 1]
    if (raw <= 20) {
      const step = (n / d) * Math.PI
      for (const k of indices(from, to, step)) out.push({ value: k * step, label: piLabel((k * n) / d, d) })
      return out
    }
  }
  const step = niceStep(span, count)
  for (const k of indices(from, to, step)) out.push({ value: k * step, label: tickLabel(k * step, step) })
  return out
}

/** The multiples of `step` from `from` to `to`, at most a few hundred; none where a double cannot count them apart. */
function indices(from: number, to: number, step: number): number[] {
  const first = Math.ceil(from / step - 1e-9)
  if (!Number.isFinite(first) || !(step > 0) || Math.abs(first) > 1e12) return []
  const out: number[] = []
  for (let i = 0; i < 400 && (first + i) * step <= to + step * 1e-9; i++) out.push(first + i)
  return out
}

const GREEK: Record<string, string> = {
  alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η', theta: 'θ', vartheta: 'ϑ',
  iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ', sigma: 'σ', tau: 'τ', upsilon: 'υ',
  phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω', Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π',
  Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω'
}

/** A symbol's name as plain text: `\theta` as θ, `v _ { 0 }` as v₀ or v_0. */
export function plainName(name: string): string {
  // The axes of complex functions: Re z, Im w.
  if (/^(?:Re|Im) /.test(name)) return name.slice(0, 3) + plainName(name.slice(3))
  const SUBSCRIPT: Record<string, string> = { '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉' }
  // Commands become letters before spaces go, so that `\Delta x` reads Δx and not Deltax.
  // A dot is a dot above, as in θ̇: `\\dot { \\theta }` reads θ̇.
  const dotted = name.replace(/\\(d?dot)\s*\{\s*([^{}]*?)\s*\}/g, (_, dot: string, inner: string) => `${inner}${dot === 'dot' ? '\u0307' : '\u0308'}`)
  const compact = dotted.replace(/\\([A-Za-z]+)/g, (_, word: string) => GREEK[word] ?? word).replace(/\s+/g, '')
  const [body, sub] = compact.split('_')
  const base = body.replace(/[{}]/g, '').replace(/^vec/, '')
  if (sub === undefined) return base
  const inner = sub.replace(/[{}]/g, '').replace(/\\([A-Za-z]+)/g, (_, word: string) => GREEK[word] ?? word)
  return base + (/^\d+$/.test(inner) ? inner.split('').map((d) => SUBSCRIPT[d]).join('') : `_${inner}`)
}

const escape = (text: string): string => text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

const FONT = `font-family="-apple-system, 'Segoe UI', 'Helvetica Neue', Arial, sans-serif"`
const NAME_FONT = `font-family="'Latin Modern Math', 'STIX Two Math', 'Cambria Math', 'Times New Roman', serif" font-style="italic"`

/** Where the frame of a picture goes: grid, axes, numbers and the axes' names, in the picture's units. */
export interface Frame {
  grid: { x: number[]; y: number[] }
  /** Where the axes cross the picture, or null where 0 is not shown. */
  xAxisAt: number | null
  yAxisAt: number | null
  /** The numbers of the ticks. */
  labels: { x: number; y: number; anchor: 'start' | 'middle' | 'end'; text: string }[]
  /** The axes' names, as the variables are written. */
  names: { x: number; y: number; anchor: 'start' | 'end'; name: string }[]
}

export function frameOf(scene: Scene): Frame {
  const { width: w, height: h, view } = scene
  const px = (x: number): number => ((x - view.x0) / (view.x1 - view.x0)) * w
  const py = (y: number): number => h - ((y - view.y0) / (view.y1 - view.y0)) * h
  const xTicks = ticks(view.x0, view.x1, Math.round(w / 80), scene.piX)
  const yTicks = ticks(view.y0, view.y1, Math.round(h / 55), scene.piY)
  // The axes cross at 0 when 0 is shown; else they run along the edges.
  const xAxisAt = view.y0 <= 0 && view.y1 >= 0 ? py(0) : null
  const yAxisAt = view.x0 <= 0 && view.x1 >= 0 ? px(0) : null
  // Numbers: under the x axis and left of the y axis, or along the bottom and left edges.
  const labels: Frame['labels'] = []
  const xLabelY = Math.min(h - 4, Math.max(14, (xAxisAt ?? h) + 14))
  const nearRight = xAxisAt !== null && xAxisAt + 14 > h - 4
  for (const tick of xTicks) {
    const x = px(tick.value)
    // Room at the ends, and for the axis's name at the right.
    if (x < 8 || x > w - 22) continue
    if (tick.label === '0' && yAxisAt !== null) continue
    labels.push({ x, y: nearRight ? xAxisAt! - 5 : xLabelY, anchor: 'middle', text: tick.label })
  }
  const leftOfAxis = yAxisAt !== null && yAxisAt > 40
  for (const tick of yTicks) {
    const y = py(tick.value)
    if (y < 24 || y > h - 8) continue
    if (tick.label === '0' && xAxisAt !== null) continue
    const x = yAxisAt === null ? 5 : leftOfAxis ? yAxisAt - 5 : yAxisAt + 5
    labels.push({ x, y: y + 4, anchor: yAxisAt !== null && leftOfAxis ? 'end' : 'start', text: tick.label })
  }
  if (xAxisAt !== null && yAxisAt !== null) labels.push({ x: yAxisAt - 5, y: Math.min(h - 4, xAxisAt + 14), anchor: 'end', text: '0' })
  // Axis names, at the ends.
  const names: Frame['names'] = [
    { x: w - 6, y: Math.max(14, (xAxisAt ?? h) - 6), anchor: 'end', name: scene.horizontal },
    { x: (yAxisAt ?? 0) + 7, y: 15, anchor: 'start', name: scene.vertical }
  ]
  return { grid: { x: xTicks.map((tick) => px(tick.value)), y: yTicks.map((tick) => py(tick.value)) }, xAxisAt, yAxisAt, labels, names }
}

export function sceneSvg(scene: Scene): string {
  const { width: w, height: h } = scene
  const frame = frameOf(scene)
  const { xAxisAt, yAxisAt } = frame
  const r = (value: number): number => Math.round(value * 10) / 10
  const parts: string[] = []
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" class="plot-svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" ` +
      `role="img" overflow="hidden" ${FONT} font-size="11">`
  )
  const colored = scene.shapes.some((shape) => shape.kind === 'image')
  // Pictures go under the grid and the axes.
  for (const shape of scene.shapes) {
    if (shape.kind === 'image') parts.push(`<image href="${shape.href}" data-plot-item="${shape.item}" x="0" y="0" width="${w}" height="${h}" preserveAspectRatio="none"/>`)
  }
  // Regions' shading, under the grid and the lines; the rows meet edge to edge.
  for (const shape of scene.shapes) {
    // Rows edge to edge would show seams if smoothed; an area under a graph is one shape.
    const crisp = shape.kind === 'fill' && shape.rows ? ' shape-rendering="crispEdges"' : ''
    if (shape.kind === 'fill' && shape.d) parts.push(`<path d="${shape.d}" data-plot-item="${shape.item}" ${paint('fill', shape.color)} fill-opacity="0.2" stroke="none"${crisp}/>`)
  }
  // Grid.
  const grid = [...frame.grid.x.map((x) => `M${r(x)} 0V${h}`), ...frame.grid.y.map((y) => `M0 ${r(y)}H${w}`)].join('')
  parts.push(`<path d="${grid}" stroke="currentColor" stroke-opacity="0.09" stroke-width="1" fill="none"/>`)
  // Axes.
  const axes = [xAxisAt !== null ? `M0 ${r(xAxisAt)}H${w}` : '', yAxisAt !== null ? `M${r(yAxisAt)} 0V${h}` : ''].join('')
  // A color map contains both very dark and very bright backgrounds
  // regardless of the page theme. Give axes and type their own contrast.
  if (axes && colored) {
    parts.push(`<path d="${axes}" stroke="#fff" stroke-opacity="0.78" stroke-width="3" fill="none"/>`)
    parts.push(`<path d="${axes}" stroke="#172331" stroke-width="1.25" fill="none"/>`)
  } else if (axes) parts.push(`<path d="${axes}" stroke="currentColor" stroke-opacity="0.55" stroke-width="1" fill="none"/>`)
  parts.push(`<rect x="0.5" y="0.5" width="${w - 1}" height="${h - 1}" fill="none" stroke="currentColor" stroke-opacity="0.2"/>`)
  const halo = 'stroke-width="3" stroke-linejoin="round" paint-order="stroke fill"'
  const mapInk = `fill="#172331" stroke="#fff" stroke-opacity="0.92" ${halo} font-weight="600"`
  const labels = frame.labels.map((label) => `<text x="${r(label.x)}" y="${r(label.y)}" text-anchor="${label.anchor}">${escape(label.text)}</text>`)
  parts.push(`<g ${colored ? mapInk + ' font-size="12"' : 'fill="currentColor" fill-opacity="0.7"'}>${labels.join('')}</g>`)
  const names = frame.names.map((name) => `<text x="${r(name.x)}" y="${r(name.y)}" text-anchor="${name.anchor}">${escape(plainName(name.name))}</text>`)
  parts.push(`<g ${colored ? mapInk : 'fill="currentColor"'} font-size="14" ${NAME_FONT}>${names.join('')}</g>`)

  for (const shape of scene.shapes) {
    if (shape.kind === 'image' || shape.kind === 'fill') continue
    if (shape.kind === 'path') {
      const dash = shape.dash === 'dashed' ? ' stroke-dasharray="7 5"' : shape.dash === 'dotted' ? ' stroke-dasharray="0.1 4.5"' : ''
      const width = shape.width === 'thick' ? 3.4 : shape.width === 'thin' || shape.thin ? 1.2 : 2.2
      if (shape.d) parts.push(`<path d="${shape.d}" data-plot-item="${shape.item}" fill="none" ${paint('stroke', shape.color)} stroke-width="${width}"${dash} stroke-linejoin="round" stroke-linecap="round"/>`)
    } else if (shape.kind === 'arrows') {
      const faint = shape.faint ? ' stroke-opacity="0.45"' : ''
      if (shape.d) parts.push(`<path d="${shape.d}" data-plot-item="${shape.item}" fill="none" ${paint('stroke', shape.color)} stroke-width="1.4"${faint} stroke-linejoin="round" stroke-linecap="round"/>`)
    } else {
      const ink = shape.open ? `fill="var(--surface, #fff)" stroke-width="2" ${paint('stroke', shape.color)}` : paint('fill', shape.color)
      parts.push(`<circle cx="${r(shape.x)}" cy="${r(shape.y)}" r="4" data-plot-item="${shape.item}" ${ink}/>`)
      if (shape.label || shape.note) {
        // Put long coordinates on the side with space. The point keeps
        // its original color, the type has the contrast of the page.
        const label = shape.label ? plainName(shape.label) : ''
        const length = label.length + (shape.note?.length ?? 0)
        const right = shape.x < Math.max(w / 2, w - 16 - 8 * length)
        const y = shape.y < 21 ? shape.y + 18 : shape.y - 7
        const ink = colored ? mapInk : `fill="currentColor" stroke="var(--surface, #fff)" ${halo}`
        const note = shape.note ? `<tspan font-style="normal">${escape(shape.note)}</tspan>` : ''
        parts.push(
          `<text x="${r(shape.x + (right ? 7 : -7))}" y="${r(y)}" text-anchor="${right ? 'start' : 'end'}" data-plot-item="${shape.item}" ` +
            `${ink} font-size="14" ${NAME_FONT}>${escape(label)}${label && note ? ' ' : ''}${note}</text>`
        )
      }
    }
  }
  parts.push('</svg>')
  return parts.join('')
}

/** A value as math, to the chosen precision, and very large or small ones with a power of ten: 1e-8 as 10^{-8}. */
export function valueTex(value: number, digits = 6): string {
  const rounded = Number(value.toPrecision(digits))
  const size = Math.abs(rounded)
  if (!Number.isFinite(rounded) || size === 0 || (size >= 1e-4 && size < 1e6)) return String(rounded)
  const [mantissa, exponent] = rounded.toExponential().split('e')
  const power = `10^{${Number(exponent)}}`
  return mantissa === '1' ? power : mantissa === '-1' ? `-${power}` : `${mantissa} \\times ${power}`
}
