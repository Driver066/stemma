import { breakpoints } from './breakpoints'
import { activeProfile } from './cppProfiles'
import { atDebugPrompt } from '../../../shared/debugger'
import { Text } from '@codemirror/state'
import { useSyncExternalStore } from 'react'
import type { RunAction, RunEvent, RunRequest } from '../../../shared/run'
import { javaRoot, javaSource } from '../../../shared/java'
import { javaHelpers } from '../../../shared/javaSnippet'
import { codeBlocksIn, codeBlockStartingAt, markedRunBlock, markRunBlock } from '../editor/codeRun'
import { documentAt, documentText, statusOf, subscribeStatus, unsavedDocuments, flushDocument, hasUnsavedChanges, runRequestOf } from '../editor/registry'
import { describeError } from '../errors'
import { recordCommand, recordRun } from '../exercises/facts'
import { notices } from '../fileOps'
import { t } from '../i18n'
import { isJShellScript, runLanguageOfFile } from '../../../shared/run'
import { isTexFile } from '../../../shared/latex'
import { buildTex } from '../latex/builds'

/**
 * The run shown in the output panel, and whether the panel is open. Only
 * the latest run is kept: starting one replaces the output of the last.
 */

export type OutputItem =
  | { kind: 'output'; stream: 'stdout' | 'stderr'; text: string }
  | { kind: 'step'; text: string }
  | { kind: 'note'; text: string; tone: 'info' | 'success' | 'error' }
  /** What was typed for the program, shown where it was sent. */
  | { kind: 'input'; text: string }

export interface RunView {
  id: number
  request: RunRequest
  /** Immutable editor contents when this file was submitted. */
  version?: Text
  changed?: boolean
  title: string
  items: OutputItem[]
  running: boolean
  input: 'starting' | 'queued' | 'ready'
  inputEnded: boolean
  debugger?: import('../../../shared/debugger').DebuggerName
  paused?: boolean
  debugTail?: string
  hadInput: boolean
  code: number | null
  stopped: boolean
  ms: number
}

/** What the panel below the editors shows. */
export type PanelView = 'output' | 'terminal' | 'latex' | 'samples'

export interface OutputState {
  open: boolean
  view: PanelView
  run: RunView | null
}

let state: OutputState = { open: false, view: 'output', run: null }
const listeners = new Set<() => void>()

function set(next: OutputState): void {
  state = next
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getOutput(): OutputState {
  return state
}

export function useOutput(): OutputState {
  return useSyncExternalStore(subscribe, getOutput)
}

/** Keeps at most this many characters of output, dropping the oldest. */
const KEEP = 1_000_000

function append(items: OutputItem[], item: OutputItem): OutputItem[] {
  const last = items[items.length - 1]
  let next: OutputItem[]
  if (item.kind === 'output' && last?.kind === 'output' && last.stream === item.stream) {
    next = [...items.slice(0, -1), { ...last, text: last.text + item.text }]
  } else {
    next = [...items, item]
  }
  let size = next.reduce((total, entry) => total + entry.text.length, 0)
  while (size > KEEP && next.length > 1) {
    size -= next[0].text.length
    next = next.slice(1)
  }
  return next
}

/** Applies an event from the main process to the state. Exported for tests. */
export function reduce(current: OutputState, event: RunEvent): OutputState {
  if (event.kind === 'start') {
    return {
      open: true,
      view: 'output',
      run: {
        id: event.id,
        request: event.request,
        title: event.title,
        items: [],
        running: true,
        input: 'starting',
        inputEnded: false,
        hadInput: false,
        code: null,
        stopped: false,
        ms: 0
      }
    }
  }
  const run = current.run
  if (!run || run.id !== event.id) return current
  switch (event.kind) {
    case 'step':
      return { ...current, run: { ...run, items: append(run.items, { kind: 'step', text: event.command }) } }
    case 'ready':
      return { ...current, run: { ...run, input: 'ready', debugger: event.debugger } }
    case 'input':
      return {
        ...current,
        run: {
          ...run,
          hadInput: run.hadInput || event.text.trim().length > 0,
          items: append(run.items, { kind: 'input', text: event.text })
        }
      }
    case 'output': {
      const items = append(run.items, { kind: 'output', stream: event.stream, text: event.text })
      // A Java program can print e.g. 'values[1]' while waiting for Scanner.
      if (!run.debugger || event.stream !== 'stdout' || (run.debugger === 'jdb' && !event.fromJdb)) {
        return { ...current, run: { ...run, items } }
      }
      const text = (run.debugTail ?? '') + event.text
      const paused = atDebugPrompt(run.debugger, text, run.paused)
      const debugTail = text.slice(text.lastIndexOf('\n') + 1).slice(-256)
      return { ...current, run: { ...run, items, paused, debugTail } }
    }
    case 'note':
      return {
        ...current,
        run: { ...run, items: append(run.items, { kind: 'note', text: event.text, tone: event.tone }) }
      }
    case 'end':
      return {
        ...current,
        run: { ...run, running: false, code: event.code, stopped: event.stopped, ms: event.ms }
      }
  }
}

window.stemma.run.onEvent((event) => {
  const { run } = state
  if (event.kind === 'end' && run?.id === event.id && !event.stopped && event.code === 0) {
    const { action, source } = run.request
    if (action === 'run' && source.kind === 'file' && source.breakpoints === undefined) {
      recordRun('run:success', source.path)
      if (run.hadInput) recordRun('run:with-input', source.path)
    }
  }
  set(reduce(state, event))
  if (event.kind === 'start') followOutput()
})

// Preview tabs may close as soon as another file is opened. Keep the last
// comparison until the original file reopens or another run replaces it.
let followed: ReturnType<typeof documentAt>
let stopFollowing: (() => void) | undefined
function followOutput(): void {
  const run = state.run
  const editor = run?.version && run.request.source.kind === 'file' ? documentAt(run.request.source.path) : undefined
  if (editor === followed) return
  stopFollowing?.()
  followed = editor
  stopFollowing = editor?.follow?.((_changes, _before, after) => compareOutput(after))
  compareOutput(editor?.state?.().doc)
}
// The registry tells us when a tab opens or closes. The editor itself reports
// edits even if the caret, line count and dirty state all stay the same.
subscribeStatus(followOutput)

function compareOutput(now?: Text): void {
  const run = state.run
  if (!run?.version || run.request.source.kind !== 'file') return
  const { path } = run.request.source
  if (!now) return
  const changed = !run.version.eq(now)
  if (changed === !!run.changed) return
  set({ ...state, run: { ...run, changed } })
  if (changed && !run.running && run.request.action === 'run') recordRun('run:changed', path)
}

// The process reports a run id. Its mark lives only in the open note,
// so reopening a file at the same path cannot run a different block.
let lastBlock: { id: number; key: symbol } | null = null

function currentBlockRequest(request: RunRequest, key: symbol): RunRequest | null {
  const { source } = request
  if (source.kind !== 'block') return null
  const editor = documentAt(source.note)?.state?.()
  const block = editor && markedRunBlock(editor, key)
  if (!editor || !block || block.language !== request.language) return null
  // Re-read helpers too, since a definition above the marked block can change between runs.
  const helpers = block.language === 'java' ? javaHelpers(block.code, codeBlocksIn(editor, 0, block.from)
    .filter((other) => other.language === 'java' && other.from < block.from)
    .map((other) => ({ line: other.codeLine, code: other.code }))) : undefined
  return { ...request, source: { ...source, line: block.codeLine, code: block.code, helpers } }
}

export async function javaFile(path: string) {
  const src = javaSource(documentText(path) ?? (await window.stemma.fs.read(path)).content)
  return { ...src, root: javaRoot(path, src.packageName) }
}

/** Save dependencies of this assignment before javac reads them from disk. */
export async function saveForRun(path: string, sources: string[] = []): Promise<boolean> {
  const paths = new Set([path, ...sources])
  if (runLanguageOfFile(path) === 'java' && !isJShellScript(path)) {
    const { root } = await javaFile(path)
    for (const other of unsavedDocuments()) {
      if (runLanguageOfFile(other) === 'java' && !isJShellScript(other) && (!root || other.startsWith(root + '/')) && (await javaFile(other)).root === root) paths.add(other)
    }
  }
  await Promise.all([...paths].map(flushDocument))
  if (![...paths].some(hasUnsavedChanges)) return true
  notices.publish(t('run.unsaved'))
  return false
}

export function debugSource(path: string, cursor: number): Promise<void> {
  const language = runLanguageOfFile(path)
  if (!language || isJShellScript(path)) return Promise.resolve()
  const lines = breakpoints.lines(path)
  return startRun({ language, action: 'run', source: { kind: 'file', path, breakpoints: lines.length ? [...lines] : [cursor] } })
}

/** Runs or checks code. Files are saved first, since the run reads them from disk. */
export async function startRun(request: RunRequest): Promise<void> {
  let key: symbol | undefined
  if (request.source.kind === 'file') {
    const { path } = request.source
    if (isJShellScript(path) && request.action === 'check') {
      notices.publish(t('java.scriptCheck'))
      return
    }
    const cppProfile = activeProfile(path)
    if (!await saveForRun(path, cppProfile?.sources)) return
    if (request.language === 'cpp') request = { ...request, cppProfile }
    if (request.language === 'java' && !isJShellScript(path)) request.javaRoot = (await javaFile(path)).root
  } else if (request.source.kind === 'block') {
    const { note, line, code } = request.source
    const view = documentAt(note)?.view?.()
    const block = view && codeBlockStartingAt(view.state, line)
    if (!view || !block || block.language !== request.language || block.code !== code) {
      notices.publish(t('run.blockLost'))
      return
    }
    key = Symbol()
    view.dispatch({ effects: markRunBlock.of({ key, from: block.from, close: block.close }) })
    await flushDocument(note)
    // Edits made during the save must also reach the runner.
    const fresh = currentBlockRequest(request, key)
    if (!fresh) {
      notices.publish(t('run.blockLost'))
      return
    }
    request = fresh
  }
  try {
    // Capture before the IPC round trip. "Run again" can target a closed tab.
    const file = request.source.kind === 'file' ? request.source.path : undefined
    const version = file
      ? documentAt(file)?.state?.().doc ?? Text.of((await window.stemma.fs.read(file)).content.split(/\r?\n/))
      : undefined
    const id = await window.stemma.run.start(request)
    if (version && state.run?.id === id) {
      set({ ...state, run: { ...state.run, version } })
      followOutput()
    }
    lastBlock = key ? { id, key } : null
  } catch (error) {
    notices.publish(describeError(error))
  }
}

/**
 * Runs or checks what is in front: the file in the active tab, or in a note
 * the code block that holds the cursor.
 */
export function runActive(path: string | null, action: RunAction): void {
  // The run button counts as the command, for the sandbox's exercises.
  recordCommand(action, path ?? undefined)
  // A LaTeX document runs by being built.
  if (path !== null && isTexFile(path) && action === 'run') {
    void buildTex(path)
    return
  }
  const language = path && runLanguageOfFile(path)
  if (path && language) {
    void startRun({ language, action, source: { kind: 'file', path } })
    return
  }
  const request = path === null ? null : runRequestOf(path, action)
  if (request) void startRun(request)
  else notices.publish(t('run.nothing'))
}

let draftCode: (() => { language: RunRequest['language']; code: string }) | null = null

/** Has "run again" take the code draft's code as it is then. */
export function bindDraftCode(current: typeof draftCode): void {
  draftCode = current
}

/** Runs the last run again, with the code as it is now. */
export function runAgain(): void {
  const request = state.run?.request
  if (!request) return
  const { source } = request
  if (source.kind === 'file') {
    if (source.breakpoints) void debugSource(source.path, statusOf(source.path)?.line ?? source.breakpoints[0])
    else void startRun(request)
    return
  }
  if (source.kind === 'draft') {
    // The draft's code as it is now, if it is still in the same language.
    const now = draftCode?.()
    void startRun(now && now.language === request.language ? { ...request, source: { kind: 'draft', code: now.code } } : request)
    return
  }
  const fresh = lastBlock && lastBlock.id === state.run?.id && currentBlockRequest(request, lastBlock.key)
  if (fresh) void startRun(fresh)
  else notices.publish(t('run.blockLost'))
}

export function stopRun(): void {
  const run = state.run
  if (run?.running) void window.stemma.run.stop(run.id)
}

/** Enter sends complete lines. EOF also accepts a final line with no newline. */
export function sendInput(id: number, text: string, end = false, command = false): void {
  const run = state.run
  if (!run?.running || run.id !== id || run.request.action !== 'run') return
  const control = run.debugger === 'jdb' && (command || (run.paused && !end))
  if (run.inputEnded && !control) return
  if (run.debugger && !end && text) {
    const inspect = run.debugger === 'lldb' && /^(frame variable|thread backtrace)$/.test(text)
    set({ ...state, run: { ...run, debugTail: '', paused: inspect && run.paused } })
  }
  if (control) {
    void window.stemma.run.input(id, text + '\n', true)
    return
  }
  if (run.input !== 'ready' || end) {
    set({ ...state, run: { ...run, input: run.input === 'ready' ? 'ready' : 'queued', inputEnded: end } })
  }
  if (!end && !text.endsWith('\n')) text += '\n'
  if (text) void window.stemma.run.input(id, text)
  if (end) void window.stemma.run.input(id, null)
}

export function clearOutput(): void {
  if (state.run) set({ ...state, run: { ...state.run, items: [] } })
}

export function setOutputOpen(open: boolean): void {
  if (state.open !== open) set({ ...state, open })
}

/** Opens the panel below the editors on one of its views. */
export function showPanel(view: PanelView): void {
  if (!state.open || state.view !== view) set({ ...state, open: true, view })
}

/**
 * Forgets the run, for a newly opened folder: its paths belong to the
 * folder that was open, so running it again there would run something else.
 */
export function resetOutput(): void {
  stopRun()
  lastBlock = null
  set({ ...state, open: state.open && state.view === 'terminal', view: state.view === 'samples' ? 'output' : state.view, run: null })
  followOutput()
}

export function toggleOutput(): void {
  set({ ...state, open: !state.open })
}
