import type { IDockviewPanelProps } from 'dockview-react'
import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { workspaceFileUrl } from '../../../shared/api'
import { isImage } from '../../../shared/links'
import { baseName } from '../../../shared/paths'
import { describeError } from '../errors'
import { diskChanges } from '../fileOps'
import { t, useLocale } from '../i18n'
import { fileListChanges, fileVersion } from '../links/fileIndex'
import { pdfReveals, showSource, takeWaitingReveal } from '../latex/sync'
import type { PdfReveal } from '../latex/sync'

/**
 * Tabs for files that are looked at rather than edited: pictures and PDFs.
 * Like an editor tab, each follows its file when it is renamed, shows the
 * new version when it changes on disk, and closes when it is deleted.
 */

type ViewerProps = IDockviewPanelProps<{ path: string }>

/** Whether a file opens in a viewer tab, and which. */
export function viewerFor(path: string): 'image' | 'pdf' | 'notebook' | null {
  if (isImage(path)) return 'image'
  if (/\.pdf$/i.test(path)) return 'pdf'
  if (/\.ipynb$/i.test(path)) return 'notebook'
  return null
}

/** The version of the file at `path`, which changes when the file changes on disk. */
function useFileVersion(path: string): number {
  const [version, setVersion] = useState(() => fileVersion(path))
  useEffect(() => {
    setVersion(fileVersion(path))
    return fileListChanges.subscribe(() => setVersion(fileVersion(path)))
  }, [path])
  return version
}

/** Keeps the tab's title on the file's name, and closes the tab when the file is gone. */
function useTab({ api, params }: ViewerProps): void {
  const path = params.path
  useEffect(() => {
    api.setTitle(baseName(path))
  }, [api, path])
  useEffect(() => {
    let current = true
    // The tab's parameters change at once on a rename; `path` only with the next render.
    const pathNow = (): string => (api.getParameters() as { path?: string } | undefined)?.path ?? path
    const stop = diskChanges.subscribe((paths) => {
      const checked = pathNow()
      if (!paths.some((changed) => changed === '' || changed === checked || checked.startsWith(changed + '/'))) return
      void window.stemma.fs.mtime(checked).then(
        (mtime) => {
          // A check for a name the file no longer has says nothing about it.
          if (mtime === null && current && pathNow() === checked) api.close()
        },
        () => undefined
      )
    })
    return () => {
      current = false
      stop()
    }
  }, [api, path])
}

export function ImagePanel(props: ViewerProps) {
  useLocale()
  useTab(props)
  const path = props.params.path
  const version = useFileVersion(path)
  const [actualSize, setActualSize] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => setFailed(false), [path, version])

  return (
    <div className="image-panel" data-path={path} data-actual-size={actualSize || undefined}>
      {failed ? (
        <p className="muted" role="alert">
          {t('viewer.cannotShow', { file: baseName(path) })}
        </p>
      ) : (
        <img
          src={workspaceFileUrl(path, version)}
          alt={baseName(path)}
          title={actualSize ? t('viewer.fitWidth') : t('viewer.actualSize')}
          draggable={false}
          onClick={() => setActualSize((value) => !value)}
          onError={() => setFailed(true)}
        />
      )}
    </div>
  )
}

type PdfViewerModule = typeof import('pdfjs-dist/web/pdf_viewer.mjs')
type PdfLib = typeof import('pdfjs-dist')

let pdfModules: Promise<{ lib: PdfLib; viewer: PdfViewerModule }> | null = null

/** Loads pdf.js the first time a PDF is opened. Its viewer needs the library loaded first. */
function loadPdfJs(): Promise<{ lib: PdfLib; viewer: PdfViewerModule }> {
  pdfModules ??= (async () => {
    const lib = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    lib.GlobalWorkerOptions.workerSrc = worker.default
    const viewer = await import('pdfjs-dist/web/pdf_viewer.mjs')
    await import('pdfjs-dist/web/pdf_viewer.css')
    return { lib, viewer }
  })()
  return pdfModules
}

const PDFJS_DATA = 'stemma-file://pdfjs/'

/** The parts of pdf.js's view of a page that are used here. */
interface PageView {
  div: HTMLElement
  viewport: {
    viewBox: number[]
    convertToPdfPoint(x: number, y: number): number[]
    convertToViewportPoint(x: number, y: number): number[]
  }
}

/** How long a place shown from the source stays marked. */
const MARK_MS = 2400

type Viewer = InstanceType<PdfViewerModule['PDFViewer']>

/** The place each viewer marks, and until when. */
const marking = new WeakMap<Viewer, { place: PdfReveal; until: number }>()

/** Scrolls to a place from the source and marks it for a moment. */
function reveal(viewer: Viewer, place: PdfReveal): void {
  const view = viewer.getPageView(place.page - 1) as PageView | undefined
  if (!view) return
  const [left, , , top] = view.viewport.viewBox
  const first = place.rects[0]
  // A little above the first line, so that it does not sit at the very edge.
  viewer.scrollPageIntoView({
    pageNumber: place.page,
    destArray: [null, { name: 'XYZ' }, first ? left + first.left - 40 : null, first ? top - first.top + 60 : null, null],
    allowNegativeOffset: true
  })
  for (const old of viewer.container.querySelectorAll('.sync-mark')) old.remove()
  marking.set(viewer, { place, until: Date.now() + MARK_MS })
  drawMarks(viewer)
}

/**
 * Draws the marks of the place being shown, unless they are there: also
 * after pdf.js draws the page anew, as at another size, which takes them away.
 */
function drawMarks(viewer: Viewer): void {
  const shown = marking.get(viewer)
  if (!shown) return
  const remaining = shown.until - Date.now()
  if (remaining <= 0) {
    marking.delete(viewer)
    return
  }
  const view = viewer.getPageView(shown.place.page - 1) as PageView | undefined
  if (!view || view.div.querySelector('.sync-mark')) return
  const [left, , , top] = view.viewport.viewBox
  for (const rect of shown.place.rects) {
    const [x1, y1] = view.viewport.convertToViewportPoint(left + rect.left, top - rect.top - rect.height)
    const [x2, y2] = view.viewport.convertToViewportPoint(left + rect.left + rect.width, top - rect.top)
    const mark = document.createElement('div')
    mark.className = 'sync-mark'
    mark.style.left = `${Math.min(x1, x2) - 2}px`
    mark.style.top = `${Math.min(y1, y2) - 2}px`
    mark.style.width = `${Math.abs(x2 - x1) + 4}px`
    mark.style.height = `${Math.max(Math.abs(y2 - y1), 6) + 4}px`
    view.div.appendChild(mark)
    setTimeout(() => mark.remove(), remaining)
  }
}

interface FindState {
  current: number
  total: number
}

export function PdfPanel(props: ViewerProps) {
  useLocale()
  useTab(props)
  const path = props.params.path
  const version = useFileVersion(path)
  const container = useRef<HTMLDivElement>(null)
  const findField = useRef<HTMLInputElement>(null)
  const viewerRef = useRef<InstanceType<PdfViewerModule['PDFViewer']> | null>(null)
  /** A place to show once the tab is in view again. */
  const pendingReveal = useRef<PdfReveal | null>(null)
  /** The tab's path now: a rename reaches the tab's parameters before `path`. */
  const pathNow = (): string => (props.api.getParameters() as { path?: string } | undefined)?.path ?? path
  const busRef = useRef<InstanceType<PdfViewerModule['EventBus']> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [found, setFound] = useState<FindState | null>(null)
  const [page, setPage] = useState({ page: 0, pages: 0 })
  /**
   * Where the reader was when the file changed on disk, as when a LaTeX
   * build writes it again, so that the new version opens at the same place.
   */
  const keep = useRef<{ path: string; scale: string; top: number; left: number } | null>(null)

  useEffect(() => {
    let disposed = false
    let cleanup = (): void => undefined
    setError(null)
    void (async () => {
      try {
        const { lib, viewer: components } = await loadPdfJs()
        if (disposed || !container.current) return
        const eventBus = new components.EventBus()
        const linkService = new components.PDFLinkService({ eventBus })
        const findController = new components.PDFFindController({ eventBus, linkService })
        const viewer = new components.PDFViewer({
          container: container.current,
          eventBus,
          linkService,
          findController,
          removePageBorders: false
        })
        linkService.setViewer(viewer)
        eventBus.on('pagesinit', () => {
          const kept = keep.current
          keep.current = null
          if (kept && kept.path === path && container.current) {
            viewer.currentScaleValue = kept.scale
            container.current.scrollTop = kept.top
            container.current.scrollLeft = kept.left
          } else {
            viewer.currentScaleValue = 'page-width'
          }
          // A place in this PDF that was asked for before it was open.
          const waiting = takeWaitingReveal(pathNow())
          if (waiting) reveal(viewer, waiting)
        })
        // Drawing a page anew takes away what was put on it.
        eventBus.on('pagerendered', ({ pageNumber }: { pageNumber: number }) => {
          if (marking.get(viewer)?.place.page === pageNumber) drawMarks(viewer)
        })
        eventBus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) =>
          setPage((current) => ({ ...current, page: pageNumber }))
        )
        eventBus.on('updatefindmatchescount', ({ matchesCount }: { matchesCount: FindState }) =>
          setFound(matchesCount)
        )
        eventBus.on('updatefindcontrolstate', ({ matchesCount }: { matchesCount?: FindState }) => {
          if (matchesCount) setFound(matchesCount)
        })
        const task = lib.getDocument({
          url: workspaceFileUrl(path, version),
          cMapUrl: PDFJS_DATA + 'cmaps/',
          cMapPacked: true,
          standardFontDataUrl: PDFJS_DATA + 'standard_fonts/',
          wasmUrl: PDFJS_DATA + 'wasm/',
          iccUrl: PDFJS_DATA + 'iccs/'
        })
        cleanup = () => {
          if (viewer.pagesCount > 0 && container.current) {
            keep.current = {
              path,
              scale: viewer.currentScaleValue,
              top: container.current.scrollTop,
              left: container.current.scrollLeft
            }
          }
          viewer.setDocument(null as never)
          void task.destroy()
        }
        const document = await task.promise
        if (disposed) return
        viewer.setDocument(document)
        linkService.setDocument(document, null)
        viewerRef.current = viewer
        busRef.current = eventBus
        setPage({ page: 1, pages: document.numPages })
      } catch (cause) {
        if (!disposed) setError(describeError(cause))
      }
    })()
    return () => {
      disposed = true
      viewerRef.current = null
      busRef.current = null
      cleanup()
    }
  }, [path, version])

  // The viewer lays out its pages again when the tab changes size.
  useEffect(() => {
    const element = container.current
    if (!element) return
    const observer = new ResizeObserver(() => {
      const viewer = viewerRef.current
      if (viewer && ['page-width', 'page-fit', 'auto'].includes(viewer.currentScaleValue)) {
        viewer.currentScaleValue = viewer.currentScaleValue
      }
      // A place asked for while the tab was hidden, now that its pages are laid out again.
      const place = pendingReveal.current
      if (viewer && place && element.clientWidth > 0) {
        pendingReveal.current = null
        reveal(viewer, place)
      }
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  const find = (type: '' | 'again', findPrevious = false, text = query): void => {
    if (text === '') setFound(null)
    busRef.current?.dispatch('find', {
      source: null,
      type,
      query: text,
      caseSensitive: false,
      entireWord: false,
      highlightAll: true,
      findPrevious,
      matchDiacritics: false
    })
  }

  // Shows a place that the source asked for, if it is in this PDF.
  useEffect(
    () =>
      pdfReveals.subscribe((place) => {
        const viewer = viewerRef.current
        if (place.pdf !== pathNow() || !viewer || viewer.pagesCount === 0) return
        takeWaitingReveal(place.pdf)
        // A tab behind another one is out of the page: laying it out again
        // would wipe the marks, so they wait until it is back.
        const element = container.current
        if (!element?.isConnected || element.clientWidth === 0) pendingReveal.current = place
        else reveal(viewer, place)
      }),
    []
  )

  /** Cmd/Ctrl+click on a page opens the line of the source it comes from. */
  const onClick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (!(event.metaKey || event.ctrlKey)) return
    const viewer = viewerRef.current
    const pageDiv = (event.target as HTMLElement).closest<HTMLElement>('.page')
    const pageNumber = Number(pageDiv?.dataset.pageNumber)
    if (!viewer || !pageDiv || !Number.isInteger(pageNumber)) return
    event.preventDefault()
    const view = viewer.getPageView(pageNumber - 1) as PageView | undefined
    if (!view) return
    const box = pageDiv.getBoundingClientRect()
    // Inside the page's border, where its drawing starts.
    const [x, y] = view.viewport.convertToPdfPoint(
      event.clientX - box.left - pageDiv.clientLeft,
      event.clientY - box.top - pageDiv.clientTop
    ) as number[]
    const [left, , , top] = view.viewport.viewBox
    void showSource(pathNow(), pageNumber, x - left, top - y)
  }

  const zoom = (factor: number): void => {
    const viewer = viewerRef.current
    if (viewer) viewer.currentScale = Math.min(8, Math.max(0.25, viewer.currentScale * factor))
  }

  // Like an editor, the PDF takes the keyboard when its tab comes to the front,
  // so that Cmd/Ctrl+F reaches its find field.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (props.api.isActive) panel.current?.focus()
    const subscription = props.api.onDidActiveChange((event) => {
      if (event.isActive) panel.current?.focus()
    })
    return () => subscription.dispose()
  }, [props.api])

  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>): void => {
    const mod = event.metaKey || event.ctrlKey
    if (mod && event.key.toLowerCase() === 'f') {
      event.preventDefault()
      findField.current?.focus()
      findField.current?.select()
    } else if (mod && (event.key === '=' || event.key === '+')) {
      event.preventDefault()
      zoom(1.2)
    } else if (mod && event.key === '-') {
      event.preventDefault()
      zoom(1 / 1.2)
    }
  }

  return (
    <div className="pdf-panel" data-path={path} onKeyDown={onKeyDown} tabIndex={-1} ref={panel}>
      <div className="pdf-toolbar">
        <input
          ref={findField}
          className="pdf-find"
          type="search"
          placeholder={t('find.placeholder')}
          aria-label={t('find.placeholder')}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value)
            find('', false, event.target.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              find('again', event.shiftKey)
            } else if (event.key === 'Escape') {
              setQuery('')
              find('', false, '')
            }
          }}
        />
        <span className="find-count" aria-live="polite">
          {query === '' || found === null
            ? ''
            : found.total === 0
              ? t('find.noResults')
              : `${found.current}/${found.total}`}
        </span>
        <button type="button" className="pdf-button" aria-label={t('find.previous')} title={t('find.previous')} onClick={() => find('again', true)}>
          ↑
        </button>
        <button type="button" className="pdf-button" aria-label={t('find.next')} title={t('find.next')} onClick={() => find('again')}>
          ↓
        </button>
        <span className="pdf-spacer" />
        <span className="pdf-page">{page.pages > 0 ? t('viewer.page', { page: String(page.page), pages: String(page.pages) }) : ''}</span>
        <button type="button" className="pdf-button" aria-label={t('viewer.zoomOut')} title={t('viewer.zoomOut')} onClick={() => zoom(1 / 1.2)}>
          −
        </button>
        <button type="button" className="pdf-button" aria-label={t('viewer.zoomIn')} title={t('viewer.zoomIn')} onClick={() => zoom(1.2)}>
          +
        </button>
        <button
          type="button"
          className="pdf-button"
          title={t('viewer.fitWidth')}
          onClick={() => {
            if (viewerRef.current) viewerRef.current.currentScaleValue = 'page-width'
          }}
        >
          {t('viewer.fitWidth')}
        </button>
      </div>
      {error !== null && (
        <p className="pdf-error muted" role="alert">
          {t('viewer.cannotOpen', { file: baseName(path), reason: error })}
        </p>
      )}
      <div className="pdf-scroller">
        <div ref={container} className="pdf-container" onClick={onClick}>
          <div className="pdfViewer" />
        </div>
      </div>
    </div>
  )
}
