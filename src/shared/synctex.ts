/**
 * SyncTeX: the file a TeX build writes beside the PDF that says which line
 * of which source file each box on each page came from. This reads it and
 * answers both ways: where on the pages a line of the source is, and which
 * line a point on a page comes from. Distances are in PDF points (1/72 in)
 * from the top left corner of the page, as SyncTeX measures them.
 */

/** A rectangle on a page, in points from its top left corner. */
export interface PageRect {
  left: number
  top: number
  width: number
  height: number
}

/** Lines of the source shown on the pages: where to scroll to, and what to mark. */
export interface PdfPlace {
  /** The page, counted from 1. */
  page: number
  rects: PageRect[]
}

export interface SourcePlace {
  /** The source file, as SyncTeX names it: an absolute path. */
  file: string
  /** The line, counted from 1. */
  line: number
}

interface Point {
  tag: number
  line: number
  x: number
  y: number
}

interface Box {
  kind: 'h' | 'v'
  tag: number
  line: number
  left: number
  top: number
  right: number
  bottom: number
  /** What the box holds directly: the positions along it, and the boxes in it. */
  points: Point[]
  depth: number
}

interface Page {
  number: number
  boxes: Box[]
  points: Point[]
}

export interface Synctex {
  /** Source files by their SyncTeX number. */
  inputs: Map<number, string>
  pages: Page[]
}

/** Scaled points (TeX's unit) in a PDF point. */
const SP_PER_BP = 65781.76

/** `tag,line[,column]:x,y[:W,H,D]` after the record's letter. */
const RECORD = /^(-?\d+),(-?\d+)(?:,-?\d+)?:(-?\d+),(-?\d+)(?::(-?\d+)(?:,(-?\d+),(-?\d+))?)?/

/** Reads the text of a SyncTeX file (after unzipping it). */
export function parseSynctex(text: string): Synctex {
  const inputs = new Map<number, string>()
  const pages: Page[] = []
  let unit = 1
  let magnification = 1000
  let xOffset = 0
  let yOffset = 0
  let scale = 1 / SP_PER_BP
  let page: Page | null = null
  const open: Box[] = []
  let content = false

  for (const raw of text.split('\n')) {
    const line = raw.endsWith('\r') ? raw.slice(0, -1) : raw
    if (!content) {
      const colon = line.indexOf(':')
      if (colon === -1) continue
      const key = line.slice(0, colon)
      const value = line.slice(colon + 1)
      if (key === 'Input') {
        const second = value.indexOf(':')
        inputs.set(Number(value.slice(0, second)), value.slice(second + 1))
      } else if (key === 'Unit') unit = Number(value) || 1
      else if (key === 'Magnification') magnification = Number(value) || 1000
      else if (key === 'X Offset') xOffset = Number(value) || 0
      else if (key === 'Y Offset') yOffset = Number(value) || 0
      else if (key === 'Content') {
        content = true
        scale = (unit * magnification) / 1000 / SP_PER_BP
      }
      continue
    }
    // Inputs can also be listed in the content, for files read late.
    if (line.startsWith('Input:')) {
      const value = line.slice(6)
      const second = value.indexOf(':')
      inputs.set(Number(value.slice(0, second)), value.slice(second + 1))
      continue
    }
    if (line.startsWith('Postamble')) break
    const kind = line[0]
    if (kind === '{') {
      page = { number: Number(line.slice(1)), boxes: [], points: [] }
      pages.push(page)
      open.length = 0
      continue
    }
    if (kind === '}') {
      page = null
      continue
    }
    if (!page) continue
    if (kind === ')' || kind === ']') {
      open.pop()
      continue
    }
    const match = RECORD.exec(line.slice(1))
    if (!match) continue
    const tag = Number(match[1])
    const at = Number(match[2])
    const x = (Number(match[3]) + xOffset) * scale
    const y = (Number(match[4]) + yOffset) * scale
    if (kind === '(' || kind === '[' || kind === 'h' || kind === 'v') {
      const width = Number(match[5] ?? 0) * scale
      const height = Number(match[6] ?? 0) * scale
      const depth = Number(match[7] ?? 0) * scale
      const box: Box = {
        kind: kind === '(' || kind === 'h' ? 'h' : 'v',
        tag,
        line: at,
        left: x,
        top: y - height,
        right: x + width,
        bottom: y + depth,
        points: [],
        depth: open.length
      }
      page.boxes.push(box)
      // A box is also a position along the box that holds it.
      const point = { tag, line: at, x, y }
      open[open.length - 1]?.points.push(point)
      if (kind === '(' || kind === '[') open.push(box)
      continue
    }
    if (kind === 'x' || kind === 'k' || kind === 'g' || kind === '$') {
      const point = { tag, line: at, x, y }
      page.points.push(point)
      open[open.length - 1]?.points.push(point)
    }
  }
  return { inputs, pages }
}

/** The SyncTeX numbers of a source file, compared as paths. */
function tagsOf(synctex: Synctex, file: string): number[] {
  const wanted = normalize(file)
  const tags: number[] = []
  for (const [tag, input] of synctex.inputs) if (normalize(input) === wanted) tags.push(tag)
  return tags
}

/** A path with `.` and `..` folded and one kind of slash, so that two spellings of a path compare equal. */
export function normalize(file: string): string {
  const slashed = file.replaceAll('\\', '/')
  const absolute = slashed.startsWith('/')
  const parts: string[] = []
  for (const part of slashed.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..' && parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop()
    else parts.push(part)
  }
  const joined = (absolute ? '/' : '') + parts.join('/')
  // Windows paths compare without regard to case.
  return /^[A-Za-z]:/.test(joined) ? joined.toLowerCase() : joined
}

/**
 * Where a line of a source file is on the pages: the lines of text on the
 * first page that shows it, that is, the outermost horizontal boxes that
 * hold something from it. A line that made nothing, such as a blank line
 * or a comment, is looked for further down, up to a few lines on.
 */
export function pdfPlaceOf(synctex: Synctex, file: string, line: number): PdfPlace | null {
  const tags = new Set(tagsOf(synctex, file))
  if (tags.size === 0) return null
  const from = (item: { tag: number; line: number }, wanted: number): boolean =>
    tags.has(item.tag) && item.line === wanted
  for (let wanted = line; wanted < line + 20; wanted++) {
    for (const page of synctex.pages) {
      const boxes = page.boxes.filter(
        (box) =>
          box.kind === 'h' &&
          box.right > box.left &&
          box.bottom > box.top &&
          (from(box, wanted) || box.points.some((point) => from(point, wanted)))
      )
      if (boxes.length > 0) {
        const outer = boxes.filter(
          (box) =>
            !boxes.some(
              (other) => other !== box && inside(box, other) && (other.depth < box.depth || area(other) > area(box))
            )
        )
        return { page: page.number, rects: merge(outer.map(rectOf)) }
      }
      const points = page.points.filter((point) => from(point, wanted))
      if (points.length > 0) {
        return { page: page.number, rects: merge(points.map((point) => lineAround(page, point))) }
      }
    }
  }
  return null
}

/** Which line of which source file a point on a page comes from. */
export function sourceAt(synctex: Synctex, pageNumber: number, x: number, y: number): SourcePlace | null {
  const page = synctex.pages.find((candidate) => candidate.number === pageNumber)
  if (!page) return null
  const holding = page.boxes.filter(
    (box) => box.kind === 'h' && box.left <= x && x <= box.right && box.top <= y && y <= box.bottom
  )
  let box: Box | undefined
  if (holding.length > 0) {
    // The smallest box under the point.
    box = holding.reduce((best, candidate) => (area(candidate) < area(best) ? candidate : best))
  } else {
    // Else the line nearest to it, as when the point is in a margin or between lines.
    let distance = Infinity
    for (const candidate of page.boxes) {
      if (candidate.kind !== 'h' || candidate.right <= candidate.left) continue
      const dy = y < candidate.top ? candidate.top - y : y > candidate.bottom ? y - candidate.bottom : 0
      const dx = x < candidate.left ? candidate.left - x : x > candidate.right ? x - candidate.right : 0
      const d = dy * 4 + dx
      if (d < distance || (d === distance && box && area(candidate) < area(box))) {
        distance = d
        box = candidate
      }
    }
  }
  if (!box) return null
  // A box of a paragraph holds words from several lines of the source: take
  // the last position along it at or before the point.
  let chosen: Point | null = null
  for (const point of box.points) {
    if (point.line <= 0) continue
    if (point.x <= x + 0.5 && (chosen === null || point.x >= chosen.x)) chosen = point
  }
  // Left of everything on the line: its start.
  if (chosen === null) {
    for (const point of box.points) {
      if (point.line > 0 && (chosen === null || point.x < chosen.x)) chosen = point
    }
  }
  const tag = chosen?.tag ?? box.tag
  const line = chosen?.line ?? box.line
  const file = synctex.inputs.get(tag)
  return file && line > 0 ? { file, line } : null
}

/**
 * The line of text a position is on, for a position that no box of the line
 * holds as its own (as some engines write them): the outermost horizontal
 * box around it, else the width of the innermost vertical box around it,
 * else a short mark at the position itself.
 */
function lineAround(page: Page, point: Point): PageRect {
  const around = (box: Box): boolean =>
    box.right > box.left && box.left - 0.5 <= point.x && point.x <= box.right + 0.5 && box.top <= point.y && point.y <= box.bottom
  const lines = page.boxes.filter((box) => box.kind === 'h' && box.bottom > box.top && around(box))
  if (lines.length > 0) return rectOf(lines.reduce((best, box) => (area(box) > area(best) ? box : best)))
  const columns = page.boxes.filter((box) => box.kind === 'v' && around(box))
  if (columns.length > 0) {
    const column = columns.reduce((best, box) => (area(box) < area(best) ? box : best))
    return { left: column.left, top: point.y - 10, width: column.right - column.left, height: 12 }
  }
  return { left: point.x, top: point.y - 10, width: 4, height: 12 }
}

function rectOf(box: Box): PageRect {
  return { left: box.left, top: box.top, width: box.right - box.left, height: box.bottom - box.top }
}

function inside(inner: Box, outer: Box): boolean {
  return inner.left >= outer.left && inner.right <= outer.right && inner.top >= outer.top && inner.bottom <= outer.bottom
}

function area(box: Box): number {
  return (box.right - box.left) * (box.bottom - box.top)
}

/** Joins rectangles on the same line of text into one. */
function merge(rects: PageRect[]): PageRect[] {
  const sorted = [...rects].sort((a, b) => a.top - b.top || a.left - b.left)
  const merged: PageRect[] = []
  for (const rect of sorted) {
    const last = merged[merged.length - 1]
    if (last && Math.abs(last.top - rect.top) < 1 && Math.abs(last.height - rect.height) < 1) {
      const right = Math.max(last.left + last.width, rect.left + rect.width)
      last.left = Math.min(last.left, rect.left)
      last.width = right - last.left
    } else {
      merged.push({ ...rect })
    }
  }
  return merged
}
