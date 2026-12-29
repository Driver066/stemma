import { getSettings } from '../settings'
import { LSPClient, LSPPlugin, serverCompletionSource, serverDiagnostics, signatureHelp } from '@codemirror/lsp-client'
import type { Transport } from '@codemirror/lsp-client'
import { forEachDiagnostic, setDiagnostics } from '@codemirror/lint'
import type { Diagnostic } from '@codemirror/lint'
import type { EditorState } from '@codemirror/state'
import type { CompletionContext, CompletionResult } from '@codemirror/autocomplete'
import type { Extension } from '@codemirror/state'
import type { ServerLanguage } from '../../../shared/languageServer'
import { javaRoot, javaSource } from '../../../shared/java'
import { fileUri, sameFile } from './fileUris'

export { fileUri, sameFile } from './fileUris'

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
const realRoots = new WeakMap<LSPClient, string>()

export function serverRealRoot(client: LSPClient): string | undefined {
  return realRoots.get(client)
}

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
  noteAnswer(language, message)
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

/** The ids of the questions for suggestions still unanswered, for each language. */
const completionRequests = new Map<ServerLanguage, Set<unknown>>()
/** The items of the last list of suggestions each server gave, as it gave them. */
const lastItems = new Map<ServerLanguage, RawItem[]>()

/** A suggestion as a language server gives it, which it can be asked to say more about. */
interface RawItem {
  label: string
  detail?: string
  documentation?: string | { kind: 'markdown' | 'plaintext'; value: string }
}

/** Notes which questions ask for suggestions, so that their answers can be kept. */
function noteRequest(language: ServerLanguage, message: string): void {
  if (!message.includes('"textDocument/completion"')) return
  try {
    const parsed = JSON.parse(message) as { id?: unknown; method?: unknown }
    if (parsed.method !== 'textDocument/completion') return
    const ids = completionRequests.get(language) ?? new Set()
    completionRequests.set(language, ids)
    ids.add(parsed.id)
  } catch {
    // Not a message to keep track of.
  }
}

/** Keeps the items of an answer to a question for suggestions. */
function noteAnswer(language: ServerLanguage, message: string): void {
  const ids = completionRequests.get(language)
  if (!ids?.size) return
  try {
    const parsed = JSON.parse(message) as { id?: unknown; method?: unknown; result?: unknown }
    if (parsed.method !== undefined || !ids.delete(parsed.id)) return
    const result = parsed.result as RawItem[] | { items?: RawItem[] } | null
    lastItems.set(language, Array.isArray(result) ? result : (result?.items ?? []))
  } catch {
    // Not a message to keep track of.
  }
}

function transport(language: ServerLanguage): Transport {
  const set = handlers.get(language) ?? new Set()
  handlers.set(language, set)
  return {
    send: (message) => {
      noteRequest(language, message)
      window.stemma.languageServer.send(language, message)
    },
    subscribe: (handler) => set.add(handler),
    unsubscribe: (handler) => set.delete(handler)
  }
}

/** The marks a language server put in an editor, told from those of the checks that run in it. */
const fromServer = new WeakSet<Diagnostic>()

/** The marks in the state that `keep` keeps, where they are now. */
function marksNow(state: EditorState, keep: (diagnostic: Diagnostic) => boolean): Diagnostic[] {
  const found: Diagnostic[] = []
  forEachDiagnostic(state, (diagnostic, from, to) => {
    // An open lint card's actions refer to the original diagnostic by identity.
    if (keep(diagnostic)) found.push(diagnostic.from === from && diagnostic.to === to ? diagnostic : { ...diagnostic, from, to })
  })
  return found
}

/**
 * The marks the language server last put in a file's editor, where they
 * are now: a check that runs in the editor, such as the spelling check,
 * gives them back with its own, since setting its marks replaces all.
 */
export function serverMarksNow(state: EditorState): Diagnostic[] {
  const marks = marksNow(state, (diagnostic) => fromServer.has(diagnostic))
  for (const mark of marks) fromServer.add(mark)
  return marks
}

/**
 * What a server finds wrong in a file, marked in its editor as
 * CodeMirror's own handler does, but keeping the marks of the checks that
 * run in the editor too, which setting the server's alone would take away.
 */
function fileDiagnostics(): ReturnType<typeof serverDiagnostics> {
  const base = serverDiagnostics()
  return {
    ...base,
    notificationHandlers: {
      'textDocument/publishDiagnostics': (client: LSPClient, params: PublishedDiagnostics) => {
        // Pyright writes a Windows path back otherwise than it was sent, so the file is found by sameFile.
        const file = client.workspace.getFile(params.uri) ?? client.workspace.files.find((open) => sameFile(open.uri, params.uri, root, serverRealRoot(client)))
        if (!file || (params.version != null && params.version !== file.version)) return false
        const view = file.getView()
        const plugin = view && LSPPlugin.get(view)
        if (!view || !plugin) return false
        const severities = ['error', 'error', 'warning', 'info', 'hint'] as const
        const server: Diagnostic[] = params.diagnostics.map((item) => ({
          from: plugin.unsyncedChanges.mapPos(plugin.fromPosition(item.range.start, plugin.syncedDoc)),
          to: plugin.unsyncedChanges.mapPos(plugin.fromPosition(item.range.end, plugin.syncedDoc)),
          severity: severities[item.severity ?? 1] ?? 'error',
          message: item.message
        }))
        for (const mark of server) fromServer.add(mark)
        const others = marksNow(view.state, (diagnostic) => !fromServer.has(diagnostic))
        view.dispatch(setDiagnostics(view.state, [...server, ...others]))
        return true
      }
    }
  }
}

/** Starts the server for a language unless it runs, is starting, or cannot run. */
function ensure(language: ServerLanguage, path?: string, text = ''): void {
  if (!getSettings().languageServices || states.has(language) || root === null) return
  const folder = root
  const starting = { kind: 'starting' } as const
  states.set(language, starting)
  void (async () => {
    try {
      const status = await window.stemma.languageServer.start(language)
      if (root !== folder || states.get(language) !== starting) return
      if (!getSettings().languageServices) { states.delete(language); return }
      if (!status.available) {
        states.set(language, { kind: 'unavailable', missing: status.missing })
        notify()
        return
      }
      const client = new LSPClient({
        rootUri: fileUri(language === 'java' && path ? folder + '/' + javaRoot(path, javaSource(text).packageName) : folder),
        timeout: language === 'java' ? 60_000 : 10_000,
        // What a server finds wrong in the hidden files of code that is not a file of its own goes to the editors showing it.
        notificationHandlers: { 'textDocument/publishDiagnostics': (from, params) => hiddenDiagnostics?.(from, params) ?? false },
        extensions: [fileDiagnostics()]
      }).connect(transport(language))
      await client.initializing
      if (root !== folder || states.get(language) !== starting) {
        client.disconnect()
        return
      }
      if (status.realRoot) realRoots.set(client, status.realRoot)
      states.set(language, { kind: 'ready', client })
      notify()
    } catch (error) {
      console.error(`The ${language} language server did not start:`, error)
      if (root === folder && states.get(language) === starting) {
        if (!getSettings().languageServices) { states.delete(language); return }
        states.set(language, { kind: 'unavailable', missing: '' })
        notify()
      }
    }
  })()
}

/**
 * The client of a language's server once it is ready, for code that is not
 * a file of its own; null until then. Asking starts the server.
 */
export function readyClient(language: ServerLanguage, path?: string, text?: string): LSPClient | null {
  ensure(language, path, text)
  const state = states.get(language)
  return state?.kind === 'ready' && state.client.connected ? state.client : null
}

export async function javaClient(path: string, text: string): Promise<LSPClient | null> {
  ensure('java', path, text)
  if (states.get('java')?.kind === 'starting') await new Promise<void>((resolve) => {
    const done = () => { stop(); clearTimeout(timer); resolve() }
    const timer = setTimeout(done, 60000)
    const stop = onServersChange(() => { if (states.get('java')?.kind !== 'starting') done() })
  })
  const state = states.get('java')
  return state?.kind === 'ready' ? state.client : null
}

/** Reading menu availability must not itself start a language server. */
export function serverCapabilities(language: ServerLanguage) {
  const state = states.get(language)
  return getSettings().languageServices && state?.kind === 'ready' && state.client.connected ? state.client.serverCapabilities : null
}

/** The open folder that the servers run in. */
export function serverRoot(): string | null {
  return root
}

/** The params of `textDocument/publishDiagnostics`, as servers send them. */
export interface PublishedDiagnostics {
  uri: string
  version?: number
  diagnostics: { range: { start: { line: number; character: number }; end: { line: number; character: number } }; severity?: number; message: string; source?: string }[]
}

let hiddenDiagnostics: ((client: LSPClient, params: PublishedDiagnostics) => boolean) | null = null

/** Takes what servers find wrong in files that are not open as files; `handle` says whether it took them. */
export function onHiddenDiagnostics(handle: (client: LSPClient, params: PublishedDiagnostics) => boolean): void {
  hiddenDiagnostics = handle
}

let clientNumber = 0
const clientNumbers = new WeakMap<LSPClient, number>()

/**
 * The extension that connects the editor of `path`, relative to the open
 * folder, to its language's server, with a key that changes only when the
 * server or the file does: nothing until the server is ready. Asking
 * starts the server.
 */
export function serverExtension(language: ServerLanguage, path: string, text?: string): { key: string; extension: Extension } {
  ensure(language, path, text)
  const state = states.get(language)
  if (state?.kind !== 'ready' || root === null) return { key: '', extension: [] }
  const uri = fileUri(root.replace(/[\\/]+$/, '') + '/' + path)
  if (!clientNumbers.has(state.client)) clientNumbers.set(state.client, ++clientNumber)
  return {
    key: `${clientNumbers.get(state.client)} ${uri}`,
    extension: [state.client.plugin(uri, language), signatureHelp()]
  }
}

/** The language a client is the server of. */
export function languageOf(client: LSPClient): ServerLanguage | null {
  for (const [language, state] of states) if (state.kind === 'ready' && state.client === client) return language
  return null
}

/** The marks clangd puts before its labels. */
const cleanLabel = (label: string): string => label.replace(/^[\s•]+/, '')

/**
 * What a suggestion is, shown beside the list: its signature and
 * documentation, asked of the server when the suggestion is highlighted,
 * as VS Code does, since pyright leaves them out of the list itself.
 */
function resolvedInfo(plugin: LSPPlugin, item: RawItem): () => Promise<Node | null> {
  return async () => {
    let resolved: RawItem = item
    try {
      resolved = await plugin.client.request<RawItem, RawItem>('completionItem/resolve', item)
    } catch {
      // The item as it came is all there is to show.
    }
    return documentationNode(plugin, resolved)
  }
}

/** The signature, or what a name is, above its documentation; null when the server says nothing. */
export function documentationNode(plugin: LSPPlugin, item: RawItem): Node | null {
  const documentation = typeof item.documentation === 'string' ? item.documentation : item.documentation?.value
  if (!item.detail && !documentation) return null
  const element = document.createElement('div')
  element.className = 'cm-lsp-documentation cm-lsp-completion-documentation'
  if (item.detail && !documentation?.includes(item.detail)) {
    const detail = document.createElement('pre')
    detail.className = 'cm-lsp-completion-detail'
    detail.textContent = item.detail
    element.appendChild(detail)
  }
  if (item.documentation) {
    const body = document.createElement('div')
    body.innerHTML = plugin.docToHTML(item.documentation)
    element.appendChild(body)
  }
  return element
}

/**
 * The server's suggestions for the editor in `context`, or null when it has
 * no server or the server fails. A server can take seconds to answer while
 * it reads libraries.
 */
export async function serverSuggestions(context: CompletionContext): Promise<CompletionResult | null> {
  const plugin = context.view ? LSPPlugin.get(context.view) : null
  if (!plugin?.client.connected) return null
  try {
    const result = await serverCompletionSource(context)
    if (!result) return null
    const language = languageOf(plugin.client)
    const items = language ? (lastItems.get(language) ?? []) : []
    const resolves = Boolean(
      (plugin.client.serverCapabilities?.completionProvider as { resolveProvider?: boolean } | undefined)?.resolveProvider
    )
    const options = result.options.map((option, index) => {
      const shown = option.displayLabel ? { ...option, displayLabel: cleanLabel(option.displayLabel) } : { ...option }
      // The items come in the order of the options made from them.
      const item = items.length === result.options.length ? items[index] : undefined
      if (item && cleanLabel(item.label) === (shown.displayLabel ?? shown.label)) {
        if (resolves) shown.info = resolvedInfo(plugin, item)
        else if (!shown.info && item.detail) shown.info = () => documentationNode(plugin, item)
      }
      return shown
    })
    return { ...result, options }
  } catch {
    return null
  }
}
