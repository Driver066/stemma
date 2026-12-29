import { activeProfile, useProfiles } from '../run/cppProfiles'
import { sameProfile } from '../../../shared/cppProfiles'
import type { CppProfile } from '../../../shared/cppProfiles'
import { useEffect, useReducer, useSyncExternalStore } from 'react'
import type { Text } from '@codemirror/state'
import { DEFAULT_TIMEOUT, SampleDataError, parseSampleSet } from '../../../shared/samples'
import type { SampleCase, SampleResult, SampleSet } from '../../../shared/samples'
import { documentAt, subscribeStatus } from '../editor/registry'
import { describeError } from '../errors'
import { diskChanges, notices } from '../fileOps'
import { recordRun } from '../exercises/facts'
import { t } from '../i18n'
import { saveForRun, showPanel } from '../run/runs'

interface Outcome {
  profile?: CppProfile
  inputs: BuildInputs
  result: SampleResult
  source: Text | undefined
  log: string
  sample: SampleCase
  timeoutMs: number
}

export interface Book {
  path: string
  set: SampleSet
  selected: string
  revision: string | null
  dirty: boolean
  busy?: 'loading' | 'saving' | 'unavailable'
  error?: string
  results: Map<string, Outcome>
}

interface Batch {
  token: string
  path: string
  current: string
  pending: Set<string>
  stage: 'preparing' | 'compiling' | 'running' | 'stopping'
}

interface State {
  books: Map<string, Book>
  batch?: Batch
  /** The bottom panel stays with the last inspected result when the user changes editors. */
  inspected?: string
}

let state: State = { books: new Map() }
const listeners = new Set<() => void>()

function publish(change: Partial<State>): void {
  state = { ...state, ...change }
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useSamples(): State {
  return useSyncExternalStore(subscribe, () => state)
}

function sourceOf(path?: string): Text | undefined {
  return path ? documentAt(path)?.state?.().doc : undefined
}

type BuildInputs = { path: string; text: string; changed: boolean }[]

function changedInputs(inputs: BuildInputs): boolean {
  return inputs.some((input) => {
    const doc = sourceOf(input.path)
    return input.changed || (!!doc && doc.toString() !== input.text)
  })
}

// Observe every source used by an existing outcome, including when the
// editor for an implementation opens after the batch has finished.
function useBuildInputs(path?: string): void {
  const { books } = useSamples()
  const book = path && books.get(path)
  const [, refresh] = useReducer((n) => n + 1, 0)
  useEffect(() => {
    if (!book) return
    const inputs = [...new Set([...book.results.values()].flatMap((o) => o.inputs))]
    if (!inputs.length) return
    const paths = [...new Set(inputs.map((i) => i.path))]
    const watching = new Map<string, { editor: ReturnType<typeof documentAt>; stop(): void }>()
    function connect() {
      for (const file of paths) {
        const editor = documentAt(file)
        const current = watching.get(file)
        if (current?.editor === editor) continue
        current?.stop()
        watching.set(file, { editor, stop: editor?.follow?.(() => refresh()) ?? (() => {}) })
        refresh()
      }
    }
    connect()
    const unwatch = subscribeStatus(connect)
    const checkDisk = (changed: string[]) => {
      for (const file of paths) {
        if (!changed.some((p) => !p || file === p || file.startsWith(p + '/'))) continue
        void window.stemma.fs.read(file).then((s) => s.content.replace(/\r\n/g, '\n'), () => null).then((text) => {
          for (const input of inputs) if (input.path === file) input.changed = input.text !== text
          refresh()
        })
      }
    }
    checkDisk(paths)
    const off = diskChanges.subscribe(checkDisk)
    return () => {
      off()
      unwatch()
      for (const item of watching.values()) item.stop()
    }
  }, [book && book.results])
}

export function useSource(path?: string): Text | undefined {
  useBuildInputs(path)
  useProfiles(path ?? '')
  return useSyncExternalStore(subscribeStatus, () => sourceOf(path))
}

export function stale(book: Book, sample: SampleCase, source: Text | undefined): boolean {
  const saved = book.results.get(sample.id)
  return !!saved && (changedInputs(saved.inputs) || !sameProfile(saved.profile, activeProfile(book.path)) || saved.sample !== sample || saved.timeoutMs !== book.set.timeoutMs ||
    !saved.source || !source || !source.eq(saved.source))
}

export function blankSample(index: number): SampleCase {
  return { id: crypto.randomUUID(), name: t('samples.default', { n: String(index) }), stdin: '', stdout: '', inputs: [], outputs: [] }
}

function update(path: string, change: Partial<Book>): void {
  const book = state.books.get(path)
  if (book) publish({ books: new Map(state.books).set(path, { ...book, ...change }) })
}

function failure(error: unknown): string {
  const message = describeError(error)
  if (message.includes('SAMPLES_CONFLICT')) return t('samples.conflict')
  if (message.includes('SAMPLES_INVALID')) return t('samples.badFile')
  if (message.includes('SAMPLES_SOURCE')) return t('samples.sourceError')
  if (message.includes('SAMPLES_BUSY')) return t('samples.busy')
  return message
}

/** Read only on opening the panel. Unsaved sets stay in memory for this workspace. */
export async function loadSamples(path: string, reload = false): Promise<void> {
  const previous = state.books.get(path)
  if (previous && (!reload || state.batch?.path === path || previous.busy === 'saving')) return
  const book: Book = {
    path, busy: 'loading', revision: null, results: new Map(), dirty: false, selected: '',
    set: { version: 1, cases: [], timeoutMs: DEFAULT_TIMEOUT }
  }
  publish({ books: new Map(state.books).set(path, book) })
  try {
    const { set, revision } = await window.stemma.samples.load(path)
    if (state.books.get(path) !== book) return
    const data = set ?? { ...book.set, cases: [blankSample(1)] }
    update(path, { set: data, selected: data.cases[0]?.id ?? '', revision, busy: undefined })
  } catch (error) {
    if (state.books.get(path) !== book) return
    update(path, { ...(previous?.dirty ? previous : { busy: 'unavailable' as const }), error: failure(error) })
  }
}

export function editSet(book: Book, set: SampleSet, selected = book.selected): void {
  if (state.books.get(book.path) !== book || book.busy || state.batch?.path === book.path) return
  const results = new Map(book.results)
  for (const id of results.keys()) if (!set.cases.some((c) => c.id === id)) results.delete(id)
  update(book.path, { set, results, selected, dirty: true, error: undefined })
}

export function selectSample(path: string, selected: string): void {
  const book = state.books.get(path)
  if (!book) return
  update(path, { selected })
  if (book.results.has(selected) || state.batch?.path === path) {
    publish({ inspected: path })
    showPanel('samples')
  }
}

function validate(book: Book, cases: SampleCase[]): SampleSet | null {
  try {
    return parseSampleSet({ ...book.set, cases })
  } catch (error) {
    const data = error instanceof SampleDataError ? error : new SampleDataError('invalid')
    update(book.path, {
      error: t(`samples.problem.${data.reason}`),
      selected: data.index === undefined ? book.selected : cases[data.index].id
    })
    return null
  }
}

const pendingSaves = new Set<Promise<void>>()

export async function saveSamples(book: Book): Promise<void> {
  const saving = writeSet(book)
  pendingSaves.add(saving)
  try {
    await saving
  } finally {
    pendingSaves.delete(saving)
  }
}

async function writeSet(book: Book): Promise<void> {
  const { path, set, revision } = book
  if (book.busy || state.books.get(path) !== book || !validate(book, set.cases)) return
  update(path, { busy: 'saving', error: undefined })
  try {
    const stored = await window.stemma.samples.save(path, set, revision)
    if (state.books.get(path)?.set === set) update(path, { revision: stored.revision, dirty: false, busy: undefined })
  } catch (error) {
    if (state.books.get(path)?.set === set) update(path, { busy: undefined, error: failure(error) })
  }
}

/** Saving the source automatically does not imply creating a new sample file. */
export async function confirmSamples(): Promise<boolean> {
  await Promise.all(pendingSaves)
  const dirty = [...state.books.values()].filter((book) => book.dirty)
  if (!dirty.length) return true
  const choice = await window.stemma.askUnsaved(dirty.map(({ path }) => path + '.samples.json'))
  if (choice !== 'save') return choice === 'discard'
  for (const { path } of dirty) {
    const book = state.books.get(path)
    if (!book?.dirty) continue
    await saveSamples(book)
    const latest = state.books.get(path)
    if (latest?.dirty) {
      notices.publish(latest.error ?? t('samples.badFile'))
      return false
    }
  }
  return true
}

export function failedCases(book: Book): SampleCase[] {
  return book.set.cases.filter(({ id }) => {
    const outcome = book.results.get(id)
    if (!sameProfile(outcome?.profile, activeProfile(book.path))) return false
    const result = outcome?.result
    return result && result.status !== 'passed' && result.status !== 'stopped'
  })
}

function isRunning(): boolean {
  return state.batch !== undefined
}

export async function runCases(book: Book, which: 'one' | 'all' | 'failed'): Promise<void> {
  const { path, selected } = book
  if (isRunning() || book.busy || state.books.get(path) !== book) return
  const cases = which === 'one' ? book.set.cases.filter((c) => c.id === selected)
    : which === 'failed' ? failedCases(book) : book.set.cases
  if (!cases.length) return
  const set = validate(book, cases)
  if (!set) return
  const token = crypto.randomUUID()
  const first = cases[0].id
  const pending = new Set(cases.map((c) => c.id))
  const batch: Batch = { path, token, current: first, stage: 'preparing', pending }
  publish({ batch, inspected: path })
  update(path, { error: undefined, selected: first })
  showPanel('samples')
  let off: (() => void) | undefined
  let log = ''
  let firstFailure: string | undefined
  try {
    const cppProfile = activeProfile(path)
    if (!await saveForRun(path, cppProfile?.sources)) return
    if (state.batch?.token !== token || state.batch.stage === 'stopping') return
    const inputs: BuildInputs = await Promise.all((cppProfile?.sources ?? []).map(async (file) => ({
      path: file, text: (await window.stemma.fs.read(file)).content.replace(/\r\n/g, '\n'), changed: false
    })))
    if (state.batch?.token !== token || changedInputs(inputs)) return
    const source = sourceOf(path)
    if (!source) throw new Error(t('samples.sourceError'))
    off = window.stemma.samples.onEvent((event) => {
      const current = state.batch
      if (!current || current.token !== token || event.token !== token) return
      if (event.kind === 'result') {
        const { result } = event
        const sample = cases.find((c) => c.id === result.id)
        const visible = state.books.get(path)
        if (!sample || !visible) return
        const results = new Map(visible.results)
        results.set(result.id, { result, profile: cppProfile, inputs, source, sample, log, timeoutMs: set.timeoutMs })
        const remaining = new Set(current.pending)
        remaining.delete(result.id)
        publish({ batch: { ...current, pending: remaining } })
        const reveal = !firstFailure && result.status !== 'passed'
        if (reveal) firstFailure = result.id
        update(path, { results, selected: reveal ? result.id : visible.selected })
      } else if (event.kind === 'compiled') log = event.log
      else if (current.stage !== 'stopping') {
        publish({ batch: { ...current, stage: event.kind, current: event.kind === 'running' ? event.id : first } })
      }
    })
    await window.stemma.samples.run({ path, set, token, cppProfile })
    const updated = state.books.get(path)
    if (which === 'all' && !changedInputs(inputs) && sameProfile(cppProfile, activeProfile(path)) && state.batch?.token === token && !state.batch.pending.size && updated && sourceOf(path)?.eq(source) &&
      cases.every(({ id }) => updated.results.get(id)?.result.status === 'passed')) {
      recordRun('samples:passed', path)
    }
  } catch (error) {
    if (state.batch?.token === token) update(path, { error: failure(error) })
  } finally {
    off?.()
    if (state.batch?.token === token) publish({ batch: undefined })
  }
}

export function stopSamples(): boolean {
  const { batch } = state
  if (!batch) return false
  publish({ batch: { ...batch, stage: 'stopping' } })
  void window.stemma.samples.stop(batch.token).catch((error) => {
    if (state.batch?.token === batch.token) update(batch.path, { error: failure(error) })
  })
  return true
}

export function resetSamples(): void {
  stopSamples()
  publish({ books: new Map(), inspected: undefined, batch: undefined })
}
