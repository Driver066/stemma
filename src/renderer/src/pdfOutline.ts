import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { PdfBookmark } from '../../shared/outline'

/** Where a bookmark of a PDF leads, as pdf.js gives it: a named or an explicit destination, or a web address. */
export interface PdfTarget {
  dest: string | unknown[] | null
  url: string | null
}

type PdfJsOutline = Awaited<ReturnType<PDFDocumentProxy['getOutline']>>

/** The page a destination leads to, counted from 1, or null if it leads nowhere in the file. */
export async function pageOf(document: PDFDocumentProxy, dest: string | unknown[] | null): Promise<number | null> {
  try {
    const explicit = typeof dest === 'string' ? await document.getDestination(dest) : dest
    if (!Array.isArray(explicit) || explicit.length === 0) return null
    const [first] = explicit
    if (typeof first === 'number') return first >= 0 && first < document.numPages ? first + 1 : null
    if (first && typeof first === 'object') return (await document.getPageIndex(first as never)) + 1
  } catch {
    // A destination that names no page.
  }
  return null
}

/**
 * The bookmarks of a PDF, with the pages they lead to, and where each
 * leads, in the order the outline lists them, depth first.
 */
export async function readBookmarks(document: PDFDocumentProxy): Promise<{ bookmarks: PdfBookmark[]; targets: PdfTarget[] }> {
  const outline = (await document.getOutline().catch(() => null)) ?? []
  const targets: PdfTarget[] = []
  const read = (items: PdfJsOutline): Promise<PdfBookmark>[] =>
    items.map((item) => {
      // Taken now, in order, before the pages are looked up.
      targets.push({ dest: item.dest, url: item.url })
      const children = read(item.items ?? [])
      return (async () => ({
        title: item.title ?? '',
        page: await pageOf(document, item.dest),
        bold: item.bold,
        italic: item.italic,
        count: item.count,
        items: await Promise.all(children)
      }))()
    })
  const bookmarks = await Promise.all(read(outline))
  return { bookmarks, targets }
}
