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

/**
 * Tabs for files that are looked at rather than edited: pictures and PDFs.
 * Like an editor tab, each follows its file when it is renamed, shows the
 * new version when it changes on disk, and closes when it is deleted.
 */

type ViewerProps = IDockviewPanelProps<{ path: string }>

/** Whether a file opens in a viewer tab, and which. */
export function viewerFor(path: string): 'image' | 'pdf' | null {
  if (isImage(path)) return 'image'
  if (/\.pdf$/i.test(path)) return 'pdf'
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
        <div ref={container} className="pdf-container">
          <div className="pdfViewer" />
        </div>
      </div>
    </div>
  )
}
