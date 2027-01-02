import type { PdfPlace } from '../../../shared/synctex'
import { createChannel } from '../events'
import { notices, openPath, openPathBeside } from '../fileOps'
import { t } from '../i18n'

/**
 * Going between a LaTeX source and its PDF, through what the last build
 * wrote: from a line to the place on the page that shows it, and from a
 * place on a page back to its line.
 */

export interface PdfReveal extends PdfPlace {
  pdf: string
  onMissing?: () => void
}

/** Places to show in a PDF tab, for the tab that shows that PDF. */
export const pdfReveals = createChannel<PdfReveal>()

/** A place waiting for its PDF to open, by the PDF's path. */
const waiting = new Map<string, PdfReveal>()

export function clearPdfReveals(): void {
  waiting.clear()
}

/** Takes the place that waits for this PDF, if any: called by a PDF tab once it has loaded. */
export function takeWaitingReveal(pdf: string): PdfReveal | null {
  const reveal = waiting.get(pdf) ?? null
  waiting.delete(pdf)
  return reveal
}

/** Shows the line of a LaTeX file in the PDF of its document, opening the PDF beside it if needed. */
export async function showInPdf(file: string, line: number): Promise<void> {
  const place = await window.stemma.tex.toPdf(file, line).catch(() => null)
  if (!place) {
    notices.publish(t('tex.noPlace'))
    return
  }
  const reveal: PdfReveal = { pdf: place.pdf, page: place.page, rects: place.rects }
  waiting.set(place.pdf, reveal)
  openPathBeside(place.pdf, file)
  pdfReveals.publish(reveal)
}

/** Opens a PDF at the top of page `page`, as a link `[[file.pdf#page=3]]` asks; `open` opens its tab. */
export function showPdfPage(pdf: string, page: number, open: (pdf: string) => void = openPath, onMissing?: () => void): void {
  showPdfExcerpt({ pdf, page, rects: [], onMissing }, open)
}

export function showPdfExcerpt(reveal: PdfReveal, open: (pdf: string) => void = openPath): void {
  const { pdf } = reveal
  waiting.set(pdf, reveal)
  open(pdf)
  pdfReveals.publish(reveal)
}

/** Opens the source line that a point on a page of a PDF comes from. */
export async function showSource(pdf: string, page: number, x: number, y: number): Promise<void> {
  const place = await window.stemma.tex.toSource(pdf, page, x, y).catch(() => null)
  if (!place) {
    notices.publish(t('tex.noSource'))
    return
  }
  // Beside the PDF rather than over it.
  openPath(place.path, { line: place.line }, pdf)
}
