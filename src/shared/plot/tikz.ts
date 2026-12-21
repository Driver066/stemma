import { symbolLatex } from '../symbolic'
import type { Scene } from './scene'
import { frameOf } from './svg'

/**
 * A scene as a TikZ picture, for export to LaTeX: the same frame, curves,
 * arrows and points as the SVG, at the width of a page's text, with the
 * numbers and names set by LaTeX. It needs only the tikz package.
 */

/** The picture's width on the page, in centimetres. */
const WIDTH_CM = 12

/** A color such as #2f7fe0 as xcolor writes it in TikZ. */
function color(hex: string): string {
  const value = Number.parseInt(hex.slice(1), 16)
  return `{rgb,255:red,${(value >> 16) & 255};green,${(value >> 8) & 255};blue,${value & 255}}`
}

const SUPERSCRIPT: Record<string, string> = { '⁻': '-', '⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9' }

/** A tick's number as math: −π/2 as $-\pi/2$, 2×10⁻³ as $2\times10^{-3}$. */
export function tickTex(label: string): string {
  const math = label
    .replace(/−/g, '-')
    .replace(/(\d*)π/g, (_, n: string) => `${n}\\pi `)
    .replace(/×/g, '\\times ')
    .replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (power) => `^{${[...power].map((char) => SUPERSCRIPT[char]).join('')}}`)
    .replace(/\s+(?=\/|$|\^)/g, '')
  return `$${math}$`
}

/** An SVG path of the scene, made only of M and L, as TikZ paths. */
function pathTikz(d: string): string {
  const out: string[] = []
  let current: string[] = []
  for (const [, command, x, y] of d.matchAll(/([ML])\s*(-?[\d.]+(?:e[+-]?\d+)?)[\s,]+(-?[\d.]+(?:e[+-]?\d+)?)/g)) {
    if (command === 'M' && current.length > 0) {
      if (current.length > 1) out.push(current.join(' -- '))
      current = []
    }
    current.push(`(${x},${y})`)
  }
  if (current.length > 1) out.push(current.join(' -- '))
  return out.join(' ')
}

/** A long path over several lines, so that the file stays readable. */
function wrap(path: string): string {
  return path.replace(/((?:\S+ ){12})/g, '$1\n      ').trimEnd()
}

export function sceneTikz(scene: Scene): string {
  const { width: w, height: h } = scene
  const frame = frameOf(scene)
  const r = (value: number): number => Math.round(value * 10) / 10
  const unit = Number((WIDTH_CM / w).toFixed(5))
  const lines: string[] = []
  lines.push(`\\begin{tikzpicture}[x=${unit}cm, y=-${unit}cm, font=\\footnotesize, line cap=round, line join=round]`)
  if (frame.grid.x.length + frame.grid.y.length > 0) {
    const grid = [...frame.grid.x.map((x) => `(${r(x)},0) -- (${r(x)},${h})`), ...frame.grid.y.map((y) => `(0,${r(y)}) -- (${w},${r(y)})`)]
    lines.push(`  \\draw[black!9, line width=0.4pt] ${wrap(grid.join(' '))};`)
  }
  const axes: string[] = []
  if (frame.xAxisAt !== null) axes.push(`(0,${r(frame.xAxisAt)}) -- (${w},${r(frame.xAxisAt)})`)
  if (frame.yAxisAt !== null) axes.push(`(${r(frame.yAxisAt)},0) -- (${r(frame.yAxisAt)},${h})`)
  if (axes.length > 0) lines.push(`  \\draw[black!55, line width=0.4pt] ${axes.join(' ')};`)
  lines.push(`  \\draw[black!20, line width=0.4pt] (0,0) rectangle (${w},${h});`)
  const anchors = { start: 'base west', middle: 'base', end: 'base east' } as const
  for (const label of frame.labels) {
    lines.push(`  \\node[anchor=${anchors[label.anchor]}, text=black!70, inner sep=0pt] at (${r(label.x)},${r(label.y)}) {${tickTex(label.text)}};`)
  }
  for (const name of frame.names) {
    lines.push(`  \\node[anchor=${anchors[name.anchor]}, inner sep=0pt] at (${r(name.x)},${r(name.y)}) {$${symbolLatex(name.name)}$};`)
  }
  lines.push('  \\begin{scope}')
  lines.push(`    \\clip (0,0) rectangle (${w},${h});`)
  for (const shape of scene.shapes) {
    if (shape.kind === 'point') {
      // Coordinates as math: a plain minus.
      const note = shape.note?.replace(/−/g, '-')
      const ink = shape.open ? `\\draw[draw=${color(shape.color)}, fill=white, line width=1pt]` : `\\fill[color=${color(shape.color)}]`
      lines.push(`    ${ink} (${r(shape.x)},${r(shape.y)}) circle[radius=4];`)
      if (shape.label) {
        const right = shape.x < w - 40
        lines.push(
          `    \\node[anchor=${right ? 'base west' : 'base east'}, inner sep=0pt, text=${color(shape.color)}] ` +
            `at (${r(shape.x + (right ? 7 : -7))},${r(shape.y - 7)}) {$${shape.label}${note ? `\\ ${note}` : ''}$};`
        )
      } else if (note) {
        const right = shape.x < w - 80
        lines.push(`    \\node[anchor=${right ? 'base west' : 'base east'}, inner sep=0pt, text=${color(shape.color)}] at (${r(shape.x + (right ? 7 : -7))},${r(shape.y - 7)}) {$${note}$};`)
      }
      continue
    }
    // A domain coloring is a picture, which TikZ does not draw.
    if (shape.kind === 'image') continue
    const path = pathTikz(shape.d)
    if (!path) continue
    if (shape.kind === 'fill') {
      lines.push(`    \\fill[color=${color(shape.color)}, fill opacity=0.2] ${wrap(path)};`)
      continue
    }
    const faint = shape.kind === 'arrows' && shape.faint ? ', draw opacity=0.45' : ''
    const dash = shape.kind === 'path' && shape.dash ? `, ${shape.dash}` : ''
    const width = shape.kind !== 'path' ? '0.8pt' : shape.width === 'thick' ? '1.8pt' : shape.width === 'thin' ? '0.6pt' : '1.2pt'
    lines.push(`    \\draw[color=${color(shape.color)}${faint}${dash}, line width=${width}] ${wrap(path)};`)
  }
  lines.push('  \\end{scope}')
  lines.push('\\end{tikzpicture}')
  return lines.join('\n')
}
