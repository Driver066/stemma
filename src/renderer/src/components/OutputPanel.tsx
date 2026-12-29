import { useProfiles, activeProfile } from '../run/cppProfiles'
import { sameProfile } from '../../../shared/cppProfiles'
import { debugCommands } from '../../../shared/debugger'
import { X } from 'lucide-react'
import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { joinPath, parentDir } from '../../../shared/paths'
import { revealCodeDraft, showDraft } from '../pageCommands'
import { BLOCK_FILE, DRAFT_FILE, findLocations } from '../../../shared/run'
import type { RunRequest } from '../../../shared/run'
import type { RevealTarget } from '../editor/registry'
import { t, useLocale } from '../i18n'
import { recordRun } from '../exercises/facts'
import {
  clearOutput,
  runAgain,
  sendInput,
  setOutputOpen,
  showPanel,
  stopRun,
  useOutput
} from '../run/runs'
import type { OutputItem, RunView } from '../run/runs'
import { showTerminal as showTerminalView } from '../terminal/terminals'
import { TerminalTabs, TerminalView } from './TerminalView'
import { LatexHeader, LatexView } from './LatexView'
import { useSamples, useSource, stale, runCases, stopSamples } from '../samples/store'
import { SampleResults } from '../samples/SampleResults'
import { pageCommands } from '../pageCommands'
import { useBuilds } from '../latex/builds'

const HEIGHT_KEY = 'stemma.outputHeight'
const MIN_HEIGHT = 80

function storedHeight(): number {
  const stored = Number(localStorage.getItem(HEIGHT_KEY))
  return Number.isFinite(stored) && stored >= MIN_HEIGHT ? stored : 220
}

function seconds(ms: number): string {
  return t('output.time', { seconds: (ms / 1000).toFixed(ms < 10_000 ? 2 : 1) })
}

function statusOf(run: RunView): string {
  if (run.running) {
    if (run.request.action === 'check') return t('output.checking')
    if (run.input === 'ready') return t('output.running')
    const stage = run.request.language === 'python' ? t('output.starting') : t('run.compiling')
    return run.input === 'queued' ? `${stage} · ${t('output.queued')}` : stage
  }
  if (run.stopped) return t('output.stopped', { time: seconds(run.ms) })
  if (run.code === null) return t('output.ended', { time: seconds(run.ms) })
  return t('output.exited', { code: String(run.code), time: seconds(run.ms) })
}

/**
 * Where a file named in the output is, as candidates in order: next to the
 * file that ran, or from the workspace root. The code of a block points
 * into its note.
 */
function targetsOf(
  request: RunRequest,
  file: string,
  line: number,
  column: number | undefined,
  javaPackage?: string
): { path: string; target: RevealTarget }[] {
  const { source } = request
  const target: RevealTarget = { line, ...(column ? { column: column - 1 } : {}) }
  // The draft's code has no file to go to.
  if (source.kind === 'draft') return file === DRAFT_FILE[request.language] ? [{ path: '', target }] : []
  if (source.kind === 'block') {
    if (file !== BLOCK_FILE[request.language]) return []
    return [{ path: source.note, target: { ...target, line: request.language === 'java' ? line : source.line + line - 1 } }]
  }
  const clean = file.replace(/\\/g, '/').replace(/^\.\//, '')
  const candidates = [joinPath(parentDir(source.path), clean), clean]
  if (javaPackage !== undefined && request.javaRoot !== undefined) {
    candidates.unshift([request.javaRoot, javaPackage, clean].filter(Boolean).join('/'))
  }
  return [...new Set(candidates)].map((path) => ({ path, target }))
}

/** Text of the output, with the places in the code that it names as links. */
function Linked({
  text,
  request,
  onOpen
}: {
  text: string
  request: RunRequest
  onOpen(path: string, target: RevealTarget): void
}) {
  const locations = findLocations(text).filter(
    (location) => targetsOf(request, location.file, location.line, location.column, location.javaPackage).length > 0
  )
  if (locations.length === 0) return <>{text}</>
  const parts: ReactNode[] = []
  let at = 0
  for (const [index, location] of locations.entries()) {
    if (location.from < at) continue
    parts.push(text.slice(at, location.from))
    const open = async (): Promise<void> => {
      if (request.source.kind === 'draft') {
        showDraft.publish('code')
        requestAnimationFrame(() => revealCodeDraft.publish(location.line))
        return
      }
      for (const { path, target } of targetsOf(request, location.file, location.line, location.column, location.javaPackage)) {
        const exists = await window.stemma.fs.mtime(path).catch(() => null)
        if (exists !== null) {
          onOpen(path, target)
          recordRun('run:location', path)
          return
        }
      }
    }
    parts.push(
      <button key={index} type="button" className="output-link" onClick={() => void open()}>
        {text.slice(location.from, location.to)}
      </button>
    )
    at = location.to
  }
  parts.push(text.slice(at))
  return <>{parts}</>
}

function Item({
  item,
  request,
  onOpen
}: {
  item: OutputItem
  request: RunRequest
  onOpen(path: string, target: RevealTarget): void
}) {
  switch (item.kind) {
    case 'step':
      return <span className="output-step">{`$ ${item.text}\n`}</span>
    case 'note':
      return <span className="output-note" data-tone={item.tone}>{`${item.text}\n`}</span>
    case 'input':
      return <span className="output-input">{item.text}</span>
    case 'output':
      return (
        <span className="output-text" data-stream={item.stream}>
          <Linked text={item.text} request={request} onOpen={onOpen} />
        </span>
      )
  }
}

/** The panel below the editors that shows what a run printed. */
export function OutputPanel({ onOpenFile }: { onOpenFile(path: string, target: RevealTarget): void }) {
  useLocale()
  const { open, view, run } = useOutput()
  const { latest: latestBuild } = useBuilds()
  const { books, inspected, batch } = useSamples()
  const samples = inspected ? books.get(inspected) : undefined
  const sample = samples?.set.cases.find((c) => c.id === samples.selected)
  const pending = batch?.path === inspected && sample && batch?.pending.has(sample.id)
  const outcome = !pending && sample ? samples?.results.get(sample.id) : undefined
  const source = useSource(view === 'samples' ? inspected : undefined)
  const entry = run?.request.source.kind === 'file' ? run.request.source.path : ''
  useProfiles(entry)
  const changed = view === 'output' && (run?.changed || !sameProfile(run?.request.cppProfile, activeProfile(entry)))
  const [height, setHeight] = useState(storedHeight)
  const [input, setInput] = useState('')
  const body = useRef<HTMLPreElement>(null)
  // Follows new output while the view is at the bottom.
  const following = useRef(true)

  // Clear an unsent draft before showing the next run's input box.
  useLayoutEffect(() => {
    following.current = true
    setInput('')
  }, [run?.id])

  // Keep the last prompt visible as the input box grows.
  useLayoutEffect(() => {
    const node = body.current
    if (node && following.current) node.scrollTop = node.scrollHeight
  }, [run?.items, input])

  if (!open) return null

  const startResize = (event: React.PointerEvent<HTMLDivElement>): void => {
    event.preventDefault()
    const startY = event.clientY
    const startHeight = height
    const max = Math.max(MIN_HEIGHT, window.innerHeight - 200)
    let latest = startHeight
    const move = (moveEvent: PointerEvent): void => {
      latest = Math.min(max, Math.max(MIN_HEIGHT, startHeight + startY - moveEvent.clientY))
      setHeight(latest)
    }
    const up = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      localStorage.setItem(HEIGHT_KEY, String(Math.round(latest)))
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  const waitingForInput = view === 'output' && run?.running === true && run.request.action === 'run' && !run.inputEnded
  const debug = view === 'output' && run?.running && run.debugger
  const prompt = debug && run.paused
  const viewTab = (name: 'output' | 'terminal' | 'latex' | 'samples', label: string): ReactNode => (
    <button
      type="button"
      role="tab"
      className="panel-tab"
      aria-selected={view === name}
      onClick={() => (name === 'terminal' ? showTerminalView() : showPanel(name))}
    >
      {label}
    </button>
  )

  return (
    <section className="output-panel" style={{ height }} aria-label={t('output.title')}>
      <div className="output-resize" onPointerDown={startResize} />
      <header className="output-header">
        <div className="panel-tabs" role="tablist">
          {viewTab('output', t('output.title'))}
          {viewTab('terminal', t('terminal.title'))}
          {(samples || view === 'samples') && viewTab('samples', t('samples.title'))}
          {(latestBuild !== null || view === 'latex') && viewTab('latex', t('tex.title'))}
        </div>
        {view === 'output' && run && <span className="output-name" title={run.title}>{run.title}</span>}
        {changed && <span className="output-changed" role="status">{t('output.changed')}</span>}
        {view === 'output' && run && (
          <span className="output-status" data-state={run.running ? 'running' : changed ? 'changed' : run.code === 0 ? 'ok' : 'failed'} role="status">
            {!changed && !run.running && run.code === 0 && (
              // A new tick for each run, so that it pops in again.
              <svg key={run.id} className="output-tick motion-tick" viewBox="0 0 14 14" width="12" height="12" aria-hidden="true">
                <path d="M2.5 7.5l3 3L11.5 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
            {statusOf(run)}
          </span>
        )}
        {view === 'terminal' && <TerminalTabs />}
        {view === 'samples' && batch && batch.path === inspected && (
          <button type="button" className="output-button" onClick={stopSamples} disabled={batch.stage === 'stopping'}>{t('samples.stop')}</button>
        )}
        {view === 'latex' ? <LatexHeader /> : <span className="output-spacer" />}
        {view === 'output' && (run?.running ? (
          <button type="button" className="output-button" onClick={stopRun}>
            {t('output.stop')}
          </button>
        ) : (
          run && (
            <button type="button" className="output-button" onClick={runAgain}>
              {t('output.rerun')}
            </button>
          )
        ))}
        {view === 'output' && (
          <button type="button" className="output-button" onClick={clearOutput} disabled={!run || run.items.length === 0}>
            {t('output.clear')}
          </button>
        )}
        <button
          type="button"
          className="icon-button output-close"
          title={t('output.close')}
          aria-label={t('output.close')}
          onClick={() => setOutputOpen(false)}
        >
          <X size={14} />
        </button>
      </header>
      {view === 'samples' && (
        samples && sample ? (
          <SampleResults
            key={sample.id}
            name={outcome?.profile ? sample.name + ' · ' + outcome.profile.name : sample.name}
            path={samples.path}
            result={outcome?.result ?? null}
            log={outcome?.log ?? ''}
            running={!!pending}
            disabled={!!batch || !!samples.busy || !source}
            stale={stale(samples, sample, source)}
            onRerun={() => void runCases(samples, 'one')}
            onEdit={() => {
              onOpenFile(samples.path, { line: 1 })
              pageCommands.publish('show-samples')
            }}
          />
        ) : <p className="sample-empty">{t('samples.empty')}</p>
      )}
      {view === 'terminal' && <TerminalView />}
      {view === 'latex' && <LatexView onOpenFile={onOpenFile} />}
      <pre
        ref={body}
        hidden={view !== 'output'}
        className="output-body"
        tabIndex={0}
        onScroll={(event) => {
          const node = event.currentTarget
          following.current = node.scrollHeight - node.scrollTop - node.clientHeight < 24
        }}
      >
        {run ? (
          run.items.map((item, index) => (
            <Item key={index} item={item} request={run.request} onOpen={onOpenFile} />
          ))
        ) : (
          <span className="output-empty">{t('output.empty')}</span>
        )}
      </pre>
      {debug && (
        <div className="output-debug" role="group" aria-label={t('debug.controls')}>
          <strong>{debug} · {run.request.source.kind === 'file' && run.request.source.breakpoints?.join(', ')}</strong>
          {(['next', 'step', 'locals', 'stack', 'resume'] as const).map((key) =>
            <button type="button" key={key} className="output-button" disabled={!prompt}
              title={debugCommands[debug][key]} onClick={() => sendInput(run.id, debugCommands[debug][key], false, true)}>
              {t(`debug.${key}`)}
            </button>
          )}
        </div>
      )}
      {waitingForInput && (
        <form
          className="output-input-row"
          onSubmit={(event) => {
            event.preventDefault()
            sendInput(run.id, input)
            setInput('')
          }}
        >
          <span aria-hidden="true">›</span>
          <textarea
            rows={1}
            style={{ maxHeight: Math.max(26, Math.min(108, height - 88)) }}
            value={input}
            placeholder={t('output.input')}
            aria-label={t('output.input')}
            spellCheck={false}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing || event.nativeEvent.keyCode === 229) return
              if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
                event.preventDefault()
                event.currentTarget.form?.requestSubmit()
              }
              // Ctrl+D ends the input, as in a terminal.
              if (event.key === 'd' && event.ctrlKey && !event.metaKey) {
                event.preventDefault()
                sendInput(run.id, input, true)
              }
            }}
          />
          <button type="submit" className="output-button">{t('output.send')}</button>
          <button type="button" className="output-button" onClick={() => sendInput(run.id, input, true)}>
            {t('output.endInput')}
          </button>
        </form>
      )}
    </section>
  )
}
