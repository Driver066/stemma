import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkspaceInfo } from '../../shared/api'
import { baseName } from '../../shared/paths'
import { isNote } from '../../shared/links'
import type { PdfExportOptions } from '../../shared/pdfExport'
import { noteWidthCss } from '../../shared/settings'
import { FileTree } from './components/FileTree'
import { FormulaPanel } from './components/FormulaPanel'
import type { FormulaPanelHandle } from './components/FormulaPanel'
import type { MathResult } from '../../shared/formulas/calculate'
import { resetOwnFormulas } from './formulas/library'
import { evaluateAtCursor } from './formulas/insert'
import { editDocument } from './editor/registry'
import type { FileTreeHandle } from './components/FileTree'
import { StatusBar } from './components/StatusBar'
import { TitleBar } from './components/TitleBar'
import { Workspace } from './components/Workspace'
import type { WorkspaceHandle } from './components/Workspace'
import { flushAllDocuments, flushDocument, hasUnsavedChanges } from './editor/registry'
import { describeError } from './errors'
import { bindTabs, notices, toasts } from './fileOps'
import { t, useLocale } from './i18n'
import { OutputPanel } from './components/OutputPanel'
import { PdfExportDialog } from './components/PdfExportDialog'
import { QuickOpen } from './components/QuickOpen'
import { getOutput, resetOutput, runActive, setOutputOpen, stopRun, toggleOutput } from './run/runs'
import { newTerminal, showTerminal } from './terminal/terminals'
import { setServerRoot } from './editor/languageServer'
import { resetFiles } from './links/fileIndex'
import { resetBuilds } from './latex/builds'
import { exportTex } from './latex/exportTex'
import { updateSettings, useSettings } from './settings'

/** Why the math at the cursor could not be worked out, for the notice. */
function describeFailure(result: Exclude<MathResult, { ok: true }>): string {
  switch (result.reason) {
    case 'missing':
      return t('evaluate.missing', { symbols: (result.missing ?? []).map(displayName).join(', ') })
    case 'unreadable':
      return t('evaluate.unreadable')
    case 'not-a-number':
      return t('evaluate.notANumber')
  }
}

/** A symbol's name as written, from the spaced-out form the parser keeps. */
function displayName(name: string): string {
  return name.replace(/ (?=[^a-zA-Z])|(?<=[^a-zA-Z]) /g, '')
}

type SidebarView = 'files' | 'formulas'

const SIDEBAR_VIEW_KEY = 'stemma.sidebarView'

function savedSidebarView(): SidebarView {
  return localStorage.getItem(SIDEBAR_VIEW_KEY) === 'formulas' ? 'formulas' : 'files'
}

const SIDEBAR_VIEWS: { view: SidebarView; label: 'tree.title' | 'formulas.title'; icon: string }[] = [
  { view: 'files', label: 'tree.title', icon: 'M2 3.5h4l1.5 1.5H14v7.5H2z' },
  { view: 'formulas', label: 'formulas.title', icon: 'M12 3H4l4.5 5L4 13h8' }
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
  if (path === null || !isNote(path)) {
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

export function App() {
  useLocale()
  const [workspace, setWorkspace] = useState<WorkspaceInfo | null>(null)
  // The language servers read the open folder.
  useEffect(() => setServerRoot(workspace?.root ?? null), [workspace?.root])
  useEffect(() => resetFiles(Boolean(workspace?.root)), [workspace?.root])
  const [ready, setReady] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [activePath, setActivePath] = useState<string | null>(null)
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
  const [searching, setSearching] = useState(false)
  // The note the PDF export dialog is open for.
  const [exporting, setExporting] = useState<string | null>(null)
  const closeExport = useCallback(() => setExporting(null), [])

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
      setWorkspace(info)
      setReady(true)
    })
  }, [])

  const openFolder = useCallback(async (): Promise<void> => {
    // Save first: the open documents belong to the folder that is being left.
    // If something cannot be saved, stay here so that nothing is lost.
    const unsaved = await flushAllDocuments()
    if (unsaved.length > 0) {
      setNotice(t('app.unsavedNotice', { files: unsaved.map(baseName).join(', ') }))
      return
    }
    const info = await window.stemma.workspace.pick()
    if (info) {
      resetOutput()
      resetBuilds()
      resetOwnFormulas()
      setNotice(null)
      setActivePath(null)
      // The export dialog's note belongs to the folder that was open.
      setExporting(null)
      setWorkspace(info)
    }
  }, [])

  useEffect(
    () =>
      window.stemma.onMenuCommand((command) => {
        switch (command) {
          case 'open-folder':
            void openFolder()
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
          case 'save': {
            const path = workspaceRef.current?.activeFile()
            if (path) void flushDocument(path)
            break
          }
          case 'toggle-sidebar':
            setSidebarVisible((visible) => !visible)
            break
          case 'settings':
            workspaceRef.current?.openSettings()
            break
          case 'quick-open':
            setSearching(true)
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
            const path = workspaceRef.current?.activeFile()
            if (!path) break
            editDocument(path, (state) => {
              const evaluated = evaluateAtCursor(state)
              if (!evaluated) setNotice(t('evaluate.notInMath'))
              else if (!evaluated.result.ok) setNotice(describeFailure(evaluated.result))
              return evaluated?.change ?? null
            })
            break
          }
          case 'formulas':
            setSidebarVisible(true)
            showSidebarView('formulas')
            setPendingFormulaFocus(true)
            break
        }
      }),
    [openFolder, showSidebarView]
  )

  useEffect(() => window.stemma.onBeforeClose(flushAllDocuments), [])

  return (
    <div className="app">
      <TitleBar
        title={workspace?.name ?? null}
        sidebarVisible={sidebarVisible}
        onToggleSidebar={() => setSidebarVisible((visible) => !visible)}
        onOpenSettings={workspace ? () => workspaceRef.current?.openSettings() : undefined}
        onSearch={workspace ? () => setSearching(true) : undefined}
      />
      {workspace && searching && (
        <QuickOpen
          // Results belong to one folder; a new folder starts a new search.
          key={workspace.root}
          onClose={() => setSearching(false)}
          onOpenFile={(path, target) => workspaceRef.current?.openFile(path, target)}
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
      {ready && !workspace && (
        <main className="welcome">
          <h1>Stemma</h1>
          <p className="muted">{t('welcome.tagline')}</p>
          <button type="button" className="primary-button" onClick={() => void openFolder()}>
            {t('welcome.openFolder')}
          </button>
        </main>
      )}
      {workspace && (
        <div className="body">
          {sidebarVisible && (
            <aside className="sidebar">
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
              <div className="sidebar-view" hidden={sidebarView !== 'formulas'}>
                <FormulaPanel
                  ref={formulaRef}
                  key={workspace.root}
                  activePath={activePath}
                  onOpenFile={(path, line) => workspaceRef.current?.openFile(path, { line })}
                />
              </div>
            </aside>
          )}
          <main className="main">
            <Workspace
              key={workspace.root}
              ref={workspaceRef}
              root={workspace.root}
              onActiveFileChange={setActivePath}
            />
            <OutputPanel onOpenFile={(path, target) => workspaceRef.current?.openFile(path, target)} />
          </main>
        </div>
      )}
      {workspace && <StatusBar activePath={activePath} />}
    </div>
  )
}
