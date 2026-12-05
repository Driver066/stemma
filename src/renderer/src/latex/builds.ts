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
/** Builds asked for with the keyboard or a button, rather than by a save. */
const asked = new Set<number>()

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
  const byHand = asked.delete(event.id)
  // A build started by a save leaves the tabs alone: an open PDF follows by itself.
  if (event.pdf && byHand) openPathBeside(event.pdf, event.file)
  // A build that was asked for shows what went wrong; one started by a
  // save marks the lines in the editor and says no more.
  const failed = event.note !== null || (!event.ok && !event.stopped && event.pdf === null)
  if (byHand && (failed || event.problems.some((problem) => problem.severity === 'error'))) {
    showPanel('latex')
  }
})

/**
 * Builds the document that `path` belongs to, after saving what is open,
 * since the build reads the files from disk.
 */
export async function buildTex(path: string, options: { auto?: boolean } = {}): Promise<void> {
  if (!isTexFile(path)) return
  starting++
  try {
    await flushAllDocuments()
    if (hasUnsavedChanges(path)) {
      if (!options.auto) notices.publish(t('tex.unsaved', { file: baseName(path) }))
      return
    }
    const id = await window.stemma.tex.build(path)
    if (!options.auto) asked.add(id)
  } catch (error) {
    if (!options.auto) notices.publish(describeError(error))
  } finally {
    starting--
  }
}

/** Builds being started: the saves they make first must not start more. */
let starting = 0

/** Builds again after a save, if this document was built before and the settings ask for it. */
export function buildAfterSave(path: string): void {
  if (!isTexFile(path) || !getSettings().texBuildOnSave) return
  if (buildOf(path) === null || starting > 0) return
  void buildTex(path, { auto: true })
}

export function stopBuild(root: string): void {
  void window.stemma.tex.stop(root)
}

/** Forgets the builds, for a newly opened folder, whose paths are other files. */
export function resetBuilds(): void {
  for (const build of state.builds.values()) if (build.running) stopBuild(build.root)
  rootOfFile.clear()
  asked.clear()
  set({ builds: new Map(), latest: null })
}
