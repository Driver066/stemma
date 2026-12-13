/**
 * A dark structure editor is the light one turned over by the CSS filter
 * `invert(0.93) hue-rotate(180deg)` (see styles.css). That keeps the hue of a
 * colour but turns its lightness over, so the bright colours of elements
 * such as chlorine, sulfur and fluorine come out dark and hard to read on the
 * dark canvas. Each colour is therefore drawn as the one that the filter
 * turns into the element's colour, made light enough to read on dark.
 */

export const INVERT = 0.93

// hue-rotate(180deg), as the CSS filter specification defines it.
const HUE_ROTATE: number[][] = [
  [-0.574, 1.43, 0.144],
  [0.426, 0.43, 0.144],
  [0.426, 1.43, -0.856]
]

/** The least lightness, from 0 to 1, of a colour on the dark canvas. */
const LEAST_LIGHTNESS = 0.62

type Rgb = [number, number, number]

const clamp = (value: number): number => Math.min(255, Math.max(0, value))

function parse(hex: string): Rgb | null {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim())
  if (!match) return null
  const value = parseInt(match[1], 16)
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

function format(rgb: Rgb): string {
  return `#${rgb.map((value) => Math.round(clamp(value)).toString(16).padStart(2, '0')).join('')}`
}

/** What the filter makes of a colour. */
export function filtered(hex: string): string {
  const rgb = parse(hex)
  if (!rgb) return hex
  const inverted = rgb.map((value) => clamp(value * (1 - 2 * INVERT) + 255 * INVERT))
  return format(HUE_ROTATE.map((row) => clamp(row[0] * inverted[0] + row[1] * inverted[1] + row[2] * inverted[2])) as Rgb)
}

function invert3(m: number[][]): number[][] {
  const [[a, b, c], [d, e, f], [g, h, i]] = m
  const det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g)
  return [
    [(e * i - f * h) / det, (c * h - b * i) / det, (b * f - c * e) / det],
    [(f * g - d * i) / det, (a * i - c * g) / det, (c * d - a * f) / det],
    [(d * h - e * g) / det, (b * g - a * h) / det, (a * e - b * d) / det]
  ]
}

const UNROTATE = invert3(HUE_ROTATE)

function lightened([r, g, b]: Rgb): Rgb {
  // Through HSL, keeping hue and saturation.
  const [rn, gn, bn] = [r / 255, g / 255, b / 255]
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  const lightness = (max + min) / 2
  if (lightness >= LEAST_LIGHTNESS || max === min) return [r, g, b]
  const saturation = (max - min) / (1 - Math.abs(2 * lightness - 1))
  let hue = 0
  if (max === rn) hue = ((gn - bn) / (max - min)) % 6
  else if (max === gn) hue = (bn - rn) / (max - min) + 2
  else hue = (rn - gn) / (max - min) + 4
  // `%` keeps the sign: a red with more blue than green comes out below 0.
  hue = ((hue % 6) + 6) % 6
  const chroma = (1 - Math.abs(2 * LEAST_LIGHTNESS - 1)) * saturation
  const x = chroma * (1 - Math.abs((hue % 2) - 1))
  const m = LEAST_LIGHTNESS - chroma / 2
  const sector = Math.floor(hue)
  const parts: Rgb = [
    [chroma, x, 0],
    [x, chroma, 0],
    [0, chroma, x],
    [0, x, chroma],
    [x, 0, chroma],
    [chroma, 0, x]
  ][sector] as Rgb
  return parts.map((value) => (value + m) * 255) as Rgb
}

/**
 * The colour to draw instead of `hex` in a dark editor, so that after the
 * filter it shows as `hex`, lightened if need be. Greys and black are left
 * alone: those the filter should turn over.
 */
export function forDarkCanvas(hex: string): string {
  const rgb = parse(hex)
  if (!rgb) return hex
  if (Math.max(...rgb) - Math.min(...rgb) < 24) return format(rgb)
  const target = lightened(rgb)
  const unrotated = UNROTATE.map((row) => row[0] * target[0] + row[1] * target[1] + row[2] * target[2])
  return format(unrotated.map((value) => (value - 255 * INVERT) / (1 - 2 * INVERT)) as Rgb)
}
