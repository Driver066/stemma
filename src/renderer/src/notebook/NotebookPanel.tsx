import { ArrowDown, ArrowUp, ChevronDown, FastForward, Play, Plus, RotateCw, Square, X } from 'lucide-react'
import { SaveConflict, SaveIssue } from '../components/SaveIssue'
import { FormatBar } from '../components/FormatBar'
import { applyFormatById } from '../editor/formatting'
import { EditorView } from '@codemirror/view'
import { recordCommand, recordKey } from '../exercises/facts'
import type { IDockviewPanelProps } from 'dockview-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { installGuide } from '../../../shared/environment'
import type { ContextMenuItem } from '../../../shared/api'
import type { KernelEvent, KernelInfo, KernelSpecInfo, KernelState } from '../../../shared/kernel'
import {
  appendOutput,
  attachmentsFor,
  JSHELL_SPEC,
  kernelNameOf,
  nativeNotebook,
  notebookLanguage,
  notebookMenuLanguage,
  withKernel,
  mergedAttachments,
  newCell,
  NotebookFormatError,
  parseNotebook,
  serializeNotebook
} from '../../../shared/notebook'
import type { CellType, Notebook, NotebookCell, NotebookOutput } from '../../../shared/notebook'
import type { NotebookAction } from '../../../shared/languageMenu'
import { exportScript } from './export'
import { showCellMenu } from '../editor/contextMenu'
import { baseName } from '../../../shared/paths'
import { revealEdit } from '../navigation/editMarker'
import { editTrail, trackEdits } from '../navigation/editTrail'
import { noteFocus, registerDocument, updateStatus } from '../editor/registry'
import type { OpenDocument, RevealTarget } from '../editor/registry'
import { DocumentSaver } from '../editor/saver'
import type { SaveState } from '../editor/saver'
import { describeError } from '../errors'
import { notices } from '../fileOps'
import { t, useLocale } from '../i18n'
import type { MessageKey } from '../../../shared/i18n'
import { notebookCodeCells, resyncOwner } from '../editor/embeddedCode'
import { EditorQueue, StagedEditor } from './StagedEditor'
import { PrintExpression } from './PrintExpression'
import { bindNotebook } from './commands'
import type { CellKeys } from './CellEditor'
import { notebookAttachments } from './attachments'
import { MarkdownLayout } from './markdownLayout'
import { MarkdownHistory } from './markdownHistory'
import { NotebookViewport } from './NotebookViewport'
import { useNotebookScience } from './markdownScience'
import { followCellLink, MarkdownPreview, sourcePosition } from './MarkdownPreview'
import { Outputs } from './outputs'
import { NotebookFind, type NotebookFindHandle } from './NotebookFind'
import { beginExecution, freshMetadata, markPreviousKernel, outputWarnings, previousKernel, savedRuns } from './outputStatus'
import type { CellRun, SubmittedRun } from './outputStatus'
import { captureRuns, matchesSource, restoreRuns } from './outputHistory'
import { NotebookTiming } from './timing'
import type { RunScope } from './timing'
import { CellDuration } from './TimingDisplay'
import { reportProblems } from '../problems/store'
import { isReadingMode } from '../../../shared/settings'
import { useMode } from '../editor/modes'
import { getSettings, subscribeSettings, useSettings } from '../settings'
import { notebookSpelling } from '../spell/notebook'
import { notebookFocusSection, notebookOutline, renderedHeadings } from '../../../shared/outline'
import { outlineSourcesChanged, registerOutlineSource, sourceListeners } from '../outlineSources'
import { publishDetail } from '../statusDetails'

/** Edits are saved this long after the last change, as in other files. */
const AUTOSAVE_DELAY_MS = 1200

type LoadState = { kind: 'loading' } | { kind: 'ready' } | { kind: 'failed'; message: string }
type RunState = 'queued' | 'running'
interface CellInsertion {
  cell: NotebookCell
  index: number
  previous: string | null
}
interface InputRequest {
  cell: string
  prompt: string
  password: boolean
}

const STATE_LABEL: Record<KernelState | 'off', MessageKey> = {
  off: 'notebook.kernel.off',
  starting: 'notebook.kernel.starting',
  idle: 'notebook.kernel.idle',
  busy: 'notebook.kernel.busy',
  restarting: 'notebook.kernel.restarting',
  dead: 'notebook.kernel.dead'
}

function loadError(error: unknown): string {
  if (error instanceof NotebookFormatError) {
    return t(
      error.message === 'not-json'
        ? 'notebook.notJson'
        : error.message === 'old-format'
          ? 'notebook.oldFormat'
          : 'notebook.notNotebook'
    )
  }
  return describeError(error)
}

const CHOSEN_PYTHONS = 'stemma.notebookPythons'

function chosenPythons(): Record<string, string> {
  try {
    const stored = JSON.parse(localStorage.getItem(CHOSEN_PYTHONS) ?? '{}') as unknown
    return stored && typeof stored === 'object' ? (stored as Record<string, string>) : {}
  } catch {
    return {}
  }
}

/** The open folder, so that a notebook of the same name in another folder keeps its own choice. */
let workspaceRoot = ''
export function setNotebookWorkspace(root: string): void {
  workspaceRoot = root
}
const choiceKey = (notebook: string): string => `${workspaceRoot}\u0000${notebook}`

/** The Python picked for a notebook, kept on this computer rather than in the notebook. */
function chosenPython(notebook: string): string | null {
  const python = chosenPythons()[choiceKey(notebook)]
  return typeof python === 'string' ? python : null
}

function choosePython(notebook: string, python: string | null): void {
  const all = chosenPythons()
  if (python === null) delete all[choiceKey(notebook)]
  else all[choiceKey(notebook)] = python
  localStorage.setItem(CHOSEN_PYTHONS, JSON.stringify(all))
}

/** A fresh name for a notebook's kernel, so that its events reach only this tab. */
const newSession = (): string => `nb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

/**
 * A Jupyter notebook: cells of code and Markdown, run in a Jupyter kernel
 * of the Python in the settings, with their outputs below them. Keys work
 * as in Jupyter: Shift+Enter runs a cell and goes on, Escape leaves the
 * editor, and then A, B, M, Y, D D and Z act on cells.
 */
function KernelHelp({ python, onChoose, onRetry, looking }: {
  python: string
  onChoose(): void
  onRetry(): void
  looking: boolean
}) {
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle')
  const command = installGuide('jupyter', { platform: window.stemma.platform, python, texTool: 'latexmk' })[0]?.command
  return (
    <div className="nb-failure nb-help">
      <strong role="alert">{t('notebook.setup.missing')}</strong>
      <details open={copy === 'failed' || undefined}>
        <summary>{t('notebook.setup.details')}</summary>
        <code>{python}</code>
        <code>{command}</code>
      </details>
      <div className="nb-help-actions">
        <button type="button" className="settings-button settings-button-primary" disabled={looking} onClick={onChoose}>
          {t('notebook.setup.choose')}
        </button>
        {command && <button type="button" className="settings-button" onClick={() => {
          void navigator.clipboard.writeText(command).then(() => setCopy('copied'), () => setCopy('failed'))
        }}>{t(copy === 'copied' ? 'notebook.setup.copied' : 'notebook.setup.copy')}</button>}
        <button type="button" className="settings-button" onClick={onRetry}>{t('envCheck.again')}</button>
      </div>
      {copy === 'failed' && <span role="status">{t('notebook.setup.manual')}</span>}
    </div>
  )
}

export function NotebookPanel({ params, api }: IDockviewPanelProps<{ path: string }>) {
  const locale = useLocale()
  const { path } = params
  const mode = useMode(api.id, true)
  const readOnly = isReadingMode(mode)
  // Async menu selections can outlive the view in which they were opened.
  const readOnlyRef = useRef(readOnly)
  readOnlyRef.current = readOnly
  const [load, setLoad] = useState<LoadState>({ kind: 'loading' })
  const [saveState, setSaveState] = useState<SaveState>('saved')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [cells, setCells] = useState<NotebookCell[]>([])
  // Remounts every cell when the notebook is read again from disk.
  const [generation, setGeneration] = useState(0)
  const [selected, setSelected] = useState<string | null>(null)
  const selectedRef = useRef(selected)
  selectedRef.current = selected
  const [editing, setEditing] = useState<string | null>(null)
  // In Live Preview only the cell being edited owns a Markdown editor.
  // Moving to Find, a menu or the formula library must preserve that target.
  const selectCell = (id: string | null): void => {
    setSelected(id)
    setEditing((current) => current === id ? current : null)
  }
  const editorQueue = useMemo(() => new EditorQueue(), [generation])
  const markdownHistory = useMemo(() => new MarkdownHistory(), [generation])
  const layouts = useMemo(() => new Map<string, MarkdownLayout>(), [generation])
  useEffect(() => {
    const active = new Set(cells.filter((cell) => cell.cell_type === 'markdown').map((cell) => cell.id))
    for (const id of layouts.keys()) if (!active.has(id)) layouts.delete(id)
  }, [cells, layouts])
  const markdownRevisions = useMemo(() => new Map<string, number>(), [generation])
  const pending = useRef<{ id: string; position: number } | null>(null)
  const editingRef = useRef(editing)
  editingRef.current = editing
  const [running, setRunning] = useState<Readonly<Record<string, RunState>>>({})
  const [timing] = useState(() => new NotebookTiming())
  const [kernelState, setKernelState] = useState<KernelState | 'off'>('off')
  const [kernelInfo, setKernelInfo] = useState<KernelInfo | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [missingAt, setMissingAt] = useState<string>()
  const [inputRequest, setInputRequest] = useState<InputRequest | null>(null)

  const container = useRef<HTMLDivElement>(null)
  const find = useRef<NotebookFindHandle>(null)
  const focusRequest = useRef(0)
  const notebookRef = useRef<Notebook | null>(null)
  const cellsRef = useRef<NotebookCell[]>([])
  const views = useRef(new Map<string, EditorView>()).current
  const saverRef = useRef<DocumentSaver | null>(null)
  const documentRef = useRef<OpenDocument | null>(null)
  const revealRef = useRef<(target: RevealTarget) => void>(() => undefined)
  // A new one for each kernel switched to, so that what the old kernel still says is not taken for the new one.
  const sessionRef = useRef(newSession())
  const kernel = useRef({ started: false, ready: false, pending: [] as { exec: string; code: string }[] }).current
  // Which cell each execution belongs to, and the executions whose outputs are cleared at the next output.
  const execs = useRef(new Map<string, SubmittedRun>()).current
  const latestExec = useRef(new Map<string, string>()).current
  // Capture this workspace for an in-flight save even if a different one opens.
  const root = useRef(workspaceRoot).current
  const outputKey = (path: string): string => `${root}\u0000${path}`
  const execCounter = useRef(0)
  const lastRuns = useRef(new Map<string, CellRun>())
  const clearOnNext = useRef(new Set<string>()).current
  const deleted = useRef<{ cell: NotebookCell; index: number }[]>([])
  // Keep only consecutive insertions. Other structural edits invalidate their positions.
  const inserted = useRef<CellInsertion[]>([])
  const undone = useRef<CellInsertion[]>([])
  const resetInsertions = (): void => {
    inserted.current = []
    undone.current = []
  }
  const lastKey = useRef<{ key: string; at: number } | null>(null)
  // The outline panel hears of each change to the cells and of each cell selected.
  const outlineChanges = useRef(sourceListeners()).current
  const goToRef = useRef<(index: number) => void>(() => undefined)

  const pathRef = useRef(path)
  pathRef.current = path
  const currentPath = (): string =>
    documentRef.current?.path ??
    (api.getParameters<{ path?: string }>() as { path?: string } | undefined)?.path ??
    pathRef.current

  /** The notebook as it stands, for saving. */
  const current = (): Notebook => ({ ...notebookRef.current!, cells: cellsRef.current })

  /** Checks the spelling and grammar of the cells a moment after they last changed, for the problems panel. */
  const spellTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const spellRun = useRef(0)
  const checkSpelling = useCallback((): void => {
    clearTimeout(spellTimer.current)
    spellTimer.current = setTimeout(() => {
      const document = documentRef.current
      if (!document) return
      const run = ++spellRun.current
      const cells = cellsRef.current.map((cell) => ({ type: cell.cell_type, source: cell.source }))
      void notebookSpelling(cells, getSettings()).then((problems) => {
        if (run === spellRun.current && documentRef.current === document) reportProblems(document, problems)
      })
    }, 800)
  }, [])
  useEffect(() => subscribeSettings(checkSpelling), [checkSpelling])
  useEffect(() => checkSpelling(), [checkSpelling, locale])

  /** Changes the cells; `show` also draws them again, which typing in a cell does not need. */
  const resyncTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const changeCells = useCallback((change: (cells: NotebookCell[]) => NotebookCell[], show = true): void => {
    const count = cellsRef.current.length
    cellsRef.current = change(cellsRef.current)
    if (cellsRef.current.length < count) {
      editTrail.forget(currentPath(), new Set(cellsRef.current.map((cell) => cell.id)))
    }
    if (show) {
      setCells(cellsRef.current)
      // Cells moved, added or deleted: pyright reads the code cells again, once the editors have caught up.
      clearTimeout(resyncTimer.current)
      resyncTimer.current = setTimeout(() => resyncOwner(currentPath()), 300)
    }
    saverRef.current?.markChanged()
    checkSpelling()
    outlineChanges.emit()
  }, [])

  const changeCell = useCallback(
    (id: string, change: (cell: NotebookCell) => NotebookCell, show = true): void =>
      changeCells((list) => list.map((cell) => (cell.id === id ? change(cell) : cell)), show),
    [changeCells]
  )

  const science = useNotebookScience(cellsRef.current, views, (id, line) => {
    const cell = cellsRef.current.findIndex((item) => item.id === id)
    if (cell !== -1) revealRef.current({ cell, line })
  })
  // An open cell keeps its own attachment cache when a different cell opens or closes.
  const extensions = useMemo(() => new Map<string, ReturnType<typeof notebookAttachments>>(), [generation])
  const markdownExtensions = (id: string): ReturnType<typeof notebookAttachments> => {
    if (!extensions.has(id)) {
      extensions.set(id, [
        science.editor(id),
        notebookAttachments(
          () => cellsRef.current.find((cell) => cell.id === id)?.rest.attachments,
          (attachments) => changeCell(id, (cell) => ({ ...cell, rest: { ...cell.rest, attachments } }), false)
        )
      ])
    }
    return extensions.get(id)!
  }

  /** Shows a notebook read from disk. */
  const show = (content: string): void => {
    const notebook = parseNotebook(content)
    pending.current = null
    resetInsertions()
    deleted.current = []
    lastRuns.current = savedRuns(notebook.cells)
    restoreRuns(outputKey(currentPath()), content, notebook.cells, lastRuns.current)
    for (const run of lastRuns.current.values()) execCounter.current = Math.max(execCounter.current, run.sequence)
    notebookRef.current = notebook
    cellsRef.current = notebook.cells
    editTrail.forget(currentPath(), new Set(notebook.cells.map((cell) => cell.id)))
    setCells(notebook.cells)
    setGeneration((value) => value + 1)
    setSelected((id) => (id && notebook.cells.some((cell) => cell.id === id) ? id : (notebook.cells[0]?.id ?? null)))
    setEditing(null)
    checkSpelling()
    outlineChanges.emit()
  }

  // ------------------------------------------------------------ Loading

  useEffect(() => {
    let disposed = false
    let cleanup = (): void => undefined
    void (async () => {
      try {
        const file = await window.stemma.fs.read(path)
        if (disposed) return
        show(file.content)
        const saver = new DocumentSaver({
          getContent: () => serializeNotebook(current()),
          write: async (content, expectedMtimeMs) => {
            const remember = captureRuns(outputKey(openDocument.path), content, cellsRef.current, lastRuns.current)
            const result = await window.stemma.fs.write(openDocument.path, content, expectedMtimeMs)
            if (result.ok) remember()
            return result
          },
          mtimeMs: file.mtimeMs,
          delayMs: AUTOSAVE_DELAY_MS,
          autoSave: () => getSettings().autoSave,
          onStateChange: (state, message) => {
            setSaveState(state)
            setSaveError(message ?? null)
            updateStatus(openDocument, { saveState: state })
          }
        })
        saverRef.current = saver

        // Takes in a change made by another program, unless there are changes here to save.
        const syncWithDisk = async (): Promise<void> => {
          if (disposed || saver.currentState !== 'saved') return
          const basis = saver.diskMtimeMs
          const mtimeMs = await window.stemma.fs.mtime(openDocument.path).catch(() => undefined)
          if (disposed || mtimeMs === undefined || saver.currentState !== 'saved' || saver.diskMtimeMs !== basis) return
          if (mtimeMs === null) {
            api.close()
            return
          }
          if (mtimeMs === basis) return
          const latest = await window.stemma.fs.read(openDocument.path).catch(() => undefined)
          if (!latest || disposed || saver.currentState !== 'saved' || saver.diskMtimeMs !== basis) return
          try {
            show(latest.content)
            saver.reloaded(latest.mtimeMs)
          } catch {
            // Half written by the other program: its next change brings the rest.
          }
        }
        const openDocument: OpenDocument = {
          path: currentPath(),
          saver,
          syncWithDisk: () => void syncWithDisk(),
          reveal: (target) => revealRef.current(target),
          runRequest: () => null,
          edit: () => undefined,
          editMarkdownCell: (change) => {
            const id = editingRef.current
            if (!id || selectedRef.current !== id || cellsRef.current.find((cell) => cell.id === id)?.cell_type !== 'markdown') return false
            const view = views.get(id)
            if (!view || view.state.readOnly) return false
            const spec = change(view.state)
            if (spec) {
              view.dispatch(spec)
              view.focus()
            }
            return true
          },
          panelId: api.id,
          active: () => api.isActive,
          notebookMenu: (id = selectedRef.current ?? '') => {
            const index = cellsRef.current.findIndex((cell) => cell.id === id)
            const cell = cellsRef.current[index]
            return {
              language: notebookMenuLanguage(notebookRef.current),
              index, cell, editing: editingRef.current === id, readOnly: readOnlyRef.current,
              precedingCode: () => cellsRef.current.slice(0, index).filter((c) => c.cell_type === 'code').map((c) => c.source).join('\n'),
              insert: (code) => {
                if (!readOnlyRef.current && cell && cellsRef.current[index] === cell) insertCell('code', 'below', id, code)
              }
            }
          },
          view: () => views.get(selectedRef.current ?? ''),
          precedingCode: () => {
            const index = cellsRef.current.findIndex((cell) => cell.id === selectedRef.current)
            return cellsRef.current.slice(0, Math.max(0, index)).filter((c) => c.cell_type === 'code')
              .map((c) => views.get(c.id)?.state.doc.toString() ?? c.source).join('\n')
          },
          text: () => serializeNotebook(current()),
          setText: (text) => {
            try {
              show(text)
              saver.markChanged()
            } catch (error) {
              notices.publish(loadError(error))
            }
          }
        }
        documentRef.current = openDocument
        const unregister = registerDocument(openDocument)
        checkSpelling()
        const unregisterOutline = registerOutlineSource({
          path: currentPath,
          items: () => notebookOutline(cellsRef.current),
          place: () => ({ cell: cellsRef.current.findIndex((cell) => cell.id === selectedRef.current) }),
          go: (index) => goToRef.current(index),
          subscribe: outlineChanges.subscribe
        })
        setLoad({ kind: 'ready' })
        cleanup = () => {
          documentRef.current = null
          clearTimeout(spellTimer.current)
          reportProblems(openDocument, null)
          unregisterOutline()
          void saver.flush().finally(() => {
            saver.dispose()
            unregister()
          })
        }
      } catch (error) {
        if (!disposed) setLoad({ kind: 'failed', message: loadError(error) })
      }
    })()
    return () => {
      disposed = true
      cleanup()
    }
    // Read once: a rename keeps the notebook, its cells and its kernel.
  }, [])

  useEffect(() => {
    api.setTitle(baseName(path))
    outlineSourcesChanged()
  }, [api, path])

  useEffect(() => outlineChanges.emit(), [selected])

  // The first shortcut after opening a tab must reach the selected cell,
  // including when Reading View just replaced the focused Markdown editor.
  const focusNotebook = (): void => {
    const list = container.current
    if (!list || list.closest('.notebook-panel')?.contains(document.activeElement)) return
    const id = editingRef.current
    const view = id && id === selectedRef.current ? views.get(id) : undefined
    if (view) view.focus()
    else list.focus({ preventScroll: true })
  }
  useEffect(() => {
    if (api.isActive && (document.activeElement === document.body ||
      document.activeElement?.closest('.file-tree, .dv-tab'))) focusNotebook()
  }, [api, load.kind, mode])

  // ------------------------------------------------------------- Kernel

  const finishRun = useCallback((cell: string) => {
    setRunning((state) => {
      const { [cell]: _done, ...rest } = state
      return rest
    })
    setInputRequest((request) => (request?.cell === cell ? null : request))
  }, [])

  /** A stopped or failed kernel won't send a completion for its remaining requests. */
  const discardRequests = (outcome: 'error' | 'interrupted' = 'interrupted'): void => {
    timing.stop(outcome, performance.now())
    kernel.pending.length = 0
    execs.clear()
    latestExec.clear()
    clearOnNext.clear()
    setRunning({})
    setInputRequest(null)
  }

  const execute = async (exec: string, code: string): Promise<void> => {
    try {
      if (await window.stemma.kernel.execute(sessionRef.current, exec, code)) return
    } catch (error) {
      if (execs.has(exec)) setFailure(describeError(error))
    }
    timing.finish(exec, 'error', performance.now())
    const run = execs.get(exec)
    if (run && latestExec.get(run.cell) === exec) {
      execs.delete(exec)
      latestExec.delete(run.cell)
      finishRun(run.cell)
    }
  }

  useEffect(() => {
    const onEvent = (event: KernelEvent): void => {
      if (event.session !== sessionRef.current) return
      if ('id' in event && event.id) {
        timing.observe(event, performance.now())
        const run = execs.get(event.id)
        if (!run || latestExec.get(run.cell) !== event.id) {
          // A superseded request may still contribute to the session total.
          if (event.type === 'done') statusRef.current()
          return
        }
        const first = beginExecution(lastRuns.current, run, event)
        if (first) {
          changeCell(run.cell, (value) => ({
            ...value,
            metadata: freshMetadata(value),
            outputs: [],
            execution_count: event.type === 'count' ? event.count : null
          }))
          setRunning((state) => ({ ...state, [run.cell]: 'running' }))
        } else if (event.type === 'count') {
          changeCell(run.cell, (value) => ({ ...value, execution_count: event.count }))
        }
      }
      switch (event.type) {
        case 'started':
          kernel.ready = true
          setKernelInfo(event.kernel)
          setFailure(null)
          // The kernel says nothing about its state until it runs something.
          setKernelState((state) => (state === 'starting' ? 'idle' : state))
          for (const { exec, code } of kernel.pending.splice(0)) void execute(exec, code)
          break
        case 'status':
          if (event.state === 'dead') discardRequests('error')
          setKernelState(event.state)
          break
        case 'output':
        case 'update':
        case 'clear': {
          const cell = execs.get(event.id)?.cell
          if (event.type === 'update') {
            const displayId = event.output.display_id
            changeCells((list) =>
              list.map((value) =>
                value.outputs.some((output) => output.display_id === displayId)
                  ? {
                      ...value,
                      outputs: value.outputs.map((output) =>
                        output.display_id === displayId ? { ...output, data: event.output.data, metadata: event.output.metadata } : output
                      )
                    }
                  : value
              )
            )
            break
          }
          if (!cell || latestExec.get(cell) !== event.id) break
          if (event.type === 'clear') {
            if (event.wait) clearOnNext.add(event.id)
            else changeCell(cell, (value) => ({ ...value, outputs: [] }))
            break
          }
          const fresh = clearOnNext.delete(event.id)
          changeCell(cell, (value) => ({
            ...value,
            outputs: appendOutput(fresh ? [] : value.outputs, event.output as NotebookOutput)
          }))
          break
        }
        case 'input': {
          const cell = (event.id && execs.get(event.id)?.cell) || Object.keys(runningRef.current)[0]
          if (cell) setInputRequest({ cell, prompt: event.prompt, password: event.password })
          break
        }
        case 'done': {
          const cell = execs.get(event.id)?.cell
          clearOnNext.delete(event.id)
          // A thread the cell started can still print after it is done, so
          // the cell's latest run keeps its output until the cell runs again.
          if (cell && latestExec.get(cell) === event.id) {
            finishRun(cell)
            if (event.status === 'aborted') {
              execs.delete(event.id)
              latestExec.delete(cell)
            }
          } else execs.delete(event.id)
          break
        }
        case 'fail':
          setMissingAt(event.missingPythonPackagesAt)
          setFailure(event.message)
          break
        case 'exit':
          kernel.started = false
          kernel.ready = false
          discardRequests('error')
          setKernelState((state) => (state === 'starting' ? 'off' : 'dead'))
          break
      }
    }
    const unsubscribe = window.stemma.kernel.onEvent(onEvent)
    return () => {
      unsubscribe()
      void window.stemma.kernel.stop(sessionRef.current)
    }
  }, [])

  const runningRef = useRef(running)
  runningRef.current = running

  const startKernel = (): void => {
    if (kernel.started) return
    kernel.started = true
    kernel.ready = false
    setFailure(null)
    setMissingAt(undefined)
    setKernelState('starting')
    const session = sessionRef.current
    void window.stemma.kernel
      .start({
        session,
        path: currentPath(),
        kernelName: notebookRef.current ? kernelNameOf(notebookRef.current) : '',
        native: nativeNotebook(notebookRef.current) ?? undefined,
        python: notebookLanguage(notebookRef.current) !== 'python' ? undefined : chosenPython(currentPath()) ?? undefined
      })
      .catch((error) => {
        if (session !== sessionRef.current) return
        kernel.started = false
        discardRequests('error')
        setKernelState('off')
        setFailure(describeError(error))
      })
  }

  const runCells = (ids: string[], scope?: RunScope): void => {
    if (readOnlyRef.current) return
    const start = performance.now()
    const toRun: { exec: string; run: SubmittedRun }[] = []
    for (const id of ids) {
      const cell = cellsRef.current.find((value) => value.id === id)
      if (!cell) continue
      // A batch run also renders the active Markdown cell without involving the kernel.
      if (cell.cell_type === 'markdown' && mode === 'live' && id === editingRef.current) setEditing(null)
      // Empty cells have no kernel request. Keep any old output until explicitly cleared.
      if (cell.cell_type !== 'code' || !cell.source.trim()) continue
      execCounter.current += 1
      const exec = `${id}:${execCounter.current}`
      // An earlier run of the cell gives up the output it might still print.
      const previous = latestExec.get(id)
      if (previous) execs.delete(previous)
      const run = { cell: id, source: cell.source, sequence: execCounter.current }
      execs.set(exec, run)
      latestExec.set(id, exec)
      toRun.push({ exec, run })
    }
    if (toRun.length === 0) return
    timing.queue(toRun, scope, start)
    setRunning((state) => ({ ...state, ...Object.fromEntries(toRun.map(({ run }) => [run.cell, 'queued' as const])) }))
    startKernel()
    for (const { exec, run } of toRun) {
      const code = run.source
      if (kernel.ready) void execute(exec, code)
      else kernel.pending.push({ exec, code })
    }
  }

  const interrupt = (): void => {
    timing.interrupt()
    void window.stemma.kernel.interrupt(sessionRef.current)
  }
  const restart = (): void => {
    if (!kernel.started) {
      startKernel()
      return
    }
    if (nativeNotebook(notebookRef.current)) return switchKernel()
    // The old kernel ends with its runs unfinished and says nothing more about them.
    discardRequests()
    void window.stemma.kernel.restart(sessionRef.current)
  }
  /** Ends the kernel, if one runs, and starts the one chosen now. */
  const switchKernel = (): void => {
    if (readOnlyRef.current) return
    void window.stemma.kernel.stop(sessionRef.current)
    sessionRef.current = newSession()
    discardRequests()
    setKernelInfo(null)
    kernel.started = false
    startKernel()
  }

  /** Offers the kernel specs and the Pythons found on the computer, and switches to the one picked. */
  const [lookingForKernels, setLookingForKernels] = useState(false)
  const chooseKernel = async (): Promise<void> => {
    if (lookingForKernels || readOnlyRef.current) return
    setLookingForKernels(true)
    const [installed, pythons] = await Promise.all([
      window.stemma.kernel.specs().catch(() => []),
      window.stemma.run.choices('python').catch(() => [])
    ]).finally(() => setLookingForKernels(false))
    const python = notebookLanguage(notebookRef.current) !== 'python' ? null : chosenPython(currentPath())
    const specName = notebookRef.current ? kernelNameOf(notebookRef.current) : ''
    const items: ContextMenuItem[] = [{ id: 'title:specs', label: t('notebook.kernel.specs'), enabled: false }]
    const specs: KernelSpecInfo[] = [{ ...JSHELL_SPEC, program: 'JDK 17+' }, ...installed]
    for (const spec of specs) {
      items.push({ id: `spec:${spec.name}`, label: [spec.display, spec.provider, spec.program].filter(Boolean).join(' — '), checked: python === null && (kernelInfo?.name ?? specName) === spec.name })
    }
    items.push({ type: 'separator' }, { id: 'title:pythons', label: t('notebook.kernel.pythons'), enabled: false })
    for (const choice of pythons) {
      const name = [choice.label, choice.version].filter(Boolean).join(' · ')
      items.push({ id: `python:${choice.path}`, label: `${name} — ${choice.path}`, checked: python === choice.path })
    }
    if (pythons.length === 0) items.push({ id: 'none:pythons', label: t('notebook.kernel.noPythons'), enabled: false })
    const picked = await window.stemma.showContextMenu(items)
    if (!picked || readOnlyRef.current) return
    if (picked.startsWith('python:')) {
      choosePython(currentPath(), picked.slice('python:'.length))
      if (notebookRef.current && (notebookLanguage(notebookRef.current) !== 'python')) {
        notebookRef.current = withKernel(notebookRef.current, { name: 'python3', display: 'Python 3 (ipykernel)', language: 'python' })
        saverRef.current?.markChanged()
      }
    } else if (picked.startsWith('spec:')) {
      const spec = specs.find((candidate) => `spec:${candidate.name}` === picked)
      if (!spec) return
      choosePython(currentPath(), null)
      // Kept in the notebook, as Jupyter does, so that it opens with this kernel next time.
      if (notebookRef.current && (specName !== spec.name || nativeNotebook(notebookRef.current))) {
        notebookRef.current = withKernel(notebookRef.current, spec)
        saverRef.current?.markChanged()
      }
    } else return
    const nextSpec = notebookRef.current ? kernelNameOf(notebookRef.current) : ''
    if (specName !== nextSpec || python !== chosenPython(currentPath())) {
      const label = !kernelLabel || /[\\/]/.test(kernelLabel) ? t('notebook.unknownKernel') : kernelLabel
      // Undo Delete must not present a result from the old kernel as new.
      for (const saved of deleted.current) saved.cell = markPreviousKernel([saved.cell], label)[0]
      changeCells((cells) => markPreviousKernel(cells, label))
    }
    switchKernel()
  }

  const sendInput = (value: string): void => {
    void window.stemma.kernel.input(sessionRef.current, value)
    setInputRequest(null)
  }

  // -------------------------------------------------------------- Cells

  const focusCell = (id: string, edit: boolean, at: 'start' | 'end' | 'keep' | number = 'keep'): void => {
    // A later request, such as Escape right after a new cell, wins over one still waiting for its cell.
    const request = ++focusRequest.current
    const current = (): boolean => request === focusRequest.current
    setSelected(id)
    const cell = cellsRef.current.find((value) => value.id === id)
    pending.current = null
    if (!edit || (mode === 'read' && cell?.cell_type === 'markdown')) {
      setEditing(null)
      // At once when the cell is there, so that the next key reaches it; a new cell after the next render.
      const element = (): HTMLElement | null | undefined => container.current?.querySelector<HTMLElement>(`[data-cell="${id}"]`)
      const now = element()
      if (now) {
        now.focus({ preventScroll: true })
        now.scrollIntoView({ block: 'nearest' })
      } else
        requestAnimationFrame(() => {
          if (current()) element()?.focus()
        })
      return
    }
    if (cell && !views.has(id) && at !== 'keep') {
      pending.current = { id, position: typeof at === 'number' ? at : at === 'end' ? cell.source.length : 0 }
    }
    setEditing(id)
    // The editor of a new or deferred cell may only appear with the next render.
    const focus = (tries: number): void => {
      if (!current()) return
      const view = views.get(id)
      if (!view) {
        if (tries > 0) requestAnimationFrame(() => focus(tries - 1))
        return
      }
      // A new editor or its nested table input may already own the keyboard.
      // Refocusing the outer editor here loses the very next keystroke.
      if (view.hasFocus || view.contentDOM.contains(document.activeElement)) return
      if (at !== 'keep') {
        const position = typeof at === 'number' ? at : at === 'start' ? 0 : view.state.doc.length
        view.dispatch({ selection: { anchor: position } })
      }
      view.focus()
      view.dom.scrollIntoView({ block: 'nearest' })
    }
    focus(3)
  }

  /** Shows a line of a cell, from the function list or a link; without a cell, the notebook. */
  revealRef.current = (target: RevealTarget): void => {
    const cell = target.edit
      ? cellsRef.current.find((value) => value.id === target.edit?.cellId)
      : target.cell === undefined ? undefined : cellsRef.current[target.cell]
    if (!cell) {
      container.current?.focus()
      return
    }
    if (mode === 'read' && cell.cell_type === 'markdown') {
      focusCell(cell.id, false)
      return
    }
    setSelected(cell.id)
    setEditing(cell.id)
    // The cell's editor may only be there after a few renders when the notebook has just opened.
    const place = (tries: number): void => {
      const view = views.get(cell.id)
      if (!view) {
        if (tries > 0) requestAnimationFrame(() => place(tries - 1))
        return
      }
      if (target.edit) return revealEdit(view, target.edit, container.current)
      const line = view.state.doc.line(Math.min(Math.max(1, target.line), view.state.doc.lines))
      const from = Math.min(line.from + (target.column ?? 0), line.to)
      view.dispatch({
        selection: { anchor: from, head: Math.min(from + (target.length ?? 0), line.to) },
        effects: EditorView.scrollIntoView(from, { y: 'center' })
      })
      view.focus()
    }
    place(30)
  }

  /**
   * Shows an entry of the outline: selects its cell, without editing it,
   * and scrolls to the cell, or in a Markdown cell shown as text to the heading.
   */
  goToRef.current = (index: number): void => {
    const item = notebookOutline(cellsRef.current)[index]
    const cell = item?.cell === undefined ? undefined : cellsRef.current[item.cell]
    api.setActive()
    if (!item || !cell) return
    focusCell(cell.id, false)
    const element = container.current?.querySelector<HTMLElement>(`[data-cell="${cell.id}"]`)
    if (!element) return
    let target: HTMLElement = element
    if (item.kind === 'heading') {
      // The headings before this one in the same cell, as the cell shows them, tell which heading on the page it is.
      const before = notebookOutline(cellsRef.current).filter(
        (other, at) => other.kind === 'heading' && other.cell === item.cell && at < index
      ).length
      const shown = element.querySelectorAll<HTMLElement>('.nb-markdown h1, .nb-markdown h2, .nb-markdown h3, .nb-markdown h4, .nb-markdown h5, .nb-markdown h6')[before]
      if (shown) target = shown
    }
    target.scrollIntoView({ block: 'start' })
  }

  const addCell = (entry: CellInsertion): void => {
    const { cell, index } = entry
    inserted.current.push(entry)
    changeCells((list) => [...list.slice(0, index), cell, ...list.slice(index)])
    focusCell(cell.id, true, 'start')
  }

  const insertCell = (type: CellType, where: 'above' | 'below', previous = selected, source = ''): void => {
    const taken = new Set(cellsRef.current.map((cell) => cell.id))
    const cell = newCell(type, source, taken)
    const index = cellsRef.current.findIndex((value) => value.id === previous)
    const at = index === -1 ? cellsRef.current.length : where === 'above' ? index : index + 1
    undone.current = []
    addCell({ cell, index: at, previous })
  }

  const undoInsert = (id: string): boolean => {
    const last = inserted.current.at(-1)
    if (!last || last.cell.id !== id) return false
    const cell = cellsRef.current[last.index]
    if (cell?.id !== id || cell.source !== last.cell.source || cell.outputs.length || cell.execution_count !== null || runningRef.current[id]) return false
    inserted.current.pop()
    undone.current.push(last)
    changeCells((list) => list.filter((value) => value.id !== id))
    if (last.previous) focusCell(last.previous, false)
    else {
      ++focusRequest.current
      setSelected(null)
      setEditing(null)
      container.current?.focus()
    }
    return true
  }

  const redoInsert = (id: string | null): boolean => {
    const next = undone.current.at(-1)
    if (!next || next.previous !== id) return false
    undone.current.pop()
    addCell(next)
    return true
  }

  const deleteCell = (id: string): void => {
    const index = cellsRef.current.findIndex((cell) => cell.id === id)
    if (index === -1) return
    resetInsertions()
    deleted.current.push({ cell: cellsRef.current[index], index })
    changeCells((list) => list.filter((cell) => cell.id !== id))
    const next = cellsRef.current[Math.min(index, cellsRef.current.length - 1)]
    if (next) focusCell(next.id, false)
    else selectCell(null)
  }

  const undoDelete = (): void => {
    const last = deleted.current.pop()
    if (!last) return
    resetInsertions()
    changeCells((list) => [...list.slice(0, last.index), last.cell, ...list.slice(last.index)])
    focusCell(last.cell.id, false)
  }

  const moveCell = (id: string, direction: -1 | 1): void => {
    const index = cellsRef.current.findIndex((cell) => cell.id === id)
    const target = index + direction
    if (index === -1 || target < 0 || target >= cellsRef.current.length) return
    resetInsertions()
    changeCells((list) => {
      const next = [...list]
      ;[next[index], next[target]] = [next[target], next[index]]
      return next
    })
  }

  const changeType = (id: string, type: CellType): void => {
    const cell = cellsRef.current.find((value) => value.id === id)
    if (!cell || cell.cell_type === type) return
    resetInsertions()
    lastRuns.current.delete(id)
    markdownHistory.forget(id)
    changeCell(id, (value) => ({
      ...value,
      cell_type: type,
      metadata: freshMetadata(value),
      outputs: [],
      execution_count: null
    }))
  }

  const clearResult = (cell: NotebookCell): NotebookCell => {
    if (cell.cell_type !== 'code') return cell
    const run = lastRuns.current.get(cell.id)
    if (run?.timing?.end !== undefined) delete run.timing
    return { ...cell, metadata: freshMetadata(cell), outputs: [], execution_count: null }
  }

  const clearOutputs = (): void => changeCells((list) => list.map(clearResult))

  const clearCellOutputs = (id: string): void => changeCell(id, clearResult)

  /** The ids of the cells before the selected one, up to it, or from it on. */
  const cellsAround = (which: 'above' | 'to-here' | 'below', cell: string): string[] => {
    const ids = cellsRef.current.map((cell) => cell.id)
    const index = ids.indexOf(cell)
    if (index === -1) return which === 'below' ? ids : []
    if (which === 'above') return ids.slice(0, index)
    if (which === 'to-here') return ids.slice(0, index + 1)
    return ids.slice(index)
  }

  /** Replace a cell's source when splitting or joining cells. */
  const setSource = (id: string, text: string): void => {
    markdownHistory.forget(id)
    // A split or merge redistributes pictures across cells. Start fresh so
    // a text undo cannot restore a former cell's attachments into the new one.
    if (cellsRef.current.find((cell) => cell.id === id)?.cell_type === 'markdown') {
      markdownRevisions.set(id, (markdownRevisions.get(id) ?? 0) + 1)
      changeCell(id, (cell) => ({ ...cell, source: text }))
      return
    }
    // Merge Up can reach a queued cell. Mount it before dispatching the
    // replacement so its editor records the same undo step as a visible one.
    if (!views.has(id)) flushSync(() => setSelected(id))
    const view = views.get(id)
    if (view && view.state.doc.toString() !== text) view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } })
    changeCell(id, (cell) => ({ ...cell, source: text }))
  }

  /**
   * Splits a cell at its editor's cursor, as Jupyter does: the text after it,
   * or a selection and the text after that, go into new cells of the same
   * kind below. The outputs no longer belong to any part, and go.
   */
  const splitCell = (id: string): void => {
    const cell = cellsRef.current.find((value) => value.id === id)
    const view = views.get(id)
    if (!cell || !view) {
      notices.publish(t('langMenu.nb.splitWhere'))
      return
    }
    const text = view.state.doc.toString()
    const { from, to } = view.state.selection.main
    const trim = (part: string): string => part.replace(/^\n+|\n+$/g, '')
    const parts = (from === to ? [text.slice(0, from), text.slice(from)] : [text.slice(0, from), text.slice(from, to), text.slice(to)]).map(trim)
    // A cursor at the very start or end leaves an empty part, which Jupyter keeps as an empty cell too.
    const taken = new Set(cellsRef.current.map((value) => value.id))
    // Each part keeps the pictures it shows, which a Markdown cell carries in itself.
    const withPictures = (part: string): Record<string, unknown> => {
      const attachments = attachmentsFor(part, cell)
      const { attachments: _all, ...rest } = cell.rest
      return attachments ? { ...rest, attachments } : rest
    }
    const added = parts.slice(1).map((part) => {
      const fresh = newCell(cell.cell_type, part, taken)
      if (cell.cell_type === 'markdown') fresh.rest = withPictures(part)
      else {
        const attachments = attachmentsFor(part, cell)
        if (attachments) fresh.rest.attachments = attachments
      }
      taken.add(fresh.id)
      return fresh
    })
    resetInsertions()
    if (cell.rest.attachments) {
      changeCell(id, (value) => ({ ...value, rest: withPictures(parts[0]) }), false)
    }
    setSource(id, parts[0])
    clearCellOutputs(id)
    changeCells((list) => {
      const index = list.findIndex((value) => value.id === id)
      return [...list.slice(0, index + 1), ...added, ...list.slice(index + 1)]
    })
    focusCell(added[0].id, true, 'start')
  }

  /** Joins the selected cell with the one below or above it, keeping the kind of the upper one. */
  const mergeCells = (id: string, direction: 1 | -1): void => {
    const index = cellsRef.current.findIndex((value) => value.id === id)
    const otherIndex = index + direction
    if (index === -1 || otherIndex < 0 || otherIndex >= cellsRef.current.length) return
    const [upper, lower] = direction === 1 ? [cellsRef.current[index], cellsRef.current[otherIndex]] : [cellsRef.current[otherIndex], cellsRef.current[index]]
    const { source: lowerSource, attachments } = mergedAttachments(upper, lower)
    const text = [upper.source, lowerSource].filter((part) => part.trim()).join('\n\n')
    resetInsertions()
    if (attachments) changeCell(upper.id, (cell) => ({ ...cell, rest: { ...cell.rest, attachments } }), false)
    setSource(upper.id, text)
    clearCellOutputs(upper.id)
    changeCells((list) => list.filter((value) => value.id !== lower.id))
    focusCell(upper.id, false)
  }

  /** What the Jupyter menu asks for, on the selected cell. */
  const menuAction = (action: NotebookAction, id = selectedRef.current): void => {
    if (action === 'find') return find.current?.open(id ?? undefined)
    if (readOnlyRef.current && action !== 'interrupt' && action !== 'export-python') return
    const needsCell = !['run-all', 'interrupt', 'restart', 'restart-clear', 'restart-run-all', 'choose-kernel', 'clear-all', 'export-python', 'undo-delete', 'insert-code-below', 'insert-markdown-below', 'run-below'].includes(action)
    if (needsCell && (id === null || !cellsRef.current.some((cell) => cell.id === id))) {
      notices.publish(t('langMenu.nb.noCell'))
      return
    }
    const cell = id ?? ''
    switch (action) {
      case 'run-next':
        return keysFor(cell).run('next')
      case 'run':
        return keysFor(cell).run('stay')
      case 'run-insert':
        return keysFor(cell).run('insert')
      case 'run-all':
        return runCells(cellsRef.current.map((value) => value.id), 'all')
      case 'run-above':
        return runCells(cellsAround('above', cell), 'above')
      case 'run-to-here':
        return runCells(cellsAround('to-here', cell), 'to-here')
      case 'run-below':
        return runCells(cellsAround('below', cell), 'below')
      case 'interrupt':
        return interrupt()
      case 'restart':
        return restart()
      case 'restart-clear':
        restart()
        return clearOutputs()
      case 'restart-run-all':
        // The kernel takes the runs once it has started again.
        restart()
        return runCells(cellsRef.current.map((value) => value.id), 'all')
      case 'choose-kernel':
        return void chooseKernel()
      case 'insert-code-above':
        return insertCell('code', 'above', id)
      case 'insert-code-below':
        return insertCell('code', 'below', id)
      case 'insert-markdown-above':
        return insertCell('markdown', 'above', id)
      case 'insert-markdown-below':
        return insertCell('markdown', 'below', id)
      case 'to-code':
        return changeType(cell, 'code')
      case 'to-markdown':
        return changeType(cell, 'markdown')
      case 'to-raw':
        return changeType(cell, 'raw')
      case 'split':
        return splitCell(cell)
      case 'merge-below':
        return mergeCells(cell, 1)
      case 'merge-above':
        return mergeCells(cell, -1)
      case 'move-up':
        return moveCell(cell, -1)
      case 'move-down':
        return moveCell(cell, 1)
      case 'delete':
        return deleteCell(cell)
      case 'undo-delete':
        return undoDelete()
      case 'clear-cell':
        return clearCellOutputs(cell)
      case 'clear-all':
        return clearOutputs()
      case 'export-python':
        return void exportScript(currentPath(), current())
    }
  }
  const menuActionRef = useRef(menuAction)
  menuActionRef.current = menuAction
  useEffect(() => bindNotebook(api.id, currentPath, (action) => menuActionRef.current(action)), [api.id])

  /** The keys of each cell's editor. */
  const keysFor = (id: string): CellKeys => ({
    run(then) {
      if (readOnlyRef.current) return
      runCells([id])
      const index = cellsRef.current.findIndex((cell) => cell.id === id)
      if (then === 'stay') {
        if (cellsRef.current[index]?.cell_type === 'markdown') focusCell(id, false)
        return
      }
      if (then === 'insert' || index === cellsRef.current.length - 1) {
        insertCell('code', 'below', id)
        return
      }
      focusCell(cellsRef.current[index + 1].id, false)
    },
    leave: () => focusCell(id, false),
    move(direction) {
      const index = cellsRef.current.findIndex((cell) => cell.id === id)
      const next = cellsRef.current[index + direction]
      if (!next) return false
      focusCell(next.id, true, direction === 1 ? 'start' : 'end')
      return true
    },
    undoInsert: () => !readOnlyRef.current && undoInsert(id),
    redoInsert: () => !readOnlyRef.current && redoInsert(id),
    split: () => {
      if (!readOnlyRef.current) splitCell(id)
    }
  })

  /** Keys when no cell is being edited, as in Jupyter's command mode. */
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    // Only keys pressed on a cell itself, not in its editor or in an input of its outputs.
    const target = event.target as HTMLElement
    if (target !== event.currentTarget && !target.dataset.cell) return
    const primary = window.stemma.platform === 'darwin' ? event.metaKey : event.ctrlKey
    if (primary && !event.altKey && event.key.toLowerCase() === 'z') {
      // Otherwise Chromium can undo typing in the editor we just left.
      event.preventDefault()
      if (readOnly) return
      const changed = event.shiftKey ? redoInsert(selected) : selected && undoInsert(selected)
      if (changed) recordKey(event.shiftKey ? 'redo' : 'undo')
      return
    }
    if (!selected) return
    const index = cellsRef.current.findIndex((cell) => cell.id === selected)
    const mod = event.metaKey || event.ctrlKey
    const key = event.key
    const twice = (wanted: string): boolean => {
      const previous = lastKey.current
      lastKey.current = { key: wanted, at: Date.now() }
      return previous?.key === wanted && Date.now() - previous.at < 800
    }
    let handled = true
    if (key === 'Enter' && event.shiftKey) keysFor(selected).run('next')
    else if (key === 'Enter' && mod) keysFor(selected).run('stay')
    else if (key === 'Enter' && event.altKey) keysFor(selected).run('insert')
    else if (key === 'Enter') {
      const cell = cellsRef.current[index]
      const resume = cell?.cell_type === 'markdown' && (views.has(selected) || markdownHistory.get(selected, cell.source))
      focusCell(selected, true, resume ? 'keep' : 'end')
    }
    else if ((key === 'ArrowUp' || key === 'k') && !mod) {
      if (index > 0) focusCell(cellsRef.current[index - 1].id, false)
    } else if ((key === 'ArrowDown' || key === 'j') && !mod) {
      if (index < cellsRef.current.length - 1) focusCell(cellsRef.current[index + 1].id, false)
    } else if (key === 'i' && !mod) {
      if (twice('i')) interrupt()
    } else if (readOnly) return
    else if (key === 'a' && !mod) insertCell('code', 'above')
    else if (key === 'b' && !mod) insertCell('code', 'below')
    else if (key === 'M' && event.shiftKey && !mod) mergeCells(selected, 1)
    else if (key === 'm' && !mod) changeType(selected, 'markdown')
    else if (key === 'y' && !mod) changeType(selected, 'code')
    else if (key === 'r' && !mod) changeType(selected, 'raw')
    else if (key === 'd' && !mod) {
      if (twice('d')) deleteCell(selected)
    } else if (key === 'z' && !mod) undoDelete()
    else if (key === '0' && !mod) {
      if (twice('0')) restart()
    } else handled = false
    if (handled) event.preventDefault()
  }

  // An expanded formula above the clicked cell can close during the
  // handoff. Keep the cell under the pointer when the scroll range permits.
  const pressAnchor = useRef<{ cell: HTMLElement; top: number } | null>(null)
  useLayoutEffect(() => {
    const anchor = pressAnchor.current
    pressAnchor.current = null
    if (!anchor || !container.current || !anchor.cell.isConnected) return
    const change = anchor.cell.getBoundingClientRect().top - anchor.top
    if (Math.abs(change) > 1) container.current.scrollTop += change
  }, [editing])
  // A preview can shrink as soon as its first click opens the editor.
  // Don't let the second press of that same double-click act on the next
  // cell (or even its Run button) which may now be under the pointer.
  const openedByClick = useRef(false)
  const guardSecondClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (event.type === 'mousedown' && event.detail === 1) openedByClick.current = false
    if (event.detail === 2 && openedByClick.current && event.button === 0) {
      event.preventDefault()
      event.stopPropagation()
    }
  }

  /** Local navigation and writes are confined to the authored Markdown body. */
  const onClick = (event: MouseEvent<HTMLDivElement>): void => {
    // A previous Markdown editor can be much taller than its preview. Retire it
    // in the same click that reads the target and caret, never between down and up.
    const target = event.target as Element
    if (editing !== selected) {
      const cell = target.closest<HTMLElement>('.nb-cell')
      if (mode === 'live' && editing && cell && cell.dataset.cell !== editing) {
        pressAnchor.current = { cell, top: cell.getBoundingClientRect().top }
      }
      setEditing(null)
    }
    const body = target.closest('.nb-body > .nb-markdown')
    const link = target.closest<HTMLAnchorElement>('a[href]')
    if (link) {
      event.preventDefault()
      if (event.button !== 0 && event.button !== 1) return
      const href = link.getAttribute('href') ?? ''
      if (/^https?:\/\//i.test(href)) window.open(href)
      else if (body) followCellLink(event, link, currentPath())
      return
    }
    if (!body || event.button !== 0) return
    const label = target.closest<HTMLElement>('[data-equation-label]')?.dataset.equationLabel
    if (label) {
      science.follow(label)
      return
    }
    const id = body.closest<HTMLElement>('.nb-cell')?.dataset.cell
    const cell = cellsRef.current.find((item) => item.id === id)
    if (!cell || cell.cell_type !== 'markdown' || readOnly) return
    if (target.closest('figure.plot')) {
      if (target.closest('.cm-plot-edit')) focusCell(cell.id, true, sourcePosition(cell.source, event) ?? 'keep')
      return
    }
    if (target instanceof HTMLInputElement && target.dataset.taskLine) {
      const number = Number(target.dataset.taskLine)
      const source = markdownHistory.toggle(cell.id, cell.source, number, (change) => {
        // A rendered checkbox changes the text without mounting a cell editor.
        const place = editTrail.track(currentPath(), 'markdown', change, cell.id)
        if (place) place.notebookTop = container.current?.scrollTop
      })
      if (source === null) {
        event.preventDefault()
        return
      }
      undone.current = []
      changeCell(cell.id, (item) => ({ ...item, source }))
      // The refreshed checkbox replaces the old DOM node. Keep keyboard focus on it.
      requestAnimationFrame(() => body.querySelector<HTMLInputElement>(`[data-task-line="${number}"]`)?.focus({ preventScroll: true }))
    } else if (!target.closest('button, input, summary, a, video, audio') && window.getSelection()?.isCollapsed !== false) {
      openedByClick.current = true
      focusCell(cell.id, true, sourcePosition(cell.source, event) ?? 'keep')
    }
  }

  const onDoubleClick = (event: MouseEvent<HTMLDivElement>): void => {
    if (readOnly) return
    const target = event.target as Element
    if (!target.closest('.nb-body > .nb-markdown') || target.closest('a, button, summary, input')) return
    const id = target.closest<HTMLElement>('.nb-cell')?.dataset.cell
    const cell = cellsRef.current.find((item) => item.id === id)
    if (cell?.cell_type === 'markdown') focusCell(cell.id, true, sourcePosition(cell.source, event) ?? 'keep')
  }

  const { focusMode, focusUnit, typewriterScroll, formatBar } = useSettings()
  const reserveFormatBar = formatBar && !readOnly && cells.some((cell) => cell.cell_type === 'markdown')
  const bySection = focusMode && focusUnit === 'section'
  // The text in cellsRef also includes edits made while focus mode was off.
  const headings = useMemo(() => bySection ? notebookOutline(cellsRef.current, false) : [], [bySection, cells])
  const focusedIndex = focusMode ? cells.findIndex((cell) => cell.id === selected) : -1
  const section = bySection && focusedIndex >= 0 ? notebookFocusSection(headings, focusedIndex, cells.length) : null

  // While typing, only a change of heading levels can move the section boundaries.
  const headingsChanged = (index: number, text: string): boolean => {
    const before = headings.filter((heading) => heading.cell === index)
    const after = renderedHeadings(text)
    return before.length !== after.length || before.some((heading, i) => heading.level !== after[i].level)
  }

  const warnings = useMemo(() => outputWarnings(cells, lastRuns.current), [cells])
  const language = notebookLanguage(notebookRef.current)
  const kernelLabel =
    kernelInfo?.display ??
    (language === 'python' && chosenPython(currentPath()) !== null ? 'Python' : undefined) ??
    (notebookRef.current?.metadata.kernelspec as { display_name?: string } | undefined)?.display_name ??
    (language === 'java' ? JSHELL_SPEC.display : language === 'cpp' ? 'C++' : language === 'c' ? 'C' : 'Python')

  // The status bar shows which cell is selected, how it is being worked on and what the kernel does.
  const statusOwner = useRef({}).current
  // Kept out of the state: typing in a cell must not draw the notebook again.
  const cursorRef = useRef<{ cell: string; line: number; column: number; selected: number } | null>(null)
  const statusRef = useRef<() => void>(() => undefined)
  statusRef.current = (): void => {
    if (load.kind !== 'ready') return
    const list = cellsRef.current
    const index = list.findIndex((cell) => cell.id === selected)
    const cell = index === -1 ? undefined : list[index]
    const states = Object.values(running)
    const typing = !readOnly && editing !== null && editing === selected && cursorRef.current?.cell === editing ? cursorRef.current : null
    publishDetail(statusOwner, path, {
      kind: 'notebook',
      language,
      notebookMode: mode,
      mode: editing !== null && editing === selected && !readOnly ? 'edit' : 'command',
      cell: index + 1,
      cells: list.length,
      cellType: cell?.cell_type ?? null,
      executionCount: cell?.cell_type === 'code' ? (cell.execution_count ?? null) : null,
      ...(typing ? { line: typing.line, column: typing.column, selected: typing.selected } : {}),
      running: states.filter((state) => state === 'running').length,
      queued: states.filter((state) => state === 'queued').length,
      timing: timing.summary(list, lastRuns.current),
      kernel: kernelState,
      kernelName: kernelLabel,
      goToCell: (at) => {
        const target = cellsRef.current[at]
        if (!target) return
        api.setActive()
        focusCell(target.id, false)
      },
      chooseKernel: () => void chooseKernel()
    })
  }
  useEffect(() => statusRef.current(), [load.kind, cells, selected, editing, running, kernelState, kernelLabel, language, path, mode])
  useEffect(() => {
    // Of two tabs of one notebook, the status bar follows the one in front.
    const subscription = api.onDidActiveChange(({ isActive }) => {
      if (isActive) {
        focusNotebook()
        statusRef.current()
      }
    })
    return () => {
      subscription.dispose()
      publishDetail(statusOwner, '', null)
    }
  }, [api])

  return (
    <div
      className="notebook-panel editor-panel"
      onKeyDownCapture={(event) => find.current?.keyDown(event)}
      onFocusCapture={() => {
        if (documentRef.current) noteFocus(documentRef.current)
      }}
      data-path={path}
      data-mode={mode}
      data-read-only={readOnly || undefined}
      data-save-state={saveState}
      data-kernel={kernelState}
      data-language={language}
    >
      <div className="nb-toolbar" role="toolbar" aria-label={t('notebook.toolbar')}>
        <button type="button" disabled={readOnly} onClick={() => runCells(cellsRef.current.map((cell) => cell.id), 'all')} title={t('notebook.runAll')}>
          <FastForward size={16} className="icon-filled" aria-hidden="true" /> <span>{t('notebook.runAll')}</span>
        </button>
        <button type="button" onClick={interrupt} disabled={kernelState !== 'busy'} title={t('notebook.interrupt')}>
          <Square size={14} className="icon-filled" aria-hidden="true" /> <span>{t('notebook.interrupt')}</span>
        </button>
        <button type="button" disabled={readOnly} onClick={restart} title={t('notebook.restart')}>
          <RotateCw size={16} aria-hidden="true" /> <span>{t('notebook.restart')}</span>
        </button>
        <button type="button" disabled={readOnly} onClick={clearOutputs} title={t('notebook.clearOutputs')}>
          <span>{t('notebook.clearOutputs')}</span>
        </button>
        <div className="nb-insert">
          <button type="button" disabled={readOnly} aria-label={t('langMenu.nb.insert-code-below')} onClick={() => insertCell('code', 'below')}>
            <Plus size={14} aria-hidden="true" /> <span>{t('notebook.addCode')}</span>
          </button>
          <button type="button" disabled={readOnly} aria-label={t('langMenu.nb.insert-markdown-below')} onClick={() => insertCell('markdown', 'below')}>
            <Plus size={14} aria-hidden="true" /> <span>{t('notebook.addMarkdown')}</span>
          </button>
        </div>
        <button
          type="button"
          className="nb-kernel"
          disabled={readOnly}
          title={[kernelInfo?.python, t('notebook.kernel.choose')].filter(Boolean).join('\n')}
          aria-label={t('notebook.kernel.chooseNamed', { name: kernelLabel })}
          aria-busy={lookingForKernels}
          onClick={() => {
            // Counts as the menu command, for the sandbox's exercises.
            recordCommand('lang:nb:choose-kernel')
            void chooseKernel()
          }}
        >
          <span className="nb-kernel-dot" data-state={kernelState} />
          <span className="nb-kernel-name">{kernelLabel}</span>
          <span className="nb-kernel-state">{lookingForKernels ? t('notebook.kernel.looking') : t(STATE_LABEL[kernelState])}</span>
          <ChevronDown className="nb-kernel-caret" size={14} aria-hidden="true" />
        </button>
      </div>
      {load.kind === 'ready' && (
        <NotebookFind
          key={generation}
          ref={find}
          container={container}
          views={views}
          cells={cellsRef}
          changes={outlineChanges}
          selected={selected}
          select={selectCell}
          mode={mode}
          readOnly={readOnly}
          replacePreview={(cell, spec) => {
            if (readOnlyRef.current) return
            const change = markdownHistory.replace(cell.id, cell.source, spec)
            const place = editTrail.track(currentPath(), 'markdown', change, cell.id)
            if (place) place.notebookTop = container.current?.scrollTop
            undone.current = []
            changeCell(cell.id, (item) => ({ ...item, source: change.state.doc.toString() }))
          }}
        />
      )}
      {failure && !readOnly && (missingAt && language === 'python' ? (
        <KernelHelp python={missingAt} looking={lookingForKernels} onChoose={chooseKernel} onRetry={switchKernel} />
      ) : (
        <div className="editor-banner nb-failure" role="alert">
          <span>{failure}</span>
          <button type="button" disabled={lookingForKernels} onClick={() => void chooseKernel()}>{t('notebook.switch')}</button>
          <button type="button" onClick={switchKernel}>{t('editor.retry')}</button>
        </div>
      ))}
      {saveState === 'conflict' && (
        <SaveConflict path={path} reload={show} />
      )}
      {saveState === 'error' && (
        <SaveIssue path={path}>
          <span>{t('editor.saveFailed', { message: saveError ?? '' })}</span>
          <button type="button" onClick={() => void saverRef.current?.flush()}>
            {t('editor.retry')}
          </button>
        </SaveIssue>
      )}
      {load.kind === 'failed' && (
        <div className="editor-message">
          <p>{t('editor.cannotOpen', { name: baseName(path) })}</p>
          <p className="muted">{load.message}</p>
        </div>
      )}
      {load.kind === 'ready' && (
        <div className="editor-body">
          <div
            className="nb-cells"
            data-format-space={reserveFormatBar || undefined}
            data-typewriter={(focusMode && typewriterScroll) || undefined}
            ref={container}
            tabIndex={-1}
            onKeyDown={onKeyDown}
            onClick={onClick}
            onAuxClick={onClick}
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setEditing(null)
            }}
            onMouseDownCapture={guardSecondClick}
            onClickCapture={guardSecondClick}
            onDoubleClickCapture={guardSecondClick}
            onDoubleClick={onDoubleClick}
          >
            {cells.map((cell, index) => {
              const state = running[cell.id]
              const lastRun = lastRuns.current.get(cell.id)
              const warning = state !== 'running' && warnings.get(cell.id)
              const warningAction = warning && !cell.source.trim() ? 'clear-cell' : warning === 'edited' || warning === 'kernel' ? 'run' : 'run-to-here'
              const markdown = cell.cell_type === 'markdown'
              // In source and marker views every Markdown cell keeps its editor,
              // including after Escape or a run. Reading always uses the rendered body.
              const rendered = markdown && (mode === 'read' || (mode === 'live' && editing !== cell.id))
              if (markdown && !layouts.has(cell.id)) layouts.set(cell.id, new MarkdownLayout())
              const revision = markdownRevisions.get(cell.id) ?? 0
              const dim = section ? index < section.first || index > section.last : focusedIndex >= 0 && index !== focusedIndex
              return (
                <div
                  key={`${generation}:${cell.id}`}
                  className="nb-cell"
                  data-cell={cell.id}
                  data-type={cell.cell_type}
                  data-selected={selected === cell.id || undefined}
                  data-editing={(!readOnly && editing === cell.id) || undefined}
                  data-focus-dim={dim || undefined}
                  data-run={state}
                  tabIndex={-1}
                  onMouseDown={(event) => {
                    setSelected(cell.id)
                    if ((event.target as Element).closest('.nb-gutter') && !(event.target as Element).closest('button')) {
                      event.preventDefault()
                      focusCell(cell.id, false)
                    }
                  }}
                  onContextMenu={(event) => {
                    const target = event.target as Element
                    if (event.defaultPrevented || target.closest('input, textarea, select, .nb-output, .cm-panels, .cm-tooltip')) return
                    const item = documentRef.current?.notebookMenu?.(cell.id)
                    if (!item?.cell) return
                    event.preventDefault()
                    api.setActive()
                    selectCell(cell.id)
                    const preview = target.closest('.nb-markdown') ? target : undefined
                    const position = preview ? sourcePosition(item.cell.source, event) : undefined
                    // Enter the target before building the menu so the same code,
                    // math and table commands operate on the same cursor as a click.
                    const activate = preview && !item.readOnly && position !== undefined &&
                      target.closest('td, th, [data-cell-latex], .math-block, .nb-fence pre') &&
                      !target.closest('a, button') && window.getSelection()?.isCollapsed !== false
                    if (activate) flushSync(() => focusCell(cell.id, true, position))
                    const view = activate || target.closest('.cm-editor') ? views.get(cell.id) : undefined
                    const pathAtOpen = currentPath()
                    showCellMenu({
                      item: activate ? documentRef.current?.notebookMenu?.(cell.id) ?? item : item,
                      view, preview: activate ? undefined : preview, count: cells.length, path: pathAtOpen,
                      valid: () => api.isActive && selectedRef.current === cell.id && currentPath() === pathAtOpen &&
                        readOnlyRef.current === item.readOnly && cellsRef.current[index] === item.cell &&
                        notebookMenuLanguage(notebookRef.current) === item.language,
                      edit: () => focusCell(cell.id, true, position ?? 'keep'),
                      run: (action) => {
                        recordCommand('lang:nb:' + action, currentPath())
                        menuActionRef.current(action, cell.id)
                      }
                    })
                  }}
                  onFocus={(event) => {
                    if (event.target === event.currentTarget || (event.target as Element).closest('.nb-markdown')) {
                      setSelected(cell.id)
                      // Pointer focus precedes click. Keyboard and programmatic focus stand alone.
                      if (!event.currentTarget.matches(':active')) setEditing(null)
                    }
                  }}
                >
                  <div className="nb-gutter">
                    {cell.cell_type === 'code' && (
                      <>
                        <button
                          type="button"
                          className="nb-run"
                          disabled={readOnly}
                          aria-label={t('notebook.runCell')}
                          title={t('notebook.runCell')}
                          onClick={() => runCells([cell.id])}
                        >
                          <Play size={14} className="icon-filled" aria-hidden="true" />
                        </button>
                        <span className="nb-count">
                          [{state === 'queued' || state === 'running' ? '*' : (cell.execution_count ?? ' ')}]
                        </span>
                      </>
                    )}
                  </div>
                  <div className="nb-body">
                    {rendered ? (
                      <MarkdownPreview
                        plots={science.positions.get(cell.id)?.plots}
                        layout={layouts.get(cell.id)!}
                        cell={cellsRef.current[index]}
                        readOnly={readOnly}
                        path={path}
                        context={science.context}
                      />
                    ) : (
                      <StagedEditor
                        queue={editorQueue}
                        index={index}
                        selected={selected === cell.id}
                        key={markdown ? revision : 'text'}
                        type={cell.cell_type}
                        mode={mode}
                        path={path}
                        markdownExtensions={markdown ? markdownExtensions(cell.id) : undefined}
                        layout={markdown ? layouts.get(cell.id) : undefined}
                        markdownState={markdown && !views.has(cell.id) ? markdownHistory.get(cell.id, cellsRef.current[index]?.source ?? cell.source) : undefined}
                        pendingSelection={pending.current?.id === cell.id ? pending.current.position : undefined}
                        onSaveState={(state) => {
                          if ((markdownRevisions.get(cell.id) ?? 0) !== revision) return
                          const latest = cellsRef.current.find((item) => item.id === cell.id)
                          if (latest?.cell_type === 'markdown' && state.doc.toString() === latest.source.replace(/\r\n?/g, '\n')) markdownHistory.save(cell.id, state)
                        }}
                        initial={cellsRef.current[index]?.id === cell.id ? cellsRef.current[index].source : cell.source}
                        placeholderText={t(cell.cell_type === 'markdown' ? 'notebook.markdownPlaceholder' : 'notebook.codePlaceholder')}
                        onChange={(text, update) => {
                          trackEdits(update, currentPath(), cell.cell_type === 'markdown' ? 'markdown' : 'text', cell.id, container.current)
                          undone.current = []
                          if (cell.cell_type === 'markdown') science.changed(cell.id, text)
                          // Redraw when a warning or its action changes, including undo.
                          const run = lastRuns.current.get(cell.id)
                          const changed = run !== undefined &&
                            (matchesSource(run, cell.source) !== matchesSource(run, text) || Boolean(cell.source.trim()) !== Boolean(text.trim()))
                          const boundariesChanged = bySection && cell.cell_type === 'markdown' && headingsChanged(index, text)
                          changeCell(cell.id, (value) => ({ ...value, source: text }), changed || boundariesChanged)
                        }}
                        onFocus={() => {
                          setSelected(cell.id)
                          setEditing(cell.id)
                        }}
                        onCursor={(line, column, selected) => {
                          cursorRef.current = { cell: cell.id, line, column, selected }
                          statusRef.current()
                        }}
                        keys={keysFor(cell.id)}
                        autoFocus={editing === cell.id}
                        focusUnit={index === focusedIndex && editing === cell.id ? focusUnit : undefined}
                        language={language}
                        kernelName={notebookRef.current ? kernelNameOf(notebookRef.current) : ''}
                        code={() => ({
                          language,
                          kernelName: notebookRef.current ? kernelNameOf(notebookRef.current) : '',
                          path: currentPath(),
                          cellId: cell.id,
                          cells: notebookCodeCells(cellsRef.current)
                        })}
                        onView={(view) => {
                          if (view) {
                            views.set(cell.id, view)
                            if (pending.current?.id === cell.id) pending.current = null
                          } else views.delete(cell.id)
                        }}
                      />
                    )}
                    {cell.cell_type === 'code' && (state || lastRun?.timing) && (
                      <CellDuration timing={lastRun?.timing} queued={state === 'queued'} edited={lastRun?.source !== cell.source} />
                    )}
                    {warning && (
                      <div className="nb-output-warning">
                        <span>{warning === 'kernel'
                          ? t('notebook.output.kernel', { name: previousKernel(cell) ?? t('notebook.unknownKernel') })
                          : t(`notebook.output.${warning}`)}</span>
                        <button
                          type="button"
                          disabled={readOnly || state === 'queued'}
                          onClick={() => {
                            recordCommand('lang:nb:' + warningAction, currentPath())
                            menuAction(warningAction, cell.id)
                          }}
                        >
                          {t(`langMenu.nb.${warningAction}`)}
                        </button>
                      </div>
                    )}
                    {!warning && state !== 'running' && cell.outputs.length > 0 && !lastRun?.sequence && (
                      <div className="nb-output-unknown">{t('notebook.output.unknown')}</div>
                    )}
                    <Outputs outputs={cell.outputs} metadata={cell.metadata} />
                    {inputRequest?.cell === cell.id && (
                      <form
                        className="nb-input"
                        onSubmit={(event) => {
                          event.preventDefault()
                          const field = event.currentTarget.elements.namedItem('value') as HTMLInputElement
                          sendInput(field.value)
                        }}
                      >
                        <label>
                          <span>{inputRequest.prompt}</span>
                          <input
                            name="value"
                            type={inputRequest.password ? 'password' : 'text'}
                            autoFocus
                            aria-label={t('notebook.input')}
                          />
                        </label>
                      </form>
                    )}
                  </div>
                  {!readOnly && <div className="nb-cell-tools">
                    {language === 'cpp' && cell.cell_type === 'code' && <PrintExpression editor={() => views.get(cell.id)} />}
                    <button type="button" title={t('notebook.moveUp')} aria-label={t('notebook.moveUp')} onClick={() => moveCell(cell.id, -1)}>
                      <ArrowUp size={14} aria-hidden="true" />
                    </button>
                    <button type="button" title={t('notebook.moveDown')} aria-label={t('notebook.moveDown')} onClick={() => moveCell(cell.id, 1)}>
                      <ArrowDown size={14} aria-hidden="true" />
                    </button>
                    <button type="button" title={t('notebook.deleteCell')} aria-label={t('notebook.deleteCell')} onClick={() => deleteCell(cell.id)}>
                      <X size={14} aria-hidden="true" />
                    </button>
                  </div>}
                </div>
              )
            })}
            <NotebookViewport container={container} mode={mode} />
          </div>
          {reserveFormatBar && editing && editing === selected && cells.some((item) => item.id === editing && item.cell_type === 'markdown') && (
            <FormatBar kind="markdown" onApply={(id) => {
              if (editingRef.current === editing) documentRef.current?.editMarkdownCell?.((state) => applyFormatById(state, id, 'markdown'))
            }} />
          )}
        </div>
      )}
    </div>
  )
}
