import { PDFDocument, degrees } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import {
  PdfToolError,
  buildPdf,
  chunks,
  coversAll,
  imagePageSize,
  loadToolPdf,
  trimPdfCache,
  movePages,
  normalRotation,
  parseRanges
} from '../../src/shared/pdfTools'
import type { ToolPage, ToolSource } from '../../src/shared/pdfTools'

/** A red picture, 40 by 20 pixels. */
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC',
  'base64'
)

/** A PDF whose pages have the given sizes, the second turned already if asked. */
async function pdf(sizes: [number, number][], turnSecond = false): Promise<Uint8Array> {
  const document = await PDFDocument.create()
  sizes.forEach((size, index) => {
    const page = document.addPage(size)
    if (turnSecond && index === 1) page.setRotation(degrees(90))
  })
  return document.save()
}

const page = (source: string | null, index: number, rotation = 0, width = 612, height = 792): ToolPage => ({
  id: `${source}-${index}-${Math.random()}`,
  source,
  index,
  rotation,
  width,
  height
})

describe('the PDF toolbox', () => {
  it('reuses validated imports and releases entries when their last pages are removed', async () => {
    const bytes = await pdf([[300, 400], [400, 500]], true)
    const validated = loadToolPdf(bytes)
    const cache = new Map([['a', validated], ['b', validated]])
    const source: ToolSource = { kind: 'pdf', bytes }
    const active = new Map([['a', { tool: source }], ['b', { tool: source }]])
    const pages = [page('a', 1, 90), page('a', 0), page('a', 1)]
    trimPdfCache(cache, pages, active)
    expect([...cache.keys()]).toEqual(['a'])
    const saved = await buildPdf(pages, new Map([['a', source]]), { paper: 'a4' }, cache)
    expect(cache.get('a')).toBe(validated)
    const result = await PDFDocument.load(saved)
    expect(result.getPages().map((p) => [p.getWidth(), p.getRotation().angle])).toEqual([[400, 180], [300, 0], [400, 90]])
    trimPdfCache(cache, [], active)
    expect(cache.size).toBe(0)
  })

  it('bounds the retained import count and source bytes between exports', async () => {
    const validated = PDFDocument.create()
    const ids = Array.from({ length: 20 }, (_, i) => String(i))
    const cache = new Map(ids.map((id) => [id, validated]))
    const source: ToolSource = { kind: 'pdf', bytes: new Uint8Array(1) }
    const sources = new Map(ids.map((id) => [id, { tool: source }]))
    const pages = ids.map((id) => page(id, 0))
    trimPdfCache(cache, pages, sources)
    expect([...cache.keys()]).toEqual(ids.slice(-16))
    source.bytes = new Uint8Array(4 * 1024 * 1024)
    trimPdfCache(cache, pages, sources)
    expect([...cache.keys()]).toEqual(ids.slice(-8))
    await validated
  })

  it('reads page ranges and refuses ones beyond the pages', () => {
    expect(parseRanges('1-3, 5, 8-', 9)).toEqual([[1, 2, 3], [5], [8, 9]])
    expect(parseRanges('2–3，4', 4)).toEqual([[2, 3], [4]])
    expect(parseRanges('-2', 4)).toEqual([[1, 2]])
    expect(parseRanges('3-2', 4)).toBeNull()
    expect(parseRanges('1-9', 4)).toBeNull()
    expect(parseRanges('a', 4)).toBeNull()
    expect(parseRanges('', 4)).toBeNull()
  })

  it('splits into groups and names the parts by their pages', () => {
    expect(chunks(5, 2)).toEqual([[1, 2], [3, 4], [5]])
    expect(chunks(3, 0)).toEqual([[1], [2], [3]])
    expect(coversAll(chunks(5, 2), 5)).toBe(true)
    expect(coversAll([[1, 2], [4]], 4)).toBe(false)
    expect(coversAll([[3, 4], [1, 2, 3]], 4)).toBe(true)
  })

  it('moves pages to where they are dropped', () => {
    const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }))
    const ids = (list: { id: string }[]): string => list.map((item) => item.id).join('')
    expect(ids(movePages(items, new Set(['a']), 3))).toBe('bcade')
    expect(ids(movePages(items, new Set(['b', 'd']), 0))).toBe('bdace')
    expect(ids(movePages(items, new Set(['b', 'd']), 5))).toBe('acebd')
    expect(ids(movePages(items, new Set(['c']), 3))).toBe('abcde')
  })

  it('turns by quarter turns and puts pictures on paper of their shape', () => {
    expect(normalRotation(-90)).toBe(270)
    expect(normalRotation(450)).toBe(90)
    expect(imagePageSize('letter', 4000, 3000)).toEqual([792, 612])
    expect(imagePageSize('a4', 3000, 4000)).toEqual([595.28, 841.89])
    expect(imagePageSize('fit', 400, 200)).toEqual([792, 396])
  })

  it('merges pages of PDFs, pictures and blank pages in order, turned as asked', async () => {
    const sources = new Map<string, ToolSource>([
      ['a', { kind: 'pdf', bytes: await pdf([[612, 792], [600, 800], [500, 500]], true) }],
      ['b', { kind: 'pdf', bytes: await pdf([[300, 400]]) }],
      ['p', { kind: 'image', bytes: new Uint8Array(PNG), type: 'png', width: 40, height: 20 }]
    ])
    const data = await buildPdf(
      [page('a', 2), page('b', 0, 90), page('a', 1, 90), page(null, 0, 0, 100, 200), page('p', 0, 180), page('a', 0)],
      sources,
      { paper: 'letter', title: 'Merged' }
    )
    const out = await PDFDocument.load(data)
    expect(out.getTitle()).toBe('Merged')
    expect(out.getPages().map((each) => [Math.round(each.getWidth()), Math.round(each.getHeight()), each.getRotation().angle])).toEqual([
      [500, 500, 0],
      [300, 400, 90],
      // Turned already by its PDF, and once more.
      [600, 800, 180],
      [100, 200, 0],
      // A wide picture on Letter turned on its side.
      [792, 612, 180],
      [612, 792, 0]
    ])
  })

  it('copies a page asked for twice and leaves out pages that are not there', async () => {
    const sources = new Map<string, ToolSource>([['a', { kind: 'pdf', bytes: await pdf([[612, 792]]) }]])
    const out = await PDFDocument.load(await buildPdf([page('a', 0), page('a', 0), page('a', 5)], sources, { paper: 'letter' }))
    expect(out.getPageCount()).toBe(2)
  })

  it('refuses a file that is not a PDF', async () => {
    await expect(loadToolPdf(new Uint8Array([1, 2, 3]))).rejects.toBeInstanceOf(PdfToolError)
  })
})
