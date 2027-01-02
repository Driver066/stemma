import { IpadBoard } from './ipad/IpadBoard'
import { breakpoints } from './run/breakpoints'
import { setProfileRoot } from './run/cppProfiles'
import { alerts, resetNotifications } from './notifications'
import { mathFeedback } from './formulas/feedback'
import { CardDraft, sendToCard } from './cards/selection'
import { CardsPanel } from './cards/CardsPanel'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { followMenu, runEmbeddedCommand } from './editor/codeTarget'
import type { ReactNode } from 'react'
import type { MenuCommand, PdfExportResult, WorkspaceInfo } from '../../shared/api'
import { pageCommands, fileCommands, showDraft } from './pageCommands'
import { baseName, pathAfterMove } from '../../shared/paths'
import { isTextNote } from '../../shared/drawing'
import type { PdfExportOptions } from '../../shared/pdfExport'
import { noteWidthCss } from '../../shared/settings'
import { FileTree } from './components/FileTree'
import { ChemistryProvider } from './chemistry/tableContext'
import { ChemistryPanel } from './components/ChemistryPanel'
import { FormulaPanel } from './components/FormulaPanel'
import { ConstantPanel } from './components/ConstantPanel'
import { SamplesPanel } from './samples/SamplesPanel'
import { confirmSamples, resetSamples, stopSamples } from './samples/store'
import { FunctionPanel } from './components/FunctionPanel'
import { VariablesPanel } from './components/VariablesPanel'
import { resetFunctions } from './functions'
import { bindDocsOpener, openDocs } from './docs/docs'
import type { FormulaPanelHandle } from './components/FormulaPanel'
import { plainText, symbolLatex } from '../../shared/formulas/calculate'
import type { MathResult } from '../../shared/formulas/calculate'
import { resetOwnFormulas } from './formulas/library'
import { workOut } from './formulas/workOut'
import { countsSignificantFigures, sigfigsChange } from '../../shared/chemistry/sigfigs'
import { clearPendingReveals, editDocument } from './editor/registry'
import { clearPdfReveals } from './latex/sync'
import type { FileTreeHandle } from './components/FileTree'
import { barLimits, SidebarResizer, useSidebarWidth, useWorkspaceWidth } from './components/SidebarResizer'
import { StatusBar } from './components/StatusBar'
import { TitleBar } from './components/TitleBar'
import { RecentFolders } from './components/RecentFolders'
import { Workspace } from './components/Workspace'
import type { WorkspaceHandle } from './components/Workspace'
import { autoSaveChanged, editorViewAt, flushAllDocuments, flushDocument, hasUnsavedChanges } from './editor/registry'
import { lookUpWord, showDictionaryCard } from './editor/dictionary'
import { isReading, startReading, stopReading } from './editor/readAloud'
import { giveUp, settleBeforeClosing, settleBeforeLeaving } from './editor/unsaved'
import { keepUnsavedEdits, offerRecovery } from './editor/recovery'
import { describeError } from './errors'
import { bindTabs, fileOpens, moves, notices, setWorkspaceRoot, toasts, treeReveals } from './fileOps'
import type { TreeReveal } from './fileOps'
import { t, useLocale } from './i18n'
import { OutputPanel } from './components/OutputPanel'
import { followCalloutSettings, loadCalloutKinds } from './editor/calloutSources'
import { retypesetMath } from './editor/mathPreview'
import { LinksPanel } from './components/LinksPanel'
import { OutlinePanel } from './components/OutlinePanel'
import { ProblemsPanel, showCurrentFileProblems } from './components/ProblemsPanel'
import { HistoryDialog } from './components/HistoryDialog'
import { WordDialog } from './components/WordDialog'
import { VersionDialog } from './components/VersionDialog'
import { PdfExportDialog } from './components/PdfExportDialog'
import { ProblemPagesDialog } from './components/ProblemPagesTable'
import { isToolFile } from './pdfTools/images'
import { setPdfToolsOpener } from './pdfTools/open'
import type { ProblemPages } from '../../shared/homework'
import { fileKind } from './editor/languages'
import { QuickOpen } from './components/QuickOpen'
import { folderChanged, replacementsSettled } from './search/replaceInFiles'
import { CommandPalette } from './components/CommandPalette'
import { TemplatePicker } from './components/TemplatePicker'
import { noteOpened, openRecentList } from './links/recentFiles'
import { getOutput, resetOutput, runActive, setOutputOpen, stopRun, toggleOutput } from './run/runs'
import { newTerminal, showTerminal } from './terminal/terminals'
import { setServerRoot } from './editor/languageServer'
import { resetFiles } from './links/fileIndex'
import { resetBuilds } from './latex/builds'
import { exportTex } from './latex/exportTex'
import { exportNotebook } from './latex/exportNotebook'
import { getSettings, startLayoutPractice, subscribeSettings, updateSettings, useSettings } from './settings'
import { useMode } from './editor/modes'
import { beforeSave, formatCodeIn, languageCommand, menuLanguageOf } from './languageCommands'
import { cjkSpacingChange } from './editor/cjkSpacing'
import { notebookCommand } from './notebook/commands'
import { DocstringDialog } from './components/DocstringDialog'
import { CommandPromptDialog } from './components/CommandPromptDialog'
import { FormulaOcrDialog } from './components/FormulaOcrDialog'
import { PictureTapeDialog } from './cards/PictureTape'
import { ImageEditDialog } from './components/ImageEditDialog'
import { followMathTarget, leaveFolderForRecognizer, mathTarget, recognizeFormula } from './formulaOcr/request'
import { clipFrontTab } from './browser/clip'
import { SymbolPicker } from './components/SymbolPicker'
import { plotAtCursor } from './formulas/plot'
import { cayleyAtCursor } from './formulas/cayley'
import { runSymbolic } from './formulas/symbolic'
import type { SymbolicCommand } from '../../shared/symbolicCommands'
import { bindBrowserTabs, openSettingsPage, SETTINGS_CATEGORY_KEY, settingsPageRequests } from './browser/tabs'
import { SettingsPanel } from './components/SettingsPanel'
import { WelcomeGuide } from './components/WelcomeGuide'
import { ENVIRONMENT_CHECK_ID } from './components/EnvironmentCheck'
import { ManualView } from './components/ManualView'
import { followActiveFile } from './chemistry/target'
import { requestChapter } from './manual/manual'
import { SideBar } from './panels/SideBar'
import { usePanels } from './panels/panels'
import { draftOf, draftPanel, isHidden, sideOf } from '../../shared/panels'
import type { PanelId, ViewPanelId } from '../../shared/panels'
import { DRAFT_TABS } from './drafts/tabs'
import { isDraftId, MARKDOWN_DRAFT_PATH } from '../../shared/drafts'
import { appendToMarkdownDraft, draftIsInFront } from './drafts/markdownDraft'
import type { DraftId } from '../../shared/drafts'
import type { ManualRequest } from './manual/manual'
import { editTrail } from './navigation/editTrail'
import { goBack, goForward, goToLastEdit, navigate, navigateInTurn } from './navigation/navigate'
import type { RevealTarget } from './editor/registry'
import { showTimerKind, TimerPanel } from './components/TimerPanel'
import { TasksPanel } from './components/TasksPanel'
import { begin as watchTasks } from './tasks/store'
import type { TaskSource } from '../../shared/tasks'
import { currentSource, revealSource } from './tasks/source'
import { WebLayer, WebPanelSlot } from './components/WebPanel'
import { playChime } from './timer/chime'
import { begin as watchTimers, focusEnded, showLinkedTimer, takeTimerState } from './timer/store'
import { alarmText } from '../../shared/timer'
import { AboutDialog } from './components/AboutDialog'
import { ExerciseResetDialog } from './components/ExerciseResetDialog'
import { recordCommand, recordEvent, resetFacts, setFrontFile, setProgressScope, watchExercises } from './exercises/store'

/** What came of working out the math at the cursor, for the notice; null when a value went in. */
function describeResult(result: MathResult): string | null {
  const names = (missing: readonly string[]): string => missing.map(symbolLatex).join(', ')
  const missing = (symbols: readonly string[], section: boolean): string => {
    const key = section ? 'evaluate.missing.section' : 'evaluate.missing'
    return t(symbols.length > 1 ? `${key}.many` : key, { symbols: names(symbols), example: symbolLatex(symbols[0]) })
  }
  switch (result.kind) {
    case 'value':
    case 'solved':
      return null
    case 'comparison':
      return t(result.holds ? 'evaluate.holds' : 'evaluate.fails', { sides: result.sides.map(plainText).join(', ') })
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
          return missing(result.missing, getSettings().valueScope === 'section')
        case 'too-many-unknowns':
          return t('evaluate.tooManyUnknowns', { symbols: names(result.missing) })
        case 'unreadable':
          if (result.near === 'ambiguousMixedNumber') return t('evaluate.mixed')
          if (result.unknownUnit && result.near) return t('evaluate.unknownUnit', { unit: result.near })
          if (result.near) return t('evaluate.unreadableNear', { part: result.near })
          return t('evaluate.unreadable')
        case 'units':
          return t('evaluate.units', { left: plainText(result.left), right: plainText(result.right) })
        case 'no-solution':
          return t('evaluate.noSolution')
        case 'cannot-work-out':
          return t('evaluate.cannot')
        case 'condition':
          return t('evaluate.condition')
        case 'zero-power':
          return t('evaluate.zeroPower')
        case 'not-a-number':
          return t('evaluate.notANumber')
        case 'probability': {
          const { problem } = result
          if (problem.failure === 'missing') return missing(problem.missing, false)
          return t(problem.failure === 'no-distribution' ? 'evaluate.noDistribution' : 'evaluate.badDistribution', { name: symbolLatex(problem.name) })
        }
      }
  }
}


/** Each panel on the right keeps its own width of the bar: a structure needs room for Ketcher's tools, a drawing for Excalidraw's. */
const RIGHT_WIDTH_KEY = 'stemma.draftsWidth.'
const DEFAULT_DRAFT_WIDTH: Record<DraftId, number> = { plot: 420, calculator: 340, chemistry: 640, code: 420, markdown: 420, drawing: 640 }
// Leave room for Study Cards and Tablet Board without folding Code Draft in the initial layout.
const DEFAULT_VIEW_WIDTH = 379
/** A panel's initial width before the user resizes it. */
const VIEW_WIDTH: Partial<Record<ViewPanelId, number>> = { web: 400, samples: 358, cards: 392, tablet: 560 }

/** The key of a right-hand panel's width (a draft's is its id, as when the bar held only drafts) and its usual width. */
function rightWidthOf(panel: PanelId | null): [string, number] {
  const draft = panel === null ? null : draftOf(panel)
  if (draft !== null) return [RIGHT_WIDTH_KEY + draft, DEFAULT_DRAFT_WIDTH[draft]]
  return [`${RIGHT_WIDTH_KEY}view.${panel ?? 'none'}`, (panel && VIEW_WIDTH[panel as ViewPanelId]) || DEFAULT_VIEW_WIDTH]
}

/**
 * Saves the note at `path` so that it can be exported to PDF. Says why not
 * and returns false if it cannot be.
 */
async function prepareExport(path: string | null, word = false): Promise<boolean> {
  if (path === null || !isTextNote(path)) {
    notices.publish(t(word ? 'word.onlyNotes' : 'export.onlyNotes'))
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
 * for next time, and says how it went. Returns null on cancellation or failure.
 */
async function exportPdf(path: string, options: PdfExportOptions): Promise<PdfExportResult | null> {
  void updateSettings({ pdfExport: options })
  // Edits made while the dialog was open are in the PDF too.
  if (!(await prepareExport(path))) return null
  try {
    const written = await window.stemma.pdf.exportNote(path, options)
    if (!written) return null
    toasts.publish(t('export.done', { file: baseName(written.path.replace(/\\/g, '/')) }))
    return written
  } catch (error) {
    notices.publish(t('export.failed', { file: baseName(path), reason: describeError(error) }))
    return null
  }
}

/** Tells the menu bar what is in front, so that it shows the menu for its language. */
function useLanguageMenu(path: string | null, tabId: string | null): void {
  const mode = useMode(tabId ?? '', menuLanguageOf(path) === 'notebook')
  useEffect(() => followMenu(path, tabId, mode), [path, tabId, mode])
}

/**
 * Opens a file, at a place if given, from the search box, the sidebar or the
 * output: going back from there returns to where the tab in front was.
 */
function jumpTo(path: string, target?: RevealTarget): void {
  void navigate(path, target, 'tab')
}

async function copyPracticeFiles(): Promise<void> {
  try {
    await replacementsSettled()
    const unsaved = await flushAllDocuments()
    if (unsaved.length) {
      alerts.publish(t('app.unsavedNotice', { files: unsaved.map(baseName).join(', ') }))
      return
    }
    const path = await window.stemma.workspace.copySandbox()
    if (path) toasts.publish(t('sandbox.copied', { path }))
  } catch (error) {
    notices.publish(t('sandbox.copyFailed', { error: describeError(error) }))
  }
}

export function App() {
  useLocale()
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null)
  const [showingAbout, setShowingAbout] = useState(false)
  const [resettingExercises, setResettingExercises] = useState(false)
  /** The folder open now, for a switch to tell whether it really leaves it. */
  const rootRef = useRef<string | null>(null)
  rootRef.current = workspace?.root ?? null
  // Another window may have moved or cleared a breakpoint.
  useEffect(() => {
    const changed = (event: StorageEvent) => breakpoints.refresh(event.key)
    window.addEventListener('storage', changed)
    const off = breakpoints.storageFailed.subscribe(() => notices.publish(t('debug.storage')))
    return () => {
      window.removeEventListener('storage', changed)
      off()
    }
  }, [])

  useEffect(() => setProfileRoot(workspace?.root ?? null), [workspace?.root])
  // The language servers read the open folder.
  useEffect(() => setServerRoot(workspace?.root ?? null), [workspace?.root])
  useEffect(() => resetFiles(Boolean(workspace?.root)), [workspace?.root])
  // Kinds of callout of the vault's Callout Manager plugin and of the settings.
  useEffect(() => {
    followCalloutSettings()
    if (workspace?.root) void loadCalloutKinds()
  }, [workspace?.root])
  // The user's own math commands: formulas are typeset again when they change.
  // So are they when the way of numbering them changes.
  const { mathMacros, equationNumbers } = useSettings()
  const typesetMacros = useRef(`${equationNumbers}\n${mathMacros}`)
  useEffect(() => {
    const typeset = `${equationNumbers}\n${mathMacros}`
    if (typesetMacros.current === typeset) return
    typesetMacros.current = typeset
    retypesetMath()
  }, [mathMacros, equationNumbers])
  useEffect(() => {
    bindDocsOpener(workspace ? () => workspaceRef.current?.openDocs() : null)
    return () => bindDocsOpener(null)
  }, [workspace])
  const [ready, setReady] = useState(false)
  const panels = usePanels()
  // Only the mount point moves when a tab changes sides. The session belongs to the workspace.
  const [tabletSlot, setTabletSlot] = useState<HTMLDivElement | null>(null)
  const { show: showPanel, setVisible: setBarVisible } = panels
  const cardDraft = useMemo(() => new CardDraft(), [workspace?.root])
  useEffect(() => sendToCard.subscribe((excerpt) => {
    cardDraft.collect(excerpt)
    if (excerpt.citations?.length) recordEvent('cards:pdf')
    showPanel('cards')
  }), [cardDraft, showPanel])
  const sidebarVisible = panels.visible.left
  const viewport = useWorkspaceWidth()
  const limits = barLimits(viewport, sidebarVisible, panels.visible.right)
  const [sidebarWidth, setSidebarWidth] = useSidebarWidth(limits.leftMax)
  const [rightWidthKey, rightUsualWidth] = rightWidthOf(panels.active.right)
  const rightMax = limits.rightMax(sidebarWidth)
  const [rightWidth, setRightWidth] = useSidebarWidth(rightMax, rightWidthKey, rightUsualWidth)
  // Expand in place. Both the editor and the tool keep their own scroll,
  // history and selection. Neither a panel switch nor a restart reopens it.
  const [expandedPanel, setExpandedPanel] = useState<PanelId | null>(null)
  const rightPanel = panels.visible.right ? panels.active.right : null
  const expanded = expandedPanel !== null && expandedPanel === rightPanel
  const compact = limits.rail && !expanded
  const canExpand = rightPanel && (limits.rail || ['web', 'cards', 'tablet', 'draft-plot', 'draft-chemistry', 'draft-drawing', 'draft-markdown'].includes(rightPanel))
  const normalRight = limits.rail ? limits.railWidth : rightWidth
  useEffect(() => {
    if (!expanded) setExpandedPanel(null)
  }, [expanded])
  useEffect(() => fileOpens.subscribe(() => setExpandedPanel(null)), [])
  // Once shown, the right bar stays while hidden, so that a notebook's kernel and a drawing's undo survive.
  const [rightShown, setRightShown] = useState(panels.visible.right)
  useEffect(() => {
    if (panels.visible.right) setRightShown(true)
  }, [panels.visible.right])
  const panelsRef = useRef(panels)
  panelsRef.current = panels
  const [activePath, setActivePath] = useState<string | null>(null)
  const [taskSource, setTaskSource] = useState<TaskSource | null>(null)
  const [requestedSource, setRequestedSource] = useState<TaskSource | null>(null)
  const [activeTabId, setActiveTabId] = useState<string | null>(null)
  const followActiveTab = useCallback((path: string | null, tabId: string | null) => {
    setExpandedPanel(null)
    followActiveFile(path)
    followMathTarget(path)
    setFrontFile(path)
    setActivePath(path)
    setActiveTabId(tabId)
    noteOpened(path)
  }, [])
  useLanguageMenu(workspace ? activePath : null, activeTabId)
  const activeTabRef = useRef<string | null>(null)
  activeTabRef.current = activeTabId
  const workspaceRootRef = useRef<string | null>(null)
  workspaceRootRef.current = workspace?.root ?? null
  const workspaceRef = useRef<WorkspaceHandle>(null)
  useEffect(() => setPdfToolsOpener((paths) => workspaceRef.current?.openPdfTools(paths)), [])
  const treeRef = useRef<FileTreeHandle>(null)
  const formulaRef = useRef<FormulaPanelHandle>(null)
  // Set when the formula library is asked for, to focus its search once it shows.
  const [pendingFormulaFocus, setPendingFormulaFocus] = useState(false)
  const chemistrySearch = useRef<HTMLInputElement>(null)
  const [pendingChemistryFocus, setPendingChemistryFocus] = useState(false)
  const { fontSize, noteWidth, matchColor } = useSettings()
  /** The search box, if open: by name and text, or only the text of the files. */
  const [searching, setSearching] = useState<'all' | 'contents' | 'replace' | { folder: string } | null>(null)
  // The note the PDF export dialog is open for.
  const [wordPath, setWordPath] = useState<string | null>(null)
  const [exporting, setExporting] = useState<string | null>(null)
  /** The note a template is being picked for. */
  const [templating, setTemplating] = useState<string | null>(null)
  /** File History, open on the file in front (or none): undefined while closed. */
  const [historyOf, setHistoryOf] = useState<string | null | undefined>(undefined)
  /** The command palette, if it is open: what it started with. */
  const [palette, setPalette] = useState<string | null>(null)
  /** Where the keyboard goes back to from a palette opened by a prefix in the search box. */
  const paletteReturn = useRef<Element | null>(null)
  const closeExport = useCallback(() => setExporting(null), [])
  /** The homework just exported, whose problems and pages are shown. */
  const [handIn, setHandIn] = useState<{ file: string; problems: ProblemPages[] } | null>(null)
  const closeHandIn = useCallback(() => setHandIn(null), [])
  /** Whether the manual shows in place of the welcome page, while no folder is open. */
  const [manualAlone, setManualAlone] = useState(false)
  /** Opens the manual: in a tab, or without a folder in place of the welcome page. */
  const openManual = useCallback((request?: ManualRequest) => {
    if (request) requestChapter(request)
    if (workspaceRef.current) workspaceRef.current.openManual()
    else {
      setSettingsAlone(false)
      setManualAlone(true)
    }
  }, [])
  /** The settings in place of the welcome page, while no folder is open. */
  const [settingsAlone, setSettingsAlone] = useState(false)
  /** Opens the settings on a page: in a tab with a folder open, else in place of the welcome page. */
  const openSettingsAt = useCallback((page: string, scrollTo?: string) => {
    if (workspaceRef.current) openSettingsPage(page)
    else {
      localStorage.setItem(SETTINGS_CATEGORY_KEY, page)
      settingsPageRequests.publish(page)
      setManualAlone(false)
      setSettingsAlone(true)
    }
    // Once the page is there, the group asked for comes into view.
    if (scrollTo) setTimeout(() => document.getElementById(scrollTo)?.scrollIntoView({ block: 'start' }), 100)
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
  const filesShowing = panels.showing('files')
  const formulasShowing = panels.showing('formulas')
  const chemistryShowing = panels.showing('chemistry')
  // Set when "New File" is chosen while the sidebar is hidden.
  const [pendingNewFile, setPendingNewFile] = useState(false)
  // A file or folder to show in the file tree once it is showing.
  const [pendingReveal, setPendingReveal] = useState<TreeReveal | null>(null)

  useEffect(
    () =>
      treeReveals.subscribe((reveal) => {
        showPanel('files')
        setPendingReveal(reveal)
      }),
    [showPanel]
  )

  useEffect(() => {
    if (!pendingReveal || !filesShowing || !treeRef.current) return
    setPendingReveal(null)
    treeRef.current.reveal(pendingReveal.path, pendingReveal.kind, pendingReveal.rename)
  }, [pendingReveal, filesShowing])

  useEffect(() => setWorkspaceRoot(workspace?.root ?? null), [workspace?.root])

  useEffect(() => {
    bindTabs(() => workspaceRef.current)
  }, [])

  // A timer ended: this window is in front, so it chimes and says so.
  useEffect(() => watchTimers(), [])
  // The to-do list, followed from the start, for the tab's count and the exercises.
  useEffect(() => watchTasks(), [])
  useEffect(() => window.stemma.tasks.onOpenSource(setRequestedSource), [])
  useEffect(() => moves.subscribe(({ from, to }) => {
    setTaskSource((source) => {
      const path = source && pathAfterMove(source.path, from, to)
      return source && path ? { ...source, path } : source
    })
  }), [])
  useEffect(() => {
    if (!requestedSource || workspace?.root !== requestedSource.root) return
    setRequestedSource(null)
    void revealSource(requestedSource, () => rootRef.current)
  }, [workspace, requestedSource])
  // A timer was chosen from the to-do list or from its notification.
  useEffect(() => {
    const off = window.stemma.timer.onShow((kind) => showLinkedTimer.publish(kind))
    const unsubscribe = showLinkedTimer.subscribe((kind) => {
      showTimerKind(kind)
      showPanel('timer')
    })
    return () => {
      off()
      unsubscribe()
    }
  }, [showPanel])
  useEffect(
    () =>
      window.stemma.timer.onAlarm((alarm, state) => {
        takeTimerState(state)
        const { prefs } = state
        if (prefs.sound) playChime(alarm.kind === 'countdown' ? 'countdown' : alarm.finished === 'focus' ? 'focus-end' : 'break-end')
        if (alarm.kind === 'pomodoro' && alarm.finished === 'focus') focusEnded.publish(undefined)
        const { title, body } = alarmText(alarm, prefs, t)
        notices.publish(t('timer.alarm.notice', { title, body }))
      }),
    []
  )

  useEffect(() => {
    if (!pendingNewFile || !filesShowing) return
    setPendingNewFile(false)
    treeRef.current?.newFile()
  }, [pendingNewFile, filesShowing])

  useEffect(() => {
    if (!pendingFormulaFocus || !formulasShowing) return
    setPendingFormulaFocus(false)
    formulaRef.current?.focusSearch()
  }, [pendingFormulaFocus, formulasShowing])

  // The sidebar and the full table share a single search field. Only move
  // focus on an explicit command, never when an editor restores the sidebar.
  useEffect(() => {
    if (!pendingChemistryFocus || !chemistrySearch.current) return
    setPendingChemistryFocus(false)
    chemistrySearch.current.focus()
    chemistrySearch.current.select()
  }, [pendingChemistryFocus, chemistryShowing])

  useEffect(() => {
    void window.stemma.workspace.current().then((info) => {
      if (info?.startSource) setRequestedSource(info.startSource)
      openRecentList(info?.root ?? null)
      startLayoutPractice(info?.sandbox === true)
      setProgressScope(info)
      breakpoints.setRoot(info?.root ?? null)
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
      // A replacement across the folder's files finishes there first.
      await replacementsSettled()
      const leaving = await settleBeforeLeaving()
      if (leaving === null || !(await confirmSamples())) return
      if (leaving.unsaved.length > 0) {
        alerts.publish(t('app.unsavedNotice', { files: leaving.unsaved.map(baseName).join(', ') }))
        return
      }
      let info: WorkspaceInfo | null | undefined
      try {
        info = await open()
      } catch (error) {
        notices.publish(t('sandbox.failed', { error: describeError(error) }))
        return
      }
      if (info === undefined) return
      // Left for good: the edits the user chose not to save go, rather than being saved as their tabs close.
      // Picking the folder open already leaves its tabs open, with the edits still to be saved.
      if ((info?.root ?? null) !== rootRef.current) {
        giveUp(leaving.discarded)
        editTrail.clear()
        clearPendingReveals()
        clearPdfReveals()
        resetSamples()
        setActivePath(null)
        setTaskSource(null)
      }
      folderChanged()
      resetOutput()
      resetBuilds()
      resetOwnFormulas()
      resetFunctions()
      resetFacts()
      leaveFolderForRecognizer()
      resetNotifications.publish()
      openRecentList(info?.root ?? null)
      // The dialogs' notes belong to the folder that was open.
      setExporting(null)
      setWordPath(null)
      setTemplating(null)
      setHistoryOf(undefined)
      startLayoutPractice(info?.sandbox === true)
      setProgressScope(info)
      breakpoints.setRoot(info?.root ?? null)
      setWorkspace(info)
    },
    []
  )

  // A folder opened from the manual's page leaves the page.
  useEffect(() => {
    if (workspace) {
      setManualAlone(false)
      setSettingsAlone(false)
    }
  }, [workspace])

  // The sandbox opens on its guide to itself, once the folder's tabs are there.
  useEffect(() => {
    if (workspace?.startFile) workspaceRef.current?.openFile(workspace.startFile)
  }, [workspace])

  // The unsaved edits are kept every few seconds, so that a crash does not lose them.
  useEffect(() => keepUnsavedEdits(() => rootRef.current), [])
  const workspaceRoot = workspace?.root ?? null
  const inSandbox = workspace?.sandbox === true
  // A folder that a crash closed offers back the edits it had not saved.
  useEffect(() => {
    if (!workspaceRoot || inSandbox) return
    let current = true
    void offerRecovery(
      workspaceRoot,
      (path) => workspaceRef.current?.openFile(path),
      () => current && rootRef.current === workspaceRoot
    )
    return () => {
      current = false
    }
  }, [workspaceRoot, inSandbox])

  const openFolder = useCallback(
    () => switchFolder(async () => (await window.stemma.workspace.pick()) ?? undefined),
    [switchFolder]
  )
  const openSandbox = useCallback(
    async (start?: 'guide' | 'learning-path') => {
      if (!inSandbox) return switchFolder(() => window.stemma.workspace.openSandbox(start))
      // Returning is navigation: keep tabs, edits, exercise facts and running tools.
      try {
        const info = await window.stemma.workspace.openSandbox(start)
        if (info.root !== rootRef.current || !info.startFile) return
        workspaceRef.current?.openFile(info.startFile)
        if (start !== 'learning-path') recordEvent('sandbox:home')
      } catch (error) {
        notices.publish(t('sandbox.failed', { error: describeError(error) }))
      }
    },
    [switchFolder, inSandbox]
  )
  /** Opens a recent folder here, or in a window of its own, which leaves this one as it is. */
  const openRecent = useCallback(
    (path: string, newWindow = false) => {
      if (newWindow) {
        void window.stemma.workspace.openRecent(path, true).catch((error: unknown) => {
          notices.publish(t('sandbox.failed', { error: describeError(error) }))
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
    const handle = (command: MenuCommand, file?: string): void => {
      const target = () => file ?? workspaceRef.current?.activeFile() ?? null
      switch (command) {
        case 'open-folder':
          void openFolder()
          break
        case 'open-sandbox':
          void openSandbox()
          break
        case 'sandbox-learning-path':
          void openSandbox('learning-path')
          break
        case 'reset-sandbox':
          void switchFolder(async () => (await window.stemma.workspace.resetSandbox()) ?? undefined)
          break
        case 'copy-sandbox':
          void copyPracticeFiles()
          break
        case 'export-word': {
          const path = target()
          if (path && isTextNote(path)) setWordPath(path)
          else notices.publish(t('word.onlyNotes'))
          break
        }
        case 'export-pdf': {
          const path = target()
          void prepareExport(path).then((ready) => {
            if (ready && path) setExporting(path)
          })
          break
        }
        case 'open-pdf-tools': {
          // A PDF or picture in front comes along.
          const active = workspaceRef.current?.activeFile() ?? null
          workspaceRef.current?.openPdfTools(active && isToolFile(active) ? [active] : [])
          break
        }
        case 'export-tex':
          void exportTex(target())
          break
        case 'export-tex-build':
          void exportTex(target(), { build: true })
          break
        case 'export-notebook':
          void exportNotebook(target())
          break
        case 'insert-template': {
          const path = noteTarget()
          if (path && fileKind(path) === 'markdown') setTemplating(path)
          else if (workspaceRef.current) notices.publish(t('templates.noNote'))
          break
        }
        case 'file-history':
          if (workspaceRef.current) setHistoryOf(target())
          break
        case 'show-chemistry':
          if (!workspaceRef.current) break
          if (!chemistrySearch.current) showPanel('chemistry')
          setPendingChemistryFocus(true)
          break
        case 'show-tablet': {
          const { layout, visible } = panelsRef.current
          showPanel('tablet')
          // A compact right bar only shows the button for expanding the view.
          if (sideOf(layout, 'tablet') === 'right' && barLimits(window.innerWidth, visible.left, true).rail) {
            setExpandedPanel('tablet')
          }
          break
        }
        case 'show-files':
        case 'show-outline':
        case 'show-links':
        case 'show-formulas':
        case 'show-constants':
        case 'show-functions':
        case 'show-variables':
        case 'show-problems':
        case 'show-timer':
        case 'show-tasks':
        case 'show-cards':
        case 'show-samples':
        case 'show-web':
          showPanel(command.slice('show-'.length) as ViewPanelId)
          break
        case 'add-task-here': {
          const root = rootRef.current
          const source = root && currentSource(root)
          if (source) {
            setTaskSource(source)
            showPanel('tasks')
          }
          break
        }
        case 'toggle-drafts':
          setBarVisible('right', !panelsRef.current.visible.right)
          break
        case 'save': {
          const path = target()
          // Formatting and spacing, if the settings ask for them, come before the file is written.
          if (path) void beforeSave(path).finally(() => void flushDocument(path))
          break
        }
        case 'format-code':
          if (menuLanguageOf(target()) === 'notebook') runEmbeddedCommand(activeTabRef.current, target(), 'lang:code:format')
          else formatCodeIn(target())
          break
        case 'cjk-spacing': {
          const path = noteTarget()
          if (!path) break
          if (fileKind(path) !== 'markdown') {
            notices.publish(t('cjkSpacing.notNote'))
            break
          }
          editDocument(path, (state) => cjkSpacingChange(state))
          break
        }
        case 'look-up':
        case 'show-synonyms':
        case 'read-aloud': {
          // The Markdown draft when it is in front, as for the other commands on the note.
          const path = noteTarget()
          const view = path ? editorViewAt(path) : undefined
          if (command === 'read-aloud' && isReading()) {
            stopReading()
            break
          }
          if (!view) {
            notices.publish(t('dict.noEditor'))
            break
          }
          if (command === 'read-aloud') {
            void startReading(view).then((result) => {
              if (result === 'nothing') notices.publish(t('readAloud.nothing'))
              else if (result === 'no-voice') notices.publish(t('readAloud.noVoice'))
            })
            break
          }
          if (!(command === 'look-up' ? lookUpWord(view) : showDictionaryCard(view))) notices.publish(t('dict.noWord'))
          break
        }
        case 'save-all':
          void flushAllDocuments().then((unsaved) => {
            if (unsaved.length > 0) alerts.publish(t('app.unsavedNotice', { files: unsaved.map(baseName).join(', ') }))
          })
          break
        case 'toggle-sidebar':
          setBarVisible('left', !panelsRef.current.visible.left)
          break
        case 'open-view': {
          const path = workspaceRef.current?.activeFile()
          if (path) workspaceRef.current?.openView(path, { from: activeTabRef.current ?? undefined })
          break
        }
        case 'settings':
          if (workspaceRef.current) workspaceRef.current.openSettings()
          else openSettingsAt(localStorage.getItem(SETTINGS_CATEGORY_KEY) ?? 'general')
          break
        case 'about':
          setShowingAbout(true)
          break
        case 'check-environment':
          openSettingsAt('general', ENVIRONMENT_CHECK_ID)
          break
        case 'reset-exercises':
          setResettingExercises(true)
          break
        case 'quick-open':
          setPalette(null)
          setSearching('all')
          break
        case 'command-palette':
          setSearching(null)
          paletteReturn.current = null
          setPalette('')
          break
        case 'search-contents':
          setSearching(file ? { folder: file } : 'contents')
          break
        case 'replace-in-files':
          setSearching('replace')
          break
        case 'run':
        case 'check': {
          const path = target()
          // F5 in a notebook runs the selected cell, as the Jupyter menu's Run Cell does.
          if (command === 'run' && menuLanguageOf(path) === 'notebook' && notebookCommand('run', activeTabRef.current, path)) break
          runActive(path, command)
          break
        }
        case 'stop-run': {
          const path = workspaceRef.current?.activeFile() ?? null
          if (menuLanguageOf(path) === 'notebook') notebookCommand('interrupt', activeTabRef.current, path)
          if (getOutput().view !== 'samples' || !stopSamples()) stopRun()
          break
        }
        case 'toggle-output':
          toggleOutput()
          break
        case 'new-terminal':
          // A terminal opens in the open folder, in the panel that only a folder has.
          if (workspaceRef.current) void newTerminal(file)
          break
        case 'toggle-terminal': {
          if (!workspaceRef.current) break
          const { open, view } = getOutput()
          if (open && view === 'terminal') setOutputOpen(false)
          else showTerminal()
          break
        }
        case 'new-file':
          // The name is typed in the file tree, so make sure it is showing.
          showPanel('files')
          setPendingNewFile(true)
          break
        case 'evaluate-math': {
          const path = noteTarget()
          if (!path) break
          mathFeedback(path, (notify) => workOut(path, notify, describeResult), () => openSettingsAt('math', 'value-scope'))
          break
        }
        case 'toggle-sigfigs': {
          const path = noteTarget()
          if (!path || fileKind(path) !== 'markdown') break
          editDocument(path, (state) => {
            const text = state.doc.toString()
            const on = !countsSignificantFigures(text)
            toasts.publish(t(on ? 'sigfigs.on' : 'sigfigs.off'))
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
        case 'symbolic-analyze':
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
          mathFeedback(path, (notify) => runSymbolic(command.slice('symbolic-'.length) as SymbolicCommand, path, notify))
          break
        }
        case 'cayley-table': {
          const path = noteTarget()
          if (!path || fileKind(path) !== 'markdown') break
          editDocument(path, (state) => {
            const { change, problem } = cayleyAtCursor(state)
            if (problem) notices.publish(t(`cayley.${problem}`))
            return change
          })
          break
        }
        case 'plot-math': {
          const path = noteTarget()
          // A plot block belongs in a note, never in code.
          if (!path || fileKind(path) !== 'markdown') {
            if (workspaceRef.current) notices.publish(t('plot.notNote'))
            break
          }
          editDocument(path, (state) => {
            const { change, problem } = plotAtCursor(state)
            if (problem) notices.publish(t('plot.nothing'))
            return change
          })
          break
        }
        case 'ocr-screenshot':
        case 'ocr-clipboard':
        case 'ocr-open': {
          // Into the Markdown draft while it has the focus, else the last note or LaTeX file in front.
          const target = draftIsInFront() ? MARKDOWN_DRAFT_PATH : mathTarget()
          const kind = command === 'ocr-screenshot' ? 'screenshot' : command === 'ocr-clipboard' ? 'clipboard' : 'empty'
          recognizeFormula({ kind }, target)
          break
        }
        case 'clip-web-page':
          if (!clipFrontTab()) notices.publish(t('clip.noTab'))
          break
        case 'copy-to-draft': {
          const path = workspaceRef.current?.activeFile()
          if (!path || !isTextNote(path)) break
          const state = editorViewAt(path)?.state
          if (!state) break
          const selected = state.selection.ranges
            .filter((range) => !range.empty)
            .map((range) => state.sliceDoc(range.from, range.to))
            .join('\n\n')
          if (selected.trim() === '') break
          showPanel(draftPanel('markdown'))
          void appendToMarkdownDraft(selected, path)
          break
        }
        case 'open-manual':
          openManual()
          break
        case 'navigate-back':
          goBack()
          break
        case 'navigate-last-edit':
          void goToLastEdit()
          break
        case 'navigate-forward':
          goForward()
          break
        case 'docs-open': {
          // View > Documentation always opens the offline panel, even from a sandbox note.
          const path = workspaceRef.current?.activeFile() ?? null
          const language = menuLanguageOf(path)
          if (language === 'python' || language === 'notebook' || language === 'cpp' || language === 'c' || language === 'java') {
            languageCommand(command, { path, tabId: activeTabRef.current, root: workspaceRootRef.current })
          } else openDocs()
          break
        }
        case 'new-browser-tab':
          workspaceRef.current?.openBrowser()
          break
        case 'formulas':
          showPanel('formulas')
          setPendingFormulaFocus(true)
          break
        default: {
          // A draft's key shows its tab, or hides the bar if the tab is showing already.
          const draft = command.startsWith('show-draft-') ? command.slice('show-draft-'.length) : null
          if (isDraftId(draft) && DRAFT_TABS.some(({ id }) => id === draft)) {
            showPanel(draftPanel(draft), { toggle: true, focus: true })
            break
          }
          // The menu for the language of the file in front, and its documentation.
          if (command.startsWith('lang:') || command === 'docs-lookup') {
            const active = target()
            if (command.startsWith('lang:code:')) {
              runEmbeddedCommand(activeTabRef.current, active, command)
              break
            }
            // The Markdown menu's formatting, headings and tables go to the draft while it has the focus.
            const toDraft = /^lang:(insert|table):/.test(command) && menuLanguageOf(active) === 'markdown' && draftIsInFront()
            languageCommand(command, {
              path: toDraft ? MARKDOWN_DRAFT_PATH : active,
              tabId: file ? workspaceRef.current?.tabOf(file) ?? null : activeTabRef.current,
              root: workspaceRootRef.current
            })
          }
        }
      }
    }
    // The menu bar's commands, and the same commands from the editor's context menu.
    const counted = (command: MenuCommand): void => {
      recordCommand(command)
      handle(command)
    }
    // Chromium can delete the previous word before a native menu accelerator sees Backspace.
    // Take this combination before any focused editor (including a scratchpad) can handle it.
    const lastEditKey = (event: KeyboardEvent): void => {
      const mac = window.stemma.platform === 'darwin'
      if (event.key !== 'Backspace' || !event.shiftKey || event.altKey || event.isComposing) return
      if (mac ? !event.metaKey || event.ctrlKey : !event.ctrlKey || event.metaKey) return
      if (event.target instanceof Element && event.target.closest('.settings-key-field')) return
      event.preventDefault()
      event.stopPropagation()
      counted('navigate-last-edit')
    }
    window.addEventListener('keydown', lastEditKey, true)
    const stops = [
      () => window.removeEventListener('keydown', lastEditKey, true),
      window.stemma.onMenuCommand(counted),
      pageCommands.subscribe(counted),
      showDraft.subscribe((draft) => showPanel(draftPanel(draft), { focus: true })),
      fileCommands.subscribe(({ command, path }) => {
        recordCommand(command, path)
        handle(command, path)
      })
    ]
    return () => stops.forEach((stop) => stop())
  }, [openFolder, openManual, openSettingsAt, showPanel, setBarVisible, openSandbox, switchFolder])

  useEffect(() => window.stemma.onBeforeClose(async () => (await confirmSamples()) ? settleBeforeClosing() : null), [])

  // What the exercises of the sandbox check: the shortcuts pressed, the files, the settings.
  useEffect(() => watchExercises(), [])

  // Edits not saved yet are saved soon once saving by itself is turned on.
  useEffect(() => {
    let autoSave = getSettings().autoSave
    return subscribeSettings(() => {
      if (getSettings().autoSave === autoSave) return
      autoSave = getSettings().autoSave
      autoSaveChanged()
    })
  }, [])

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

  /** Draws a panel of a side bar that is not a draft. */
  const renderView = (panel: ViewPanelId, active: boolean): ReactNode => {
    if (!workspace) return null
    switch (panel) {
      case 'files':
        return (
          <FileTree
            ref={treeRef}
            root={workspace.root}
            activePath={activePath}
            onOpenFile={(path, openIn) => void navigateInTurn(path, undefined, openIn)}
          />
        )
      case 'outline':
        return (
          <OutlinePanel
            key={workspace.root}
            active={active}
            activePath={activePath}
            onOpenFile={jumpTo}
            onOpenBeside={(path, target) => workspaceRef.current?.openView(path, { target, reuse: true })}
          />
        )
      case 'links':
        return <LinksPanel key={workspace.root} active={active} activePath={activePath} onOpenFile={jumpTo} />
      case 'formulas':
        return (
          <FormulaPanel
            ref={formulaRef}
            active={active}
            key={workspace.root}
            activePath={activePath}
            onOpenFile={(path, line) => jumpTo(path, { line })}
          />
        )
      case 'constants':
        return <ConstantPanel activePath={activePath} />
      case 'chemistry':
        return active ? <ChemistryPanel onOpenTable={() => workspaceRef.current?.openPeriodicTable()} /> : null
      case 'functions':
        return <FunctionPanel key={workspace.root} active={active} activePath={activePath} onOpenFile={jumpTo} />
      case 'variables':
        return <VariablesPanel key={workspace.root} active={active} activePath={activePath} onOpenFile={jumpTo} />
      case 'problems':
        return (
          <ProblemsPanel
            key={workspace.root}
            activePath={activePath}
            onOpenFile={jumpTo}
            onOpenSettings={() => workspaceRef.current?.openSettings()}
          />
        )
      case 'cards':
        return <CardsPanel key={workspace.root} active={active} root={workspace.root} draft={cardDraft} tab={activeTabId}
          openTab={(request) => {
            setExpandedPanel(null)
            workspaceRef.current?.openStudy(request)
          }} />
      case 'timer':
        return <TimerPanel active={active} />
      case 'tasks':
        return <TasksPanel key={workspace.root} active={active} workspace={workspace} source={taskSource} onSource={setTaskSource} />
      case 'samples':
        return <SamplesPanel active={active} path={activePath} />
      case 'tablet':
        return <div className="ipad-slot" ref={setTabletSlot} />
      case 'web':
        return <WebPanelSlot active={active} />
    }
  }

  return (
    <div className="app">
      {showingAbout && <AboutDialog onClose={() => setShowingAbout(false)} />}
      {resettingExercises && <ExerciseResetDialog onClose={() => setResettingExercises(false)} />}
      <TitleBar
        title={workspace?.name ?? null}
        onLeaveSandbox={workspace?.sandbox ? () => void leaveSandbox() : undefined}
        sidebarVisible={sidebarVisible}
        onToggleSidebar={() => setBarVisible('left', !sidebarVisible)}
        draftsVisible={workspace ? panels.visible.right : undefined}
        onToggleDrafts={() => setBarVisible('right', !panels.visible.right)}
        onOpenSettings={workspace ? () => workspaceRef.current?.openSettings() : undefined}
        onSearch={
          workspace
            ? () => {
                // The same as Cmd+P, for the sandbox's exercises.
                recordCommand('quick-open')
                setSearching('all')
              }
            : undefined
        }
      />
      {palette !== null && (
        <CommandPalette
          // The menus of another folder are another list.
          key={`palette:${workspace?.root ?? ''}`}
          hasFolder={!!workspace}
          activePath={workspace ? activePath : null}
          initialQuery={palette}
          returnFocus={paletteReturn.current}
          onClose={() => {
            paletteReturn.current = null
            setPalette(null)
          }}
          onOpenManual={(request) => openManual(request)}
          onOpenFile={jumpTo}
        />
      )}
      {workspace && searching && (
        <QuickOpen
          // Results belong to one folder; a new folder starts a new search.
          key={`${workspace.root}\n${JSON.stringify(searching)}`}
          folder={typeof searching === 'object' ? searching.folder : undefined}
          contents={searching === 'contents' || typeof searching === 'object'}
          replace={searching === 'replace'}
          onClose={() => setSearching(null)}
          onOpenFile={jumpTo}
          onOpenSettings={() => workspaceRef.current?.openSettings()}
          onSwitchToPalette={(query, returnFocus) => {
            paletteReturn.current = returnFocus
            setSearching(null)
            setPalette(query)
          }}
        />
      )}
      {workspace && templating && (
        <TemplatePicker key={`templates:${workspace.root}`} path={templating} onClose={() => setTemplating(null)} />
      )}
      {workspace && <VersionDialog key={`versions:${workspace.root}`} />}
      {workspace && historyOf !== undefined && (
        <HistoryDialog
          key={`history:${workspace.root}`}
          path={historyOf}
          onClose={() => setHistoryOf(undefined)}
          onOpenFile={(path) => workspaceRef.current?.openFile(path)}
        />
      )}
      {workspace && wordPath && (
        <WordDialog key={wordPath} path={wordPath} onClose={() => setWordPath(null)} onJump={(line) => {
          recordEvent('word-review')
          setWordPath(null)
          jumpTo(wordPath, { line })
        }} onExport={async (options) => {
          if (!(await prepareExport(wordPath, true))) return
          try {
            const result = await window.stemma.word.exportNote(wordPath, options)
            if (!result) return
            const file = baseName(result.path.replace(/\\/g, '/'))
            setWordPath(null)
            if (result.warnings) notices.publish(t('word.warnings', { file, count: String(result.warnings) }))
            else toasts.publish(t('export.done', { file }))
          } catch (error) {
            notices.publish(t('export.failed', { file: baseName(wordPath), reason: describeError(error) }))
          }
        }} />
      )}
      {workspace && exporting && (
        <PdfExportDialog
          path={exporting}
          onCancel={closeExport}
          onShowProblems={() => {
            setExporting(null)
            showCurrentFileProblems()
            showPanel('problems')
          }}
          onExport={(options) => {
            setExporting(null)
            void exportPdf(exporting, options).then((result) => {
              if (!result) return
              recordEvent('pdf-exported')
              if (options.header.includes('{title}')) recordEvent('pdf-title-header')
              if (result.problems) {
                recordEvent('homework-exported')
                setHandIn({ file: baseName(result.path.replace(/\\/g, '/')), problems: result.problems })
              }
              if (result.inWorkspace && options.openAfter) workspaceRef.current?.openFile(result.inWorkspace)
            })
          }}
        />
      )}
      {handIn && <ProblemPagesDialog file={handIn.file} problems={handIn.problems} onClose={closeHandIn} />}
      {ready && !workspace && manualAlone && (
        <main className="manual-standalone">
          <ManualView onClose={() => setManualAlone(false)} />
        </main>
      )}
      {ready && !workspace && settingsAlone && !manualAlone && (
        <main className="settings-standalone">
          <div className="settings-standalone-bar">
            <button type="button" className="manual-back" onClick={() => setSettingsAlone(false)}>
              {t('manual.back')}
            </button>
          </div>
          <SettingsPanel />
        </main>
      )}
      {ready && !workspace && !manualAlone && !settingsAlone && (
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
          <WelcomeGuide onOpenSettings={(page) => openSettingsAt(page)} onOpenSandbox={() => void openSandbox('learning-path')} />
          <RecentFolders onOpen={(path, newWindow) => void openRecent(path, newWindow)} />
        </main>
      )}
      {workspace && (
        <ChemistryProvider sidebarOpen={chemistryShowing} search={chemistrySearch}>
          <div className="body" data-expanded={expanded || undefined}>
            <SideBar
              side="left"
              panels={panels}
              hidden={!sidebarVisible}
              width={sidebarWidth}
              root={workspace.root}
              activePath={activePath}
              renderView={renderView}
            />
            {sidebarVisible && <SidebarResizer max={limits.leftMax} width={sidebarWidth} onChange={setSidebarWidth} />}
            <main className="main" inert={expanded} style={expanded ? { marginRight: normalRight } : undefined}>
              <Workspace
                key={workspace.root}
                ref={workspaceRef}
                root={workspace.root}
                onActiveFileChange={followActiveTab}
              />
              <OutputPanel onOpenFile={jumpTo} />
            </main>
            {panels.visible.right && !expanded && !compact && <SidebarResizer width={rightWidth} max={rightMax} onChange={setRightWidth} side="right" usual={rightUsualWidth} />}
            {(panels.visible.right || rightShown) && (
              <SideBar
                side="right"
                panels={panels}
                hidden={!panels.visible.right}
                width={expanded ? viewport - (sidebarVisible ? sidebarWidth : 0) : normalRight}
                expanded={expanded}
                compact={compact}
                onExpand={canExpand || expanded ? () => setExpandedPanel(expanded ? null : rightPanel) : undefined}
                root={workspace.root}
                activePath={activePath}
                renderView={renderView}
              />
            )}
            <WebLayer present={!isHidden(panels.layout, 'web')} onShow={() => showPanel('web')} />
          </div>
        </ChemistryProvider>
      )}
      <StatusBar
        activePath={workspace ? activePath : null}
        onOpenManual={() => openManual()}
        onOpenAt={jumpTo}
        onOpenProblems={() => {
          showCurrentFileProblems()
          showPanel('problems')
        }}
        onOpenTimer={
          workspace
            ? (kind) => {
                showTimerKind(kind)
                showPanel('timer')
              }
            : undefined
        }
      />
      <DocstringDialog />
      <CommandPromptDialog />
      <SymbolPicker />
      {workspace && <IpadBoard key={workspace.root} activePath={activePath} active={panels.showing('tablet')} slot={tabletSlot} />}
      {workspace && <PictureTapeDialog key={'picture-tape:' + workspace.root}/>}
      {workspace && <ImageEditDialog key={'image-edit:' + workspace.root} />}
      <FormulaOcrDialog />
    </div>
  )
}
