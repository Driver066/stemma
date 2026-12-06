import { useSyncExternalStore } from 'react'
import type { TexEvent, TexProblem } from '../../../shared/latex'
import { isTexFile } from '../../../shared/latex'
import { baseName } from '../../../shared/paths'
import { flushAllDocuments, hasUnsavedChanges } from '../editor/registry'
import { describeError } from '../errors'
import { notices, openPathBeside } from '../fileOps'
import { t } from '../i18n'
import { getSettings } from '../settings'
import { showPanel } from '../run/runs'

/**
 * The LaTeX builds of this session: how the last build of each document
 * went, and which document was built last, which the LaTeX view of the
 * panel below the editors shows. A successful build opens the PDF beside
 * the document; from then on, saving builds again, if the settings say so.
 */

export interface BuildView {
  id: number
  /** The file the build was asked for. */
  file: string
  /** The document that was built. */
  root: string
  command: string
  running: boolean
  ok: boolean
  stopped: boolean
  pdf: string | null
  problems: TexProblem[]
  output: string
  note: string | null
  ms: number
}

export interface BuildState {
  /** The last build of each document, by the document's path. */
  builds: ReadonlyMap<string, BuildView>
  /** The document built last. */
  latest: string | null
}

let state: BuildState = { builds: new Map(), latest: null }
const listeners = new Set<() => void>()

/** The document each file was built as, so that saving it builds the right one again. */
const rootOfFile = new Map<string, string>()

/** Files whose next PDF opens beside another tab, such as the note a LaTeX file was exported from. */
const pdfBeside = new Map<string, string>()

function set(next: BuildState): void {
  state = next
  for (const listener of [...listeners]) listener()
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function getBuilds(): BuildState {
  return state
}

export function useBuilds(): BuildState {
  return useSyncExternalStore(subscribe, getBuilds)
}

export const subscribeBuilds = subscribe

/** The last build of the document that `file` belongs to, if it was built. */
export function buildOf(file: string, current: BuildState = state): BuildView | null {
  const root = rootOfFile.get(file) ?? file
  return current.builds.get(root) ?? null
}

/** Applies an event from the main process to the state. Exported for tests. */
export function reduce(current: BuildState, event: TexEvent): BuildState {
  const builds = new Map(current.builds)
  if (event.kind === 'start') {
    const before = builds.get(event.root)
    builds.set(event.root, {
      id: event.id,
      file: event.file,
      root: event.root,
      command: event.command,
      running: true,
      ok: false,
      stopped: false,
      // What the last build found stays in view until this one is done.
      pdf: before?.pdf ?? null,
      problems: before?.problems ?? [],
      output: before?.output ?? '',
      note: null,
      ms: 0
    })
    return { builds, latest: event.root }
  }
  builds.set(event.root, {
    id: event.id,
    file: event.file,
    root: event.root,
    command: builds.get(event.root)?.command ?? '',
    running: false,
    ok: event.ok,
    stopped: event.stopped,
    pdf: event.pdf ?? builds.get(event.root)?.pdf ?? null,
    problems: event.problems,
    output: event.output,
    note: event.note,
    ms: event.ms
  })
  return { builds, latest: event.root }
}

window.stemma.tex.onEvent((event) => {
  rootOfFile.set(event.file, event.root)
  set(reduce(state, event))
  if (event.kind !== 'end') return
  const byHand = event.manual
  // A build started by a save leaves the tabs alone: an open PDF follows by itself.
  if (event.pdf && byHand) {
    // Kept until a PDF opens: a build that fails may have another of the same file queued behind it.
    const beside = pdfBeside.get(event.file)
    pdfBeside.delete(event.file)
    openPathBeside(event.pdf, beside ?? event.file)
  }
  // A build that was asked for shows what went wrong; one started by a
  // save marks the lines in the editor and says no more.
  if (byHand && (buildFailed(event) || errorsOf(event) > 0)) {
    showPanel('latex')
  }
})

/**
 * Builds the document that `path` belongs to, after saving what is open,
 * since the build reads the files from disk. With `beside`, the PDF opens
 * beside that file's tab rather than the document's.
 */
export async function buildTex(path: string, options: { auto?: boolean; beside?: string } = {}): Promise<void> {
  if (!isTexFile(path)) return
  if (options.beside !== undefined) pdfBeside.set(path, options.beside)
  else if (!options.auto) pdfBeside.delete(path)
  starting++
  startedRoots.add(rootOfFile.get(path) ?? path)
  try {
    const unsaved = (await flushAllDocuments()).filter(isTexSource)
    // The build reads the files from disk: one that could not be saved would be built as it was.
    const left = hasUnsavedChanges(path) ? path : unsaved[0]
    if (left !== undefined) {
      if (!options.auto) notices.publish(t('tex.unsaved', { file: baseName(left) }))
      return
    }
    await window.stemma.tex.build(path, !options.auto)
  } catch (error) {
    if (!options.auto) notices.publish(describeError(error))
  } finally {
    starting--
    if (starting === 0) buildDeferred()
  }
}

/** Files a build reads besides the document: what must be saved before it. */
function isTexSource(path: string): boolean {
  return isTexFile(path) || /\.(bib|sty|cls)$/i.test(path)
}

/** Builds being started: the saves they make first wait until they have. */
let starting = 0
/** The documents those builds build. */
const startedRoots = new Set<string>()
/** Files saved meanwhile, to build after, unless they belong to a document being built. */
const deferred = new Set<string>()

function buildDeferred(): void {
  const files = [...deferred]
  const roots = new Set(startedRoots)
  deferred.clear()
  startedRoots.clear()
  for (const file of files) {
    if (!roots.has(rootOfFile.get(file) ?? file)) void buildTex(file, { auto: true })
  }
}

/** Builds again after a save, if this document was built before and the settings ask for it. */
export function buildAfterSave(path: string): void {
  if (!isTexFile(path) || !getSettings().texBuildOnSave) return
  if (buildOf(path) === null) return
  if (starting > 0) deferred.add(path)
  else void buildTex(path, { auto: true })
}

/** Whether a build went wrong in a way that its problems do not tell. */
export function buildFailed(build: { note: string | null; ok: boolean; stopped: boolean; problems: TexProblem[] }): boolean {
  return build.note !== null || (!build.ok && !build.stopped && errorsOf(build) === 0)
}

export function errorsOf(build: { problems: TexProblem[] }): number {
  return build.problems.filter((problem) => problem.severity === 'error').length
}

export function stopBuild(root: string): void {
  void window.stemma.tex.stop(root)
}

/** Forgets the builds, for a newly opened folder, whose paths are other files. */
export function resetBuilds(): void {
  for (const build of state.builds.values()) if (build.running) stopBuild(build.root)
  rootOfFile.clear()
  pdfBeside.clear()
  deferred.clear()
  set({ builds: new Map(), latest: null })
}
