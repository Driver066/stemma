import { useEffect, useState } from 'react'
import type { DocsId, DocsSource } from '../../../shared/docs'
import { createChannel } from '../events'

/**
 * The documentation sets as the page knows them, kept up to date with the
 * events of downloads, and the requests to show the documentation panel.
 */

let sources: DocsSource[] = []
const listeners = new Set<() => void>()
let watching: (() => void) | null = null

function publish(): void {
  for (const listener of [...listeners]) listener()
}

/** Reads the sets again, as after one was removed. */
export async function reloadDocs(): Promise<void> {
  sources = await window.stemma.docs.list().catch(() => sources)
  publish()
}

function watch(): void {
  if (watching) return
  watching = window.stemma.docs.onEvent((event) => {
    if (event.kind === 'progress') {
      sources = sources.map((source) =>
        source.id === event.id ? { ...source, progress: { received: event.received, total: event.total }, error: null } : source
      )
      publish()
    } else void reloadDocs()
  })
}

/** The sets, while the component is shown. */
export function useDocsSources(): DocsSource[] {
  const [, setVersion] = useState(0)
  useEffect(() => {
    const listener = (): void => setVersion((version) => version + 1)
    listeners.add(listener)
    watch()
    void reloadDocs()
    return () => {
      listeners.delete(listener)
    }
  }, [])
  return sources
}

/** Marks a set as starting to download, before its first event arrives. */
export function markStarting(id: DocsId): void {
  sources = sources.map((source) => (source.id === id ? { ...source, progress: { received: 0, total: null }, error: null } : source))
  publish()
}

export interface DocsRequest {
  /** Searched for when the panel shows. */
  query?: string
  /** The language of the word, so that its set is searched first. */
  language?: 'python' | 'c' | 'cpp' | 'java'
}

/** Asks the documentation panel to show, with what to search for. */
export const docsRequests = createChannel<DocsRequest>()

/** The request made while the panel was not there yet, for it to take when it opens. */
let pendingRequest: DocsRequest | null = null

export function takePendingRequest(): DocsRequest | null {
  const request = pendingRequest
  pendingRequest = null
  return request
}

let opener: (() => void) | null = null

/** Sets how the panel's tab is brought up: the workspace does it, once it is there. */
export function bindDocsOpener(open: (() => void) | null): void {
  opener = open
}

/** Shows the documentation panel, and searches it for `query` if there is one. */
export function openDocs(request: DocsRequest = {}): void {
  pendingRequest = request
  opener?.()
  docsRequests.publish(request)
}

/** Looks up a word from the editor: in the set of its language first, and in installed Python packages. */
export function lookUpDocs(word: string, language?: DocsRequest['language']): void {
  openDocs({ query: word, language })
}
