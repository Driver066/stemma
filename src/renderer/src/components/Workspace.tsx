import { DockviewReact, positionToDirection, themeDark, themeLight } from 'dockview-react'
import type { DockviewApi, DockviewDidDropEvent, DockviewReadyEvent, IDockviewPanel } from 'dockview-react'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { baseName, isSameOrInside, pathAfterMove } from '../../../shared/paths'
import { forgetMode, moveMode } from '../editor/modes'
import { editTrail } from '../navigation/editTrail'
import { navigationHistory } from '../navigation/navigate'
import { NavButtons } from './NavButtons'
import { documentInPanel, focusedEditorAt, revealInDocument, revealInPanel, setStartingView } from '../editor/registry'
import type { RevealTarget } from '../editor/registry'
import { WORKSPACE_PATH_TYPE } from '../editor/attachments'
import { recordLink } from '../exercises/facts'
import { getSettings } from '../settings'
import type { TabsHandle } from '../fileOps'
import { useDarkTheme } from '../theme'
import { t, useLocale } from '../i18n'
import { EditorPanel } from './EditorPanel'
import { showActions } from '../actions'
import { openBrowserTab } from '../browser/tabs'
import { openPath } from '../fileOps'
import { pageCommands } from '../pageCommands'
import { closedTabs, EditorTab, type ClosedTab } from './EditorTab'
import { ModeButton } from './ModeButton'
import { ImagePanel, PdfPanel, viewerFor } from './FileViewers'
import { NotebookPanel, setNotebookWorkspace } from '../notebook/NotebookPanel'
import { SettingsPanel } from './SettingsPanel'
import { DocsPanel } from './DocsPanel'
import { BrowserPanel } from './BrowserPanel'
import { StudyContext, StudyTab } from '../cards/StudyTab'
import type { StudyRequest } from '../cards/Study'
import { ManualPanel } from './ManualView'
import { PeriodicTablePanel } from './ChemistryPanel'
import { StructurePanel } from '../chemistry/StructurePanel'
import { DrawingPanel } from '../drawing/DrawingPanel'
import { PdfToolsPanel } from '../pdfTools/PdfToolsPanel'
import { forgetToolbox } from '../pdfTools/open'

export interface WorkspaceHandle extends TabsHandle {
  /** The path of the file in the active tab, if any. */
  activeFile(): string | null
  /** Opens the settings in a tab, or brings that tab to the front. */
  openSettings(): void
  /** Opens the documentation in a tab, or brings that tab to the front. */
  openDocs(): void
  /** Opens the manual in a tab, or brings that tab to the front. */
  openManual(): void
  openStudy(request: StudyRequest): void
  /** Opens the periodic table in a tab, or brings that tab to the front. */
  openPeriodicTable(): void
  /** Opens an address, or the home page, in a new browser tab. */
  openBrowser(url?: string, request?: string | null): void
  /**
   * Opens the PDF toolbox: with files, in a new toolbox tab that has them;
   * without, the toolbox tab there is, or a new one.
   */
  openPdfTools(paths?: string[]): void
}

interface WorkspaceProps {
  /** Absolute path of the workspace, used to keep one saved layout per folder. */
  root: string
  /** The file in the active tab, and the tab's id. */
  onActiveFileChange(path: string | null, tabId: string | null): void
}

const components = {
  editor: EditorPanel,
  settings: SettingsPanel,
  docs: DocsPanel,
  image: ImagePanel,
  pdf: PdfPanel,
  notebook: NotebookPanel,
  browser: BrowserPanel,
  manual: ManualPanel,
  study: StudyTab,
  periodic: PeriodicTablePanel,
  structure: StructurePanel,
  drawing: DrawingPanel,
  pdfTools: PdfToolsPanel
}

/** Also known to EditorTab, which names the tab. */
const SETTINGS_TAB_ID = 'settings'
const DOCS_TAB_ID = 'docs'
const MANUAL_TAB_ID = 'manual'
const PERIODIC_TAB_ID = 'periodic-table'

/** The path of the file a panel shows. */
function pathOf(panel: { params?: unknown }): string | null {
  const path = (panel.params as { path?: unknown } | undefined)?.path
  return typeof path === 'string' ? path : null
}

function layoutKey(root: string): string {
  return `stemma.layout:${root}`
}

function Watermark() {
  useLocale()
  return (
    <div className="watermark">
      <p>{t('workspace.emptyTitle')}</p>
      <p className="muted">{t('workspace.emptyHint')}</p>
    </div>
  )
}

export const Workspace = forwardRef<WorkspaceHandle, WorkspaceProps>(function Workspace(
  { root, onActiveFileChange },
  ref
) {
  setNotebookWorkspace(root)
  const locale = useLocale()
  const dockRef = useRef<HTMLDivElement>(null)
  const apiRef = useRef<DockviewApi | null>(null)
  const disposers = useRef<Array<() => void>>([])
  const dark = useDarkTheme()
  const [study, setStudy] = useState<StudyRequest>()
  const closed = useRef<ClosedTab[]>([])

  const saveLayout = useRef<() => void>(() => undefined)

  const activeFile = useCallback((): string | null => {
    const panel = apiRef.current?.activePanel
    return panel ? pathOf(panel) : null
  }, [])

  /**
   * The tab to bring to the front for `path`, of the tabs that show it: the
   * active one, else the one whose editor had the focus last.
   */
  const panelFor = useCallback((path: string): IDockviewPanel | undefined => {
    const api = apiRef.current
    if (!api) return undefined
    const active = api.activePanel
    if (active && pathOf(active) === path) return active
    const focusedId = focusedEditorAt(path)?.panelId
    const focused = focusedId === undefined ? undefined : api.getPanel(focusedId)
    if (focused && pathOf(focused) === path) return focused
    return api.panels.find((panel) => pathOf(panel) === path)
  }, [])

  /** Shows `target` in the tab `panel` of `path`, or in the file's editor if the tab has none of its own. */
  const revealIn = (panel: IDockviewPanel, path: string, target: RevealTarget): void => {
    if (documentInPanel(panel.id)) revealInPanel(panel.id, target)
    else revealInDocument(path, target)
  }

  /** A tab bar supplies an insertion index. The body of a pane supplies a split direction or center. */
  const openDroppedFile = (path: string, { group, position, index }: DockviewDidDropEvent): void => {
    const api = apiRef.current
    if (!api) return
    const component = viewerFor(path) ?? 'editor'
    const local = group?.panels.find((panel) => pathOf(panel) === path)
    const existing = local ?? panelFor(path)
    const onTabBar = index !== undefined
    const split = position !== 'center'
    // The tab strip moves existing tabs. In the pane itself, text editors can
    // share the same file across groups, while other viewers keep a single tab.
    if (existing && group && (onTabBar || component !== 'editor' || (local && !split))) {
      const at = group.panels.indexOf(existing)
      if (!local || split || (onTabBar && index !== at && index !== at + 1)) {
        existing.api.moveTo({ group, position, index })
      }
      existing.api.setActive()
    } else {
      const id = crypto.randomUUID()
      if (existing) setStartingView(id, existing.id)
      api.addPanel({
        id,
        component,
        title: baseName(path),
        params: { path },
        position: group ? { referenceGroup: group, direction: positionToDirection(position), index } : undefined
      })
    }
    if (group && !onTabBar) recordLink(split ? 'tree:split' : 'tree:tab', path)
  }

  useImperativeHandle(
    ref,
    () => ({
      openFile(path, target, awayFrom) {
        const api = apiRef.current
        if (!api) return
        const existing = panelFor(path)
        if (existing) {
          existing.api.setActive()
          if (target) revealIn(existing, path, target)
          return
        }
        if (target) revealInDocument(path, target)
        const away = awayFrom === undefined ? undefined : api.panels.find((panel) => pathOf(panel) === awayFrom)
        const other = away && api.groups.find((group) => group !== away.group)
        api.addPanel({
          // Not the path: a panel keeps its id when its file is renamed.
          id: crypto.randomUUID(),
          component: viewerFor(path) ?? 'editor',
          title: baseName(path),
          params: { path },
          position: other
            ? { referenceGroup: other }
            : away
              ? { referenceGroup: away.group, direction: 'left' }
              : undefined
        })
      },
      openBeside(path, beside) {
        const api = apiRef.current
        if (!api) return
        const reference = api.panels.find((panel) => pathOf(panel) === beside)
        const existing = api.panels.find((panel) => pathOf(panel) === path)
        if (existing) {
          // Brought to the front of its group, should another tab hide it.
          if (existing.group.activePanel === existing) return
          existing.api.setActive()
          // The source keeps the keyboard if they are side by side.
          if (reference && reference.group !== existing.group) reference.api.setActive()
          return
        }
        api.addPanel({
          id: crypto.randomUUID(),
          component: viewerFor(path) ?? 'editor',
          title: baseName(path),
          params: { path },
          position: reference ? { referenceGroup: reference.group, direction: 'right' } : undefined,
          inactive: true
        })
      },
      openView(path, { target, reuse = false, from } = {}) {
        const api = apiRef.current
        if (!api) return
        const given = from === undefined ? undefined : api.getPanel(from)
        const reference = given && pathOf(given) === path ? given : panelFor(path)
        // Only text has a second view: an editor follows another editor.
        if (!reference || (viewerFor(path) ?? 'editor') !== 'editor') {
          this.openFile(path, target, undefined)
          return
        }
        if (reuse) {
          const other = api.panels.find((panel) => pathOf(panel) === path && panel.group !== reference.group)
          if (other) {
            other.api.setActive()
            if (target) revealIn(other, path, target)
            return
          }
        }
        const id = crypto.randomUUID()
        if (target) revealInPanel(id, target)
        else setStartingView(id, reference.id)
        api.addPanel({
          id,
          component: 'editor',
          title: baseName(path),
          params: { path },
          position: { referenceGroup: reference.group, direction: 'right' }
        })
      },
      activeFile,
      openSettings() {
        const api = apiRef.current
        if (!api) return
        const existing = api.getPanel(SETTINGS_TAB_ID)
        if (existing) existing.api.setActive()
        else api.addPanel({ id: SETTINGS_TAB_ID, component: 'settings', title: t('settings.title') })
      },
      openDocs() {
        const api = apiRef.current
        if (!api) return
        const existing = api.getPanel(DOCS_TAB_ID)
        if (existing) existing.api.setActive()
        else api.addPanel({ id: DOCS_TAB_ID, component: 'docs', title: t('docs.title') })
      },
      openManual() {
        const api = apiRef.current
        if (!api) return
        const existing = api.getPanel(MANUAL_TAB_ID)
        if (existing) existing.api.setActive()
        else api.addPanel({ id: MANUAL_TAB_ID, component: 'manual', title: t('manual.title') })
      },
      openStudy(request) {
        const api = apiRef.current
        if (!api) return
        setStudy(request)
        const existing = api.getPanel('study')
        if (existing) existing.api.setActive()
        else api.addPanel({ id: 'study', component: 'study', title: t('cards.tab'), renderer: 'always' })
      },
      openPeriodicTable() {
        const api = apiRef.current
        if (!api) return
        const existing = api.getPanel(PERIODIC_TAB_ID)
        if (existing) existing.api.setActive()
        else api.addPanel({ id: PERIODIC_TAB_ID, component: 'periodic', title: t('chem.periodicTable') })
      },
      openBrowser(url, request) {
        const api = apiRef.current
        if (!api) return
        const active = api.activePanel
        api.addPanel({
          id: crypto.randomUUID(),
          component: 'browser',
          title: t('browser.newTab'),
          params: { url: url ?? '', ...(request ? { request } : {}) },
          // A page that is taken out of the document loads again, so the
          // page stays in the document while another tab is in front.
          renderer: 'always',
          position: active ? { referenceGroup: active.group } : undefined
        })
      },
      openPdfTools(paths = []) {
        const api = apiRef.current
        if (!api) return
        const existing = api.panels.find((panel) => panel.api.component === 'pdfTools')
        if (existing && paths.length === 0) {
          existing.api.setActive()
          return
        }
        const active = api.activePanel
        api.addPanel({
          id: `pdf-tools-${crypto.randomUUID()}`,
          component: 'pdfTools',
          title: paths.length === 1 ? `${t('pdfTools.title')} · ${baseName(paths[0])}` : t('pdfTools.title'),
          params: { sources: paths },
          position: active ? { referenceGroup: active.group } : undefined
        })
      },
      activeTab() {
        const panel = apiRef.current?.activePanel
        return panel ? { id: panel.id, path: pathOf(panel), component: panel.api.component } : null
      },
      tabOf(path) {
        return panelFor(path)?.id ?? null
      },
      showInTab(tabId, path, target) {
        const api = apiRef.current
        if (!api) return null
        const existing = panelFor(path)
        if (existing) {
          existing.api.setActive()
          if (target) revealIn(existing, path, target)
          return existing.id
        }
        const old = api.getPanel(tabId)
        const id = crypto.randomUUID()
        const component = viewerFor(path) ?? 'editor'
        // Only an editor of text knows its tab; a notebook takes the place by its path.
        if (target) {
          if (component === 'editor') revealInPanel(id, target)
          else revealInDocument(path, target)
        }
        const panel = { id, component, title: baseName(path), params: { path } }
        if (!old || pathOf(old) === null) {
          // A tab that shows no file, such as the settings, stays: the file gets a tab of its own beside it.
          api.addPanel({ ...panel, position: old ? { referenceGroup: old.group } : undefined })
          return id
        }
        // A new tab in the old one's place: the old file's editor closes, saving what is left.
        // Keep an override when navigating within one kind of document.
        // Notebook and note tabs have independent defaults and read-only rules.
        if ((old.api.component === 'notebook') === (component === 'notebook')) moveMode(old.id, id)
        navigationHistory.moveTab(old.id, id)
        api.addPanel({ ...panel, position: { referenceGroup: old.group, index: old.group.panels.indexOf(old) } })
        old.api.close()
        return id
      },
      movePath(from, to) {
        for (const tab of closed.current) {
          if ('path' in tab) tab.path = pathAfterMove(tab.path, from, to) ?? tab.path
        }
        navigationHistory.movePath(from, to)
        editTrail.movePath(from, to)
        for (const panel of apiRef.current?.panels ?? []) {
          const current = pathOf(panel)
          const moved = current === null ? null : pathAfterMove(current, from, to)
          if (moved !== null) panel.api.updateParameters({ path: moved })
        }
        onActiveFileChange(activeFile(), apiRef.current?.activePanel?.id ?? null)
        saveLayout.current()
      },
      closePath(path) {
        editTrail.forget(path)
        for (const panel of [...(apiRef.current?.panels ?? [])]) {
          const current = pathOf(panel)
          if (current !== null && isSameOrInside(current, path)) panel.api.close()
        }
      }
    }),
    [activeFile, onActiveFileChange, panelFor]
  )

  const onReady = (event: DockviewReadyEvent): void => {
    const api = event.api
    apiRef.current = api

    // Restore the arrangement of tabs and splits from the last session.
    const saved = localStorage.getItem(layoutKey(root))
    if (saved) {
      try {
        api.fromJSON(JSON.parse(saved))
      } catch {
        localStorage.removeItem(layoutKey(root))
        api.clear()
      }
    }
    // The layout keeps the title the settings tab had in the language of then.
    api.getPanel(SETTINGS_TAB_ID)?.api.setTitle(t('settings.title'))

    let saveTimer: ReturnType<typeof setTimeout> | undefined
    saveLayout.current = () => {
      clearTimeout(saveTimer)
      saveTimer = setTimeout(() => {
        localStorage.setItem(layoutKey(root), JSON.stringify(api.toJSON()))
      }, 300)
    }
    const layoutSubscription = api.onDidLayoutChange(() => saveLayout.current())
    const activeSubscription = api.onDidActivePanelChange(() => onActiveFileChange(activeFile(), api.activePanel?.id ?? null))
    // A closed tab's editing mode is not kept.
    const removeSubscription = api.onDidRemovePanel((panel) => {
      forgetMode(panel.id)
      navigationHistory.forgetTab(panel.id)
      forgetToolbox(panel.id)
    })
    onActiveFileChange(activeFile(), api.activePanel?.id ?? null)

    const carriesPath = (event: DragEvent | PointerEvent): event is DragEvent =>
      event instanceof DragEvent && (event.dataTransfer?.types.includes(WORKSPACE_PATH_TYPE) ?? false)
    // The PDF toolbox has its own drop target for inserting pages.
    const opensInPane = (event: DragEvent): boolean =>
      getSettings().openOnFileDrop && !(event.target instanceof Element && event.target.closest('.pdf-toolbox-pages'))
    const dragSubscription = api.onUnhandledDragOver((event) => {
      const native = event.nativeEvent
      if (!carriesPath(native)) return
      if (
        event.target === 'tab' || event.target === 'header_space' || api.totalPanels === 0 ||
        (event.target === 'content' && opensInPane(native))
      ) {
        event.accept()
        if (native.dataTransfer) native.dataTransfer.dropEffect = 'copy'
      }
    })
    // CodeMirror sees the drop before it bubbles to Dockview. Prevent both link
    // insertion and the plain-text fallback in every editor, including table cells.
    const dock = dockRef.current
    const captureDrop = (event: DragEvent): void => {
      if (carriesPath(event) && opensInPane(event)) event.preventDefault()
    }
    dock?.addEventListener('drop', captureDrop, true)
    const dropSubscription = api.onDidDrop((event) => {
      const native = event.nativeEvent
      if (!carriesPath(native)) return
      const path = native.dataTransfer?.getData(WORKSPACE_PATH_TYPE)
      if (path) openDroppedFile(path, event)
    })

    // Only user closes go on the stack. Replacing a tab on navigation and
    // removing a file from disk also remove panels from Dockview.
    const remember = closedTabs.subscribe((tab) => {
      closed.current.push(tab)
      if (closed.current.length > 30) closed.current.shift()
    })
    const reopen = async (): Promise<void> => {
      while (closed.current.length) {
        const last = closed.current.pop()!
        if ('url' in last) {
          openBrowserTab(last.url)
          return
        }
        if ((await window.stemma.fs.mtime(last.path)) !== null && apiRef.current === api) {
          openPath(last.path)
          return
        }
      }
    }
    const barMenu = (event: MouseEvent): void => {
      const target = event.target as Element
      if (!target.closest('.workspace .dv-tabs-and-actions-container, .workspace .watermark') || target.closest('.dv-tab, button, input')) return
      void showActions(event, [
        { label: t('menu.newFile'), run: () => pageCommands.publish('new-file') },
        { label: t('menu.newBrowserTab'), run: () => pageCommands.publish('new-browser-tab') },
        null,
        { label: t('ctx.reopen'), enabled: closed.current.length > 0, run: reopen }
      ])
    }
    document.addEventListener('contextmenu', barMenu)
    disposers.current = [
      remember,
      () => {
        document.removeEventListener('contextmenu', barMenu)
        dock?.removeEventListener('drop', captureDrop, true)
        apiRef.current = null
      },
      () => dragSubscription.dispose(),
      () => dropSubscription.dispose(),
      () => layoutSubscription.dispose(),
      () => activeSubscription.dispose(),
      () => removeSubscription.dispose(),
      () => clearTimeout(saveTimer)
    ]
  }

  useEffect(() => {
    apiRef.current?.getPanel(SETTINGS_TAB_ID)?.api.setTitle(t('settings.title'))
  }, [locale])

  useEffect(
    () => () => {
      for (const dispose of disposers.current) dispose()
      disposers.current = []
    },
    []
  )

  return (
    <StudyContext.Provider value={{ root, request: study }}>
      <DockviewReact
        ref={dockRef}
        className="workspace"
        theme={dark ? themeDark : themeLight}
        components={components}
        defaultTabComponent={EditorTab}
        leftHeaderActionsComponent={NavButtons}
        rightHeaderActionsComponent={ModeButton}
        watermarkComponent={Watermark}
        onReady={onReady}
      />
    </StudyContext.Provider>
  )
})
