import { execFile, spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync, lstatSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAllDocuments } from 'yaml'
import type { ServerLanguage, ServerStatus } from '../shared/languageServer'
import { splitArguments } from '../shared/run'
import { javaCompletions, javaFolder, javaServer } from './javaServer'
import type { JavaSession } from './javaServer'
import type { Settings } from '../shared/settings'
import { environment, findTool, locate } from './runner'
import { selectedCompilers } from './toolEnvironment'
import type { SelectedCompilers } from './toolEnvironment'

/**
 * The language servers that know what is in libraries: pyright for Python,
 * which comes with the app, and clangd for C++, when the computer has it.
 * The page speaks the language server protocol with them; messages pass
 * through here, where the questions a server asks about its settings are
 * answered.
 */

interface Server {
  compilers?: SelectedCompilers
  session?: JavaSession
  child: ChildProcessWithoutNullStreams
  /** Bytes read from the server that do not yet make a whole message. */
  pending: Buffer
}

export interface ServerHost {
  root: string
  settings: Settings
  /** Passes a message from a server to the page. */
  send(language: ServerLanguage, message: string): void
  /** Tells the page that a server ended: `crashed` unless it was stopped on purpose. */
  exited(language: ServerLanguage, crashed: boolean): void
}

/**
 * The servers of one window, for its open folder. Each window has its own,
 * since windows can show different folders.
 */
interface Group {
  servers: Map<ServerLanguage, Server>
  host: ServerHost | null
  /** Counts stops, so that a start that was still looking for its program when servers stopped does not go on. */
  generation: number
  revisions: Record<ServerLanguage, number>
}

const groups = new Map<number, Group>()

function groupOf(owner: number): Group {
  let group = groups.get(owner)
  if (!group) {
    group = { servers: new Map(), host: null, generation: 0, revisions: { java: 0, python: 0, cpp: 0 } }
    groups.set(owner, group)
  }
  return group
}

/** How a server is started, or why it cannot be. */
async function command(
  language: ServerLanguage,
  host: ServerHost | null = null
): Promise<{ file: string; args: string[]; env: NodeJS.ProcessEnv; session?: JavaSession; compilers?: SelectedCompilers } | { missing: string }> {
  const env = await environment()
  if (language === 'java') return host ? javaServer(host.settings, env, true) : { missing: 'Eclipse JDT LS' }
  if (language === 'python') {
    // Pyright is JavaScript; Electron runs it as Node.
    const entry = require.resolve('pyright/langserver.index.js').replace('app.asar', 'app.asar.unpacked')
    return { file: process.execPath, args: [entry, '--stdio'], env: { ...env, ELECTRON_RUN_AS_NODE: '1' } }
  }
  const found = (await locate('clangd', env.PATH ?? '')) ?? (await xcrunClangd())
  if (!found) return { missing: 'clangd' }
  const compilers = host ? await selectedCompilers(host.settings, env.PATH ?? '') : undefined
  const args = [
    `--header-insertion=${host?.settings.autoImport === false ? 'never' : 'iwyu'}`,
    '--function-arg-placeholders=0',
    '--log=error'
  ]
  if (compilers) {
    // clangd runs matching drivers to learn the target and system headers. Only
    // allow literal, user-selected paths, never a glob or a workspace command.
    const drivers = new Set<string>()
    for (const file of [compilers.c, compilers.cpp]) {
      if (file && !/[,?*{}\[\]]/.test(file)) drivers.add(driverPath(file))
    }
    if (drivers.size) args.push('--query-driver=' + [...drivers].join(','))
  }
  return { file: found, args, env, compilers }
}

/** On a Mac, clangd comes with the developer tools without being on the PATH. */
function xcrunClangd(): Promise<string | null> {
  if (process.platform !== 'darwin') return Promise.resolve(null)
  return new Promise((resolve) => {
    execFile('xcrun', ['--find', 'clangd'], { timeout: 5000, encoding: 'utf8' }, (error, stdout) => {
      const found = typeof stdout === 'string' ? stdout.trim() : ''
      resolve(error || !found ? null : found)
    })
  })
}

/** Which program the server for `language` would be, without starting it: its path, or null if it is not there. */
export async function findServer(language: ServerLanguage, settings?: Settings): Promise<string | null> {
  if (language === 'java' && settings) {
    const result = await javaServer(settings, await environment(), false)
    return 'missing' in result ? null : result.args[0]
  }
  const how = await command(language)
  if ('missing' in how) return null
  return language === 'python' ? 'pyright' : how.file
}

/**
 * Starts the server for `language` in the folder of the window `owner`,
 * unless it runs already.
 */
export async function startServer(owner: number, language: ServerLanguage, next: ServerHost): Promise<ServerStatus> {
  const group = groupOf(owner)
  if (group.host && group.host.root !== next.root) stopServers(owner)
  group.host = next
  const { servers } = group
  if (servers.has(language)) return { available: true }
  const started = group.generation
  const revision = group.revisions[language]
  const how = await command(language, next)
  const stale = started !== group.generation || revision !== group.revisions[language]
  if (!('missing' in how) && (stale || servers.has(language))) how.session?.dispose()
  if (stale) throw new Error('The language servers were stopped while this one started.')
  if ('missing' in how) return { available: false, missing: how.missing }
  if (servers.has(language)) return { available: true }

  const child = spawn(how.file, how.args, { cwd: next.root, env: how.env, stdio: 'pipe' })
  if (how.session) child.once('close', how.session.dispose)
  const server: Server = { child, session: how.session, compilers: how.compilers, pending: Buffer.alloc(0) }
  servers.set(language, server)
  child.stdout.on('data', (chunk: Buffer) => receive(group, language, server, chunk))
  child.stderr.on('data', () => undefined)
  const ended = (): void => {
    if (servers.get(language) !== server) return
    servers.delete(language)
    child.kill()
    group.host?.exited(language, true)
  }
  child.on('exit', ended)
  child.on('error', ended)
  // A server that ends while a message is being written breaks the pipe.
  child.stdin.on('error', ended)
  return { available: true }
}

/** Reads whole messages, each after a `Content-Length` header, out of what the server wrote. */
function receive(group: Group, language: ServerLanguage, server: Server, chunk: Buffer): void {
  server.pending = Buffer.concat([server.pending, chunk])
  for (;;) {
    const headerEnd = server.pending.indexOf('\r\n\r\n')
    if (headerEnd < 0) return
    const header = server.pending.subarray(0, headerEnd).toString('ascii')
    const length = Number(/Content-Length:\s*(\d+)/i.exec(header)?.[1])
    if (!Number.isFinite(length)) {
      server.pending = server.pending.subarray(headerEnd + 4)
      continue
    }
    const start = headerEnd + 4
    if (server.pending.length < start + length) return
    const body = server.pending.subarray(start, start + length).toString('utf8')
    server.pending = server.pending.subarray(start + length)
    handle(group, language, server, body)
  }
}

function write(server: Server, message: unknown): void {
  const body = Buffer.from(typeof message === 'string' ? message : JSON.stringify(message), 'utf8')
  if (!server.child.stdin.writable) return
  server.child.stdin.write(`Content-Length: ${body.length}\r\n\r\n`)
  server.child.stdin.write(body)
}

/** Answers what a server asks of the editor about its settings; passes on the rest. */
function handle(group: Group, language: ServerLanguage, server: Server, body: string): void {
  let message: { id?: unknown; method?: unknown; params?: unknown }
  try {
    message = JSON.parse(body) as typeof message
  } catch {
    return
  }
  if (message.id !== undefined && typeof message.method === 'string') {
    const answer = answerRequest(group.host, language, message.method, message.params)
    if (answer !== undefined) {
      void answer.then((result) => write(server, { jsonrpc: '2.0', id: message.id, result }))
      return
    }
  }
  group.host?.send(language, server.session ? javaCompletions(server.session.documents.restore(body), server.session.autoImport) : body)
}

function answerRequest(
  host: ServerHost | null,
  language: ServerLanguage,
  method: string,
  params: unknown
): Promise<unknown> | undefined {
  switch (method) {
    case 'workspace/configuration': {
      const items = (params as { items?: { section?: string }[] } | undefined)?.items ?? []
      return Promise.all(items.map((item) => configuration(host, language, item.section ?? '')))
    }
    case 'client/registerCapability':
    case 'client/unregisterCapability':
    case 'window/workDoneProgress/create':
      return Promise.resolve(null)
    default:
      return undefined
  }
}

/** The settings pyright asks for: the Python that runs code, so that its libraries are found. */
async function configuration(host: ServerHost | null, language: ServerLanguage, section: string): Promise<unknown> {
  if (language !== 'python' || !host) return null
  const analysis = {
    autoSearchPaths: true,
    useLibraryCodeForTypes: true,
    // pyright offers to import only names from modules it has read: with imports added, it reads every file of the folder.
    diagnosticMode: host.settings.autoImport ? 'workspace' : 'openFilesOnly',
    typeCheckingMode: 'off',
    // A suggestion from a module not yet imported writes its import line too, when the settings say so.
    autoImportCompletions: host.settings.autoImport
  }
  if (section === 'python') {
    const python = (await findTool('python', host.settings.pythonPath)).path
    return { ...(python ? { pythonPath: python } : {}), analysis }
  }
  if (section === 'python.analysis') return analysis
  return null
}

/**
 * Passes a message from the page of the window `owner` to its server. The
 * editor's first message says what it can do.
 */
export function sendToServer(owner: number, language: ServerLanguage, body: string): void {
  const group = groups.get(owner)
  const server = group?.servers.get(language)
  if (!group || !server) return
  const { host } = group
  let message: {
    method?: unknown
    params?: {
      capabilities?: Record<string, unknown>
      initializationOptions?: unknown
      rootUri?: unknown
      workspaceFolders?: unknown
      textDocument?: { uri?: unknown; text?: unknown }
    }
  }
  try {
    message = JSON.parse(body) as typeof message
  } catch {
    return
  }
  if (message.method === 'initialize' && message.params) {
    const capabilities = message.params.capabilities ?? {}
    const workspaceEdit = { documentChanges: true, resourceOperations: ['rename'] }
    // Settings are asked for, and answered above.
    capabilities.workspace = { ...(capabilities.workspace as object | undefined), configuration: true, workspaceEdit }
    message.params.capabilities = capabilities
    // Pyright reads the folder from here rather than from the root.
    if (!message.params.workspaceFolders && typeof message.params.rootUri === 'string') {
      message.params.workspaceFolders = [{ uri: message.params.rootUri, name: 'workspace' }]
    }
    if (server.session && host) {
      const root = javaFolder(host.root, message.params.rootUri)
      if (!root) return
      const uri = server.session.documents.folder(root)
      message.params.rootUri = uri
      server.session.folders.set(uri, 'assignment')
      capabilities.workspace = { workspaceFolders: true, workspaceEdit }
      // Request complete edits for both real files and the lightweight embedded editor.
      const text = capabilities.textDocument as { completion?: { completionList?: object } } | undefined
      if (text?.completion) text.completion.completionList = { itemDefaults: [] }
      message.params.workspaceFolders = [{ uri, name: 'assignment' }]
      message.params.initializationOptions = { workspaceFolders: [uri], settings: server.session.settings }
    }
    if (language === 'cpp' && host) {
      // A file with no build setup is compiled with the options runs use.
      message.params.initializationOptions = { fallbackFlags: fallbackFlags(host.settings.cppFlags) }
    }
    write(server, message)
    return
  }
  if (server.session && host && message.method === 'textDocument/didOpen') {
    const doc = message.params?.textDocument
    const root = javaFolder(host.root, doc?.uri, doc?.text)
    if (!root || typeof doc?.uri !== 'string' || typeof doc.text !== 'string') return
    const uri = server.session.documents.folder(root)
    server.session.documents.open(root, doc.uri, doc.text)
    if (!server.session.folders.has(uri)) {
      const name = 'assignment-' + ++server.session.nextFolder
      server.session.folders.set(uri, name)
      write(server, { jsonrpc: '2.0', method: 'workspace/didChangeWorkspaceFolders', params: { event: { added: [{ uri, name }], removed: [] } } })
    }
  }
  if (language === 'cpp' && host && message.method === 'textDocument/didOpen') {
    const uri = message.params?.textDocument?.uri
    const path = typeof uri === 'string' ? clangFileOf(uri) : null
    const compile = path ? notebookCommand(path) ?? sourceCommand(path, host.settings, server.compilers) : null
    if (path && compile) {
      write(server, {
        jsonrpc: '2.0',
        method: 'workspace/didChangeConfiguration',
        params: { settings: { compilationDatabaseChanges: { [path]: compile } } }
      })
    }
  }
  const doc = message.params?.textDocument
  if (server.session && typeof doc?.uri === 'string') {
    const original = doc.uri
    doc.uri = server.session.documents.translate(original)
    write(server, message)
    if (message.method === 'textDocument/didClose') {
      const uri = server.session.documents.close(original)
      if (!uri) return
      const name = server.session.folders.get(uri)
      if (!name) return
      server.session.folders.delete(uri)
      write(server, { jsonrpc: '2.0', method: 'workspace/didChangeWorkspaceFolders', params: { event: { added: [], removed: [{ uri, name }] } } })
    }
  } else write(server, body)
}

// The extension is generated locally for a hidden notebook file. Never pass
// arbitrary kernel names or notebook metadata as compiler flags.
export function notebookCommand(path: string) {
  const match = /\.stemma\.x(cpp|c)(11|14|17|20|23)(-omp)?\.(cpp|c)$/.exec(path)
  if (!match || match[1] !== match[4]) return null
  const cpp = match[1] === 'cpp'
  if (!cpp && !['11', '17', '23'].includes(match[2])) return null
  const language = cpp ? 'c++' : 'c'
  return {
    workingDirectory: dirname(path),
    compilationCommand: [cpp ? 'clang++' : 'clang', '-x' + language, '-std=' + language + match[2], ...(match[3] ? ['-fopenmp'] : []), path]
  }
}

/** The path of a C or C++ source file, from its address; null for anything else. */
function clangFileOf(uri: string): string | null {
  if (!uri.startsWith('file:') || !/\.(c|cc|cpp|cxx|h|hh|hpp|hxx)$/i.test(uri)) return null
  try {
    return fileURLToPath(uri)
  } catch {
    return null
  }
}

/** Let clangd resolve custom database locations and conditions itself. A
 * diagnostics-only .clangd still needs the usual standalone compiler flags. */
function configuresDatabase(file: string): boolean {
  try {
    // Don't follow links or read large or special files on the main process.
    const stat = lstatSync(file, { throwIfNoEntry: false })
    if (!stat || stat.isDirectory()) return false
    if (!stat.isFile() || stat.size > 64 * 1024) return true
    return parseAllDocuments(readFileSync(file, 'utf8')).some((doc) => {
      const database = doc.getIn(['CompileFlags', 'CompilationDatabase'])
      return typeof database === 'string' && database !== 'Ancestors' && database !== 'None'
    })
  } catch {
    return true
  }
}

/**
 * Whether a folder holding the file says how to compile it, for clangd to read
 * instead. clangd looks in every folder up from the file, past the open
 * folder too, as when a project's source folder is opened on its own.
 */
function hasBuildSetup(path: string): boolean {
  let folder = dirname(path)
  for (;;) {
    if (['compile_commands.json', 'compile_flags.txt', join('build', 'compile_commands.json')].some((name) => existsSync(join(folder, name)))) {
      return true
    }
    if (configuresDatabase(join(folder, '.clangd'))) return true
    const parent = dirname(folder)
    if (parent === folder) return false
    folder = parent
  }
}

/** Use the same spelling for the driver's command and clangd's list of trusted paths. */
function driverPath(file: string): string {
  return process.platform === 'win32' ? file.replaceAll('\\', '/') : file
}

function sourceCommand(file: string, settings: Settings, compilers?: SelectedCompilers) {
  const c = /\.c$/i.test(file)
  // An explicit project build takes precedence. Without a selected C++
  // compiler, clangd already uses the C++ fallback flags from initialize.
  if (c) return hasBuildSetup(file) ? null : cCommand(file, settings.cFlags, compilers?.c ?? 'clang')
  if (!compilers?.cpp || hasBuildSetup(file)) return null
  return {
    workingDirectory: dirname(file),
    compilationCommand: [driverPath(compilers.cpp), '-xc++', ...fallbackFlags(settings.cppFlags), file]
  }
}

/** C files need a C standard even when no compiler has been chosen. */
export function cCommand(path: string, flags: string, compiler = 'clang') {
  return { workingDirectory: dirname(path), compilationCommand: [driverPath(compiler), '-xc', ...fallbackFlags(flags, '-std=c17'), path] }
}

/** Options that take what follows as their value when it is not joined to them. */
const SEPARATE_VALUE = new Set(['-I', '-D', '-U', '-isystem', '-iquote', '-include'])

/**
 * The compiler options of the settings that matter for reading code: the
 * standard, the include folders and the macros, each with its value.
 */
export function fallbackFlags(flags: string, defaultStandard = '-std=c++17'): string[] {
  const args = splitArguments(flags)
  const wanted: string[] = []
  for (let i = 0; i < args.length; i++) {
    const arg = args[i]
    if (SEPARATE_VALUE.has(arg)) {
      if (i + 1 < args.length) wanted.push(arg, args[++i])
    } else if (/^-(std=|I|D|U|isystem|iquote|include)./.test(arg)) {
      wanted.push(arg)
    }
  }
  return wanted.some((flag) => flag.startsWith('-std=')) ? wanted : [defaultStandard, ...wanted]
}

/** Ends the servers of the window `owner`, or of every window. */
export function stopServers(owner?: number): void {
  for (const [id, group] of [...groups]) {
    if (owner !== undefined && id !== owner) continue
    group.generation++
    for (const language of [...group.servers.keys()]) endServer(group, language)
  }
}

/** Forgets the servers of a window that has closed, ending them first. */
export function forgetServers(owner: number): void {
  stopServers(owner)
  groups.delete(owner)
}

/**
 * Ends the server for a language in every window, so that it starts afresh
 * the next time, with new settings.
 */
export function stopServer(language: ServerLanguage): void {
  for (const group of groups.values()) {
    group.revisions[language]++
    if (!group.servers.has(language)) group.host?.exited(language, false)
    else endServer(group, language)
  }
}

function endServer(group: Group, language: ServerLanguage): void {
  const server = group.servers.get(language)
  if (!server) return
  group.servers.delete(language)
  server.child.kill()
  group.host?.exited(language, false)
}
