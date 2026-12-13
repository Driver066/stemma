import type { OutlineItem } from '../../shared/outline'

/**
 * The outlines of open files that are not text: a notebook's headings and
 * code cells, a PDF's bookmarks. The tab that shows such a file gives its
 * outline here, says where the reader is in it, and goes to an entry when
 * the outline panel asks.
 */
export interface OutlineSource {
  /** The file's workspace-relative path now: it changes when the file is renamed. */
  path(): string
  /** The entries, in order; null while they are still being read. */
  items(): OutlineItem[] | null
  /** Where the reader is: in a notebook, the selected cell, counted from 0; in a PDF, the page shown, counted from 1. */
  place(): { cell?: number; page?: number }
  /** Brings the tab to the front and shows the entry `index`. */
  go(index: number): void
  /** Calls `listener` whenever the entries or the reader's place change, until the returned function is called. */
  subscribe(listener: () => void): () => void
}

const sources = new Set<OutlineSource>()
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of [...listeners]) listener()
}

/** Gives the outline of a tab's file; returns what takes it away when the tab closes. */
export function registerOutlineSource(source: OutlineSource): () => void {
  sources.add(source)
  emit()
  return () => {
    sources.delete(source)
    emit()
  }
}

/** The outline of the file at `path`, if a tab showing it gives one. */
export function outlineSourceAt(path: string): OutlineSource | undefined {
  for (const source of sources) if (source.path() === path) return source
  return undefined
}

/** Calls `listener` when an outline comes or goes, or a file that gives one is renamed. */
export function subscribeOutlineSources(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Tells the outline panel that a source's path changed. */
export function outlineSourcesChanged(): void {
  emit()
}

/** A simple list of listeners for a source to tell of its changes. */
export function sourceListeners(): { subscribe(listener: () => void): () => void; emit(): void } {
  const own = new Set<() => void>()
  return {
    subscribe(listener) {
      own.add(listener)
      return () => own.delete(listener)
    },
    emit() {
      for (const listener of [...own]) listener()
    }
  }
}
