import { useCallback, useEffect, useRef, useState } from 'react'
import type { MenuCommand, WorkspaceInfo } from '../../shared/api'
import { pageCommands } from './pageCommands'
import { baseName } from '../../shared/paths'
import { isTextNote } from '../../shared/drawing'
import type { PdfExportOptions } from '../../shared/pdfExport'
import { noteWidthCss } from '../../shared/settings'
import { FileTree } from './components/FileTree'
import { ChemistryPanel } from './components/ChemistryPanel'
import { FormulaPanel } from './components/FormulaPanel'
import { ConstantPanel } from './components/ConstantPanel'
import { FunctionPanel } from './components/FunctionPanel'
import { resetFunctions } from './functions'
import { bindDocsOpener, openDocs } from './docs/docs'
import type { FormulaPanelHandle } from './components/FormulaPanel'
import { plainText, symbolLatex } from '../../shared/formulas/calculate'
import type { MathResult } from '../../shared/formulas/calculate'
import { resetOwnFormulas } from './formulas/library'
import { workOut } from './formulas/workOut'
import { countsSignificantFigures, sigfigsChange } from '../../shared/chemistry/sigfigs'
import { editDocument } from './editor/registry'
import type { FileTreeHandle } from './components/FileTree'
import { SidebarResizer, useSidebarWidth } from './components/SidebarResizer'
import { StatusBar } from './components/StatusBar'
import { TitleBar } from './components/TitleBar'
import { RecentFolders } from './components/RecentFolders'
import { Workspace } from './components/Workspace'
import type { WorkspaceHandle } from './components/Workspace'
import { flushAllDocuments, flushDocument, hasUnsavedChanges } from './editor/registry'
import { describeError } from './errors'
import { bindTabs, notices, setWorkspaceRoot, toasts, treeReveals } from './fileOps'
import type { TreeReveal } from './fileOps'
import { t, useLocale } from './i18n'
import { OutputPanel } from './components/OutputPanel'
import { followCalloutSettings, loadCalloutKinds } from './editor/calloutSources'
import { retypesetMath } from './editor/mathPreview'
import { LinksPanel } from './components/LinksPanel'
import { OutlinePanel } from './components/OutlinePanel'
import { HistoryDialog } from './components/HistoryDialog'
import { PdfExportDialog } from './components/PdfExportDialog'
import { fileKind } from './editor/languages'
import { QuickOpen } from './components/QuickOpen'
import { TemplatePicker } from './components/TemplatePicker'
import { noteOpened, openRecentList } from './links/recentFiles'
import { getOutput, resetOutput, runActive, setOutputOpen, stopRun, toggleOutput } from './run/runs'
import { newTerminal, showTerminal } from './terminal/terminals'
import { setServerRoot } from './editor/languageServer'
import { resetFiles } from './links/fileIndex'
import { resetBuilds } from './latex/builds'
import { exportTex } from './latex/exportTex'
import { exportNotebook } from './latex/exportNotebook'
import { getSettings, updateSettings, useSettings } from './settings'
import { useMode } from './editor/modes'
import { languageCommand, menuLanguageOf } from './languageCommands'
import { CommandPromptDialog } from './components/CommandPromptDialog'
import { SymbolPicker } from './components/SymbolPicker'
import { plotAtCursor } from './formulas/plot'
import { cayleyAtCursor } from './formulas/cayley'
import { runSymbolic } from './formulas/symbolic'
import type { SymbolicCommand } from '../../shared/symbolicCommands'
import { bindBrowserTabs } from './browser/tabs'
import { ManualView } from './components/ManualView'
import { followActiveFile } from './chemistry/target'
import { requestChapter } from './manual/manual'
import { DraftBar } from './drafts/DraftBar'
import { DRAFT_TABS } from './drafts/tabs'
import { isDraftId, MARKDOWN_DRAFT_PATH } from '../../shared/drafts'
import { appendToMarkdownDraft, draftIsInFront } from './drafts/markdownDraft'
import type { DraftId } from '../../shared/drafts'
import type { ManualRequest } from './manual/manual'
import { goBack, goForward, navigate } from './navigation/navigate'
import type { RevealTarget } from './editor/registry'

/** What came of working out the math at the cursor, for the notice; null when a value went in. */
function describeResult(result: MathResult): string | null {
  const names = (missing: readonly string[]): string => missing.map(symbolLatex).join(', ')
  switch (result.kind) {
    case 'value':
    case 'solved':
      return null
    case 'check': {
      const sides = result.sides.map(plainText)
      const units =
        result.units === 'agree'
          ? t('evaluate.unitsAgree')
          : result.units === 'disagree'
            ? t('evaluate.unitsDisagree')
            : ''
      const verdict = result.equal
        ? t('evaluate.equal', { value: sides[0] })
        : t('evaluate.notEqual', { sides: sides.join(t('evaluate.against')) })
      return units ? `${verdict} ${units}` : verdict
    }
    case 'failure':
      switch (result.reason) {
        case 'missing':
          return t(getSettings().valueScope === 'section' ? 'evaluate.missing.section' : 'evaluate.missing', { symbols: names(result.missing) })
        case 'too-many-unknowns':
          return t('evaluate.tooManyUnknowns', { symbols: names(result.missing) })
        case 'unreadable':
          if (result.unknownUnit && result.near) return t('evaluate.unknownUnit', { unit: result.near })
          if (result.near) return t('evaluate.unreadableNear', { part: result.near })
          return t('evaluate.unreadable')
        case 'units':
          return t('evaluate.units', { left: plainText(result.left), right: plainText(result.right) })
        case 'no-solution':
          return t('evaluate.noSolution')
        case 'cannot-work-out':
          return t('evaluate.cannot')
        case 'not-a-number':
          return t('evaluate.notANumber')
      }
  }
}


type SidebarView = 'files' | 'outline' | 'links' | 'formulas' | 'constants' | 'chemistry' | 'functions'

const SIDEBAR_VIEW_KEY = 'stemma.sidebarView'

function savedSidebarView(): SidebarView {
  const saved = localStorage.getItem(SIDEBAR_VIEW_KEY)
  return saved === 'formulas' || saved === 'constants' || saved === 'chemistry' || saved === 'functions' || saved === 'outline' || saved === 'links' ? saved : 'files'
}

const DRAFTS_VISIBLE_KEY = 'stemma.draftsVisible'
const DRAFT_TAB_KEY = 'stemma.draftTab'
/** Each draft keeps its own width of the bar: a structure needs room for Ketcher's tools, a drawing for Excalidraw's. */
const DRAFTS_WIDTH_KEY = 'stemma.draftsWidth.'
const DEFAULT_DRAFTS_WIDTH: Record<DraftId, number> = { plot: 420, calculator: 340, chemistry: 640, code: 420, markdown: 420, drawing: 640 }

function savedDraftTab(): DraftId {
  const saved = localStorage.getItem(DRAFT_TAB_KEY)
  return isDraftId(saved) && DRAFT_TABS.some(({ id }) => id === saved) ? saved : (DRAFT_TABS[0]?.id ?? 'code')
}

const SIDEBAR_VIEWS: {
  view: SidebarView
  label: 'tree.title' | 'outline.title' | 'links.title' | 'formulas.title' | 'constants.title' | 'chem.title' | 'functions.title'
  icon: string
}[] = [
  { view: 'files', label: 'tree.title', icon: 'M2 3.5h4l1.5 1.5H14v7.5H2z' },
  { view: 'outline', label: 'outline.title', icon: 'M2.5 4h11M5 8h8.5M7.5 12h6' },
  { view: 'links', label: 'links.title', icon: 'M7 9a2.8 2.8 0 004 0l2-2a2.8 2.8 0 00-4-4l-.8.8M9 7a2.8 2.8 0 00-4 0l-2 2a2.8 2.8 0 004 4l.8-.8' },
  { view: 'formulas', label: 'formulas.title', icon: 'M12 3H4l4.5 5L4 13h8' },
  { view: 'constants', label: 'constants.title', icon: 'M5.5 2.5v11M5.5 8.5c.8-1.7 4.8-1.9 5.2.3v4.7M3.5 5h5' },
  { view: 'chemistry', label: 'chem.title', icon: 'M6 2.5h4M6.8 2.5v4L3.2 12.6c-.4.7.1 1.4.9 1.4h7.8c.8 0 1.3-.7.9-1.4L9.2 6.5v-4M4.6 10h6.8' },
  { view: 'functions', label: 'functions.title', icon: 'M6 2.5C4.5 2.5 4.5 3.5 4.5 5v1.5c0 1-.5 1.5-1.5 1.5 1 0 1.5.5 1.5 1.5V11c0 1.5 0 2.5 1.5 2.5M10 2.5c1.5 0 1.5 1 1.5 2.5v1.5c0 1 .5 1.5 1.5 1.5-1 0-1.5.5-1.5 1.5V11c0 1.5 0 2.5-1.5 2.5' }
]

/** The switch between the views of the sidebar. */
function SidebarTabs(props: { view: SidebarView; onChange(view: SidebarView): void }) {
  return (
    <div className="sidebar-tabs" role="tablist" aria-label={t('sidebar.views')}>
      {SIDEBAR_VIEWS.map(({ view, label, icon }) => (
        <button
          key={view}
          type="button"
          role="tab"
          className="icon-button"
          data-view={view}
          aria-selected={props.view === view}
          title={t(label)}
          aria-label={t(label)}
          onClick={() => props.onChange(view)}
        >
          <svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinejoin="round">
            <path d={icon} />
          </svg>
        </button>
      ))}
    </div>
  )
}

/**
 * Saves the note at `path` so that it can be exported to PDF. Says why not
 * and returns false if it cannot be.
 */
async function prepareExport(path: string | null): Promise<boolean> {
  if (path === null || !isTextNote(path)) {
    notices.publish(t('export.onlyNotes'))
    return false
  }
  await flushDocument(path)
  // The PDF is made from the file on disk: a save that failed would leave out the latest edits.
  if (hasUnsavedChanges(path)) {
    notices.publish(t('export.unsaved', { file: baseName(path) }))
    return false
  }
  return true
}

/**
 * Exports the note at `path` to PDF with `options`, which are remembered
 * for next time, and says how it went. Resolves to the PDF's path in the
 * workspace, if it was written there.
 */
async function exportPdf(path: string, options: PdfExportOptions): Promise<string | null> {
  void updateSettings({ pdfExport: options })
  // Edits made while the dialog was open are in the PDF too.
  if (!(await prepareExport(path))) return null
  try {
    const written = await window.stemma.pdf.exportNote(path, options)
    if (!written) return null
    toasts.publish(t('export.done', { file: baseName(written.path.replace(/\\/g, '/')) }))
    return written.inWorkspace
  } catch (error) {
    notices.publish(t('export.failed', { file: baseName(path), reason: describeError(error) }))
    return null
  }
}

/** Tells the menu bar what is in front, so that it shows the menu for its language. */
function useLanguageMenu(path: string | null, tabId: string | null): void {
  const mode = useMode(tabId ?? '')
  const language = menuLanguageOf(path)
  useEffect(() => {
    window.stemma.menu.setContext({ language, mode: language === 'markdown' ? mode : null })
  }, [language, mode])
}

/**
 * Opens a file, at a place if given, from the search box, the sidebar or the
 * output: going back from there returns to where the tab in front was.
 */
function jumpTo(path: string, target?: RevealTarget): void {
  void navigate(path, target, 'tab')
}

export function App() {
  useLocale()
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null)
  // The language servers read the open folder.
  useEffect(() => setServerRoot(workspace?.root ?? null), [workspace?.root])
  useEffect(() => resetFiles(Boolean(workspace?.root)), [workspace?.root])
  // Kinds of callout of the vault's Callout Manager plugin and of the settings.
  useEffect(() => {
    followCalloutSettings()
    if (workspace?.root) void loadCalloutKinds()
  }, [workspace?.root])
  // The user's own math commands: formulas are typeset again when they change.
  const { mathMacros } = useSettings()
  const typesetMacros = useRef(mathMacros)
  useEffect(() => {
    if (typesetMacros.current === mathMacros) return
    typesetMacros.current = mathMacros
    retypesetMath()
  }, [mathMacros])
  useEffect(() => {
    bindDocsOpener(workspace ? () => workspaceRef.current?.openDocs() : null)
    return () => bindDocsOpener(null)
  }, [workspace])
  const [ready, setReady] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth()
  // The scratchpad on the right: whether it shows, and which draft, are remembered across starts.
  const [draftsVisible, setDraftsVisibleState] = useState(() => localStorage.getItem(DRAFTS_VISIBLE_KEY) === 'true')
  const setDraftsVisible = useCallback((visible: boolean) => {
    setDraftsVisibleState(visible)
    localStorage.setItem(DRAFTS_VISIBLE_KEY, String(visible))
  }, [])
  const [draftTab, setDraftTabState] = useState<DraftId>(savedDraftTab)
  const showDraftTab = useCallback((tab: DraftId) => {
    setDraftTabState(tab)
    localStorage.setItem(DRAFT_TAB_KEY, tab)
  }, [])
  const [draftFocus, setDraftFocus] = useState(0)
  const [draftsShown, setDraftsShown] = useState(draftsVisible)
  useEffect(() => {
    if (draftsVisible) setDraftsShown(true)
  }, [draftsVisible])
  const draftsRef = useRef({ visible: draftsVisible, tab: draftTab })
  draftsRef.current = { visible: draftsVisible, tab: draftTab }
  const [draftsWidth, setDraftsWidth] = useSidebarWidth(DRAFTS_WIDTH_KEY + draftTab, DEFAULT_DRAFTS_WIDTH[draftTab])
  const [activePath, setActivePath] = useState<string | null>(null)
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const followActiveTab = useCallback((path: string | null, tabId: string | null) => {
    followActiveFile(path)
    setActivePath(path)
    setActiveTabId(tabId)
    noteOpened(path)
  }, [])
  useLanguageMenu(workspace ? activePath : null, activeTabId)
  const activeTabRef = useRef<string | null>(null)
  activeTabRef.current = activeTabId
  const workspaceRootRef = useRef<string | null>(null)
  workspaceRootRef.current = workspace?.root ?? null
  const [notice, setNotice] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const workspaceRef = useRef<WorkspaceHandle>(null)
  const treeRef = useRef<FileTreeHandle>(null)
  const formulaRef = useRef<FormulaPanelHandle>(null)
  const [sidebarView, setSidebarView] = useState<SidebarView>(savedSidebarView)
  const showSidebarView = useCallback((view: SidebarView) => {
    setSidebarView(view)
    localStorage.setItem(SIDEBAR_VIEW_KEY, view)
  }, [])
  // Set when the formula library is asked for, to focus its search once it shows.
  const [pendingFormulaFocus, setPendingFormulaFocus] = useState(false)
  const { fontSize, noteWidth, matchColor } = useSettings()
  /** The search box, if open: by name and text, or only the text of the files. */
  const [searching, setSearching] = useState<'all' | 'contents' | null>(null)
  // The note the PDF export dialog is open for.
  const [exporting, setExporting] = useState<string | null>(null)
  /** The note a template is being picked for. */
  const [templating, setTemplating] = useState<string | null>(null)
  /** File History, open on the file in front (or none): undefined while closed. */
  const [historyOf, setHistoryOf] = useState<string | null | undefined>(undefined)
  const closeExport = useCallback(() => setExporting(null), [])
  /** Whether the manual shows in place of the welcome page, while no folder is open. */
  const [manualAlone, setManualAlone] = useState(false)
  /** Opens the manual: in a tab, or without a folder in place of the welcome page. */
  const openManual = useCallback((request?: ManualRequest) => {
    if (request) requestChapter(request)
    if (workspaceRef.current) workspaceRef.current.openManual()
    else setManualAlone(true)
  }, [])

  useEffect(() => {
    document.documentElement.style.setProperty('--editor-font-size', `${fontSize}px`)
  }, [fontSize])

  useEffect(() => {
    document.documentElement.style.setProperty('--note-width', noteWidthCss(noteWidth))
  }, [noteWidth])

  useEffect(() => {
    const style = document.documentElement.style
    // Translucent, so that the text and the selection stay readable under it.
    if (matchColor) {
      style.setProperty('--selection-match', `color-mix(in srgb, ${matchColor} 45%, transparent)`)
    } else {
      style.removeProperty('--selection-match')
    }
  }, [matchColor])
  // Set when "New File" is chosen while the sidebar is hidden.
  const [pendingNewFile, setPendingNewFile] = useState(false)
  // A file or folder to show in the file tree once it is showing.
  const [pendingReveal, setPendingReveal] = useState<TreeReveal | null>(null)

  useEffect(
    () =>
      treeReveals.subscribe((reveal) => {
        setSidebarVisible(true)
        showSidebarView('files')
        setPendingReveal(reveal)
      }),
    [showSidebarView]
  )

  useEffect(() => {
    if (!pendingReveal || !sidebarVisible || sidebarView !== 'files' || !treeRef.current) return
    setPendingReveal(null)
    treeRef.current.reveal(pendingReveal.path, pendingReveal.kind, pendingReveal.rename)
  }, [pendingReveal, sidebarVisible, sidebarView])

  useEffect(() => setWorkspaceRoot(workspace?.root ?? null), [workspace?.root])

  useEffect(() => {
    bindTabs(() => workspaceRef.current)
    return notices.subscribe(setNotice)
  }, [])

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const stop = toasts.subscribe((message) => {
      setToast(message)
      clearTimeout(timer)
      timer = setTimeout(() => setToast(null), 4000)
    })
    return () => {
      stop()
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!pendingNewFile || !sidebarVisible || sidebarView !== 'files') return
    setPendingNewFile(false)
    treeRef.current?.newFile()
  }, [pendingNewFile, sidebarVisible, sidebarView])

  useEffect(() => {
    if (!pendingFormulaFocus || !sidebarVisible || sidebarView !== 'formulas') return
    setPendingFormulaFocus(false)
    formulaRef.current?.focusSearch()
  }, [pendingFormulaFocus, sidebarVisible, sidebarView])

  useEffect(() => {
    void window.stemma.workspace.current().then((info) => {
      openRecentList(info?.root ?? null)
      setWorkspace(info)
      setReady(true)
    })
  }, [])

  /**
   * Moves to another folder, or to none: `open` picks it, and resolves to
   * undefined if nothing changes. The documents of the folder being left
   * are saved first, and if one cannot be saved, nothing changes, so that
   * nothing is lost.
   */
  const switchFolder = useCallback(
    async (open: () => Promise<WorkspaceInfo | null | undefined>): Promise<void> => {
      const unsaved = await flushAllDocuments()
      if (unsaved.length > 0) {
        setNotice(t('app.unsavedNotice', { files: unsaved.map(baseName).join(', ') }))
        return
      }
      let info: WorkspaceInfo | null | undefined
      try {
        info = await open()
      } catch (error) {
        setNotice(t('sandbox.failed', { error: describeError(error) }))
        return
      }
      if (info === undefined) return
      resetOutput()
      resetBuilds()
      resetOwnFormulas()
      resetFunctions()
      setNotice(null)
      setActivePath(null)
      openRecentList(info?.root ?? null)
      // The dialogs' notes belong to the folder that was open.
      setExporting(null)
      setTemplating(null)
      setHistoryOf(undefined)
      setWorkspace(info)
    },
    []
  )

  // A folder opened from the manual's page leaves the page.
  useEffect(() => {
    if (workspace) setManualAlone(false)
  }, [workspace])

  // The sandbox opens on its guide to itself, once the folder's tabs are there.
  useEffect(() => {
    if (workspace?.startFile) workspaceRef.current?.openFile(workspace.startFile)
  }, [workspace])

  const openFolder = useCallback(
    () => switchFolder(async () => (await window.stemma.workspace.pick()) ?? undefined),
    [switchFolder]
  )
  const openSandbox = useCallback(() => switchFolder(() => window.stemma.workspace.openSandbox()), [switchFolder])
  /** Opens a recent folder here, or in a window of its own, which leaves this one as it is. */
  const openRecent = useCallback(
    (path: string, newWindow = false) => {
      if (newWindow) {
        void window.stemma.workspace.openRecent(path, true).catch((error: unknown) => {
          setNotice(t('sandbox.failed', { error: describeError(error) }))
        })
        return Promise.resolve()
      }
      return switchFolder(async () => (await window.stemma.workspace.openRecent(path)) ?? undefined)
    },
    [switchFolder]
  )

  // The menu's list of recent folders opens one in this window.
  useEffect(() => window.stemma.workspace.onOpenRequest((path) => void openRecent(path)), [openRecent])

  // The window's own title, which the system's window lists show.
  useEffect(() => {
    document.title = workspace ? `${workspace.name} — Stemma` : 'Stemma'
  }, [workspace])
  const leaveSandbox = useCallback(() => switchFolder(() => window.stemma.workspace.leaveSandbox()), [switchFolder])

  useEffect(() => {
    /** The note that the commands for notes act on: the Markdown draft while it has the focus, else the file in front. */
    const noteTarget = (): string | null => (draftIsInFront() ? MARKDOWN_DRAFT_PATH : (workspaceRef.current?.activeFile() ?? null))
    const handle = (command: MenuCommand): void => {
      switch (command) {
        case 'open-folder':
          void openFolder()
          break
        case 'open-sandbox':
          void openSandbox()
          break
        case 'export-pdf': {
          const path = workspaceRef.current?.activeFile() ?? null
          void prepareExport(path).then((ready) => {
            if (ready && path) setExporting(path)
          })
          break
        }
        case 'export-tex':
          void exportTex(workspaceRef.current?.activeFile() ?? null)
          break
        case 'export-tex-build':
          void exportTex(workspaceRef.current?.activeFile() ?? null, { build: true })
          break
        case 'export-notebook':
          void exportNotebook(workspaceRef.current?.activeFile() ?? null)
          break
        case 'insert-template': {
          const path = noteTarget()
          if (path && fileKind(path) === 'markdown') setTemplating(path)
          else if (workspaceRef.current) setNotice(t('templates.noNote'))
          break
        }
        case 'file-history':
          if (workspaceRef.current) setHistoryOf(workspaceRef.current.activeFile() ?? null)
          break
        case 'show-files':
        case 'show-outline':
        case 'show-links':
        case 'show-formulas':
        case 'show-constants':
        case 'show-chemistry':
        case 'show-functions':
          setSidebarVisible(true)
          showSidebarView(command.slice('show-'.length) as SidebarView)
          break
        case 'toggle-drafts':
          setDraftsVisible(!draftsRef.current.visible)
          break
        case 'save': {
          const path = workspaceRef.current?.activeFile()
          if (path) void flushDocument(path)
          break
        }
        case 'toggle-sidebar':
          setSidebarVisible((visible) => !visible)
          break
        case 'open-view': {
          const path = workspaceRef.current?.activeFile()
          if (path) workspaceRef.current?.openView(path, { from: activeTabRef.current ?? undefined })
          break
        }
        case 'settings':
          workspaceRef.current?.openSettings()
          break
        case 'quick-open':
          setSearching('all')
          break
        case 'search-contents':
          setSearching('contents')
          break
        case 'run':
        case 'check':
          runActive(workspaceRef.current?.activeFile() ?? null, command)
          break
        case 'stop-run':
          stopRun()
          break
        case 'toggle-output':
          toggleOutput()
          break
        case 'new-terminal':
          // A terminal opens in the open folder, in the panel that only a folder has.
          if (workspaceRef.current) void newTerminal()
          break
        case 'toggle-terminal': {
          if (!workspaceRef.current) break
          const { open, view } = getOutput()
          if (open && view === 'terminal') setOutputOpen(false)
          else showTerminal()
          break
        }
        case 'new-file':
          // The name is typed in the sidebar, so make sure it is showing.
          setSidebarVisible(true)
          showSidebarView('files')
          setPendingNewFile(true)
          break
        case 'evaluate-math': {
          const path = noteTarget()
          if (!path) break
          void workOut(path, (message) => setNotice(message || null), describeResult)
          break
        }
        case 'toggle-sigfigs': {
          const path = noteTarget()
          if (!path || fileKind(path) !== 'markdown') break
          editDocument(path, (state) => {
            const text = state.doc.toString()
            const on = !countsSignificantFigures(text)
            setNotice(t(on ? 'sigfigs.on' : 'sigfigs.off'))
            return { changes: sigfigsChange(text, on) }
          })
          break
        }
        case 'symbolic-simplify':
        case 'symbolic-expand':
        case 'symbolic-factor':
        case 'symbolic-diff':
        case 'symbolic-integrate':
        case 'symbolic-definite':
        case 'symbolic-series':
        case 'symbolic-solve':
        case 'symbolic-eigen':
        case 'symbolic-charpoly':
        case 'symbolic-inverse':
        case 'symbolic-transpose':
        case 'symbolic-det':
        case 'symbolic-rank':
        case 'symbolic-trace':
        case 'symbolic-rref':
        case 'symbolic-nullspace':
        case 'symbolic-columnspace':
        case 'symbolic-diagonalize':
        case 'symbolic-exp':
        case 'symbolic-lagrange':
        case 'symbolic-hamilton':
        case 'symbolic-minpoly':
        case 'symbolic-galois': {
          const path = noteTarget()
          if (!path) break
          void runSymbolic(command.slice('symbolic-'.length) as SymbolicCommand, path, (message) => setNotice(message || null))
          break
        }
        case 'cayley-table': {
          const path = noteTarget()
          if (!path || fileKind(path) !== 'markdown') break
          editDocument(path, (state) => {
            const { change, problem } = cayleyAtCursor(state)
            if (problem) setNotice(t(`cayley.${problem}`))
            return change
          })
          break
        }
        case 'plot-math': {
          const path = noteTarget()
          // A plot block belongs in a note, never in code.
          if (!path || fileKind(path) !== 'markdown') {
            if (workspaceRef.current) setNotice(t('plot.notNote'))
            break
          }
          editDocument(path, (state) => {
            const { change, problem } = plotAtCursor(state)
            if (problem) setNotice(t('plot.nothing'))
            return change
          })
          break
        }
        case 'copy-to-draft': {
          const path = workspaceRef.current?.activeFile()
          if (!path || !isTextNote(path)) break
          let selected = ''
          editDocument(path, (state) => {
            selected = state.selection.ranges
              .filter((range) => !range.empty)
              .map((range) => state.sliceDoc(range.from, range.to))
              .join('\n\n')
            return null
          })
          if (selected.trim() === '') break
          setDraftsVisible(true)
          showDraftTab('markdown')
          void appendToMarkdownDraft(selected, path)
          break
        }
        case 'open-manual':
          openManual()
          break
        case 'navigate-back':
          goBack()
          break
        case 'navigate-forward':
          goForward()
          break
        case 'docs-open': {
          // The documentation of the language in front, or the panel as it is.
          const path = workspaceRef.current?.activeFile() ?? null
          if (path !== null && menuLanguageOf(path) !== null) {
            languageCommand(command, { path, tabId: activeTabRef.current, root: workspaceRootRef.current })
          } else openDocs()
          break
        }
        case 'new-browser-tab':
          workspaceRef.current?.openBrowser()
          break
        case 'formulas':
          setSidebarVisible(true)
          showSidebarView('formulas')
          setPendingFormulaFocus(true)
          break
        default: {
          // A draft's key shows its tab, or hides the bar if the tab is showing already.
          const draft = command.startsWith('show-draft-') ? command.slice('show-draft-'.length) : null
          if (isDraftId(draft) && DRAFT_TABS.some(({ id }) => id === draft)) {
            const { visible, tab } = draftsRef.current
            if (visible && tab === draft) setDraftsVisible(false)
            else {
              setDraftsVisible(true)
              showDraftTab(draft)
              setDraftFocus((count) => count + 1)
            }
            break
          }
          // The menu for the language of the file in front, and its documentation.
          if (command.startsWith('lang:') || command === 'docs-lookup') {
            const active = workspaceRef.current?.activeFile() ?? null
            // The Markdown menu's formatting, headings and tables go to the draft while it has the focus.
            const toDraft = /^lang:(insert|table):/.test(command) && menuLanguageOf(active) === 'markdown' && draftIsInFront()
            languageCommand(command, {
              path: toDraft ? MARKDOWN_DRAFT_PATH : active,
              tabId: activeTabRef.current,
              root: workspaceRootRef.current
            })
          }
        }
      }
    }
    // The menu bar's commands, and the same commands from the editor's context menu.
    const stops = [window.stemma.onMenuCommand(handle), pageCommands.subscribe(handle)]
    return () => stops.forEach((stop) => stop())
  }, [openFolder, showSidebarView, openManual, setDraftsVisible, showDraftTab])

  useEffect(() => window.stemma.onBeforeClose(flushAllDocuments), [])

  // A mouse's back and forward buttons go back and forward, as in a browser.
  useEffect(() => {
    const onMouseUp = (event: MouseEvent): void => {
      if (event.button !== 3 && event.button !== 4) return
      event.preventDefault()
      if (event.button === 3) goBack()
      else goForward()
    }
    window.addEventListener('mouseup', onMouseUp)
    return () => window.removeEventListener('mouseup', onMouseUp)
  }, [])

  // The browser's tabs live in the tab area of an open folder. Without one,
  // a web link opens in the system's browser.
  useEffect(() => {
    bindBrowserTabs({
      openBrowser: (url, request) => workspaceRef.current?.openBrowser(url, request),
      openSettings: () => workspaceRef.current?.openSettings()
    })
    const stop = window.stemma.browser.onOpen((url, request) => {
      if (workspaceRef.current) workspaceRef.current.openBrowser(url, request)
      else void window.stemma.browser.openExternal(url)
    })
    return () => {
      stop()
      bindBrowserTabs(null)
    }
  }, [])

  return (
    <div className="app">
      <TitleBar
        title={workspace?.name ?? null}
        onLeaveSandbox={workspace?.sandbox ? () => void leaveSandbox() : undefined}
        sidebarVisible={sidebarVisible}
        onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
        draftsVisible={workspace ? draftsVisible : undefined}
        onToggleDrafts={() => setDraftsVisible(!draftsVisible)}
        onOpenSettings={workspace ? () => workspaceRef.current?.openSettings() : undefined}
        onSearch={workspace ? () => setSearching('all') : undefined}
      />
      {workspace && searching && (
        <QuickOpen
          // Results belong to one folder; a new folder starts a new search.
          key={`${workspace.root}\n${searching}`}
          contents={searching === 'contents'}
          onClose={() => setSearching(null)}
          onOpenFile={jumpTo}
          onOpenSettings={() => workspaceRef.current?.openSettings()}
        />
      )}
      {workspace && templating && (
        <TemplatePicker key={workspace.root} path={templating} onClose={() => setTemplating(null)} />
      )}
      {workspace && historyOf !== undefined && (
        <HistoryDialog
          key={workspace.root}
          path={historyOf}
          onClose={() => setHistoryOf(undefined)}
          onOpenFile={(path) => workspaceRef.current?.openFile(path)}
        />
      )}
      {workspace && exporting && (
        <PdfExportDialog
          path={exporting}
          onCancel={closeExport}
          onExport={(options) => {
            setExporting(null)
            void exportPdf(exporting, options).then((written) => {
              if (written && options.openAfter) workspaceRef.current?.openFile(written)
            })
          }}
        />
      )}
      {notice && (
        <div className="app-notice" role="alert">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)}>
            {t('app.dismiss')}
          </button>
        </div>
      )}
      {toast && (
        <div className="app-toast" role="status">
          {toast}
        </div>
      )}
      {ready && !workspace && manualAlone && (
        <main className="manual-standalone">
          <ManualView onClose={() => setManualAlone(false)} />
        </main>
      )}
      {ready && !workspace && !manualAlone && (
        <main className="welcome">
          <h1>Stemma</h1>
          <p className="muted">{t('welcome.tagline')}</p>
          <button type="button" className="primary-button" onClick={() => void openFolder()}>
            {t('welcome.openFolder')}
          </button>
          <button
            type="button"
            className="welcome-sandbox"
            title={t('welcome.sandboxHint')}
            onClick={() => void openSandbox()}
          >
            {t('welcome.openSandbox')}
          </button>
          <RecentFolders onOpen={(path, newWindow) => void openRecent(path, newWindow)} />
        </main>
      )}
      {workspace && (
        <div className="body">
          {sidebarVisible && (
            <aside className="sidebar" style={{ width: sidebarWidth }}>
              <SidebarTabs view={sidebarView} onChange={showSidebarView} />
              {/* Both stay mounted, so that each keeps its state while the other shows. */}
              <div className="sidebar-view" hidden={sidebarView !== 'files'}>
                <FileTree
                  ref={treeRef}
                  root={workspace.root}
                  activePath={activePath}
                  onOpenFile={(path) => workspaceRef.current?.openFile(path)}
                />
              </div>
              <div className="sidebar-view" hidden={sidebarView !== 'outline'}>
                <OutlinePanel
                  key={workspace.root}
                  active={sidebarView === 'outline'}
                  activePath={activePath}
                  onOpenFile={jumpTo}
                  onOpenBeside={(path, target) => workspaceRef.current?.openView(path, { target, reuse: true })}
                />
              </div>
              <div className="sidebar-view" hidden={sidebarView !== 'links'}>
                <LinksPanel
                  key={workspace.root}
                  active={sidebarView === 'links'}
                  activePath={activePath}
                  onOpenFile={jumpTo}
                />
              </div>
              <div className="sidebar-view" hidden={sidebarView !== 'formulas'}>
                <FormulaPanel
                  ref={formulaRef}
                  key={workspace.root}
                  activePath={activePath}
                  onOpenFile={(path, line) => jumpTo(path, { line })}
                />
              </div>
              <div className="sidebar-view" hidden={sidebarView !== 'constants'}>
                <ConstantPanel activePath={activePath} />
              </div>
              <div className="sidebar-view" hidden={sidebarView !== 'chemistry'}>
                <ChemistryPanel activePath={activePath} onOpenTable={() => workspaceRef.current?.openPeriodicTable()} />
              </div>
              <div className="sidebar-view" hidden={sidebarView !== 'functions'}>
                <FunctionPanel
                  key={workspace.root}
                  active={sidebarView === 'functions'}
                  activePath={activePath}
                  onOpenFile={jumpTo}
                />
              </div>
            </aside>
          )}
          {sidebarVisible && <SidebarResizer width={sidebarWidth} onChange={setSidebarWidth} />}
          <main className="main">
            <Workspace
              key={workspace.root}
              ref={workspaceRef}
              root={workspace.root}
              onActiveFileChange={followActiveTab}
            />
            <OutputPanel onOpenFile={jumpTo} />
          </main>
          {draftsVisible && <SidebarResizer width={draftsWidth} onChange={setDraftsWidth} side="right" usual={DEFAULT_DRAFTS_WIDTH[draftTab]} />}
          {/* Once shown, it stays while hidden, so that a notebook's kernel and a drawing's undo survive. */}
          {(draftsVisible || draftsShown) && DRAFT_TABS.length > 0 && (
            <>
              <DraftBar
                hidden={!draftsVisible}
                root={workspace.root}
                width={draftsWidth}
                tab={draftTab}
                onSelect={showDraftTab}
                onClose={() => setDraftsVisible(false)}
                activePath={activePath}
                focusRequest={draftFocus}
              />
            </>
          )}
        </div>
      )}
      <StatusBar activePath={workspace ? activePath : null} onOpenManual={() => openManual()} />
      <CommandPromptDialog />
      <SymbolPicker />
    </div>
  )
}
