import { isolateHistory } from '@codemirror/commands'
import { DRAFT_FILE } from '../../../shared/run'
import { CodeXml, FastForward, Play, Plus, RotateCw, Square, X } from 'lucide-react'
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { bracketMatching, indentOnInput, indentUnit } from '@codemirror/language'
import { Compartment, EditorState, Prec } from '@codemirror/state'
import { drawSelection, EditorView, keymap, lineNumbers } from '@codemirror/view'
import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { nativeLanguage } from '../../../shared/nativeKernel'
import { editorKeymap } from '../editor/editorKeymap'
import type { KernelEvent, KernelInfo, KernelState } from '../../../shared/kernel'
import { appendOutput, JSHELL_SPEC, newCell } from '../../../shared/notebook'
import type { NotebookCell, NotebookOutput } from '../../../shared/notebook'
import { javaSnippet, javaSnippetPath, unwrapJava } from '../../../shared/javaSnippet'
import { notices } from '../fileOps'
import { LANGUAGE_NAMES } from '../../../shared/run'
import type { RunLanguage } from '../../../shared/run'
import { completion } from '../editor/completion'
import { draftCodeIntelligence } from '../editor/codeIntelligence'
import { resyncOwner } from '../editor/embeddedCode'
import { languageSupport } from '../editor/languages'
import { editorTheme } from '../editor/theme'
import { describeError } from '../errors'
import { PanelEmpty } from '../panels/PanelHeader'
import { t, useLocale } from '../i18n'
import { CellEditor } from '../notebook/CellEditor'
import { PrintExpression } from '../notebook/PrintExpression'
import type { CellKeys } from '../notebook/CellEditor'
import { Outputs } from '../notebook/outputs'
import { bindDraftCode, startRun, stopRun, useOutput } from '../run/runs'
import { useSettings } from '../settings'
import { revealCodeDraft } from '../pageCommands'
import { codeDraft } from './codeDraft'
import type { CodeDraftMode, CodeDraftState } from './codeDraft'
import type { DraftPageHandle, DraftPageProps } from './types'

/** What the scratchpad's cells are called for pyright, which reads them as one hidden file in the open folder. */
const DRAFT_CELLS = 'Scratchpad cells'

/**
 * The code draft uses cells that share a kernel, started in
 * the open folder, or one piece of Python, C or C++ run as a program, with
 * its output in the output panel. Its kernel lives as long as the page,
 * and starts over when the draft is cleared.
 */

const LANGUAGES: RunLanguage[] = ['python', 'cpp', 'c', 'java']

type RunState = 'queued' | 'running'

let sessions = 0
function newSession(): string {
  return `draft-${Date.now().toString(36)}-${++sessions}`
}

/** The editor of the piece of code. */
function CodeEditor(props: { language: RunLanguage; initial: string; generation: number; onChange(text: string): void; onRun(): void; onView(view: EditorView | null): void }) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const kind = useRef(new Compartment()).current
  const { codeCompletion, languageServices } = useSettings()
  const handlers = useRef(props)
  handlers.current = props

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: props.initial,
        extensions: [
          Prec.highest(keymap.of([{ key: 'Mod-Enter', run: () => (handlers.current.onRun(), true) }])),
          lineNumbers(),
          history(),
          drawSelection(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          EditorState.tabSize.of(4),
          indentUnit.of('    '),
          keymap.of([...closeBracketsKeymap, ...editorKeymap, ...historyKeymap, indentWithTab]),
          kind.of([]),
          editorTheme(false),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) handlers.current.onChange(update.state.doc.toString())
          })
        ]
      })
    })
    view.current = editor
    handlers.current.onView(editor)
    return () => {
      handlers.current.onView(null)
      view.current = null
      editor.destroy()
    }
    // A new editor for each generation: the draft was cleared.
  }, [props.generation])

  useEffect(() => {
    let current = true
    const language = props.language === 'c' ? 'cpp' : props.language
    void languageSupport(language).then((support) => {
      if (!current) return
      const assist = [completion(language, codeCompletion), languageServices ? draftCodeIntelligence(props.language) : []]
      view.current?.dispatch({ effects: kind.reconfigure([support, assist]) })
    })
    return () => {
      current = false
    }
  }, [props.language, props.generation, codeCompletion, languageServices])

  return <div className="draft-code-editor" ref={host} />
}

const CodeDraftPage = forwardRef<DraftPageHandle, DraftPageProps>(function CodeDraftPage({ root }, ref) {
  useLocale()
  const [state, setState] = useState<CodeDraftState>(codeDraft.get)
  /** What this page last set: anything else came from the bar, which cleared the draft. */
  const mine = useRef<CodeDraftState>(codeDraft.get())
  /** The draft as it is now: typing changes it without drawing the page again, so `state` can be behind. */
  const stateRef = useRef(state)
  const [generation, setGeneration] = useState(0)
  const [specs, setSpecs] = useState<(typeof JSHELL_SPEC)[]>([])
  const { nativeKernelPython, pythonPath } = useSettings()
  useEffect(() => {
    if (state.mode !== 'notebook') return
    let live = true
    const timer = setTimeout(() => {
      void window.stemma.kernel.specs().then((found) => {
        if (live) setSpecs(found.filter((spec) => nativeLanguage(spec.language, spec.name)))
      }).catch(() => { if (live) setSpecs([]) })
    }, 250)
    return () => { live = false; clearTimeout(timer) }
  }, [state.mode, nativeKernelPython, pythonPath])
  const [running, setRunning] = useState<Readonly<Record<string, RunState>>>({})
  const [kernelState, setKernelState] = useState<KernelState | 'off'>('off')
  const [kernelInfo, setKernelInfo] = useState<KernelInfo | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [inputRequest, setInputRequest] = useState<{ cell: string; prompt: string; password: boolean } | null>(null)
  const views = useRef(new Map<string, EditorView>()).current
  const codeView = useRef<EditorView | null>(null)
  const sessionRef = useRef(newSession())
  const kernel = useRef({ started: false, ready: false, pending: [] as { exec: string; code: string }[] }).current
  const begun = useRef(new Set<string>()).current
  const execs = useRef(new Map<string, string>()).current
  const latestExec = useRef(new Map<string, string>()).current
  const clearOnNext = useRef(new Set<string>()).current
  const execCounter = useRef(0)
  const runningRef = useRef(running)
  runningRef.current = running

  const resyncTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** Changes the draft; `show` also draws the page again, which typing does not need. */
  const change = useCallback((next: (state: CodeDraftState) => CodeDraftState, show = true): void => {
    const value = next(codeDraft.get())
    mine.current = value
    codeDraft.set(value)
    stateRef.current = value
    if (show) {
      setState(value)
      // Cells added, deleted or cleared: pyright reads them again, once the editors have caught up.
      clearTimeout(resyncTimer.current)
      resyncTimer.current = setTimeout(() => resyncOwner(DRAFT_CELLS), 300)
    }
  }, [])

  const changeCell = useCallback(
    (id: string, next: (cell: NotebookCell) => NotebookCell, show = true): void =>
      change((value) => ({ ...value, cells: value.cells.map((cell) => (cell.id === id ? next(cell) : cell)) }), show),
    [change]
  )

  const stopKernel = (): void => {
    void window.stemma.kernel.stop(sessionRef.current)
    sessionRef.current = newSession()
    kernel.started = false
    kernel.ready = false
    kernel.pending.length = 0
    execs.clear()
    begun.clear()
    latestExec.clear()
    clearOnNext.clear()
    setRunning({})
    setInputRequest(null)
    setKernelState('off')
    setKernelInfo(null)
    setFailure(null)
  }

  // Read once kept, and again when the bar clears it: then the kernel starts over too.
  useEffect(() => {
    const follow = (): void => {
      const value = codeDraft.get()
      if (value === mine.current) return
      mine.current = value
      stateRef.current = value
      setState(value)
      setGeneration((before) => before + 1)
      if (codeDraftEmptied(value)) stopKernel()
    }
    follow()
    return codeDraft.subscribe(follow)
  }, [])

  // The kernel runs in the folder that was open when it started: another folder starts it over.
  const startedIn = useRef(root)
  useEffect(() => {
    if (startedIn.current === root) return
    startedIn.current = root
    if (kernel.started) stopKernel()
  }, [root])

  useEffect(() => revealCodeDraft.subscribe((number) => {
    const view = codeView.current
    if (!view || number < 1 || number > view.state.doc.lines) return
    view.dispatch({ selection: { anchor: view.state.doc.line(number).from }, scrollIntoView: true })
    view.focus()
  }), [])

  // "Run again" in the output panel takes the code as it is then.
  useEffect(() => {
    bindDraftCode(() => ({ language: codeDraft.get().language, code: codeDraft.get().code }))
    return () => bindDraftCode(null)
  }, [])

  useImperativeHandle(
    ref,
    () => ({
      focus: () => {
        if (stateRef.current.mode === 'code') codeView.current?.focus()
        else views.get(stateRef.current.cells[stateRef.current.cells.length - 1]?.id ?? '')?.focus()
      }
    }),
    []
  )

  // ------------------------------------------------------------- Kernel

  const finishRun = useCallback((cell: string) => {
    setRunning((before) => {
      const { [cell]: _done, ...rest } = before
      return rest
    })
    setInputRequest((request) => (request?.cell === cell ? null : request))
  }, [])

  useEffect(() => {
    const onEvent = (event: KernelEvent): void => {
      if (event.session !== sessionRef.current) return
      if ('id' in event && event.id && !(event.type === 'done' && event.status === 'aborted')) {
        const cell = execs.get(event.id)
        if (cell && latestExec.get(cell) === event.id && !begun.has(event.id)) {
          begun.add(event.id)
          changeCell(cell, (value) => ({ ...value, outputs: [], execution_count: null }))
        }
      }
      switch (event.type) {
        case 'started':
          kernel.ready = true
          setKernelInfo(event.kernel)
          setFailure(null)
          setKernelState((before) => (before === 'starting' ? 'idle' : before))
          for (const { exec, code } of kernel.pending.splice(0)) void window.stemma.kernel.execute(sessionRef.current, exec, code)
          break
        case 'status':
          setKernelState(event.state)
          break
        case 'count': {
          const cell = execs.get(event.id)
          if (!cell || latestExec.get(cell) !== event.id) break
          changeCell(cell, (value) => ({ ...value, execution_count: event.count }))
          setRunning((before) => ({ ...before, [cell]: 'running' }))
          break
        }
        case 'output':
        case 'update':
        case 'clear': {
          if (event.type === 'update') {
            const displayId = event.output.display_id
            change((value) => ({
              ...value,
              cells: value.cells.map((cell) =>
                cell.outputs.some((output) => output.display_id === displayId)
                  ? { ...cell, outputs: cell.outputs.map((output) => (output.display_id === displayId ? { ...output, data: event.output.data, metadata: event.output.metadata } : output)) }
                  : cell
              )
            }))
            break
          }
          const cell = execs.get(event.id)
          if (!cell || latestExec.get(cell) !== event.id) break
          if (event.type === 'clear') {
            if (event.wait) clearOnNext.add(event.id)
            else changeCell(cell, (value) => ({ ...value, outputs: [] }))
            break
          }
          const fresh = clearOnNext.delete(event.id)
          changeCell(cell, (value) => ({ ...value, outputs: appendOutput(fresh ? [] : value.outputs, event.output as NotebookOutput) }))
          break
        }
        case 'input': {
          const cell = (event.id && execs.get(event.id)) || Object.keys(runningRef.current)[0]
          if (cell) setInputRequest({ cell, prompt: event.prompt, password: event.password })
          break
        }
        case 'done': {
          const cell = execs.get(event.id)
          clearOnNext.delete(event.id)
          if (cell && latestExec.get(cell) === event.id) finishRun(cell)
          else execs.delete(event.id)
          break
        }
        case 'fail':
          setFailure(event.message)
          break
        case 'exit':
          kernel.started = false
          kernel.ready = false
          kernel.pending.length = 0
          execs.clear()
          latestExec.clear()
          begun.clear()
          clearOnNext.clear()
          setRunning({})
          setInputRequest(null)
          setKernelState((before) => (before === 'starting' ? 'off' : 'dead'))
          break
      }
    }
    const unsubscribe = window.stemma.kernel.onEvent(onEvent)
    return () => {
      unsubscribe()
      void window.stemma.kernel.stop(sessionRef.current)
    }
  }, [])

  const startKernel = (): void => {
    if (kernel.started) return
    kernel.started = true
    kernel.ready = false
    setFailure(null)
    setKernelState('starting')
    const { notebookLanguage, nativeSpec } = stateRef.current
    const session = sessionRef.current
    void window.stemma.kernel.start({
      session, path: '', inFolder: true,
      kernelName: nativeSpec?.name ?? (notebookLanguage === 'java' ? JSHELL_SPEC.name : 'python3'),
      native: notebookLanguage === 'c' || notebookLanguage === 'cpp' ? notebookLanguage : undefined
    }).catch((error: unknown) => {
      if (session !== sessionRef.current) return
      stopKernel()
      setKernelState('off')
      setFailure(describeError(error))
    })
  }

  const runCells = (ids: string[]): void => {
    const toRun: { exec: string; code: string; cell: string }[] = []
    for (const id of ids) {
      const cell = codeDraft.get().cells.find((value) => value.id === id)
      if (!cell) continue
      if (!cell.source.trim()) continue
      execCounter.current += 1
      const exec = `${id}:${execCounter.current}`
      const previous = latestExec.get(id)
      if (previous) {
        execs.delete(previous)
        begun.delete(previous)
      }
      execs.set(exec, id)
      latestExec.set(id, exec)
      toRun.push({ exec, code: cell.source, cell: id })
    }
    if (toRun.length === 0) return
    setRunning((before) => ({ ...before, ...Object.fromEntries(toRun.map(({ cell }) => [cell, 'queued' as const])) }))
    startKernel()
    for (const { exec, code } of toRun) {
      if (kernel.ready) void window.stemma.kernel.execute(sessionRef.current, exec, code)
      else kernel.pending.push({ exec, code })
    }
  }

  const restart = (): void => {
    if (stateRef.current.nativeSpec) {
      stopKernel()
      return startKernel()
    }
    if (!kernel.started) return
    kernel.pending.length = 0
    setRunning({})
    setInputRequest(null)
    void window.stemma.kernel.restart(sessionRef.current)
  }

  // -------------------------------------------------------------- Cells

  /** A new cell after `after` (or at the end), whose editor takes the keys. */
  const [focusNew, setFocusNew] = useState<string | null>(null)
  const addCell = (after?: string): void => {
    const cell = newCell('code', '', new Set(codeDraft.get().cells.map(({ id }) => id)))
    change((value) => {
      const at = after === undefined ? value.cells.length : value.cells.findIndex(({ id }) => id === after) + 1
      return { ...value, cells: [...value.cells.slice(0, at), cell, ...value.cells.slice(at)] }
    })
    setFocusNew(cell.id)
  }

  const deleteCell = (id: string): void => {
    change((value) => {
      const cells = value.cells.filter((cell) => cell.id !== id)
      return { ...value, cells: cells.length > 0 ? cells : [newCell('code')] }
    })
  }

  const keysFor = (id: string): CellKeys => ({
    run(then) {
      runCells([id])
      const cells = codeDraft.get().cells
      const index = cells.findIndex((cell) => cell.id === id)
      if (then === 'insert' || (then === 'next' && index === cells.length - 1)) addCell(id)
      else if (then === 'next') views.get(cells[index + 1].id)?.focus()
    },
    leave() {
      views.get(id)?.contentDOM.blur()
    },
    move(direction) {
      const cells = codeDraft.get().cells
      const next = cells[cells.findIndex((cell) => cell.id === id) + direction]
      const view = next && views.get(next.id)
      if (!view) return false
      view.focus()
      view.dispatch({ selection: { anchor: direction === 1 ? 0 : view.state.doc.length } })
      return true
    }
  })

  // --------------------------------------------------------------- Code

  const output = useOutput()
  const codeRunning = output.run?.running === true && output.run.request.source.kind === 'draft'
  const formatProgram = async (): Promise<void> => {
    const view = codeView.current
    if (!view) return
    const doc = view.state.doc
    const language = codeDraft.get().language
    try {
      const { formatWith } = await import('../languageCommands')
      const unit = language === 'java' ? javaSnippet(doc.toString().trimEnd(), 1, [], true) : null
      const result = await formatWith(language === 'c' ? 'cpp' : language, unit?.text ?? doc.toString(),
        unit ? javaSnippetPath('FormatDraft', 1, unit.file) : DRAFT_FILE[language], false)
      if (!result || codeView.current !== view || view.state.doc !== doc || codeDraft.get().language !== language) return
      const text = unit?.wrapped ? unwrapJava(result.text) : result.text
      if (text !== null && text !== doc.toString()) {
        view.dispatch({ changes: { from: 0, to: doc.length, insert: text }, userEvent: 'input.format', annotations: isolateHistory.of('full') })
        view.focus()
      }
    } catch (error) {
      notices.publish(describeError(error))
    }
  }

  const runCode = (): void => {
    const { code, language } = codeDraft.get()
    if (!code.trim()) return
    void startRun({ language, action: 'run', source: { kind: 'draft', code } })
  }

  const setMode = (mode: CodeDraftMode): void => change((value) => ({ ...value, mode }))
  const setLanguage = (language: RunLanguage): void => change((value) => ({ ...value, language }))

  const notebookLanguage = state.notebookLanguage ?? 'python'
  const kernelLabel = kernelInfo?.display ?? state.nativeSpec?.display ?? (notebookLanguage === 'java' ? JSHELL_SPEC.display : 'Python')

  return (
    <div className="draft-code" data-mode={state.mode}>
      <div className="draft-toolbar">
        <div className="draft-segmented" role="radiogroup" aria-label={t('drafts.code.kind')}>
          {(['notebook', 'code'] as const).map((mode) => (
            <button key={mode} type="button" role="radio" aria-checked={state.mode === mode} onClick={() => setMode(mode)}>
              {t(mode === 'notebook' ? 'drafts.code.notebook' : 'drafts.code.program')}
            </button>
          ))}
        </div>
        {state.mode === 'notebook' ? (
          <>
            <div className="draft-kernel-picker">
              <select className="draft-language" aria-label={t('notebook.kernel.choose')} value={state.nativeSpec ? 'native:' + state.nativeSpec.name : notebookLanguage}
                onChange={(event) => {
                  const selected = event.target.value
                  const spec = specs.find((item) => 'native:' + item.name === selected)
                  const next = spec ? nativeLanguage(spec.language, spec.name) : selected === 'java' ? 'java' : 'python'
                  if (!next) return
                  stopKernel()
                  const nativeSpec = spec && { name: spec.name, language: spec.language, display: spec.display }
                  change((value) => ({ ...value, notebookLanguage: next, nativeSpec }))
                }}>
                <option value="python">Python</option>
                <option value="java">{JSHELL_SPEC.display}</option>
                {state.nativeSpec && !specs.some((spec) => spec.name === state.nativeSpec?.name) &&
                  <option disabled value={'native:' + state.nativeSpec.name}>{state.nativeSpec.display}</option>}
                {specs.map((spec) => <option key={spec.name} value={'native:' + spec.name}>{spec.display}</option>)}
              </select>
              <span className="draft-kernel" title={[kernelLabel, kernelInfo?.python, t(`notebook.kernel.${kernelState}`)].filter(Boolean).join('\n')}>
                <span className="nb-kernel-dot" data-state={kernelState} />
                <span>{kernelState === 'off' ? t('drafts.code.kernelOff') : t(`notebook.kernel.${kernelState}`)}</span>
              </span>
            </div>
            <div className="draft-kernel-actions">
              <button type="button" className="icon-button" title={t('notebook.runAll')} aria-label={t('notebook.runAll')} onClick={() => runCells(state.cells.map(({ id }) => id))}>
                <FastForward size={16} className="icon-filled" aria-hidden="true" />
              </button>
              <button type="button" className="icon-button" title={t('notebook.interrupt')} aria-label={t('notebook.interrupt')} disabled={!kernel.started} onClick={() => void window.stemma.kernel.interrupt(sessionRef.current)}>
                <Square size={14} className="icon-filled" aria-hidden="true" />
              </button>
              <button type="button" className="icon-button" title={t('notebook.restart')} aria-label={t('notebook.restart')} disabled={!kernel.started && !state.nativeSpec} onClick={restart}>
                <RotateCw size={16} aria-hidden="true" />
              </button>
            </div>
          </>
        ) : (
          <>
            <select className="draft-language" aria-label={t('drafts.code.language')} value={state.language} onChange={(event) => setLanguage(event.target.value as RunLanguage)}>
              {LANGUAGES.map((language) => (
                <option key={language} value={language}>
                  {LANGUAGE_NAMES[language]}
                </option>
              ))}
            </select>
            <button type="button" className="draft-text-button draft-format" title={t('menu.formatCode')}
              disabled={!state.code.trim()} onClick={() => void formatProgram()}>{t('menu.formatCode')}</button>
            {codeRunning ? (
              <button type="button" className="draft-text-button" onClick={stopRun}>
                <Square size={14} className="icon-filled" aria-hidden="true" /> {t('drafts.code.stop')}
              </button>
            ) : (
              <button type="button" className="draft-text-button" data-primary="true" title={t('drafts.code.runHint')} disabled={!state.code.trim()} onClick={runCode}>
                <Play size={14} className="icon-filled" aria-hidden="true" /> {t('run.run')}
              </button>
            )}
          </>
        )}
      </div>
      {failure && state.mode === 'notebook' && (
        <p className="draft-failure" role="alert">
          {failure}
        </p>
      )}
      {state.mode === 'notebook' ? (
        <div className="nb-cells draft-cells">
          {state.cells.map((cell) => {
            const run = running[cell.id]
            return (
              <div key={`${generation}:${cell.id}`} className="nb-cell" data-cell={cell.id} data-type="code" data-run={run}>
                <div className="nb-gutter">
                  <button type="button" className="nb-run" aria-label={t('notebook.runCell')} title={t('notebook.runCell')} onClick={() => runCells([cell.id])}>
                    <Play size={14} className="icon-filled" aria-hidden="true" />
                  </button>
                  <span className="nb-count">[{run ? '*' : (cell.execution_count ?? ' ')}]</span>
                </div>
                <div className="nb-body">
                  <CellEditor
                    type="code"
                    initial={cell.source}
                    placeholderText={t('notebook.codePlaceholder')}
                    onChange={(text) => changeCell(cell.id, (value) => ({ ...value, source: text }), false)}
                    onFocus={() => undefined}
                    keys={keysFor(cell.id)}
                    autoFocus={focusNew === cell.id}
                    language={notebookLanguage}
                    kernelName={state.nativeSpec?.name}
                    code={() => ({
                      language: notebookLanguage,
                      kernelName: stateRef.current.nativeSpec?.name,
                      path: DRAFT_CELLS,
                      cellId: cell.id,
                      cells: stateRef.current.cells.map((cell, index) => ({ id: cell.id, source: cell.source, index, identity: cell }))
                    })}
                    onView={(view) => {
                      if (view) views.set(cell.id, view)
                      else views.delete(cell.id)
                    }}
                  />
                  <Outputs outputs={cell.outputs} />
                  {inputRequest?.cell === cell.id && (
                    <form
                      className="nb-input"
                      onSubmit={(event) => {
                        event.preventDefault()
                        const field = event.currentTarget.elements.namedItem('value') as HTMLInputElement
                        void window.stemma.kernel.input(sessionRef.current, field.value)
                        setInputRequest(null)
                      }}
                    >
                      <label>
                        <span>{inputRequest.prompt}</span>
                        <input name="value" type={inputRequest.password ? 'password' : 'text'} autoFocus aria-label={t('notebook.input')} />
                      </label>
                    </form>
                  )}
                </div>
                <div className="nb-cell-tools">
                  {notebookLanguage === 'cpp' && <PrintExpression editor={() => views.get(cell.id)} />}
                  <button type="button" title={t('notebook.deleteCell')} aria-label={t('notebook.deleteCell')} onClick={() => deleteCell(cell.id)}>
                    <X size={14} aria-hidden="true" />
                  </button>
                </div>
              </div>
            )
          })}
          <button type="button" className="draft-add-cell" aria-label={t('langMenu.nb.insert-code-below')} onClick={() => addCell()}>
            <Plus size={14} aria-hidden="true" /> {t('notebook.addCode')}
          </button>
        </div>
      ) : (
        <div className="draft-program">
          <CodeEditor
            language={state.language}
            initial={state.code}
            generation={generation}
            // Drawn again only when the code comes or goes, for the Run button.
            onChange={(text) => change((value) => ({ ...value, code: text }), (text.trim() === '') !== (stateRef.current.code.trim() === ''))}
            onRun={runCode}
            onView={(view) => (codeView.current = view)}
          />
          {!state.code.trim() && <PanelEmpty icon={CodeXml}>{t('drafts.code.empty')}</PanelEmpty>}
        </div>
      )}
    </div>
  )
})

/** Whether the draft was cleared, rather than read: then its kernel starts over. */
function codeDraftEmptied(state: CodeDraftState): boolean {
  return state.code === '' && state.cells.length === 1 && state.cells[0].source === '' && state.cells[0].outputs.length === 0
}


export default CodeDraftPage
