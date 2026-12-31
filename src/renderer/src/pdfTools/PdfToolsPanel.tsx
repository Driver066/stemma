import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { IDockviewPanelProps } from 'dockview-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent as ReactDragEvent, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent } from 'react'
import { Check, CheckSquare, FileOutput, FilePlus, Files, Image as ImageIcon, Plus, RotateCcw, RotateCw, Save, Scissors, Trash2, Undo2 } from 'lucide-react'
import { checkNames, defaultRule, fileStem, ruleName, splitRows } from '../../../shared/splitNames'
import { SplitNames } from './SplitNames'
import { workspaceFileUrl } from '../../../shared/api'
import { baseName, parentDir, splitExtension } from '../../../shared/paths'
import {
  IMAGE_PAPERS,
  PdfToolError,
  buildPdf,
  chunks,
  imagePageSize,
  loadToolPdf,
  trimPdfCache,
  movePages,
  normalRotation,
  parseRanges,
  coversAll,
  shownSize
} from '../../../shared/pdfTools'
import type { ImagePaper, PdfCache, ToolPage, ToolSource } from '../../../shared/pdfTools'
import { WORKSPACE_PATH_TYPE } from '../editor/attachments'
import { describeError } from '../errors'
import { recordEvent } from '../exercises/facts'
import { notices, toasts } from '../fileOps'
import { t, useLocale } from '../i18n'
import { loadPdfJs, PDFJS_DATA } from '../components/FileViewers'
import { isToolFile, readImage, scanImage, SCAN_FILTER } from './images'
import { registerToolbox } from './open'
import type { ToolImage } from './images'

/** The tab's parameters: the workspace files it opened with. Never `path`, which would make it a file's tab. */
export type PdfToolsParams = { sources?: string[] }

/** A page dragged within the toolbox, as opposed to a file dropped on it. */
const PAGE_DRAG = 'application/x-stemma-pdf-toolbox-page'
/** The side of a thumbnail's square, in CSS pixels. */
const THUMB = 132
const PAPER_KEY = 'stemma.pdfTools.paper'
const SCAN_KEY = 'stemma.pdfTools.scan'
/** Steps that can be undone. */
const UNDO_LIMIT = 50

interface Source {
  id: string
  name: string
  /** The workspace folder the file is in, or null if it came from elsewhere. */
  folder: string | null
  tool: ToolSource
  /** For a PDF: pdf.js's copy, which draws the thumbnails. */
  pdf?: Promise<PDFDocumentProxy>
  /** For a picture: where the page shows it. */
  url?: string
  /** Which colour tells its pages apart from other files'. */
  hue: number
}

type SplitMode = 'each' | 'every' | 'ranges'

let sourceCount = 0
const newId = (): string => crypto.randomUUID()

/** The contents of a workspace file, as bytes. */
async function readWorkspaceFile(path: string): Promise<Uint8Array> {
  const response = await fetch(workspaceFileUrl(path))
  if (!response.ok) throw new Error(t('pdfTools.cannotRead', { file: baseName(path) }))
  return new Uint8Array(await response.arrayBuffer())
}

function whyNot(error: unknown): string {
  if (error instanceof PdfToolError) return t(error.reason === 'encrypted' ? 'pdfTools.encrypted' : 'pdfTools.unreadable')
  return describeError(error)
}

/** A page's thumbnail: the PDF page drawn small, the picture, or white; turned as the page is. */
function Thumb({ page, source, scan, paper, side = THUMB }: { side?: number; page: ToolPage; source: Source | undefined; scan: boolean; paper: ImagePaper }) {
  const holder = useRef<HTMLDivElement>(null)
  // A picture shows on the paper it will be put on.
  const tool = source?.tool
  const [paperWidth, paperHeight] = tool?.kind === 'image' ? imagePageSize(paper, tool.width, tool.height) : [page.width, page.height]
  const size = { width: paperWidth, height: paperHeight }
  const scale = side / Math.max(size.width, size.height, 1)
  const width = Math.max(1, Math.round(size.width * scale))
  const height = Math.max(1, Math.round(size.height * scale))

  useEffect(() => {
    const pdf = source?.pdf
    if (!pdf || !holder.current) return
    let cancelled = false
    const draw = async () => {
      try {
        const document = await pdf
        const pdfPage = await document.getPage(page.index + 1)
        const base = pdfPage.getViewport({ scale: 1 })
        const ratio = window.devicePixelRatio || 1
        const viewport = pdfPage.getViewport({ scale: (side / Math.max(base.width, base.height)) * ratio })
        const canvas = window.document.createElement('canvas')
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        await pdfPage.render({ canvas, viewport }).promise
        if (!cancelled) holder.current?.replaceChildren(canvas)
      } catch {
        // A page that cannot be drawn stays white.
      }
    }
    // Keep long splits from rendering a second copy of every page at once.
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        observer.disconnect()
        void draw()
      }
    }, { rootMargin: '120px' })
    observer.observe(holder.current)
    return () => {
      cancelled = true
      observer.disconnect()
    }
  }, [source, page.index, side])

  return (
    <div className="pdf-toolbox-thumb-box" style={{ width: side, height: side }}>
      <div
        className="pdf-toolbox-thumb"
        ref={holder}
        style={{
          width,
          height,
          transform: page.rotation ? `rotate(${page.rotation}deg)` : undefined,
          // The quarter-inch margin of a picture on Letter or A4.
          padding: tool?.kind === 'image' && paper !== 'fit' ? Math.round(18 * scale) : undefined,
          filter: scan && tool?.kind === 'image' ? SCAN_FILTER : undefined
        }}
      >
        {source?.url && <img src={source.url} alt="" draggable={false} />}
      </div>
    </div>
  )
}

/** What was last saved: the pages, and how pictures among them were put on paper. */
interface Snapshot {
  pages: ToolPage[]
  paper: ImagePaper
  scan: boolean
}

/**
 * The PDF toolbox: PDFs and pictures, such as photos of handwritten work,
 * shown as pages to put in order by dragging, turn, take out or add blank
 * pages between, then saved as one PDF or split into several.
 */
export function PdfToolsPanel({ api, params }: IDockviewPanelProps<PdfToolsParams>) {
  useLocale()
  const [sources, setSources] = useState<Map<string, Source>>(() => new Map())
  const [pages, setPages] = useState<ToolPage[]>([])
  const [history, setHistory] = useState<ToolPage[][]>([])
  const [selected, setSelected] = useState<Set<string>>(() => new Set())
  const [anchor, setAnchor] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [paper, setPaper] = useState<ImagePaper>(() => {
    const saved = localStorage.getItem(PAPER_KEY)
    return (IMAGE_PAPERS as readonly string[]).includes(saved ?? '') ? (saved as ImagePaper) : 'letter'
  })
  const [scan, setScan] = useState(() => localStorage.getItem(SCAN_KEY) === 'true')
  const [splitting, setSplitting] = useState(false)
  const [rule, setRule] = useState(defaultRule)
  const [editsByGroup, setEditsByGroup] = useState(new Map<string, string>())
  const [splitMode, setSplitMode] = useState<SplitMode>('each')
  const [every, setEvery] = useState(2)
  const [ranges, setRanges] = useState('')
  const [dropAt, setDropAt] = useState<number | null>(null)
  // Files from the file tree or the desktop held over the pages.
  const [fileOver, setFileOver] = useState(false)
  const grid = useRef<HTMLDivElement>(null)
  const sourcesRef = useRef(sources)
  sourcesRef.current = sources
  const pdfCache = useRef<PdfCache>(new Map())
  // The pages, and how pictures are put on paper, as last saved or as
  // opened: anything else is work closing the tab would lose.
  const pagesRef = useRef(pages)
  pagesRef.current = pages
  const output = useRef({ paper, scan })
  output.current = { paper, scan }
  // Saving one combined PDF does not save the names drafted for individual groups.
  const savedRule = useRef(defaultRule)
  const currentRule = useRef(rule)
  currentRule.current = rule
  const savedNames = useRef(new Map<string, string>())
  const currentNames = useRef(editsByGroup)
  currentNames.current = editsByGroup
  const clean = useRef<Snapshot>({ pages, paper, scan })
  useEffect(
    () =>
      registerToolbox(api.id, () => {
        const saved = clean.current
        if (pagesRef.current.length === 0) return false
        if (pagesRef.current !== saved.pages) return true
        if (JSON.stringify(currentRule.current) !== JSON.stringify(savedRule.current)) return true
        if (currentNames.current.size !== savedNames.current.size) return true
        for (const [id, name] of currentNames.current) {
          if (savedNames.current.get(id) !== name) return true
        }
        const pictures = [...sourcesRef.current.values()].some((source) => source.tool.kind === 'image')
        return pictures && (output.current.paper !== saved.paper || output.current.scan !== saved.scan)
      }),
    [api.id]
  )

  useEffect(() => localStorage.setItem(PAPER_KEY, paper), [paper])
  useEffect(() => localStorage.setItem(SCAN_KEY, String(scan)), [scan])
  // Released pages can still be restored from their source bytes on undo.
  useEffect(() => {
    trimPdfCache(pdfCache.current, pages, sources)
  }, [pages, sources])

  // Pictures and pdf.js's documents are let go with the tab.
  useEffect(
    () => () => {
      pdfCache.current.clear()
      for (const source of sourcesRef.current.values()) {
        if (source.url) URL.revokeObjectURL(source.url)
        void source.pdf?.then((document) => document.loadingTask.destroy()).catch(() => undefined)
      }
    },
    []
  )

  // How many changes the user has made, not counting the files the tab opened with.
  const edits = useRef(0)

  /** Changes the pages, keeping the old order to undo to; `opening` for the files the tab opened with. */
  const change = useCallback((next: (current: ToolPage[]) => ToolPage[], opening = false) => {
    setPages((current) => {
      const changed = next(current)
      if (changed !== current) {
        setHistory((old) => [...old.slice(-UNDO_LIMIT + 1), current])
        if (!opening) edits.current++
      }
      return changed
    })
  }, [])

  const undo = (): void => {
    const last = history[history.length - 1]
    if (!last) return
    setHistory(history.slice(0, -1))
    edits.current++
    setPages(last)
    setSelected((old) => new Set([...old].filter((id) => last.some((page) => page.id === id))))
  }

  /** Takes in a PDF or a picture, its pages put at `at` (at the end without it). */
  const addFile = useCallback(
    async (name: string, folder: string | null, bytes: Uint8Array, at?: number, opening = false): Promise<number> => {
      const kind = isToolFile(name)
      if (!kind) throw new Error(t('pdfTools.notSupported', { file: name }))
      const id = `source-${++sourceCount}`
      const hue = (210 + sourceCount * 137) % 360
      let source: Source
      let added: ToolPage[]
      if (kind === 'pdf') {
        // pdf-lib refuses an encrypted PDF before pdf.js draws anything of it.
        const document = await loadToolPdf(bytes)
        const { lib } = await loadPdfJs()
        const pdf = lib.getDocument({
          data: bytes.slice(),
          cMapUrl: PDFJS_DATA + 'cmaps/',
          cMapPacked: true,
          standardFontDataUrl: PDFJS_DATA + 'standard_fonts/',
          wasmUrl: PDFJS_DATA + 'wasm/',
          iccUrl: PDFJS_DATA + 'iccs/'
        }).promise
        source = { id, name, folder, tool: { kind: 'pdf', bytes }, pdf, hue }
        const proxy = await pdf
        added = []
        const count = Math.min(proxy.numPages, document.getPageCount())
        for (let index = 0; index < count; index++) {
          const viewport = (await proxy.getPage(index + 1)).getViewport({ scale: 1 })
          added.push({ id: newId(), source: id, index, rotation: 0, width: viewport.width, height: viewport.height })
        }
        // A successful import has already parsed and validated this same
        // immutable source. Use it for the first export as well.
        pdfCache.current.set(id, Promise.resolve(document))
      } else {
        const image: ToolImage = await readImage(bytes, name)
        const url = URL.createObjectURL(new Blob([image.bytes as BlobPart], { type: image.type === 'png' ? 'image/png' : 'image/jpeg' }))
        source = { id, name, folder, tool: { kind: 'image', ...image }, url, hue }
        added = [{ id: newId(), source: id, index: 0, rotation: 0, width: image.width, height: image.height }]
      }
      setSources((old) => new Map(old).set(id, source))
      change((current) => {
        const place = at === undefined ? current.length : Math.min(Math.max(at, 0), current.length)
        return [...current.slice(0, place), ...added, ...current.slice(place)]
      }, opening)
      return added.length
    },
    [change]
  )

  /** Takes in files one after another, saying which could not be read. */
  const addAll = useCallback(
    async (
      files: { name: string; folder: string | null; read(): Promise<Uint8Array> }[],
      at?: number,
      opening = false
    ): Promise<void> => {
      if (files.length === 0) return
      setBusy(t('pdfTools.adding'))
      let place = at
      try {
        for (const file of files) {
          try {
            const count = await addFile(file.name, file.folder, await file.read(), place, opening)
            // The next file goes after this one's pages.
            if (place !== undefined) place += count
          } catch (error) {
            notices.publish(t('pdfTools.cannotAdd', { file: file.name, reason: whyNot(error) }))
          }
        }
      } finally {
        setBusy(null)
      }
    },
    [addFile]
  )

  const addPaths = useCallback(
    (paths: string[], at?: number, opening = false) =>
      addAll(
        paths.map((path) => ({ name: baseName(path), folder: parentDir(path), read: () => readWorkspaceFile(path) })),
        at,
        opening
      ),
    [addAll]
  )

  // The files the tab was opened with.
  const opened = useRef(false)
  useEffect(() => {
    if (opened.current) return
    opened.current = true
    if (params.sources?.length)
      void addPaths(params.sources, undefined, true).then(() => {
        // The files as opened are nothing to lose, until they are changed;
        // pages added or changed while they were read are.
        setTimeout(() => {
          if (edits.current === 0) clean.current = { pages: pagesRef.current, ...output.current }
        })
      })
  }, [params.sources, addPaths])

  const picker = useRef<HTMLInputElement>(null)
  const sourceOf = (page: ToolPage): Source | undefined => (page.source === null ? undefined : sources.get(page.source))
  const chosen = pages.filter((page) => selected.has(page.id))
  const targets = chosen

  const rotate = (by: number): void => {
    if (targets.length === 0) return
    const ids = new Set(targets.map((page) => page.id))
    change((current) => current.map((page) => (ids.has(page.id) ? { ...page, rotation: normalRotation(page.rotation + by) } : page)))
  }

  const remove = (): void => {
    if (targets.length === 0) return
    const ids = new Set(targets.map((page) => page.id))
    const last = Math.max(...pages.map((page, index) => (ids.has(page.id) ? index : -1)))
    const next = pages.filter((page) => !ids.has(page.id))
    change(() => next)
    // The page after the last one taken out is chosen next, to go on deleting.
    const after = next[Math.min(last - ids.size + 1, next.length - 1)]
    setSelected(after ? new Set([after.id]) : new Set())
    setAnchor(after?.id ?? null)
  }

  /** The size a blank page takes beside `near`: as that page shows, or Letter. */
  const blankSize = (near: ToolPage | undefined): { width: number; height: number } => {
    if (!near) return { width: 612, height: 792 }
    const source = sourceOf(near)
    if (source?.tool.kind === 'image') {
      const [width, height] = imagePageSize(paper, source.tool.width, source.tool.height)
      return shownSize({ width, height, rotation: near.rotation })
    }
    return shownSize(near)
  }

  const insertBlank = (): void => {
    const last = Math.max(-1, ...pages.map((page, index) => (selected.has(page.id) ? index : -1)))
    const at = last === -1 ? pages.length : last + 1
    const size = blankSize(pages[at - 1] ?? pages[at])
    const blank: ToolPage = { id: newId(), source: null, index: 0, rotation: 0, ...size }
    change((current) => [...current.slice(0, at), blank, ...current.slice(at)])
    setSelected(new Set([blank.id]))
    setAnchor(blank.id)
  }

  const selectAll = (): void => setSelected(new Set(pages.map((page) => page.id)))

  const click = (event: ReactMouseEvent, page: ToolPage): void => {
    if (event.shiftKey && anchor) {
      const from = pages.findIndex((other) => other.id === anchor)
      const to = pages.findIndex((other) => other.id === page.id)
      if (from !== -1 && to !== -1) {
        const range = pages.slice(Math.min(from, to), Math.max(from, to) + 1).map((other) => other.id)
        setSelected(new Set(event.metaKey || event.ctrlKey ? [...selected, ...range] : range))
        return
      }
    }
    if (event.metaKey || event.ctrlKey) {
      const next = new Set(selected)
      if (next.has(page.id)) next.delete(page.id)
      else next.add(page.id)
      setSelected(next)
    } else {
      setSelected(new Set([page.id]))
    }
    setAnchor(page.id)
  }

  const onKeyDown = (event: ReactKeyboardEvent): void => {
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLSelectElement) return
    const mod = event.metaKey || event.ctrlKey
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      remove()
    } else if (mod && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      selectAll()
    } else if (mod && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault()
      undo()
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault()
      const step = event.key === 'ArrowLeft' ? -1 : 1
      if (event.altKey && chosen.length > 0) {
        // Moves the chosen pages one place along.
        const ids = new Set(chosen.map((page) => page.id))
        const first = pages.findIndex((page) => ids.has(page.id))
        const last = pages.length - 1 - [...pages].reverse().findIndex((page) => ids.has(page.id))
        const before = step < 0 ? Math.max(0, first - 1) : Math.min(pages.length, last + 2)
        change((current) => movePages(current, ids, before))
        return
      }
      const at = pages.findIndex((page) => page.id === anchor)
      const next = pages[Math.min(pages.length - 1, Math.max(0, at === -1 ? 0 : at + step))]
      if (next) {
        setSelected(new Set([next.id]))
        setAnchor(next.id)
        grid.current?.querySelector<HTMLElement>(`[data-id="${next.id}"]`)?.scrollIntoView({ block: 'nearest' })
      }
    }
  }

  /** Where among the pages a drop at the pointer goes: before the page under it, or after if past its middle. */
  const dropIndex = (event: ReactDragEvent): number => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('.pdf-toolbox-page')
    if (!card) return pages.length
    const index = pages.findIndex((page) => page.id === card.dataset.id)
    const box = card.getBoundingClientRect()
    return event.clientX > box.left + box.width / 2 ? index + 1 : index
  }

  const onDragOver = (event: ReactDragEvent): void => {
    const types = event.dataTransfer.types
    if (!types.includes(PAGE_DRAG) && !types.includes('Files') && !types.includes(WORKSPACE_PATH_TYPE)) return
    event.preventDefault()
    event.dataTransfer.dropEffect = types.includes(PAGE_DRAG) ? 'move' : 'copy'
    setFileOver(!types.includes(PAGE_DRAG))
    setDropAt(dropIndex(event))
  }

  const onDrop = (event: ReactDragEvent): void => {
    event.preventDefault()
    const at = dropIndex(event)
    setDropAt(null)
    setFileOver(false)
    const transfer = event.dataTransfer
    const moved = transfer.getData(PAGE_DRAG)
    if (moved) {
      const ids = new Set(moved.split('\n'))
      change((current) => movePages(current, ids, at))
      return
    }
    const path = transfer.getData(WORKSPACE_PATH_TYPE)
    if (path) {
      void addPaths(path.split('\n').filter((line) => line !== ''), at)
      return
    }
    const files = [...transfer.files]
    void addAll(
      files.map((file) => ({ name: file.name, folder: null, read: async () => new Uint8Array(await file.arrayBuffer()) })),
      at
    )
  }

  /** The sources as written: pictures made to look like scans if asked. */
  const scanned = useRef(new Map<string, Promise<ToolSource>>())
  const toolSources = async (used: ToolPage[]): Promise<Map<string, ToolSource>> => {
    const map = new Map<string, ToolSource>()
    for (const page of used) {
      if (page.source === null || map.has(page.source)) continue
      const source = sources.get(page.source)
      if (!source) continue
      if (source.tool.kind === 'image' && scan) {
        const tool = source.tool
        let done = scanned.current.get(source.id)
        if (!done) {
          done = scanImage(tool).then((image) => ({ kind: 'image' as const, ...image }))
          scanned.current.set(source.id, done)
        }
        map.set(source.id, await done)
      } else {
        map.set(source.id, source.tool)
      }
    }
    return map
  }

  /** The first file's name and folder, which the saved files are named and put by. */
  const firstSource = (): Source | undefined => {
    for (const page of pages) {
      const source = sourceOf(page)
      if (source) return source
    }
    return undefined
  }
  const stemFor = (forSplit = false): string => {
    const files = new Set(pages.map((page) => page.source).filter((id): id is string => id !== null))
    const first = firstSource()
    if (files.size === 1 && first?.tool.kind === 'pdf') return splitExtension(first.name).stem
    if (files.size > 0 && [...files].every((id) => sources.get(id)?.tool.kind === 'image')) return t('pdfTools.scanName')
    return forSplit ? t('pdfTools.names.split') : t('pdfTools.mergedName')
  }

  const build = async (used: ToolPage[], title: string): Promise<Uint8Array> =>
    buildPdf(used, await toolSources(used), { paper, title }, pdfCache.current)

  const run = async (label: string, work: () => Promise<void>): Promise<void> => {
    setBusy(label)
    try {
      await work()
    } catch (error) {
      notices.publish(t('pdfTools.failed', { reason: whyNot(error) }))
    } finally {
      // Keep even large sources available until every part of a split is done.
      trimPdfCache(pdfCache.current, pagesRef.current, sourcesRef.current)
      setBusy(null)
    }
  }

  const announce = (saved: { files: { path: string }[] } | null): boolean => {
    if (!saved) return false
    const names = saved.files.map((file) => baseName(file.path.replace(/\\/g, '/')))
    toasts.publish(names.length === 1 ? t('pdfTools.saved', { file: names[0] }) : t('pdfTools.savedMany', { count: String(names.length) }))
    return true
  }

  const save = (used: ToolPage[], name: string): Promise<void> =>
    run(t('pdfTools.saving'), async () => {
      const saving = pagesRef.current
      const data = await build(used, splitExtension(name).stem)
      if (announce(await window.stemma.pdfTools.save(firstSource()?.folder ?? '', name, data))) {
        recordEvent('pdf-tools-saved')
        // All the pages saved: nothing is lost on closing, until they change again.
        if (used === saving) clean.current = { pages: saving, paper, scan }
      }
    })

  const groups = (): number[][] | null => {
    if (splitMode === 'each') return chunks(pages.length, 1)
    if (splitMode === 'every') return chunks(pages.length, every)
    return parseRanges(ranges, pages.length)
  }

  const parts = splitting ? groups() : []
  const rows = splitRows(parts ?? [], pages)
  const stem = splitting ? stemFor(true) : ''
  const names = rows.map((row, i) => editsByGroup.get(row.id) ?? ruleName(rule, stem, row.range, i))
  const errors = checkNames(names)
  const canSplit = rows.length > 0 && !errors.some(Boolean)

  const split = (): Promise<void> =>
    run(t('pdfTools.saving'), async () => {
      if (!parts || !canSplit) return
      const files: { name: string; data: Uint8Array }[] = []
      for (const [index, part] of parts.entries()) {
        const used = part.map((number) => pages[number - 1])
        const title = fileStem(names[index])
        files.push({ name: title + '.pdf', data: await build(used, title) })
      }
      if (announce(await window.stemma.pdfTools.saveMany(firstSource()?.folder ?? '', files))) {
        recordEvent('pdf-tools-split')
        savedRule.current = rule
        // Resetting names or reapplying a rule can remove a saved override.
        // Keep drafts for groups outside this save dirty until exported.
        for (const id of savedNames.current.keys()) {
          if (!editsByGroup.has(id)) savedNames.current.delete(id)
        }
        for (const { id } of rows) {
          const name = editsByGroup.get(id)
          if (name !== undefined) savedNames.current.set(id, name)
        }
        // Pages left out of the ranges are still in no file; pages changed
        // while the files were made are not in them either.
        if (coversAll(parts, pages.length)) clean.current = { pages, paper, scan }
        setSplitting(false)
      }
    })

  const hasImages = useMemo(() => [...sources.values()].some((source) => source.tool.kind === 'image'), [sources])
  const rangesValid = parts !== null
  const none = pages.length === 0
  const noChoice = chosen.length === 0

  return (
    <div className="pdf-toolbox" tabIndex={-1} onKeyDown={onKeyDown} data-busy={busy !== null}>
      <div className="pdf-toolbox-toolbar">
        <button type="button" className="pdf-toolbox-button" data-outlined="true" onClick={() => picker.current?.click()} title={t('pdfTools.addHint')}>
          <FilePlus size={15} />
          <span>{t('pdfTools.add')}</span>
        </button>
        <input
          ref={picker}
          type="file"
          multiple
          hidden
          accept=".pdf,image/*,.heic,.heif"
          data-testid="pdf-toolbox-picker"
          onChange={(event) => {
            const files = [...(event.target.files ?? [])]
            event.target.value = ''
            void addAll(files.map((file) => ({ name: file.name, folder: null, read: async () => new Uint8Array(await file.arrayBuffer()) })))
          }}
        />
        <span className="pdf-toolbox-group" role="group" aria-label={t('pdfTools.pageTools')}>
          <button type="button" className="pdf-toolbox-button" disabled={noChoice} onClick={() => rotate(-90)} title={t('pdfTools.rotateLeft')} aria-label={t('pdfTools.rotateLeft')}>
            <RotateCcw size={15} />
          </button>
          <button type="button" className="pdf-toolbox-button" disabled={noChoice} onClick={() => rotate(90)} title={t('pdfTools.rotateRight')} aria-label={t('pdfTools.rotateRight')}>
            <RotateCw size={15} />
          </button>
          <button type="button" className="pdf-toolbox-button" data-danger="true" disabled={noChoice} onClick={remove} title={t('pdfTools.deleteHint')} aria-label={t('pdfTools.delete')}>
            <Trash2 size={15} />
          </button>
          <button type="button" className="pdf-toolbox-button" onClick={insertBlank} title={t('pdfTools.blankHint')}>
            <Plus size={15} />
            <span>{t('pdfTools.blank')}</span>
          </button>
        </span>
        <span className="pdf-toolbox-group" role="group" aria-label={t('pdfTools.selectionTools')}>
          <button type="button" className="pdf-toolbox-button" disabled={none} onClick={selectAll} title={t('pdfTools.selectAll')} aria-label={t('pdfTools.selectAll')}>
            <CheckSquare size={15} />
          </button>
          <button type="button" className="pdf-toolbox-button" disabled={history.length === 0} onClick={undo} title={t('pdfTools.undo')} aria-label={t('pdfTools.undo')}>
            <Undo2 size={15} />
          </button>
        </span>
        <span className="pdf-spacer" />
        {hasImages && (
          <span className="pdf-toolbox-group pdf-toolbox-images" role="group" aria-label={t('pdfTools.imageOptions')}>
            <ImageIcon size={14} aria-hidden="true" />
            <label title={t('pdfTools.paper')}>
              <span className="pdf-toolbox-images-label">{t('pdfTools.paper')}</span>
              <select name="paper" value={paper} onChange={(event) => setPaper(event.target.value as ImagePaper)}>
                {IMAGE_PAPERS.map((choice) => (
                  <option key={choice} value={choice}>
                    {t(`pdfTools.paper.${choice}`)}
                  </option>
                ))}
              </select>
            </label>
            <label className="pdf-toolbox-scan" title={t('pdfTools.scanHint')}>
              <input type="checkbox" name="scan" checked={scan} onChange={(event) => setScan(event.target.checked)} />
              {t('pdfTools.scan')}
            </label>
          </span>
        )}
        <span className="pdf-toolbox-group" role="group" aria-label={t('pdfTools.outputTools')}>
          <button type="button" className="pdf-toolbox-button" disabled={none} aria-expanded={splitting} onClick={() => setSplitting(!splitting)}>
            <Scissors size={15} />
            <span>{t('pdfTools.split')}</span>
          </button>
          <button
            type="button"
            className="pdf-toolbox-button"
            disabled={noChoice || busy !== null}
            onClick={() => void save(chosen, `${stemFor()} ${t('pdfTools.selectionName')}.pdf`)}
          >
            <FileOutput size={15} />
            <span>{t('pdfTools.saveSelection')}</span>
          </button>
        </span>
        <button
          type="button"
          className="pdf-toolbox-button"
          data-primary="true"
          disabled={none || busy !== null}
          onClick={() => void save(pages, `${stemFor()}.pdf`)}
        >
          <Save size={15} />
          <span>{t('pdfTools.save')}</span>
        </button>
      </div>
      {splitting && !none && (
        <div className="pdf-toolbox-split" role="group" aria-label={t('pdfTools.split')}>
          <label>
            <input type="radio" name="splitMode" checked={splitMode === 'each'} onChange={() => setSplitMode('each')} />
            {t('pdfTools.split.each')}
          </label>
          <label>
            <input type="radio" name="splitMode" checked={splitMode === 'every'} onChange={() => setSplitMode('every')} />
            {t('pdfTools.split.every')}
            <input
              type="number"
              name="every"
              min={1}
              max={Math.max(1, pages.length)}
              value={every}
              onFocus={() => setSplitMode('every')}
              onChange={(event) => setEvery(Math.max(1, Math.floor(Number(event.target.value) || 1)))}
            />
            {t('pdfTools.split.everyPages')}
          </label>
          <label>
            <input type="radio" name="splitMode" checked={splitMode === 'ranges'} onChange={() => setSplitMode('ranges')} />
            {t('pdfTools.split.ranges')}
            <input
              type="text"
              name="ranges"
              value={ranges}
              placeholder="1-3, 4-6, 7-"
              aria-invalid={!rangesValid}
              spellCheck={false}
              onFocus={() => setSplitMode('ranges')}
              onChange={(event) => setRanges(event.target.value)}
            />
          </label>
          <span className="muted">
            {rangesValid ? t('pdfTools.split.count', { count: String(rows.length) }) : t('pdfTools.badRanges')}
          </span>
          <button type="button" className="dialog-button" data-primary="true" disabled={!canSplit || busy !== null} onClick={() => void split()}>
            {t('pdfTools.split.go')}
          </button>
        </div>
      )}
      {splitting && rows.length > 0 && (
        <SplitNames
          documentPage={n => {
            const page = pages[n - 1]
            const pdf = sourceOf(page)?.pdf
            return pdf ? { pdf, number: page.index + 1 } : null
          }}
          rows={rows}
          names={names}
          errors={errors}
          rule={rule}
          setRule={setRule}
          edits={editsByGroup}
          setEdits={setEditsByGroup}
          thumbnail={(n, side) => {
            const page = pages[n - 1]
            return <Thumb key={page.id} page={page} source={sourceOf(page)} scan={scan} paper={paper} side={side} />
          }}
        />
      )}
      <div
        className="pdf-toolbox-pages"
        ref={grid}
        role="listbox"
        aria-multiselectable="true"
        aria-label={t('pdfTools.pages')}
        data-empty={none ? 'true' : undefined}
        data-file-over={fileOver ? 'true' : undefined}
        onDragOver={onDragOver}
        onDragLeave={(event) => {
          if (event.currentTarget.contains(event.relatedTarget as Node | null)) return
          setDropAt(null)
          setFileOver(false)
        }}
        onDrop={onDrop}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelected(new Set())
        }}
      >
        {none && (
          <div className="pdf-toolbox-empty">
            <span className="pdf-toolbox-empty-icon" aria-hidden="true">
              <Files size={26} strokeWidth={1.5} />
            </span>
            <p className="pdf-toolbox-empty-title">{t('pdfTools.empty')}</p>
            <p className="muted">{t('pdfTools.emptyHint')}</p>
            <button type="button" className="dialog-button" data-primary="true" onClick={() => picker.current?.click()}>
              {t('pdfTools.add')}
            </button>
          </div>
        )}
        {pages.map((page, index) => {
          const source = sourceOf(page)
          return (
            <div
              key={page.id}
              className="pdf-toolbox-page"
              data-id={page.id}
              data-drop={dropAt === index ? 'before' : dropAt === index + 1 && index === pages.length - 1 ? 'after' : undefined}
              role="option"
              aria-selected={selected.has(page.id)}
              aria-label={t('pdfTools.pageLabel', { number: String(index + 1) })}
              draggable
              onClick={(event) => click(event, page)}
              onDragStart={(event) => {
                const ids = selected.has(page.id) ? pages.filter((other) => selected.has(other.id)).map((other) => other.id) : [page.id]
                if (!selected.has(page.id)) setSelected(new Set([page.id]))
                event.dataTransfer.setData(PAGE_DRAG, ids.join('\n'))
                event.dataTransfer.effectAllowed = 'move'
              }}
              onDragEnd={() => setDropAt(null)}
            >
              <Thumb page={page} source={source} scan={scan} paper={paper} />
              {selected.has(page.id) && (
                <span className="pdf-toolbox-check" aria-hidden="true">
                  <Check size={12} strokeWidth={3} />
                </span>
              )}
              <div className="pdf-toolbox-caption">
                <span className="pdf-toolbox-number">{index + 1}</span>
                <span
                  className="pdf-toolbox-source"
                  style={source ? { borderColor: `hsl(${source.hue} 60% 55%)` } : undefined}
                  title={source ? `${source.name}${source.tool.kind === 'pdf' ? ` · ${t('pdfTools.pageOf', { number: String(page.index + 1) })}` : ''}` : undefined}
                >
                  {source ? source.name : t('pdfTools.blankPage')}
                </span>
              </div>
            </div>
          )
        })}
      </div>
      <div className="pdf-toolbox-status muted" aria-live="polite">
        {busy ??
          (none
            ? ''
            : chosen.length > 0
              ? t('pdfTools.statusSelected', { count: String(pages.length), selected: String(chosen.length) })
              : t('pdfTools.status', { count: String(pages.length) }))}
      </div>
    </div>
  )
}
