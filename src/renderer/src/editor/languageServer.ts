import { hoverTooltips, LSPClient, LSPPlugin, serverCompletionSource, signatureHelp } from '@codemirror/lsp-client'
import type { Transport } from '@codemirror/lsp-client'
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { Extension } from '@codemirror/state'
import type { ServerLanguage } from '../../../shared/languageServer'

/**
 * The page's side of the language servers: one client for each language,
 * started the first time a file of that language is opened, and the
 * editor extension that connects a file to it. Without a server, because
 * none is installed or it failed, completion falls back to what the editor
 * knows by itself.
 */

type ServerState =
  | { kind: 'starting' }
  | { kind: 'ready'; client: LSPClient }
  /** The program is not there, or the server failed to start: not tried again until the folder changes. */
  | { kind: 'unavailable'; missing: string }

const states = new Map<ServerLanguage, ServerState>()
const handlers = new Map<ServerLanguage, Set<(message: string) => void>>()
const listeners = new Set<() => void>()
let root: string | null = null
/** When each server last ended on its own, so that one that keeps failing is given up on. */
const crashes = new Map<ServerLanguage, number[]>()

/** A server that ends on its own this often in this long is not started again until the folder changes. */
const CRASH_LIMIT = 3
const CRASH_WINDOW_MS = 60_000

function notify(): void {
  for (const listener of [...listeners]) listener()
}

/** Calls `listener` when a server becomes ready or goes away. */
export function onServersChange(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

window.stemma.languageServer.onMessage((language, message) => {
  for (const handler of [...(handlers.get(language) ?? [])]) handler(message)
})

window.stemma.languageServer.onExit((language, crashed) => {
  const state = states.get(language)
  if (state?.kind === 'ready') state.client.disconnect()
  if (!crashed) {
    // Stopped on purpose, as when its settings changed: it starts afresh the next time.
    crashes.delete(language)
    states.delete(language)
  } else {
    const now = Date.now()
    const recent = [...(crashes.get(language) ?? []), now].filter((time) => now - time < CRASH_WINDOW_MS)
    crashes.set(language, recent)
    // A server that fails before it is ready, or keeps failing, would only fail again.
    if (state?.kind === 'starting' || recent.length >= CRASH_LIMIT) {
      console.error(`The ${language} language server stopped and will not be started again for this folder.`)
      states.set(language, { kind: 'unavailable', missing: '' })
    } else {
      states.delete(language)
    }
  }
  notify()
})

/** The open folder. A different one forgets the servers of the last. */
export function setServerRoot(next: string | null): void {
  if (next === root) return
  root = next
  for (const state of states.values()) if (state.kind === 'ready') state.client.disconnect()
  states.clear()
  crashes.clear()
  notify()
}

function transport(language: ServerLanguage): Transport {
  const set = handlers.get(language) ?? new Set()
  handlers.set(language, set)
  return {
    send: (message) => window.stemma.languageServer.send(language, message),
    subscribe: (handler) => set.add(handler),
    unsubscribe: (handler) => set.delete(handler)
  }
}

/** A `file:` URI for an absolute path, on any system. */
export function fileUri(absolute: string): string {
  const slashed = absolute.replace(/\\/g, '/')
  const parts = (slashed.startsWith('/') ? slashed : '/' + slashed).split('/').map((part) =>
    // A drive letter keeps its colon, as editors write it.
    /^[A-Za-z]:$/.test(part) ? part : encodeURIComponent(part)
  )
  return 'file://' + parts.join('/')
}

/** Starts the server for a language unless it runs, is starting, or cannot run. */
function ensure(language: ServerLanguage): void {
  if (states.has(language) || root === null) return
  const folder = root
  states.set(language, { kind: 'starting' })
  void (async () => {
    try {
      const status = await window.stemma.languageServer.start(language)
      if (root !== folder) return
      if (!status.available) {
        states.set(language, { kind: 'unavailable', missing: status.missing })
        return
      }
      const client = new LSPClient({ rootUri: fileUri(folder), timeout: 10_000 }).connect(transport(language))
      await client.initializing
      if (root !== folder || states.get(language)?.kind !== 'starting') {
        client.disconnect()
        return
      }
      states.set(language, { kind: 'ready', client })
      notify()
    } catch (error) {
      console.error(`The ${language} language server did not start:`, error)
      if (root === folder) states.set(language, { kind: 'unavailable', missing: '' })
    }
  })()
}

let clientNumber = 0
const clientNumbers = new WeakMap<LSPClient, number>()

/**
 * The extension that connects the editor of `path`, relative to the open
 * folder, to its language's server, with a key that changes only when the
 * server or the file does: nothing until the server is ready. Asking
 * starts the server.
 */
export function serverExtension(language: ServerLanguage, path: string): { key: string; extension: Extension } {
  ensure(language)
  const state = states.get(language)
  if (state?.kind !== 'ready' || root === null) return { key: '', extension: [] }
  const uri = fileUri(root.replace(/[\\/]+$/, '') + '/' + path)
  if (!clientNumbers.has(state.client)) clientNumbers.set(state.client, ++clientNumber)
  return {
    key: `${clientNumbers.get(state.client)} ${uri}`,
    extension: [state.client.plugin(uri, language), hoverTooltips(), signatureHelp()]
  }
}

/** How long a suggestion waits for the server before the editor's own suggestions are shown. */
const SERVER_WAIT_MS = 1500

/**
 * The server's suggestions for the editor in `context`, or null when it has
 * no server, the server is slow or the server fails.
 */
export async function serverSuggestions(context: CompletionContext): Promise<CompletionResult | null> {
  const plugin = context.view ? LSPPlugin.get(context.view) : null
  if (!plugin?.client.connected) return null
  let timer: ReturnType<typeof setTimeout> | undefined
  const slow = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), SERVER_WAIT_MS)
  })
  try {
    const result = await Promise.race([Promise.resolve(serverCompletionSource(context)), slow])
    if (!result) return null
    // clangd starts its labels with a space or a dot, kept for a mark of its own.
    const options = result.options.map((option) =>
      option.displayLabel ? { ...option, displayLabel: option.displayLabel.replace(/^[\s•]+/, '') } : option
    )
    return { ...result, options }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
