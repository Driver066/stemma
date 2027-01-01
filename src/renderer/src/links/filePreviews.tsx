import { createRoot } from 'react-dom/client'
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist'
import type { PdfTarget } from '../../../shared/filePreview'
import { workspaceFileUrl } from '../../../shared/api'
import { notebookLanguage, parseNotebook } from '../../../shared/notebook'
import type { Notebook } from '../../../shared/notebook'
import { describeError } from '../errors'
import { highlightCpp, highlightJava, highlightPython } from '../editor/staticHighlight'
import { t } from '../i18n'
import { drawStructures, renderMarkdown } from '../notebook/markdown'
import { Outputs } from '../notebook/outputs'
import { fileVersion } from './fileIndex'
import { hasDarkPaper } from '../pdfPaper'

/**
 * The bodies of link previews that are drawn rather than edited: a PDF
 * and the cells of a notebook with their outputs.
 */

/**
 * Draws a preview's body into `body`. `changed` is called when its size
 * changes, as when a picture arrives. Returns what takes it away again.
 */
export type Draw = (body: HTMLElement, changed: () => void) => () => void

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

export const previewMessage = (text: string): string => `<p class="link-preview-note">${escape(text)}</p>`

// -------------------------------------------------------------------- PDF

/** Keep canvases only for sheets in or near the scrollable preview. */
function observePages(body: HTMLElement, pdf: PDFDocumentProxy): () => void {
  type Job = { page?: PDFPageProxy; render?: RenderTask }
  const active = new Map<HTMLElement, Job>()

  async function draw(sheet: HTMLElement): Promise<void> {
    const job: Job = {}
    active.set(sheet, job)
    try {
      const page = await pdf.getPage(Number(sheet.dataset.page))
      if (active.get(sheet) !== job) return
      job.page = page
      const natural = page.getViewport({ scale: 1 })
      // Mixed page sizes can change the height of a sheet above the one in view.
      const bounds = sheet.getBoundingClientRect()
      const scroll = body.scrollTop
      // scrollTop rounds to whole pixels, so the previous page may just touch the top.
      const above = bounds.bottom <= body.getBoundingClientRect().top + 1
      sheet.style.aspectRatio = `${natural.width} / ${natural.height}`
      if (above) body.scrollTop = scroll + sheet.getBoundingClientRect().height - bounds.height
      const viewport = page.getViewport({ scale: (sheet.clientWidth / natural.width) * window.devicePixelRatio })
      const canvas = document.createElement('canvas')
      canvas.className = 'link-preview-page'
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      job.render = page.render({ canvas, viewport })
      await job.render.promise
      job.render = undefined
      if (active.get(sheet) === job) sheet.replaceChildren(canvas)
    } catch (error) {
      if (active.get(sheet) === job) sheet.innerHTML = previewMessage(t('preview.cannotShow', { error: describeError(error) }))
    }
  }

  function release(sheet: HTMLElement): void {
    const job = active.get(sheet)
    if (!job) return
    active.delete(sheet)
    job.render?.cancel()
    job.page?.cleanup()
    sheet.replaceChildren()
  }

  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const sheet = entry.target as HTMLElement
      if (!entry.isIntersecting) release(sheet)
      else if (!active.has(sheet)) void draw(sheet)
    }
  }, { root: body, rootMargin: '500px 0px' })
  for (const sheet of body.children) observer.observe(sheet)
  return () => {
    observer.disconnect()
    observer.takeRecords()
    for (const sheet of active.keys()) release(sheet)
  }
}

/** Start at the linked page or bookmark, restricting the preview only for an explicit range. */
export function pdfDraw(path: string, { page, end }: PdfTarget): Draw {
  return (body, changed) => {
    let gone = false
    let destroy: () => void = () => undefined
    let stop: () => void = () => undefined
    body.innerHTML = previewMessage(t('preview.loading'))
    void (async () => {
      const { loadPdfJs, PDFJS_DATA } = await import('../components/FileViewers')
      const { lib } = await loadPdfJs()
      if (gone) return
      const task = lib.getDocument({
        url: workspaceFileUrl(path, fileVersion(path)),
        cMapUrl: PDFJS_DATA + 'cmaps/',
        cMapPacked: true,
        standardFontDataUrl: PDFJS_DATA + 'standard_fonts/',
        wasmUrl: PDFJS_DATA + 'wasm/',
        iccUrl: PDFJS_DATA + 'iccs/'
      })
      destroy = () => void task.destroy()
      const pdf = await task.promise
      if (gone) return
      if (page > pdf.numPages) {
        body.innerHTML = previewMessage(t('preview.noPage', { page: String(page), pages: String(pdf.numPages) }))
        changed()
        return
      }
      // Reserve space using the destination's size so even a late bookmark
      // opens directly, without fetching all the pages that precede it.
      const [target, dark] = await Promise.all([pdf.getPage(page), hasDarkPaper(pdf)])
      if (gone) return
      const { width, height } = target.getViewport({ scale: 1 })
      const first = end === undefined ? 1 : page
      const last = Math.min(end ?? pdf.numPages, pdf.numPages)
      const sheets: HTMLElement[] = []
      for (let number = first; number <= last; number++) {
        const sheet = document.createElement('div')
        sheet.className = 'link-preview-sheet'
        sheet.dataset.page = String(number)
        sheet.style.aspectRatio = `${width} / ${height}`
        sheets.push(sheet)
      }
      body.classList.add('link-preview-pdf')
      body.toggleAttribute('data-dark-paper', dark)
      body.replaceChildren(...sheets)
      changed()
      body.scrollTop = sheets[page - first].offsetTop - sheets[0].offsetTop
      stop = observePages(body, pdf)
    })().catch((error: unknown) => {
      if (gone) return
      body.innerHTML = previewMessage(t('preview.cannotShow', { error: describeError(error) }))
      changed()
    })
    return () => {
      gone = true
      stop()
      destroy()
    }
  }
}

// --------------------------------------------------------------- Notebook

/** At most this many cells are shown of a notebook: the rest is a click on the title away. */
const MAX_CELLS = 30

function NotebookPreview({ notebook, cells, path, more }: { notebook: Notebook; cells: number[]; path: string; more: number }) {
  return (
    <div className="link-preview-notebook">
      {cells.map((index) => {
        const cell = notebook.cells[index]
        if (cell.cell_type === 'markdown') {
          return (
            <div
              key={cell.id || index}
              className="nb-markdown"
              ref={drawStructures}
              dangerouslySetInnerHTML={{ __html: renderMarkdown(cell.source, path, cell.rest.attachments ?? {}) }}
            />
          )
        }
        if (cell.cell_type === 'raw') {
          return (
            <pre key={cell.id || index} className="nb-text">
              {cell.source}
            </pre>
          )
        }
        return (
          <div key={cell.id || index} className="link-preview-cell">
            {cell.source.trim() !== '' && (
              <pre className="link-preview-code">
                <code dangerouslySetInnerHTML={{ __html: notebookLanguage(notebook) === 'java' ? highlightJava(cell.source) : notebookLanguage(notebook) === 'python' ? highlightPython(cell.source) : highlightCpp(cell.source) }} />
              </pre>
            )}
            <Outputs outputs={cell.outputs} />
          </div>
        )
      })}
      {more > 0 && <p className="link-preview-note">{t('preview.moreCells', { count: String(more) })}</p>}
    </div>
  )
}

/**
 * The cells of a notebook: the one `cell` names, those from `cell.first`
 * to `cell.last`, or the first ones. Throws if the text is no notebook.
 */
export function notebookDraw(path: string, text: string, cell: number | { first: number; last: number } | undefined): Draw {
  const notebook = parseNotebook(text)
  const all = notebook.cells.map((_, index) => index)
  const wanted =
    cell === undefined ? all : typeof cell === 'number' ? [cell] : all.slice(cell.first, Math.min(cell.last, all.length - 1) + 1)
  const cells = wanted.slice(0, MAX_CELLS)
  const more = wanted.length - cells.length
  return (body, changed) => {
    if (notebook.cells.length === 0) {
      body.innerHTML = previewMessage(t('preview.emptyNotebook'))
      return () => undefined
    }
    // Links in cells and outputs: web pages open as from the notebook's tab; others do nothing.
    const onClick = (event: MouseEvent): void => {
      const link = (event.target as HTMLElement | null)?.closest('a[href]')
      if (!link) return
      event.preventDefault()
      const href = link.getAttribute('href') ?? ''
      if (/^https?:\/\//i.test(href)) window.open(href)
    }
    body.addEventListener('click', onClick)
    const root = createRoot(body)
    root.render(<NotebookPreview notebook={notebook} cells={cells} path={path} more={more} />)
    // Pictures change the box's size once they load.
    body.addEventListener('load', changed, true)
    requestAnimationFrame(changed)
    return () => {
      body.removeEventListener('load', changed, true)
      body.removeEventListener('click', onClick)
      // Not while React may be drawing.
      queueMicrotask(() => root.unmount())
    }
  }
}
