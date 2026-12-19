import type { PDFDocumentProxy } from 'pdfjs-dist'
import { fileStem, nameError } from '../../../shared/splitNames'
import type { PdfBookmark } from '../../../shared/outline'
import { pageOf, readBookmarks } from '../pdfOutline'

export interface Suggestion {
  name: string
  source: 'bookmark' | 'contents' | 'heading'
}

interface Line {
  text: string
  y: number
  height: number
}

/** Only the proposed names are cleaned up. Never rewrite what the user typed. */
export function safeTitle(text: string): string | null {
  const cleaned = text.replace(/[<>:"/\\|?*\x00-\x1f]+/g, ' ').replace(/\s+/g, ' ')
  const name = fileStem(Array.from(cleaned).slice(0, 60).join('').replace(/[. ]+$/, ''))
  return nameError(name) || !/[\p{L}\p{N}]/u.test(name) ? null : name
}

async function readLines(document: PDFDocumentProxy, number: number): Promise<Line[]> {
  const page = await document.getPage(number)
  const { items } = await page.getTextContent()
  const lines: Line[] = []
  let current: Line | undefined
  for (const item of items) {
    if (!('str' in item)) continue
    const y = item.transform[5] as number
    if (!current || Math.abs(current.y - y) > Math.max(2, current.height / 2)) {
      current = { text: '', y, height: item.height }
      lines.push(current)
    }
    current.text += item.str
    current.height = Math.max(current.height, item.height)
    if (item.hasEOL) current = undefined
  }
  return lines.filter(line => line.text.trim())
}

/** Prefer a prominent heading near the start over a running page number. */
export function pageHeading(lines: Line[]): string | null {
  const candidates = lines.slice(0, 8).filter(line => /\p{L}/u.test(line.text))
  for (const line of candidates.sort((a, b) => b.height - a.height)) {
    const name = safeTitle(line.text)
    if (name) return name
  }
  return null
}

const leaders = /(?:[.·…．]{2,}|…)[\s.·…．]*(\d+)\s*$/

/** Read a contents page's internal links, or printed dotted entries with page labels. */
async function contents(document: PDFDocumentProxy, number: number, lines: Line[], labels: string[] | null, titles: Map<number, Suggestion>) {
  const printed = lines.filter(line => leaders.test(line.text))
  const heading = lines.slice(0, 6).some(line => /^(?:目\s*录|(?:table of )?contents)$/i.test(line.text.trim()))
  if (!heading && printed.length < 2) return
  const add = (target: number, title: string) => {
    const name = safeTitle(title.replace(leaders, ''))
    if (name && !titles.has(target)) titles.set(target, { name, source: 'contents' })
  }
  const page = await document.getPage(number)
  const annotations = await page.getAnnotations().catch(() => [])
  for (const link of annotations) {
    if (link.subtype !== 'Link' || !link.dest || !Array.isArray(link.rect)) continue
    const line = lines.find(item => item.y >= link.rect[1] - 2 && item.y <= link.rect[3] + 2)
    if (!line) continue
    const target = await pageOf(document, link.dest)
    if (target) add(target, line.text)
  }
  for (const line of printed) {
    const label = leaders.exec(line.text)![1]
    const target = labels ? labels.indexOf(label) + 1 : Number(label)
    if (target > 0 && target <= document.numPages) add(target, line.text)
  }
}

/** Page numbers here belong to the source document, even after rearranging the toolbox. */
export async function suggestTitles(document: PDFDocumentProxy, numbers: Set<number>, signal: AbortSignal) {
  const titles = new Map<number, Suggestion>()
  function visit(items: PdfBookmark[]) {
    for (const item of items) {
      const name = safeTitle(item.title)
      if (item.page && name && !titles.has(item.page)) titles.set(item.page, { name, source: 'bookmark' })
      visit(item.items)
    }
  }
  visit((await readBookmarks(document)).bookmarks)
  const missing = () => [...numbers].some(n => !titles.has(n))
  if (!missing() || signal.aborted) return titles
  const labels = await document.getPageLabels().catch(() => null)
  const headings = new Map<number, string | null>()
  for (let n = 1; n <= Math.min(10, document.numPages) && missing() && !signal.aborted; n++) {
    const lines = await readLines(document, n).catch(() => [])
    if (numbers.has(n)) headings.set(n, pageHeading(lines))
    await contents(document, n, lines, labels, titles).catch(() => undefined)
  }
  for (const n of numbers) {
    if (signal.aborted) break
    if (titles.has(n)) continue
    const name = headings.has(n) ? headings.get(n) : pageHeading(await readLines(document, n).catch(() => []))
    if (name) titles.set(n, { name, source: 'heading' })
  }
  return titles
}
