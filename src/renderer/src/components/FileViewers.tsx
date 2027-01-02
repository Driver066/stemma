import { Scan } from 'lucide-react'
import { PdfCards } from './PdfCards'
import { alerts } from '../notifications'
import { pictureMenu } from '../editor/pictures'
import type { IDockviewPanelProps } from 'dockview-react'
import { ArrowDown, ArrowUp, ChevronDown, Eraser, FileScan, Files, Minus, MousePointer2, Plus, ScanText } from 'lucide-react'
import type { AnnotationEditorUIManager } from 'pdfjs-dist'
import { openPdfTools, registerPdfFlush } from '../pdfTools/open'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import { workspaceFileUrl } from '../../../shared/api'
import { OCR_MODES } from '../../../shared/formulaOcr'
import type { OcrMode } from '../../../shared/formulaOcr'
import { getSettings } from '../settings'
import { isDrawing } from '../../../shared/drawing'
import { isImage, isStructureFile } from '../../../shared/links'
import { baseName } from '../../../shared/paths'
import { scopeCss } from '../../../shared/scopedCss'
import { describeError } from '../errors'
import { addSaver } from '../editor/registry'
import { ViewerAutosave } from '../editor/viewerAutosave'
import { diskChanges } from '../fileOps'
import { t, translate, useLocale } from '../i18n'
import { fileListChanges, fileVersion } from '../links/fileIndex'
import { pdfReveals, showSource, takeWaitingReveal } from '../latex/sync'
import type { PdfReveal } from '../latex/sync'
import { invertsPdfs, subscribeTheme } from '../theme'
import { recordEvent } from '../exercises/facts'
import { bookmarkTree } from '../../../shared/bookmarks'
import { pdfOutline } from '../../../shared/outline'
import type { OutlineItem, PdfBookmark } from '../../../shared/outline'
import { registerOutlineSource, sourceListeners } from '../outlineSources'
import type { BookmarkEditing } from '../outlineSources'
import { readBookmarks } from '../pdfOutline'
import { hasDarkPaper } from '../pdfPaper'
import type { PdfTarget } from '../pdfOutline'
import { handleMarkTools, type PdfTool as Tool } from '../pdfMarkTools'
import { publishDetail } from '../statusDetails'
import { recognizeFormula, useOcrRequest } from '../formulaOcr/request'
import { drawWholePage, PdfRegionPicker } from './PdfRegionPicker'
import type { RegionPageView } from './PdfRegionPicker'

/**
 * Tabs for files that are looked at rather than edited: pictures and PDFs.
 * Like an editor tab, each follows its file when it is renamed, shows the
 * new version when it changes on disk, and closes when it is deleted.
 */

type ViewerProps = IDockviewPanelProps<{ path: string }>

/** Whether a file opens in a viewer tab, and which. */
export function viewerFor(path: string): 'image' | 'pdf' | 'notebook' | 'structure' | 'drawing' | null {
  // Before notes: an Obsidian drawing is a note by its extension.
  if (isDrawing(path)) return 'drawing'
  if (isImage(path)) return 'image'
  if (isStructureFile(path)) return 'structure'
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
  // The status bar shows how many pixels the picture has.
  const [size, setSize] = useState<{ width: number; height: number } | null>(null)
  const statusOwner = useRef({}).current
  const statusRef = useRef<() => void>(() => undefined)
  statusRef.current = (): void =>
    publishDetail(statusOwner, path, size && !failed ? { kind: 'image', width: size.width, height: size.height } : null)
  useEffect(() => statusRef.current(), [path, size, failed])
  useEffect(() => {
    const subscription = props.api.onDidActiveChange(({ isActive }) => {
      if (isActive) statusRef.current()
    })
    return () => {
      subscription.dispose()
      publishDetail(statusOwner, '', null)
    }
  }, [props.api])

  return (
    <div className="image-panel" onContextMenu={(event) => pictureMenu(event, path)} data-path={path} data-actual-size={actualSize || undefined}>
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
          onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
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
export function loadPdfJs(): Promise<{ lib: PdfLib; viewer: PdfViewerModule }> {
  pdfModules ??= (async () => {
    const lib = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    lib.GlobalWorkerOptions.workerSrc = worker.default
    const viewer = await import('pdfjs-dist/web/pdf_viewer.mjs')
    // Only inside the PDF tabs: the sheet also styles `.sidebar` and `:root`.
    const sheet = document.createElement('style')
    sheet.textContent = scopeCss((await import('pdfjs-dist/web/pdf_viewer.css?inline')).default, '.pdf-panel')
    document.head.append(sheet)
    // The bundler leaves pictures named in pdf.js's CSS variables behind, so
    // the ones the marking tools use are given again.
    const icons = await Promise.all([
      import('pdfjs-dist/web/images/editor-toolbar-delete.svg?url'),
      import('pdfjs-dist/web/images/pages_closeButton.svg?url'),
      import('pdfjs-dist/web/images/toolbarButton-menuArrow.svg?url'),
      import('pdfjs-dist/web/images/cursor-editorInk.svg?url')
    ])
    const [remove, close, arrow, pen] = icons.map((icon) => icon.default)
    const style = document.createElement('style')
    style.textContent = `.pdf-panel .editToolbar { --editor-toolbar-delete-image: url(${remove}); }
.pdf-panel .pdf-ink-group-bar .deleteButton::before { mask-image: url("${remove}"); }
.pdf-panel .editToolbar .basic.deselectButton::before, .pdf-panel .pdf-ink-group-bar .deselectButton::before { mask-image: url("${close}"); }
.pdf-panel .editToolbar, .pdf-panel #highlightParamsToolbarContainer { --editor-toolbar-colorpicker-arrow-image: url(${arrow}); }
.pdf-panel .annotationEditorLayer { --draw-cursor: url(${pen}) 0 16, pointer; }`
    document.head.append(style)
    return { lib, viewer }
  })()
  return pdfModules
}

export const PDFJS_DATA = 'stemma-file://pdfjs/'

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
  if (!view) return place.onMissing?.()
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

/** Select and erase need the editable annotation layer without text selection. */
const EDITOR_MODE: Record<Tool, number> = { none: 0, highlight: 9, ink: 15, eraser: 15, select: 15 }
const TOOL_LABELS = { highlight: 'viewer.highlighter', ink: 'viewer.pen', eraser: 'viewer.eraser', select: 'viewer.selectMark' } as const
const PARAM_HIGHLIGHT_COLOR = 31
const PARAM_INK_COLOR = 21
const PARAM_INK_THICKNESS = 22

/** Highlighter colours, as pdf.js names them. */
const HIGHLIGHT_COLORS = [
  ['yellow', '#FFFF98'],
  ['green', '#53FFBC'],
  ['blue', '#80EBFF'],
  ['pink', '#FFCBE6']
] as const

const INK_COLORS = ['#E5484D', '#2F6FED', '#1F1F1F', '#30A46C'] as const

/** How long after the last mark the PDF is saved. */
const SAVE_DELAY_MS = 800

type EventBus = InstanceType<PdfViewerModule['EventBus']>

/** Puts the viewer's marking tool and colours where the toolbar has them. */
function applyMarking(
  viewer: Viewer,
  bus: EventBus,
  { tool, highlightColor, inkColor }: { tool: Tool; highlightColor: string; inkColor: string }
): void {
  try {
    viewer.annotationEditorMode = { mode: EDITOR_MODE[tool] }
  } catch {
    // A PDF that cannot be marked, such as an XFA form.
    return
  }
  applyParams(bus, { tool, highlightColor, inkColor })
}

/** Gives the tool in use its colour and thickness. */
function applyParams(bus: EventBus, { tool, highlightColor, inkColor }: { tool: Tool; highlightColor: string; inkColor: string }): void {
  const set = (type: number, value: unknown): void =>
    bus.dispatch('switchannotationeditorparams', { source: null, type, value })
  if (tool === 'highlight') set(PARAM_HIGHLIGHT_COLOR, highlightColor)
  if (tool === 'ink') {
    set(PARAM_INK_COLOR, inkColor)
    set(PARAM_INK_THICKNESS, 2)
  }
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
  /** The zoom pdf.js last set, for the status bar. */
  const [scale, setScale] = useState(0)
  /** The page number being typed in the toolbar, while it is. */
  const [pageText, setPageText] = useState<string | null>(null)
  const [tool, setTool] = useState<Tool>('none')
  /** While a box is being drawn round math, to recognize it. */
  const [picking, setPicking] = useState<OcrMode | 'cards' | false>(false)
  const capture = useRef<AbortController | null>(null)
  const [capturingPage, setCapturingPage] = useState(false)
  const recognition = useOcrRequest()
  useEffect(() => {
    if (recognition) capture.current?.abort()
  }, [recognition])
  /** While bookmarks are written into the file, until it loads anew: no marking then, as the marks would be lost. */
  const [rewriting, setRewriting] = useState(false)
  const [highlightColor, setHighlightColor] = useState<string>(HIGHLIGHT_COLORS[0][1])
  const [inkColor, setInkColor] = useState<string>(INK_COLORS[0])
  /** Whether the pages show inverted, as the settings have it in the dark look unless switched here. */
  const invertDefault = useSyncExternalStore(subscribeTheme, invertsPdfs)
  const [invertChoice, setInvertChoice] = useState<boolean | null>(null)
  const [darkPaper, setDarkPaper] = useState(false)
  const inverted = invertChoice ?? (invertDefault && !darkPaper)
  // Switching the look, or the setting, sets the tab as it says again.
  useEffect(() => setInvertChoice(null), [invertDefault])
  /** The tool and colours now, for a document that finishes loading later. */
  const tools = useRef({ tool, highlightColor, inkColor })
  tools.current = { tool, highlightColor, inkColor }
  /** The version of the file on screen: a save of the marks made here is not a reason to load it again. */
  const [shownVersion, setShownVersion] = useState(version)
  /** How many times the file was written anew here, as its bookmarks are: each time it is read again. */
  const [reloads, setReloads] = useState(0)
  /** Modification times of the saves made here. */
  const ownWrites = useRef(new Set<number>())
  /** The save under way, if any. */
  const saving = useRef<Promise<void>>(Promise.resolve())
  /** pdf.js's keeper of the marks being made, once there is a document. */
  const editors = useRef<AnnotationEditorUIManager | null>(null)
  /** Saves the marks into the file at once, as before the toolbox reads it. */
  const flushMarks = useRef<() => Promise<void>>(() => Promise.resolve())
  useEffect(() => registerPdfFlush(path, () => flushMarks.current()), [path])
  /**
   * Where the reader was when the file changed on disk, as when a LaTeX
   * build writes it again, so that the new version opens at the same place.
   */
  const keep = useRef<{ path: string; scale: string; top: number; left: number } | null>(null)

  useEffect(() => {
    const element = container.current
    if (element) return handleMarkTools(element, tool, () => editors.current)
  }, [tool])

  // pdf.js builds each mark's toolbar on first selection, adding Delete last.
  // Dismiss the selection through the same manager, leaving the tool active.
  useEffect(() => {
    const element = container.current
    if (!element) return
    const observer = new MutationObserver((changes) => {
      for (const { target } of changes) {
        if (!(target instanceof HTMLElement) || !target.lastElementChild?.classList.contains('deleteButton')) continue
        if (!target.matches(':is(.inkEditor, .highlightEditor) .editToolbar .buttons')) continue
        const divider = document.createElement('div')
        divider.className = 'divider'
        const close = translate(document.createElement('button'), {
          title: 'viewer.deselectMark',
          'aria-label': 'viewer.deselectMark'
        })
        close.type = 'button'
        close.className = 'basic deselectButton'
        // Focusing a toolbar button must not select its mark again.
        close.addEventListener('focusin', (event) => event.stopPropagation())
        close.addEventListener('click', () => editors.current?.unselectAll())
        target.append(divider, close)
      }
    })
    observer.observe(element, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  // The status bar shows the page and the zoom of the tab in front.
  const statusOwner = useRef({}).current
  const statusRef = useRef<() => void>(() => undefined)
  statusRef.current = (): void =>
    publishDetail(statusOwner, path, error === null && page.pages > 0 ? { kind: 'pdf', page: page.page, pages: page.pages, scale, goToPage: (wanted) => {
            goToPage(String(wanted))
            // The prompt that asked took the keyboard: it comes back here, for the PDF's own keys.
            props.api.setActive()
            panel.current?.focus()
          } } : null)
  useEffect(() => statusRef.current(), [path, page, scale, error])
  useEffect(() => {
    const subscription = props.api.onDidActiveChange(({ isActive }) => {
      if (isActive) statusRef.current()
    })
    return () => {
      subscription.dispose()
      publishDetail(statusOwner, '', null)
    }
  }, [props.api])

  useEffect(() => {
    let disposed = false
    let cleanup = (): void => undefined
    setError(null)
    void (async () => {
      try {
        const { lib, viewer: components } = await loadPdfJs()
        if (disposed || !container.current) return
        const eventBus = new components.EventBus()
        // A link to a web page opens in the browser, through the main process.
        const linkService = new components.PDFLinkService({
          eventBus,
          externalLinkTarget: components.LinkTarget.BLANK,
          externalLinkRel: 'noopener noreferrer'
        })
        const findController = new components.PDFFindController({ eventBus, linkService })
        const viewer = new components.PDFViewer({
          container: container.current,
          eventBus,
          linkService,
          findController,
          removePageBorders: false,
          // Marking is on, with no tool picked until one is.
          annotationEditorMode: EDITOR_MODE.none,
          annotationEditorHighlightColors: HIGHLIGHT_COLORS.map(([name, color]) => `${name}=${color}`).join(',')
        })
        linkService.setViewer(viewer)
        eventBus.on('annotationeditoruimanager', ({ uiManager }: { uiManager: AnnotationEditorUIManager }) => {
          editors.current = uiManager
        })
        // pdf.js selects each completed stroke or highlight. Clear that
        // selection before another gesture or a change of drawing colour.
        eventBus.on('editingstateschanged', ({ details }: { details: { hasSelectedEditor: boolean } }) => {
          if (!details.hasSelectedEditor) return
          if (tools.current.tool === 'select') {
            recordEvent('pdf-select')
            return
          }
          queueMicrotask(() => {
            if (!disposed && tools.current.tool !== 'select' && editors.current?.hasSelection) editors.current.unselectAll()
          })
        })
        // A tool takes its colour once pdf.js has switched to it.
        eventBus.on('annotationeditormodechanged', () => applyParams(eventBus, tools.current))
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
          applyMarking(viewer, eventBus, tools.current)
        })
        // Drawing a page anew takes away what was put on it.
        eventBus.on('pagerendered', ({ pageNumber }: { pageNumber: number }) => {
          if (marking.get(viewer)?.place.page === pageNumber) drawMarks(viewer)
        })
        eventBus.on('pagechanging', ({ pageNumber }: { pageNumber: number }) =>
          setPage((current) => ({ ...current, page: pageNumber }))
        )
        eventBus.on('scalechanging', ({ scale: value }: { scale: number }) => setScale(value))
        eventBus.on('updatefindmatchescount', ({ matchesCount }: { matchesCount: FindState }) =>
          setFound(matchesCount)
        )
        eventBus.on('updatefindcontrolstate', ({ matchesCount }: { matchesCount?: FindState }) => {
          if (matchesCount) setFound(matchesCount)
        })
        const task = lib.getDocument({
          url: workspaceFileUrl(path, shownVersion) + (reloads > 0 ? `${shownVersion ? '&' : '?'}r=${reloads}` : ''),
          cMapUrl: PDFJS_DATA + 'cmaps/',
          cMapPacked: true,
          standardFontDataUrl: PDFJS_DATA + 'standard_fonts/',
          wasmUrl: PDFJS_DATA + 'wasm/',
          iccUrl: PDFJS_DATA + 'iccs/'
        })
        let stopSaving = (): Promise<void> => Promise.resolve()
        let stopOutline = (): void => undefined
        cleanup = () => {
          stopOutline()
          // Marks not saved yet are taken from the page before it goes,
          // with the pen strokes still being made.
          try {
            editors.current?.endCurrentEditing()
          } catch {
            // Nothing being drawn.
          }
          editors.current = null
          const saved = stopSaving()
          if (viewer.pagesCount > 0 && container.current) {
            keep.current = {
              path,
              scale: viewer.currentScaleValue,
              top: container.current.scrollTop,
              left: container.current.scrollLeft
            }
          }
          viewer.setDocument(null as never)
          void saved.finally(() => void task.destroy())
        }
        const document = await task.promise
        if (disposed) return
        const [loadedMtime, dark] = await Promise.all([
          window.stemma.fs.mtime(path).catch(() => null),
          hasDarkPaper(document)
        ])
        if (disposed) return
        setDarkPaper(dark)
        const keeper = keepSaved(document, loadedMtime)
        stopSaving = keeper.stop
        flushMarks.current = keeper.flush
        viewer.setDocument(document)
        linkService.setDocument(document, null)
        viewerRef.current = viewer
        busRef.current = eventBus
        setPage({ page: 1, pages: document.numPages })
        setRewriting(false)
        stopOutline = giveOutline(document, viewer, linkService, eventBus, () => disposed, keeper.rewrite)
      } catch (cause) {
        if (!disposed) setError(describeError(cause))
      }
    })()
    return () => {
      disposed = true
      capture.current?.abort()
      viewerRef.current = null
      busRef.current = null
      cleanup()
    }
  }, [path, shownVersion, reloads])

  /**
   * Gives the outline panel the PDF's bookmarks, once they are read, and
   * the page shown. Returns what takes them away.
   */
  function giveOutline(
    document: import('pdfjs-dist').PDFDocumentProxy,
    viewer: Viewer,
    linkService: InstanceType<PdfViewerModule['PDFLinkService']>,
    bus: EventBus,
    disposed: () => boolean,
    rewrite: (change: (bytes: Uint8Array) => Promise<Uint8Array>) => Promise<string | null>
  ): () => void {
    const changes = sourceListeners()
    let items: OutlineItem[] | null = null
    let bookmarks: PdfBookmark[] | null = null
    let targets: PdfTarget[] = []
    const onPage = (): void => changes.emit()
    bus.on('pagechanging', onPage)
    /** Where the view starts, as pdf.js last said. */
    let location: { pageNumber: number; top: number } | null = null
    const onArea = ({ location: at }: { location?: { pageNumber: number; top: number } }): void => {
      if (at) location = at
    }
    bus.on('updateviewarea', onArea)
    const editing: BookmarkEditing = {
      start: () => (bookmarks === null ? null : { nodes: bookmarkTree(bookmarks), count: targets.length }),
      here: () => {
        const page = viewer.currentPageNumber
        return { page, top: location && location.pageNumber === page && Number.isFinite(location.top) ? location.top : null }
      },
      pages: () => document.numPages,
      show: (page, top) => {
        // The PDF is shown in front, as the bookmark being edited leads to it.
        props.api.setActive()
        const view = viewer.getPageView(page - 1) as PageView | undefined
        const left = view ? view.viewport.viewBox[0] : null
        viewer.scrollPageIntoView({ pageNumber: page, destArray: top == null ? undefined : [null, { name: 'XYZ' }, left, top, null] })
      },
      save: async (nodes, count) => {
        // No new marks while the file is written: they would be lost when it loads anew.
        setTool('none')
        setRewriting(true)
        try {
          editors.current?.endCurrentEditing()
        } catch {
          // Nothing being drawn.
        }
        const failure = await rewrite(async (bytes) => {
          const { BookmarkWriteError, writeBookmarks } = await import('../../../shared/bookmarkWriter')
          try {
            return await writeBookmarks(bytes, nodes, count)
          } catch (cause) {
            if (cause instanceof BookmarkWriteError) throw new Error(t(cause.reason === 'encrypted' ? 'bookmarks.encrypted' : 'bookmarks.changed'))
            throw cause
          }
        })
        if (failure === null) recordEvent('pdf-bookmarks')
        if (failure === null && !disposed()) setReloads((value) => value + 1)
        else setRewriting(false)
        return failure
      }
    }
    const unregister = registerOutlineSource({
      bookmarks: editing,
      path: pathNow,
      items: () => items,
      place: () => ({ page: viewer.currentPageNumber }),
      go: (index) => {
        props.api.setActive()
        const target = targets[index]
        if (target?.dest) void linkService.goToDestination(target.dest as string)
        else if (target?.url) window.open(target.url)
      },
      subscribe: changes.subscribe
    })
    void readBookmarks(document).then((read) => {
      if (disposed()) return
      bookmarks = read.bookmarks
      items = pdfOutline(read.bookmarks)
      targets = read.targets
      changes.emit()
    })
    return () => {
      bus.off('pagechanging', onPage)
      bus.off('updateviewarea', onArea)
      unregister()
    }
  }

  /**
   * Saves the marks made on `document` into the file, a moment after each
   * change, and when the window closes. Returns what stops it, which saves
   * what is left at once.
   */
  function keepSaved(
    document: import('pdfjs-dist').PDFDocumentProxy,
    loadedMtime: number | null
  ): {
    stop(): Promise<void>
    flush(): Promise<void>
    rewrite(change: (bytes: Uint8Array) => Promise<Uint8Array>): Promise<string | null>
  } {
    const storage = document.annotationStorage as unknown as {
      serializable: { hash: string }
      size: number
      setValue(key: string, value: unknown): void
      remove(key: string): void
    }
    /** The marks that are in the file: they stay unsaved until a write succeeds. */
    let savedHash = storage.serializable.hash
    /** The marks being written now. */
    let writingHash: string | null = null
    let mtime = loadedMtime
    let stopped = false
    /** While the file is written anew, and after, when it is loaded again: this document no longer saves. */
    let rewriting = false
    let retired = false
    const dirty = (): boolean => storage.serializable.hash !== savedHash
    const save = (): Promise<void> => {
      autosave.cancel()
      if (rewriting || retired) return saving.current
      const { hash } = storage.serializable
      if (hash === savedHash || hash === writingHash) return saving.current
      writingHash = hash
      // The marks are read now; the bytes come later.
      const bytes = storage.size > 0 ? document.saveDocument() : document.getData()
      const target = pathNow()
      saving.current = saving.current
        .then(async () => {
          const result = await window.stemma.fs.writeBinary(target, await bytes, mtime ?? undefined)
          if (result.ok) {
            mtime = result.mtimeMs
            savedHash = hash
            ownWrites.current.add(result.mtimeMs)
            recordEvent('pdf-marks')
          } else {
            alerts.publish(t('viewer.marksNotSaved', { file: baseName(target) }))
          }
        })
        .catch((cause: unknown) =>
          alerts.publish(t('viewer.cannotSaveMarks', { file: baseName(target), reason: describeError(cause) }))
        )
        .finally(() => {
          if (writingHash === hash) writingHash = null
        })
      return saving.current
    }
    const autosave = new ViewerAutosave(SAVE_DELAY_MS, save)
    const changed = (): void => {
      if (stopped || rewriting || retired) return
      autosave.changed()
    }
    // Dragging, resizing or recolouring an existing mark mutates its
    // stored editor in place. Check its hash after the gesture, including
    // when a drag ends outside the page.
    const edited = (): void => {
      if (tools.current.tool === 'select' && editors.current?.hasSelection) changed()
    }
    window.addEventListener('pointerup', edited, true)
    window.addEventListener('keydown', edited, true)
    // Watch additions and removals too. pdf.js does not flag every removal as a modification.
    const setValue = storage.setValue.bind(storage)
    const remove = storage.remove.bind(storage)
    storage.setValue = (key, value) => {
      setValue(key, value)
      changed()
    }
    storage.remove = (key) => {
      remove(key)
      changed()
    }
    /** Finish pen strokes in memory so they appear in a Trash decision too. */
    const endEditing = (): void => {
      if (stopped || retired) return
      try {
        editors.current?.endCurrentEditing()
      } catch {
        // Nothing being drawn.
      }
    }
    const flush = async (): Promise<void> => {
      if (stopped || retired) return
      endEditing()
      await save()
    }
    // Before the window closes or another folder opens, the file named if its marks could not be saved.
    const removeSaver = addSaver(async () => {
      if (stopped || retired) return []
      await flush()
      return dirty() ? [pathNow()] : []
    }, {
      path: pathNow,
      autosave,
      settled: () => {
        endEditing()
        return saving.current
      },
      revision: () => !stopped && !retired && dirty() ? storage.serializable.hash : undefined
    })
    /**
     * Writes the file anew, as `change` makes it from what it holds now,
     * marks included. Resolves with null once written, or why not.
     */
    const rewrite = (change: (bytes: Uint8Array) => Promise<Uint8Array>): Promise<string | null> => {
      autosave.cancel()
      rewriting = true
      const target = pathNow()
      const done = saving.current.then(async (): Promise<string | null> => {
        try {
          const { hash } = storage.serializable
          const bytes = storage.size > 0 ? await document.saveDocument() : await document.getData()
          const result = await window.stemma.fs.writeBinary(target, await change(bytes), mtime ?? undefined)
          if (!result.ok) return t('viewer.changedOnDisk', { file: baseName(target) })
          mtime = result.mtimeMs
          savedHash = hash
          ownWrites.current.add(result.mtimeMs)
          // The document loads anew from what was written; this one must not write over it.
          retired = true
          return null
        } catch (cause) {
          return describeError(cause)
        } finally {
          rewriting = false
          if (!retired && dirty()) changed()
        }
      })
      saving.current = done.then(() => undefined)
      return done
    }
    return {
      stop: () => {
        stopped = true
        window.removeEventListener('pointerup', edited, true)
        window.removeEventListener('keydown', edited, true)
        removeSaver()
        autosave.cancel()
        return !autosave.paused && dirty() ? save() : saving.current
      },
      flush,
      rewrite
    }
  }

  // A change on disk shows the new version, unless it is a save of the marks made here.
  useEffect(() => {
    if (version === shownVersion) return
    let current = true
    void (async () => {
      await saving.current
      const mtime = await window.stemma.fs.mtime(pathNow()).catch(() => null)
      if (!current) return
      if (mtime !== null && ownWrites.current.has(mtime)) return
      setShownVersion(version)
    })()
    return () => {
      current = false
    }
  }, [version, shownVersion])

  // The tool and colours picked in the toolbar.
  useEffect(() => {
    const viewer = viewerRef.current
    const bus = busRef.current
    if (tool !== 'select') editors.current?.unselectAll()
    if (viewer && bus && viewer.pagesCount > 0) applyMarking(viewer, bus, { tool, highlightColor, inkColor })
  }, [tool, highlightColor, inkColor])

  // The viewer lays out its pages again when the tab changes size.
  useEffect(() => {
    const element = container.current
    if (!element) return
    /** Where the pages were last scrolled to while the tab was in front. */
    let shown = { top: 0, left: 0 }
    const onScroll = (): void => {
      if (element.isConnected && element.clientWidth > 0) shown = { top: element.scrollTop, left: element.scrollLeft }
    }
    element.addEventListener('scroll', onScroll, { passive: true })
    const observer = new ResizeObserver(() => {
      const viewer = viewerRef.current
      // A hidden tab has no width; fitting the pages to it gives a negative scale.
      if (element.clientWidth === 0) return
      // A tab behind another one is taken out of the page, which loses its
      // scroll: back at the top, while the toolbar still shows the page it was on.
      if (element.scrollTop === 0 && element.scrollLeft === 0 && (shown.top > 0 || shown.left > 0)) {
        element.scrollTop = shown.top
        element.scrollLeft = shown.left
      }
      if (viewer && ['page-width', 'page-fit', 'auto'].includes(viewer.currentScaleValue)) {
        viewer.currentScaleValue = viewer.currentScaleValue
      }
      // A place asked for while the tab was hidden, now that its pages are laid out again.
      const place = pendingReveal.current
      if (viewer && place) {
        pendingReveal.current = null
        reveal(viewer, place)
      }
    })
    observer.observe(element)
    return () => {
      observer.disconnect()
      element.removeEventListener('scroll', onScroll)
    }
  }, [])

  const find = (type: '' | 'again', findPrevious = false, text = query): void => {
    if (text === '') setFound(null)
    else recordEvent('pdf-find')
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
    if (!(event.metaKey || event.ctrlKey) || tool !== 'none') return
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

  /** Freeze the current page at the click, including before pdf.js has painted it. */
  const readPage = async (): Promise<void> => {
    const viewer = viewerRef.current
    const document = viewer?.pdfDocument
    if (!viewer || !document || capture.current) return
    const number = viewer.currentPageNumber
    const rotation = viewer.pagesRotation
    const controller = new AbortController()
    capture.current = controller
    setPicking(false)
    setTool('none')
    setCapturingPage(true)
    try {
      const page = await document.getPage(number)
      controller.signal.throwIfAborted()
      const data = await drawWholePage(page, rotation, controller.signal)
      if (controller.signal.aborted || viewer !== viewerRef.current || !props.api.isActive) return
      if (!data) throw new Error(t('viewer.pageImageFailed'))
      recordEvent('pdf-read-page')
      recognizeFormula({ kind: 'picture', data, mode: 'text', pdf: { path: pathNow(), page: number } })
    } catch (cause) {
      if (!controller.signal.aborted) alerts.publish(t('viewer.readFailed', { page: String(number), reason: describeError(cause) }))
    } finally {
      capture.current = null
      setCapturingPage(false)
    }
  }

  /** Goes to the page typed in the toolbar. */
  const goToPage = (typed: string): void => {
    const viewer = viewerRef.current
    const wanted = Number(typed)
    setPageText(null)
    if (viewer && Number.isInteger(wanted) && wanted >= 1 && wanted <= viewer.pagesCount) {
      viewer.currentPageNumber = wanted
    }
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
    } else if (event.key === 'Escape' && capturingPage) {
      capture.current?.abort()
    } else if (event.key === 'Escape' && picking) {
      setPicking(false)
    } else if (event.key === 'Escape' && tool !== 'none' && !(event.target instanceof HTMLInputElement)) {
      setTool('none')
    }
  }

  return (
    <div className="pdf-panel" data-path={path} data-tool={tool} data-invert={inverted} onKeyDown={onKeyDown} tabIndex={-1} ref={panel}>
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
          <ArrowUp size={14} aria-hidden="true" />
        </button>
        <button type="button" className="pdf-button" aria-label={t('find.next')} title={t('find.next')} onClick={() => find('again')}>
          <ArrowDown size={14} aria-hidden="true" />
        </button>
        <span className="pdf-separator" />
        <div className="pdf-tools" role="group" aria-label={t('viewer.marking')}>
          {(['highlight', 'ink', 'eraser', 'select'] as const).map((name) => (
            <button
              key={name}
              type="button"
              className="pdf-button pdf-tool"
              data-tool={name}
              aria-pressed={tool === name}
              disabled={rewriting}
              aria-label={t(TOOL_LABELS[name])}
              title={t(name === 'select' ? 'viewer.selectMark.hint' : TOOL_LABELS[name])}
              onClick={() => {
                setPicking(false)
                setTool((current) => (current === name ? 'none' : name))
              }}
            >
              {name === 'highlight' && <HighlighterIcon color={highlightColor} />}
              {name === 'ink' && <PenIcon color={inkColor} />}
              {name === 'eraser' && <Eraser size={14} aria-hidden="true" />}
              {name === 'select' && <MousePointer2 size={14} aria-hidden="true" />}
              <span>{t(TOOL_LABELS[name])}</span>
            </button>
          ))}
          <span className="pdf-colors" hidden={tool !== 'ink' && tool !== 'highlight'}>
            {(tool === 'highlight' ? HIGHLIGHT_COLORS.map(([, color]) => color) : INK_COLORS).map((color) => {
              const chosen = (tool === 'highlight' ? highlightColor : inkColor) === color
              return (
                <button
                  key={color}
                  type="button"
                  className="pdf-color"
                  style={{ background: color }}
                  aria-label={color}
                  aria-pressed={chosen}
                  onClick={() => (tool === 'highlight' ? setHighlightColor(color) : setInkColor(color))}
                />
              )
            })}
          </span>
        </div>
        <button type="button" className="pdf-button pdf-tool pdf-card-select" aria-pressed={picking === 'cards'}
          disabled={page.pages === 0 || capturingPage} title={t('cards.areaHint')} aria-label={t('cards.area')}
          onClick={() => { setTool('none'); setPicking(picking === 'cards' ? false : 'cards') }}>
          <Scan size={15}/><span>{t('cards.area')}</span>
        </button>
        <span className="pdf-ocr-tools">
          <button
            type="button"
            className="pdf-button pdf-tool pdf-pick-formula"
            aria-pressed={!!picking && picking !== 'cards'}
            disabled={page.pages === 0 || capturingPage}
            aria-label={t('viewer.pickFormula')}
            title={t('viewer.pickFormula.hint')}
            onClick={() => {
              setPicking(picking && picking !== 'cards' ? false : getSettings().formulaOcrMode)
              setTool('none')
            }}
          >
            <ScanText aria-hidden="true" />
            <span>{t('viewer.pickFormula')}</span>
          </button>
          <button
            type="button"
            className="pdf-button"
            aria-haspopup="menu"
            disabled={page.pages === 0 || capturingPage}
            aria-label={t('viewer.pickMode')}
            title={t('viewer.pickMode')}
            onClick={async () => {
              const choice = await window.stemma.showContextMenu(
                OCR_MODES.map((id) => ({ id, label: t(`ocr.mode.${id}`) }))
              )
              const mode = OCR_MODES.find((id) => id === choice)
              if (mode) {
                setTool('none')
                setPicking(mode)
              }
            }}
          >
            <ChevronDown size={13} aria-hidden="true" />
          </button>
        </span>
        <button
          type="button"
          className="pdf-button pdf-tool"
          aria-label={t('viewer.readPage')}
          aria-busy={capturingPage}
          title={t('viewer.readPage.hint')}
          disabled={page.pages === 0 || rewriting || capturingPage}
          onClick={() => void readPage()}
        >
          {capturingPage ? <i className="ocr-spinner" aria-hidden="true" /> : <FileScan size={14} aria-hidden="true" />}
          <span>{t('viewer.readPage')}</span>
        </button>
        <span className="pdf-spacer" />
        {page.pages > 0 && (
          <span className="pdf-page">
            <input
              className="pdf-page-input"
              aria-label={t('viewer.goToPage')}
              title={t('viewer.goToPage')}
              inputMode="numeric"
              value={pageText ?? String(page.page)}
              size={Math.max(2, String(page.pages).length)}
              onFocus={(event) => event.target.select()}
              onChange={(event) => setPageText(event.target.value.replace(/[^0-9]/g, ''))}
              onBlur={() => setPageText(null)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault()
                  goToPage(event.currentTarget.value)
                  panel.current?.focus()
                } else if (event.key === 'Escape') {
                  setPageText(null)
                  panel.current?.focus()
                }
              }}
            />
            {t('viewer.ofPages', { pages: String(page.pages) })}
          </span>
        )}
        <button
          type="button"
          className="pdf-button pdf-edit-pages"
          aria-label={t('pdfTools.editPages')}
          title={t('pdfTools.editPagesHint')}
          onClick={() => {
            // The toolbox reads the file: the marks just made go into it first.
            void flushMarks.current().finally(() => openPdfTools([path]))
          }}
        >
          <Files size={15} />
        </button>
        <button type="button" className="pdf-button" aria-label={t('viewer.zoomOut')} title={t('viewer.zoomOut')} onClick={() => zoom(1 / 1.2)}>
          <Minus size={14} aria-hidden="true" />
        </button>
        <button type="button" className="pdf-button" aria-label={t('viewer.zoomIn')} title={t('viewer.zoomIn')} onClick={() => zoom(1.2)}>
          <Plus size={14} aria-hidden="true" />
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
        <button
          type="button"
          className="pdf-button pdf-invert"
          aria-pressed={inverted}
          aria-label={t('viewer.invert')}
          title={t('viewer.invert.hint')}
          onClick={() => {
            if (!inverted) recordEvent('pdf-invert')
            setInvertChoice(!inverted)
          }}
        >
          <InvertIcon />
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
        {(!picking || picking === 'cards') && tool === 'none' && page.pages > 0 && (
          <PdfCards key={path + picking} pdf={path} selecting={picking === 'cards'} exit={() => setPicking(false)}
            pageView={(number) => viewerRef.current?.getPageView(number - 1) as (RegionPageView & PageView) | undefined}/>
        )}
        {picking && picking !== 'cards' && (
          <PdfRegionPicker
            pageView={(pageNumber) => viewerRef.current?.getPageView(pageNumber - 1) as RegionPageView | undefined}
            onPicked={(picture) => {
              setPicking(false)
              if (picture) {
                recordEvent('pdf-pick-formula')
                recognizeFormula({ kind: 'picture', data: picture.data, mode: picking, pdf: { path: pathNow(), page: picture.page } })
              }
            }}
          />
        )}
      </div>
    </div>
  )
}

/** A circle half dark: pages shown inverted. */
function InvertIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <circle cx="8" cy="8" r="5.8" fill="none" stroke="currentColor" strokeWidth="1.4" />
      <path d="M8 2.2a5.8 5.8 0 0 1 0 11.6z" fill="currentColor" />
    </svg>
  )
}

function HighlighterIcon({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M9.5 2.5l4 4-6 6H4.5v-3z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <rect x="2" y="13.5" width="12" height="2" rx="0.6" fill={color} />
    </svg>
  )
}

function PenIcon({ color }: { color: string }) {
  return (
    <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M11 2.5l2.5 2.5-7.5 7.5-3.2.7.7-3.2z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M2 14.8c2-1 3.5.6 5.5-.3" fill="none" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}
