import { execFile, spawn } from 'node:child_process'
import type { ChildProcessWithoutNullStreams } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ServerLanguage, ServerStatus } from '../shared/languageServer'
import { splitArguments } from '../shared/run'
import type { Settings } from '../shared/settings'
import { environment, findTools, locate } from './runner'

/**
 * The language servers that know what is in libraries: pyright for Python,
 * which comes with the app, and clangd for C++, when the computer has it.
 * The page speaks the language server protocol with them; messages pass
 * through here, where the questions a server asks about its settings are
 * answered.
 */

interface Server {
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

const servers = new Map<ServerLanguage, Server>()
let host: ServerHost | null = null
/** Counts stops, so that a start that was still looking for its program when servers stopped does not go on. */
let generation = 0

/** How a server is started, or why it cannot be. */
async function command(
  language: ServerLanguage
): Promise<{ file: string; args: string[]; env: NodeJS.ProcessEnv } | { missing: string }> {
  const env = await environment()
  if (language === 'python') {
    // Pyright is JavaScript; Electron runs it as Node.
    const entry = require.resolve('pyright/langserver.index.js').replace('app.asar', 'app.asar.unpacked')
    return { file: process.execPath, args: [entry, '--stdio'], env: { ...env, ELECTRON_RUN_AS_NODE: '1' } }
  }
  const found = (await locate('clangd', env.PATH ?? '')) ?? (await xcrunClangd())
  if (!found) return { missing: 'clangd' }
  return {
    file: found,
    // A suggestion adds the #include it needs when the settings say so; calls leave their arguments to be typed.
    args: [`--header-insertion=${host?.settings.autoImport === false ? 'never' : 'iwyu'}`, '--function-arg-placeholders=0', '--log=error'],
    env
  }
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
export async function findServer(language: ServerLanguage): Promise<string | null> {
  const how = await command(language)
  if ('missing' in how) return null
  return language === 'python' ? 'pyright' : how.file
}

/** Starts the server for `language` in the open folder, unless it runs already. */
export async function startServer(language: ServerLanguage, next: ServerHost): Promise<ServerStatus> {
  if (host && host.root !== next.root) stopServers()
  host = next
  if (servers.has(language)) return { available: true }
  const started = generation
  const how = await command(language)
  if (started !== generation) throw new Error('The language servers were stopped while this one started.')
  if ('missing' in how) return { available: false, missing: how.missing }
  if (servers.has(language)) return { available: true }

  const child = spawn(how.file, how.args, { cwd: next.root, env: how.env, stdio: 'pipe' })
  const server: Server = { child, pending: Buffer.alloc(0) }
  servers.set(language, server)
  child.stdout.on('data', (chunk: Buffer) => receive(language, server, chunk))
  child.stderr.on('data', () => undefined)
  const ended = (): void => {
    if (servers.get(language) !== server) return
    servers.delete(language)
    child.kill()
    host?.exited(language, true)
  }
  child.on('exit', ended)
  child.on('error', ended)
  // A server that ends while a message is being written breaks the pipe.
  child.stdin.on('error', ended)
  return { available: true }
}

/** Reads whole messages, each after a `Content-Length` header, out of what the server wrote. */
function receive(language: ServerLanguage, server: Server, chunk: Buffer): void {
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
    handle(language, server, body)
  }
}

function write(server: Server, message: unknown): void {
  const body = Buffer.from(typeof message === 'string' ? message : JSON.stringify(message), 'utf8')
  if (!server.child.stdin.writable) return
  server.child.stdin.write(`Content-Length: ${body.length}\r\n\r\n`)
  server.child.stdin.write(body)
}

/** Answers what a server asks of the editor about its settings; passes on the rest. */
function handle(language: ServerLanguage, server: Server, body: string): void {
  let message: { id?: unknown; method?: unknown; params?: unknown }
  try {
    message = JSON.parse(body) as typeof message
  } catch {
    return
  }
  if (message.id !== undefined && typeof message.method === 'string') {
    const answer = answerRequest(language, message.method, message.params)
    if (answer !== undefined) {
      void answer.then((result) => write(server, { jsonrpc: '2.0', id: message.id, result }))
      return
    }
  }
  host?.send(language, body)
}

function answerRequest(language: ServerLanguage, method: string, params: unknown): Promise<unknown> | undefined {
  switch (method) {
    case 'workspace/configuration': {
      const items = (params as { items?: { section?: string }[] } | undefined)?.items ?? []
      return Promise.all(items.map((item) => configuration(language, item.section ?? '')))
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
async function configuration(language: ServerLanguage, section: string): Promise<unknown> {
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
    const python = (await findTools(host.settings)).python.path
    return { ...(python ? { pythonPath: python } : {}), analysis }
  }
  if (section === 'python.analysis') return analysis
  return null
}

/** Passes a message from the page to a server. The editor's first message says what it can do. */
export function sendToServer(language: ServerLanguage, body: string): void {
  const server = servers.get(language)
  if (!server) return
  let message: {
    method?: unknown
    params?: {
      capabilities?: Record<string, unknown>
      initializationOptions?: unknown
      rootUri?: unknown
      workspaceFolders?: unknown
      textDocument?: { uri?: unknown }
    }
  }
  try {
    message = JSON.parse(body) as typeof message
  } catch {
    return
  }
  if (message.method === 'initialize' && message.params) {
    const capabilities = message.params.capabilities ?? {}
    // Settings are asked for, and answered above.
    capabilities.workspace = { ...(capabilities.workspace as object | undefined), configuration: true }
    message.params.capabilities = capabilities
    // Pyright reads the folder from here rather than from the root.
    if (!message.params.workspaceFolders && typeof message.params.rootUri === 'string') {
      message.params.workspaceFolders = [{ uri: message.params.rootUri, name: 'workspace' }]
    }
    if (language === 'cpp' && host) {
      // A file with no build setup is compiled with the options runs use.
      message.params.initializationOptions = { fallbackFlags: fallbackFlags(host.settings.cppFlags) }
    }
    write(server, message)
    return
  }
  if (language === 'cpp' && host && message.method === 'textDocument/didOpen') {
    const uri = message.params?.textDocument?.uri
    const path = typeof uri === 'string' ? cFileOf(uri) : null
    if (path && !hasBuildSetup(path)) {
      // The fallback flags are C++ ones, which clangd refuses for a C file: it is read with the C settings instead.
      write(server, {
        jsonrpc: '2.0',
        method: 'workspace/didChangeConfiguration',
        params: { settings: { compilationDatabaseChanges: { [path]: cCommand(path, host.settings.cFlags) } } }
      })
    }
  }
  write(server, body)
}

/** The path of a C source file, from its address; null for anything else. */
function cFileOf(uri: string): string | null {
  if (!uri.startsWith('file:') || !/\.c$/i.test(uri)) return null
  try {
    return fileURLToPath(uri)
  } catch {
    return null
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
    const parent = dirname(folder)
    if (parent === folder) return false
    folder = parent
  }
}

/** How clangd should read a C file that has no build setup: as C, with the options C runs use. */
export function cCommand(path: string, flags: string): { workingDirectory: string; compilationCommand: string[] } {
  return { workingDirectory: dirname(path), compilationCommand: ['clang', '-xc', ...fallbackFlags(flags, '-std=c17'), path] }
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

export function stopServers(): void {
  generation++
  for (const language of [...servers.keys()]) stopServer(language)
}

/** Ends the server for a language, so that it starts afresh the next time, with new settings. */
export function stopServer(language: ServerLanguage): void {
  const server = servers.get(language)
  if (!server) return
  servers.delete(language)
  server.child.kill()
  host?.exited(language, false)
}
