import { degrees, PDFDocument } from 'pdf-lib'
import type { PDFImage, PDFPage } from 'pdf-lib'

/**
 * The PDF toolbox: pages of PDFs and pictures put in order, turned, taken
 * out or added blank, then written as one PDF or split into several.
 */

/** A page of the toolbox, in the order it will be written. */
export interface ToolPage {
  id: string
  /** The PDF or picture the page comes from, or null for a blank page. */
  source: string | null
  /** The page of the PDF, from 0; 0 for a picture or a blank page. */
  index: number
  /** How far the page is turned clockwise, beyond how its PDF shows it: 0, 90, 180 or 270. */
  rotation: number
  /** The page's size as its PDF shows it, before the added turn, in points. */
  width: number
  height: number
}

export type ToolSource =
  | { kind: 'pdf'; bytes: Uint8Array }
  /** A picture, as JPEG or PNG, upright; its size in pixels. */
  | { kind: 'image'; bytes: Uint8Array; type: 'jpg' | 'png'; width: number; height: number }

/** The paper a picture is put on: US Letter, A4, or a page of the picture's own shape. */
export const IMAGE_PAPERS = ['letter', 'a4', 'fit'] as const
export type ImagePaper = (typeof IMAGE_PAPERS)[number]

const PAPER_POINTS: Record<Exclude<ImagePaper, 'fit'>, [number, number]> = {
  letter: [612, 792],
  a4: [595.28, 841.89]
}

/** The margin around a picture on Letter or A4, in points (a quarter inch). */
const IMAGE_MARGIN = 18
/** The long side of a page of a picture's own shape, in points (11 inches). */
const FIT_LONG_SIDE = 792

/** The size of the page a picture is put on, turned to match the picture. */
export function imagePageSize(paper: ImagePaper, width: number, height: number): [number, number] {
  const wide = width > height
  if (paper === 'fit') {
    const scale = FIT_LONG_SIDE / Math.max(width, height, 1)
    return [Math.max(1, width * scale), Math.max(1, height * scale)]
  }
  const [short, long] = PAPER_POINTS[paper]
  return wide ? [long, short] : [short, long]
}

/** Turns a number of degrees into one of 0, 90, 180 and 270. */
export function normalRotation(value: number): number {
  return ((Math.round(value / 90) * 90) % 360 + 360) % 360
}

/** The size a page shows at, with its added turn. */
export function shownSize(page: Pick<ToolPage, 'width' | 'height' | 'rotation'>): { width: number; height: number } {
  return page.rotation % 180 === 0 ? { width: page.width, height: page.height } : { width: page.height, height: page.width }
}

/** Why a PDF cannot be taken into the toolbox. */
export class PdfToolError extends Error {
  constructor(readonly reason: 'encrypted' | 'unreadable') {
    super(reason === 'encrypted' ? 'The PDF is encrypted.' : 'The file is not a PDF that can be read.')
  }
}

/** Reads a PDF for the toolbox; an encrypted one is refused, since its pages could not be copied. */
export async function loadToolPdf(bytes: Uint8Array): Promise<PDFDocument> {
  let document: PDFDocument
  try {
    document = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false })
  } catch {
    throw new PdfToolError('unreadable')
  }
  if (document.isEncrypted) throw new PdfToolError('encrypted')
  return document
}

/** The PDFs read so far, by source, shared by the files written from the same pages. */
export type PdfCache = Map<string, Promise<PDFDocument>>

/** Keep recent imports ready for a first save without pinning every PDF
 * opened in a long-lived toolbox. Byte counts refer to the source files.
 * A split can use all sources until the last part has been written. */
export function trimPdfCache(
  cache: PdfCache,
  pages: readonly ToolPage[],
  sources: ReadonlyMap<string, { tool: ToolSource }>
): void {
  if (!cache.size) return
  const active = new Set(pages.map((page) => page.source))
  let remaining = 32 * 1024 * 1024
  let slots = 16
  for (const id of [...cache.keys()].reverse()) {
    const source = sources.get(id)?.tool
    if (!active.has(id) || source?.kind !== 'pdf' || slots === 0 || source.bytes.byteLength > remaining) {
      cache.delete(id)
      continue
    }
    remaining -= source.bytes.byteLength
    slots--
  }
}

/**
 * Writes `pages` as one PDF: pages of PDFs copied with what they hold,
 * pictures on paper of `paper`, blank pages white, each turned as asked.
 */
export async function buildPdf(
  pages: readonly ToolPage[],
  sources: ReadonlyMap<string, ToolSource>,
  options: { paper: ImagePaper; title?: string },
  cache: PdfCache = new Map()
): Promise<Uint8Array> {
  const out = await PDFDocument.create()
  out.setProducer('Stemma')
  out.setCreator('Stemma')
  if (options.title) out.setTitle(options.title)
  const read = (id: string, bytes: Uint8Array): Promise<PDFDocument> => {
    let document = cache.get(id)
    if (!document) {
      document = loadToolPdf(bytes)
      cache.set(id, document)
    }
    return document
  }

  // Each PDF's pages are copied at once, so that what they share is written once.
  const wanted = new Map<string, Set<number>>()
  for (const page of pages) {
    if (page.source === null || sources.get(page.source)?.kind !== 'pdf') continue
    const indices = wanted.get(page.source)
    if (indices) indices.add(page.index)
    else wanted.set(page.source, new Set([page.index]))
  }
  const copied = new Map<string, PDFPage>()
  for (const [id, indices] of wanted) {
    const source = sources.get(id)
    if (source?.kind !== 'pdf') continue
    const document = await read(id, source.bytes)
    const count = document.getPageCount()
    const valid = [...indices].filter((index) => index >= 0 && index < count)
    const result = await out.copyPages(document, valid)
    valid.forEach((index, at) => copied.set(`${id}:${index}`, result[at]))
  }

  const images = new Map<string, PDFImage>()
  const used = new Set<string>()
  for (const page of pages) {
    const source = page.source === null ? undefined : sources.get(page.source)
    let added: PDFPage
    if (source?.kind === 'pdf') {
      const key = `${page.source}:${page.index}`
      let copy = copied.get(key)
      if (!copy) continue
      if (used.has(key)) {
        // The same page twice: a copy of its own.
        ;[copy] = await out.copyPages(await read(page.source as string, source.bytes), [page.index])
      }
      used.add(key)
      added = out.addPage(copy)
      added.setRotation(degrees(normalRotation(copy.getRotation().angle + page.rotation)))
      continue
    }
    if (source?.kind === 'image') {
      let image = images.get(page.source as string)
      if (!image) {
        image = source.type === 'png' ? await out.embedPng(source.bytes) : await out.embedJpg(source.bytes)
        images.set(page.source as string, image)
      }
      const [width, height] = imagePageSize(options.paper, source.width, source.height)
      added = out.addPage([width, height])
      const margin = options.paper === 'fit' ? 0 : IMAGE_MARGIN
      const scale = Math.min((width - 2 * margin) / image.width, (height - 2 * margin) / image.height)
      const drawn = { width: image.width * scale, height: image.height * scale }
      added.drawImage(image, { x: (width - drawn.width) / 2, y: (height - drawn.height) / 2, ...drawn })
    } else {
      added = out.addPage([page.width, page.height])
    }
    added.setRotation(degrees(normalRotation(page.rotation)))
  }
  return out.save()
}

/**
 * Reads page ranges such as `1-3, 5, 8-` for `count` pages: each range a
 * list of pages from 1, in order. Returns null if any part is not a range
 * of those pages.
 */
export function parseRanges(text: string, count: number): number[][] | null {
  const parts = text
    .split(/[,，;；]/)
    .map((part) => part.trim())
    .filter((part) => part !== '')
  if (parts.length === 0) return null
  const ranges: number[][] = []
  for (const part of parts) {
    const match = /^(\d+)?\s*(?:([-–—~])\s*(\d+)?)?$/.exec(part)
    if (!match || (match[1] === undefined && match[3] === undefined)) return null
    const from = match[1] === undefined ? 1 : Number(match[1])
    const to = match[2] === undefined ? from : match[3] === undefined ? count : Number(match[3])
    if (from < 1 || to > count || from > to) return null
    ranges.push(Array.from({ length: to - from + 1 }, (_, at) => from + at))
  }
  return ranges
}

/** Whether the groups of page numbers take in every page from 1 to `count`. */
export function coversAll(groups: readonly (readonly number[])[], count: number): boolean {
  const taken = new Set(groups.flat())
  for (let number = 1; number <= count; number++) if (!taken.has(number)) return false
  return true
}

/** Groups of `size` pages, from 1, the last with what is left. */
export function chunks(count: number, size: number): number[][] {
  const step = Math.max(1, Math.floor(size))
  const groups: number[][] = []
  for (let start = 1; start <= count; start += step) {
    groups.push(Array.from({ length: Math.min(step, count - start + 1) }, (_, at) => start + at))
  }
  return groups
}

/** Pages moved to just before the page at `before` of the order (at the end for the length). */
export function movePages<T extends { id: string }>(pages: readonly T[], ids: ReadonlySet<string>, before: number): T[] {
  const moving = pages.filter((page) => ids.has(page.id))
  if (moving.length === 0) return [...pages]
  const at = pages.slice(0, before).filter((page) => !ids.has(page.id)).length
  const rest = pages.filter((page) => !ids.has(page.id))
  return [...rest.slice(0, at), ...moving, ...rest.slice(at)]
}
