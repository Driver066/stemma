import type { PDFDocumentProxy } from 'pdfjs-dist'
import { PDF_PAPER_KEY } from '../../shared/pdfExport'

/** Only skip automatic inversion when the file explicitly identifies its paper. */
export async function hasDarkPaper(pdf: PDFDocumentProxy): Promise<boolean> {
  try {
    const { info } = await pdf.getMetadata()
    return 'Custom' in info && info.Custom instanceof Map && info.Custom.get(PDF_PAPER_KEY) === 'dark'
  } catch {
    // A missing or unreadable information dictionary must not prevent opening a PDF.
    return false
  }
}
