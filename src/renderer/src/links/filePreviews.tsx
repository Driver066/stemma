import { createRoot } from 'react-dom/client'
import { workspaceFileUrl } from '../../../shared/api'
import { parseNotebook } from '../../../shared/notebook'
import type { Notebook } from '../../../shared/notebook'
import { describeError } from '../errors'
import { highlightPython } from '../editor/staticHighlight'
import { t } from '../i18n'
import { drawStructures, renderMarkdown } from '../notebook/markdown'
import { Outputs } from '../notebook/outputs'
import { fileVersion } from './fileIndex'

/**
 * The bodies of link previews that are drawn rather than edited: a page of
 * a PDF, and the cells of a notebook with their outputs.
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

/** Draws page `page` of the PDF at `path`, as wide as the box. */
export function pdfPageDraw(path: string, page: number): Draw {
  return (body, changed) => {
    let gone = false
    let destroy: () => void = () => undefined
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
      const document = await task.promise
      if (gone) return
      if (page > document.numPages) {
        body.innerHTML = previewMessage(t('preview.noPage', { page: String(page), pages: String(document.numPages) }))
        changed()
        return
      }
      const pdfPage = await document.getPage(page)
      if (gone) return
      const width = Math.max(body.clientWidth, 200)
      const natural = pdfPage.getViewport({ scale: 1 })
      const ratio = window.devicePixelRatio || 1
      const viewport = pdfPage.getViewport({ scale: (width / natural.width) * ratio })
      const canvas = window.document.createElement('canvas')
      canvas.className = 'link-preview-page'
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      canvas.style.width = `${width}px`
      canvas.style.aspectRatio = `${viewport.width} / ${viewport.height}`
      await pdfPage.render({ canvas, viewport }).promise
      if (gone) return
      body.replaceChildren(canvas)
      changed()
    })().catch((error: unknown) => {
      if (gone) return
      body.innerHTML = previewMessage(t('preview.cannotShow', { error: describeError(error) }))
      changed()
    })
    return () => {
      gone = true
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
                <code dangerouslySetInnerHTML={{ __html: highlightPython(cell.source) }} />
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
