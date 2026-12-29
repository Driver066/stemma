import { execFile, spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { constants, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { continueFromPdbStart, debugSteps, javaAttachArguments, onJavaDebugStart } from './debugSteps'
import type { DebuggerName } from '../shared/debugger'
import { findJdk } from './jdk'
import { javaSnippet } from '../shared/javaSnippet'
import { javacArguments, javaEntry, javaSource, javaRoot, javaSteps, jshellStep } from '../shared/java'
import { BLOCK_FILE, DRAFT_FILE, isJShellScript, runSteps, showCommand } from '../shared/run'
import type { RunEvent, RunLanguage, RunRequest, RunTools, Step, ToolInfo } from '../shared/run'
import type { Settings } from '../shared/settings'

/**
 * Starts the programs that run code, one run at a time, and reports what
 * they print. A new run stops the one before it.
 */

const isWindows = process.platform === 'win32'

/** At most this much output of a run is passed on; the program keeps running. */
const OUTPUT_LIMIT = 2_000_000
/** Output is passed on in batches, at most this often, so that a busy program cannot flood the window. */
const FLUSH_MS = 30

// ---------------------------------------------------------------------------
// Finding programs
// ---------------------------------------------------------------------------

let shellPath: Promise<string> | null = null

/**
 * The shell command that prints PATH between two markers, so that whatever
 * the shell's startup files print around it can be told apart. The braces
 * matter: without them the shell reads `$PATH__STEMMA_PATH__` as the name
 * of another, empty variable.
 */
export const PATH_MARKER = '__STEMMA_PATH__'
export const PRINT_PATH = `printf '%s' "${PATH_MARKER}\${PATH}${PATH_MARKER}"`

/** The PATH between the markers in what the shell printed, or null if it is not there. */
export function pathFromShellOutput(stdout: string): string | null {
  const parts = stdout.split(PATH_MARKER)
  return parts.length >= 3 && parts[1] ? parts[1] : null
}

/**
 * Folders that installers put programs in, for when the shell could not be
 * asked. They come before the app's own short PATH, so that a Python
 * someone installed is found before the one the system ships in /usr/bin.
 */
async function knownFolders(): Promise<string[]> {
  if (process.platform === 'darwin') return macFolders()
  if (process.platform === 'linux') return linuxFolders()
  return []
}

/** On macOS: python.org's Pythons, Homebrew, MacTeX. */
async function macFolders(): Promise<string[]> {
  const frameworks = '/Library/Frameworks/Python.framework/Versions'
  let versions: string[] = []
  try {
    versions = (await fs.readdir(frameworks)).filter((name) => /^\d+\.\d+$/.test(name))
  } catch {
    // No Python from python.org.
  }
  // The newest first, as its installer puts it first on the PATH.
  versions.sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))
  return [
    ...versions.map((version) => path.join(frameworks, version, 'bin')),
    '/opt/homebrew/bin',
    '/opt/homebrew/sbin',
    '/usr/local/bin',
    '/Library/TeX/texbin'
  ]
}

/**
 * On Linux: pip's and pipx's ~/.local/bin, conda's usual homes, and the
 * newest TeX Live from tug.org, which its installer leaves off the PATH.
 * An app opened from the desktop's menu gets the session's PATH, which
 * often lacks what ~/.bashrc adds.
 */
async function linuxFolders(): Promise<string[]> {
  const home = os.homedir()
  const conda = ['miniforge3', 'miniconda3', 'anaconda3'].map((name) => path.join(home, name, 'bin'))
  const texlive = '/usr/local/texlive'
  let years: string[] = []
  try {
    years = (await fs.readdir(texlive)).filter((name) => /^\d{4}$/.test(name))
  } catch {
    // No TeX Live from tug.org.
  }
  years.sort((a, b) => b.localeCompare(a))
  const tex = years.length > 0 ? [path.join(texlive, years[0], 'bin', `${process.arch === 'arm64' ? 'aarch64' : 'x86_64'}-linux`)] : []
  return [path.join(home, '.local', 'bin'), '/usr/local/bin', ...conda, ...tex]
}

/** The user's shell, which reads the startup files that set PATH. */
export function loginShell(): string {
  return process.env.SHELL || (process.platform === 'darwin' ? '/bin/zsh' : '/bin/bash')
}

/** The shell's folders first, then the folders installers use, then whatever the app was given. */
export function joinPaths(...paths: (string | string[])[]): string {
  const parts = paths.flatMap((item) => (typeof item === 'string' ? item.split(path.delimiter) : item)).filter(Boolean)
  return [...new Set(parts)].join(path.delimiter)
}

/**
 * The PATH of the user's login shell. An app opened from the Finder gets a
 * short PATH that leaves out Homebrew, conda and the like, which the
 * shell's own startup files add. If the shell does not answer in time, the
 * folders installers use stand in for it, and the shell is asked again
 * next time.
 */
function loginShellPath(): Promise<string> {
  shellPath ??= (async () => {
    const inherited = process.env.PATH ?? ''
    if (isWindows) return inherited
    const found = await new Promise<string | null>((resolve) => {
      execFile(
        loginShell(),
        ['-ilc', PRINT_PATH],
        // Startup files that set up conda can take a while on a cold start.
        { timeout: 15_000, encoding: 'utf8' },
        (_error, stdout) => resolve(typeof stdout === 'string' ? pathFromShellOutput(stdout) : null)
      )
    })
    if (found === null) shellPath = null
    return joinPaths(found ?? '', await knownFolders(), inherited)
  })()
  return shellPath
}

async function isExecutable(file: string): Promise<boolean> {
  try {
    const stat = await fs.stat(file)
    if (!stat.isFile()) return false
    await fs.access(file, isWindows ? constants.F_OK : constants.X_OK)
    return true
  } catch {
    return false
  }
}

function expandHome(command: string): string {
  return command === '~' || command.startsWith('~/')
    ? path.join(os.homedir(), command.slice(1))
    : command
}

/** Where a command is: itself if it is a path, or else the first match on the PATH. */
export async function locate(command: string, searchPath: string): Promise<string | null> {
  const expanded = expandHome(command)
  if (expanded.includes('/') || expanded.includes('\\')) {
    return (await isExecutable(expanded)) ? path.resolve(expanded) : null
  }
  const extensions = isWindows ? ['.exe', '.cmd', '.bat', ''] : ['']
  for (const dir of searchPath.split(path.delimiter)) {
    if (!dir) continue
    for (const extension of extensions) {
      const candidate = path.join(dir, expanded + extension)
      if (await isExecutable(candidate)) return candidate
    }
  }
  return null
}

const CANDIDATES: Record<RunLanguage, string[]> = {
  java: ['javac'],
  python: isWindows ? ['python', 'py'] : ['python3', 'python'],
  cpp:
    process.platform === 'darwin'
      ? ['clang++', 'g++', 'c++']
      : isWindows
        ? ['g++', 'clang++']
        : ['g++', 'clang++', 'c++'],
  c: process.platform === 'darwin' ? ['clang', 'gcc', 'cc'] : isWindows ? ['gcc', 'clang'] : ['gcc', 'clang', 'cc']
}

/** The compiler or interpreter that the settings name for a language; empty to find one. */
export function configuredTool(language: RunLanguage, settings: Settings): string {
  if (language === 'java') return settings.javaHome
  return language === 'python' ? settings.pythonPath : language === 'c' ? settings.cCompiler : settings.cppCompiler
}

/** Keep diagnostics separate from the exit status, even if the program printed a banner before it failed. */
export function probeVersion(file: string, env: NodeJS.ProcessEnv, timeoutMs = 5000): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(file, ['--version'], { timeout: timeoutMs, env, encoding: 'utf8', windowsHide: true }, (error, stdout, stderr) => {
      // Older Pythons print their version on stderr.
      const output = `${stdout ?? ''}\n${stderr ?? ''}`.trim()
      resolve({ ok: !error, output: output || error?.message || '' })
    })
  })
}

export async function versionOf(file: string, env: NodeJS.ProcessEnv, timeoutMs?: number): Promise<string | null> {
  const { ok, output } = await probeVersion(file, env, timeoutMs)
  return ok && output ? output.split('\n', 1)[0].trim() : null
}

const targets = new Map<string, Promise<string>>()

/**
 * Whether a C compiler links the math library on its own request (`-lm`).
 * Compilers for Windows that use Microsoft's runtime have none to ask for:
 * its math is in the C runtime, and `-lm` makes linking fail.
 */
export async function needsMathLibrary(compiler: string, env: NodeJS.ProcessEnv): Promise<boolean> {
  if (process.platform !== 'win32') return true
  let target = targets.get(compiler)
  if (!target) {
    target = new Promise((resolve) => {
      execFile(compiler, ['-dumpmachine'], { timeout: 5000, env, encoding: 'utf8' }, (_error, stdout) => resolve((stdout ?? '').trim()))
    })
    targets.set(compiler, target)
  }
  return !/msvc/i.test(await target)
}

/** The environment programs are started in: the app's own, with the login shell's PATH. */
export async function environment(): Promise<NodeJS.ProcessEnv> {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PATH: await loginShellPath(),
    PYTHONIOENCODING: 'utf-8',
    PYTHONUNBUFFERED: '1',
    // The output panel shows plain text, so programs are asked not to color it.
    NO_COLOR: '1',
    PYTHON_COLORS: '0'
  }
  delete env.FORCE_COLOR
  delete env.CLICOLOR_FORCE
  return env
}

/** Terminal escape sequences, such as colors, which the output panel does not show. */
const ESCAPES = /\u001b\[[0-?]*[ -/]*[@-~]|\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/g

export async function findTool(language: RunLanguage, configured: string): Promise<ToolInfo> {
  const env = await environment()
  if (language === 'java') return findJdk(configured, env)
  const searchPath = env.PATH ?? ''
  const wanted = configured.trim()
  const candidates = wanted ? [wanted] : CANDIDATES[language]
  for (const command of candidates) {
    const found = await locate(command, searchPath)
    // macOS has a /usr/bin/python3 that only offers to install the
    // developer tools. It answers --version only once they are there.
    if (found) return { command, path: found, version: await versionOf(found, env) }
  }
  return { command: candidates[0], path: null, version: null }
}

/** The Python and the C and C++ compilers that runs would use with these settings. */
export async function findTools(settings: Settings, includeJava: true): Promise<RunTools>
export async function findTools(settings: Settings): Promise<Omit<RunTools, 'java'>>
export async function findTools(settings: Settings, includeJava = false): Promise<Omit<RunTools, 'java'>> {
  const [python, cpp, c] = await Promise.all(
    (['python', 'cpp', 'c'] as const).map((language) => findTool(language, configuredTool(language, settings)))
  )
  return { python, cpp, c, ...(includeJava ? { java: await findTool('java', settings.javaHome) } : {}) }
}

// ---------------------------------------------------------------------------
// Running
// ---------------------------------------------------------------------------

export interface RunContext {
  /** The absolute path of the workspace. */
  root: string
  /** The window that started it: each window has one run at a time. */
  owner?: number
  /** The absolute path of a file of the workspace that exists. */
  resolve(relPath: string): Promise<string>
  settings: Settings
  /** The interface language's words for Stemma's own messages. */
  messages: {
    notFound(language: RunLanguage, command: string): string
    debugMissing?: string
    compiling: string
    checkPassed: string
    missingDefinition: string
    tooMuchOutput: string
    packageMismatch?(path: string): string
    failedToStart(message: string): string
  }
  chooseMain?(entries: string[]): Promise<string | null>
  send(event: RunEvent): void
}

interface ActiveRun {
  id: number
  /** The workspace it was started in. */
  root: string
  /** The window that started it. */
  owner: number | null
  child: ChildProcess | null
  debuggerProcess?: ChildProcess
  /** Input belongs to this run, including while finding tools or compiling. */
  pendingInput: string[]
  inputEnded: boolean
  writeInput?: (text: string | null) => void
  stopped: boolean
  /** Stops the run and resolves when it is over. */
  stop(): Promise<void>
}

let nextId = 1
/** The run of each window, by the window's id, or by null for a run without one. */
const active = new Map<number | null, ActiveRun>()

/**
 * Ends a process and everything it started. Called until the step's output
 * closes, which can be after the process itself has exited: a program it
 * started may still hold the output open.
 */
export function killTree(child: ChildProcess): void {
  if (child.pid === undefined) return
  try {
    if (isWindows) killTreeOnWindows(child.pid)
    // The child leads its own process group, so this reaches its children too.
    else process.kill(-child.pid, 'SIGKILL')
  } catch {
    // The group is gone already.
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
  }
}

/**
 * Windows has no process groups, and `taskkill /T` cannot follow a
 * program's children once the program itself has exited. A child still
 * names the process that started it, though, so the tree is found by that.
 */
function killTreeOnWindows(pid: number): void {
  const script = [
    `$ids = @(${pid})`,
    '$all = @(Get-CimInstance Win32_Process | Select-Object ProcessId, ParentProcessId)',
    'for ($i = 0; $i -lt $ids.Count; $i++) {',
    '  foreach ($p in $all) { if ($p.ParentProcessId -eq $ids[$i] -and $ids -notcontains $p.ProcessId) { $ids += $p.ProcessId } }',
    '}',
    'foreach ($id in $ids) { Stop-Process -Id $id -Force -ErrorAction SilentlyContinue }'
  ].join('\n')
  const killer = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
    stdio: 'ignore',
    windowsHide: true
  })
  killer.on('error', () => undefined)
}

/** Starts that are under way, one after the other. */
let starting: Promise<unknown> = Promise.resolve()

/**
 * Starts a run, after stopping the one before it. Resolves to the new run's
 * id. Starts take turns, so that two quick presses of Run cannot both
 * replace the same run and leave one program out of reach.
 */
export function startRun(request: RunRequest, context: RunContext): Promise<number> {
  const next = starting.then(() => begin(request, context))
  starting = next.catch(() => undefined)
  return next
}

async function begin(request: RunRequest, context: RunContext): Promise<number> {
  const owner = context.owner ?? null
  await active.get(owner)?.stop()
  const id = nextId++
  let over: () => void = () => undefined
  const done = new Promise<void>((resolve) => (over = resolve))
  const run: ActiveRun = {
    id,
    root: context.root,
    owner,
    child: null,
    pendingInput: [],
    inputEnded: request.action !== 'run',
    stopped: false,
    stop: () => {
      run.stopped = true
      if (run.child) killTree(run.child)
      if (run.debuggerProcess) killTree(run.debuggerProcess)
      return done
    }
  }
  active.set(owner, run)
  void execute(run, request, context).finally(() => {
    if (active.get(owner) === run) active.delete(owner)
    over()
  })
  return id
}

function runWithId(id: number): ActiveRun | undefined {
  return [...active.values()].find((run) => run.id === id)
}

export function stopRun(id: number): void {
  void runWithId(id)?.stop()
}

export function stopAllRuns(): void {
  for (const run of active.values()) void run.stop()
}

/** Stops the runs started in the workspace at `root`. */
export function stopRunsIn(root: string): void {
  for (const run of active.values()) if (run.root === root) void run.stop()
}

/** Stops the run that the window `owner` started, if it still runs. */
export function stopRunsOf(owner: number): void {
  void active.get(owner)?.stop()
}

/** Sends text to what the running program reads. Null ends its input. */
export function sendInput(id: number, text: string | null, control = false, owner?: number): void {
  const run = runWithId(id)
  if (owner !== undefined && run?.owner !== owner) return
  if (control) {
    if (text && !run?.stopped && run?.debuggerProcess?.stdin?.writable) run.debuggerProcess.stdin.write(text)
    return
  }
  if (!run || run.stopped || run.inputEnded) return
  if (text === null) run.inputEnded = true
  if (run.writeInput) run.writeInput(text)
  else if (text !== null) run.pendingInput.push(text)
}

async function execute(run: ActiveRun, request: RunRequest, context: RunContext): Promise<void> {
  const { id } = run
  const { send, messages, settings } = context
  const started = Date.now()
  const { language, action, source } = request
  let temp: string | null = null
  let code: number | null = null

  const title =
    source.kind === 'file' ? path.basename(source.path) : source.kind === 'block' ? path.basename(source.note) : DRAFT_FILE[language]
  send({ kind: 'start', id, request, title: request.cppProfile ? title + ' · ' + request.cppProfile.name : title })
  try {
    const tool = await findTool(language, configuredTool(language, settings))
    if (!tool.path) {
      send({ kind: 'note', id, text: messages.notFound(language, tool.command), tone: 'error' })
      return
    }

    temp = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-run-'))
    // Where the program runs: the folder of the file, or of the note.
    let cwd: string
    let file: string
    let shownName: string
    const snippet = language !== 'java' || source.kind === 'file' ? null : source.kind === 'block'
      ? javaSnippet(source.code, source.line, source.helpers) : javaSnippet(source.code, 1, [], true)
    if (source.kind === 'file') {
      const absolute = await context.resolve(source.path)
      cwd = path.dirname(absolute)
      file = path.basename(absolute)
      shownName = source.path
    } else {
      // The draft runs in the open folder, so that it can read the files there.
      cwd = source.kind === 'block' ? path.dirname(await context.resolve(source.note)) : context.root
      shownName = (source.kind === 'block' ? BLOCK_FILE : DRAFT_FILE)[language]
      file = path.join(temp, snippet?.file ?? shownName)
      await fs.writeFile(file, snippet?.text ?? source.code, 'utf8')
    }
    const env = await environment()
    if (source.kind !== 'file' && language === 'python') {
      // Modules beside the note can be imported.
      env.PYTHONPATH = [cwd, env.PYTHONPATH].filter(Boolean).join(path.delimiter)
    }
    let steps: Step[]
    const script = language === 'java' && source.kind === 'file' && isJShellScript(source.path)
    if (script) {
      if (action !== 'run') throw new Error('JShell scripts cannot be checked without executing them.')
      steps = [jshellStep(tool.path, path.join(cwd, file), settings.javaClasspath.trim(), isWindows)]
    } else if (language === 'java') {
      const absolute = source.kind === 'file' ? path.join(cwd, file) : file
      const src = javaSource(snippet?.text ?? await fs.readFile(absolute, 'utf8'))
      const root = source.kind === 'file' ? javaRoot(source.path, src.packageName) : ''
      if (source.kind === 'file' && src.packageName && root === path.posix.dirname(source.path).replace(/^\.$/, '') && messages.packageMismatch) {
        send({ kind: 'note', id, tone: 'info', text: messages.packageMismatch(src.packageName.replaceAll('.', '/')) })
      }
      const entry = action === 'run' && src.entries.length > 1 && context.chooseMain
        ? await context.chooseMain(src.entries) : javaEntry(src, file)
      if (!entry) { run.stopped = true; return }
      steps = javaSteps({
        home: tool.path, file: absolute, out: temp,
        sourcePath: snippet ? cwd : path.join(context.root, root),
        main: [src.packageName, entry].filter(Boolean).join('.'),
        libraries: settings.javaClasspath.trim(), windows: isWindows, action
      })
    } else steps = runSteps({
      language,
      action,
      tool: tool.path,
      file,
      shownName,
      extraSources: await Promise.all((request.cppProfile?.sources ?? []).map(async (name) => {
        const file = await context.resolve(name)
        if (!(await fs.stat(file)).isFile()) throw new Error(name)
        return file
      })),
      binary: path.join(temp, isWindows ? 'program.exe' : 'program'),
      cppFlags: settings.cppFlags,
      cFlags: settings.cFlags,
      mathLibrary: language === 'c' ? await needsMathLibrary(tool.path, env) : undefined,
      // The code of a block is saved elsewhere, so headers beside the note
      // are found through the note's folder.
      includeDir: source.kind !== 'file' ? cwd : undefined
    })

    let debug: ReturnType<typeof debugSteps> = null
    if (source.kind === 'file' && source.breakpoints !== undefined) {
      let native: { name: 'gdb' | 'lldb'; path: string } | undefined
      if (language === 'cpp' || language === 'c') {
        const order: ('gdb' | 'lldb')[] = process.platform === 'darwin' ? ['lldb', 'gdb'] : ['gdb', 'lldb']
        for (const name of order) {
          const executable = await locate(name, env.PATH ?? '')
          if (executable) {
            native = { name, path: executable }
            break
          }
        }
      }
      debug = debugSteps(language, source.breakpoints, steps, file, native)
      if (!debug || (debug.attach && !await isExecutable(debug.attach.command))) {
        send({ kind: 'note', id, tone: 'error', text: messages.debugMissing ?? 'Debugger unavailable' })
        return
      }
      steps = debug.steps
    }

    // Programs may name files by their real path, which differs from the
    // one Stemma knows where a folder on the way is a link, as /var is on macOS.
    const real = (dir: string): Promise<string> => fs.realpath(dir).catch(() => dir)
    const paths = pathRewriter([context.root, await real(context.root)], [temp, await real(temp)])
    const location = snippet && new RegExp(escapeRegExp(snippet.file) + ':(\\d+)', 'g')
    const rewrite = (text: string) => snippet && location ? paths(text).replace(location, (match, number: string) => {
      const origin = snippet.origins[Number(number) - 1]
      return origin ? shownName + ':' + origin.line : match
    }) : paths(text)
    for (const [index, step] of steps.entries()) {
      if (run.stopped) break
      const last = index === steps.length - 1
      if (language !== 'python' && action === 'run' && !last) {
        send({ kind: 'note', id, text: messages.compiling, tone: 'info' })
      }
      send({ kind: 'step', id, command: rewrite(showCommand(displayStep(step, tool))) })
      let actual = step
      if (language === 'java' && !script && index === 0) {
        const args = path.join(temp, 'javac.args')
        await fs.writeFile(args, javacArguments(step.args), 'utf8')
        actual = { command: step.command, args: ['-J-Dfile.encoding=UTF-8', '-J-Dstderr.encoding=UTF-8', '@' + args] }
      }
      code = await spawnStep(run, actual, {
        cwd, env, rewrite,
        debugger: last ? debug?.tool : undefined,
        setup: last ? debug?.setup : undefined,
        attach: last ? debug?.attach : undefined,
        breakpoints: source.kind === 'file' ? source.breakpoints : undefined,
        interactive: last && !script && action === 'run',
        linkingFile: !last && source.kind === 'file' && (language === 'c' || language === 'cpp')
      }, context)
      if (code !== 0) break
    }
    if (action === 'check' && code === 0 && !run.stopped) {
      send({ kind: 'note', id, text: messages.checkPassed, tone: 'success' })
    }
  } catch (error) {
    code = null
    send({ kind: 'note', id, text: messages.failedToStart(errorMessage(error)), tone: 'error' })
  } finally {
    if (temp) await fs.rm(temp, { recursive: true, force: true }).catch(() => undefined)
    send({ kind: 'end', id, code: run.stopped ? null : code, stopped: run.stopped, ms: Date.now() - started })
  }
}

/** A step as it is shown: the tool by the name it was asked for, not its full path. */
function displayStep(step: Step, tool: ToolInfo): Step {
  return step.command === tool.path && !tool.command.includes('/')
    ? { ...step, command: tool.command }
    : step
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/**
 * Cleans up output: drops terminal colors, names the files of the
 * workspace from its root, and drops the temporary folder of a code block,
 * so that `/tmp/stemma-run-x/block.py` reads `block.py`.
 */
export function pathRewriter(
  root: string | string[],
  temp: string | string[] | null
): (text: string) => string {
  const list = (value: string | string[] | null): string[] =>
    value === null ? [] : Array.isArray(value) ? value : [value]
  // Programs on Windows write a folder with either slash, and its letters in either case.
  const bases = [...list(temp), ...list(root)]
    .filter(Boolean)
    .map((prefix) => prefix.replace(/[/\\]+$/, ''))
    .flatMap((base) => [base, base.replaceAll('\\', '/'), base.replaceAll('/', '\\')])
  const prefixes = [...new Set(bases)]
    // The longest first, so that a real path is not cut by a shorter link to it.
    .sort((a, b) => b.length - a.length)
    .map((base) => new RegExp(escapeRegExp(base) + '[/\\\\]', isWindows ? 'gi' : 'g'))
  return (text) => {
    text = text.replace(ESCAPES, '')
    for (const prefix of prefixes) text = text.replace(prefix, '')
    return text
  }
}

/** GCC, LLVM (including Apple ld) and Windows linkers report a missing definition differently. */
export function missingDefinition(message: string): boolean {
  return /undefined reference to|undefined symbols?(?: for architecture|:)|unresolved external symbol|LNK(?:2001|2019)\b|未定义的引用|无法解析的外部符号/i.test(message)
}

function spawnStep(
  run: ActiveRun,
  step: Step,
  options: {
    cwd: string
    env: NodeJS.ProcessEnv
    rewrite: (text: string) => string
    debugger?: DebuggerName
    setup?: string
    attach?: Step
    breakpoints?: number[]
    interactive: boolean
    linkingFile: boolean
  },
  context: RunContext
): Promise<number | null> {
  const { id } = run
  const { send, messages } = context
  return new Promise((resolve) => {
    const child = spawn(step.command, step.args, {
      cwd: options.cwd,
      env: options.env,
      // Its own process group, so that stopping it also stops what it started.
      detached: !isWindows,
      windowsHide: true,
      stdio: [options.interactive ? 'pipe' : 'ignore', 'pipe', 'pipe']
    })
    run.child = child

    let sent = 0
    let warned = false
    let diagnostic = ''
    let missing = false
    const pending: { stream: 'stdout' | 'stderr'; text: string; fromJdb: boolean }[] = []
    let timer: ReturnType<typeof setTimeout> | null = null
    const flush = (): void => {
      timer = null
      for (const item of pending.splice(0)) {
        send({ kind: 'output', id, stream: item.stream, text: options.rewrite(item.text), ...(item.fromJdb && { fromJdb: true }) })
      }
    }
    const take = (stream: 'stdout' | 'stderr', text: string, fromJdb = false): void => {
      if (!text || settled) return
      if (sent >= OUTPUT_LIMIT) {
        if (!warned) {
          warned = true
          send({ kind: 'note', id, text: messages.tooMuchOutput, tone: 'error' })
        }
        return
      }
      const room = OUTPUT_LIMIT - sent
      const part = text.length > room ? text.slice(0, room) : text
      sent += part.length
      if (options.linkingFile && stream === 'stderr' && !missing) {
        // A diagnostic can span two reads of stderr.
        diagnostic += part
        missing = missingDefinition(diagnostic)
        diagnostic = diagnostic.slice(-80)
      }
      const last = pending[pending.length - 1]
      if (last && last.stream === stream && last.fromJdb === fromJdb) last.text += part
      else pending.push({ stream, text: part, fromJdb })
      timer ??= setTimeout(flush, FLUSH_MS)
    }
    const out = new StringDecoder('utf8')
    const err = new StringDecoder('utf8')
    // jdb normally consumes stdin itself, so start the JVM suspended and
    // connect jdb only after the JVM reports the ephemeral local port.
    let listening = !!options.attach
    let greeting = ''
    const attach = (port: number): void => {
      const step = options.attach
      if (!step || run.stopped || settled || !(port > 0 && port <= 65535)) return
      const control = spawn(step.command, [...step.args, ...javaAttachArguments(port)], {
        cwd: options.cwd, env: options.env, detached: !isWindows, windowsHide: true, stdio: 'pipe'
      })
      run.debuggerProcess = control
      control.stdin.on('error', () => undefined)
      const isSessionOutput = onJavaDebugStart(() => {
        if (!run.stopped && !settled && options.setup) control.stdin.write(options.setup)
      })
      control.stdout.setEncoding('utf8').on('data', (text: string) => take('stdout', text, isSessionOutput(text)))
      control.stderr.setEncoding('utf8').on('data', (text: string) => take('stderr', text))
      control.once('error', (error) => {
        take('stderr', messages.failedToStart(errorMessage(error)))
        if (!settled) killTree(child)
      })
      control.once('close', () => {
        if (run.debuggerProcess === control) run.debuggerProcess = undefined
        if (!settled && child.exitCode === null) killTree(child)
      })
    }
    let startingPdb = options.debugger === 'pdb'
    let initialOutput = ''
    const receive = (text: string): void => {
      if (listening) {
        greeting = (greeting + text).slice(-4096)
        const port = /(?:^|\n)Listening for transport dt_socket at address: (\d+)\r?\n/.exec(greeting)
        if (port) {
          listening = false
          attach(Number(port[1]))
        }
      }
      if (startingPdb) {
        initialOutput += text
        if (!initialOutput.trimEnd().endsWith('(Pdb)') && initialOutput.length < 32768) return
        startingPdb = false
        text = initialOutput
        if (options.breakpoints && continueFromPdbStart(initialOutput, options.breakpoints)) {
          text = initialOutput.split('\n').filter(line => /^Breakpoint \d+ at /.test(line)).join('\n') + '\n'
          child.stdin?.write('continue\n')
        }
        deliverInput()
      }
      take('stdout', text)
    }
    child.stdout?.on('data', (chunk: Buffer) => receive(out.write(chunk)))
    child.stderr?.on('data', (chunk: Buffer) => take('stderr', err.write(chunk)))
    // A program that stops reading its input must not bring Stemma down.
    const stdin = child.stdin
    const deliverInput = (): void => {
      if (run.stopped || !stdin || run.writeInput) return
      // Only the final step gets a pipe. Echo what made it into that pipe,
      // never text queued for a program that failed to compile or start.
      run.writeInput = (text) => {
        if (!stdin.writable) return
        if (text === null) stdin.end()
        else stdin.write(text, (error) => {
          if (!error) send({ kind: 'input', id, text })
        })
      }
      for (const text of run.pendingInput) run.writeInput(text)
      run.pendingInput = []
      if (run.inputEnded) run.writeInput(null)
      send({ kind: 'ready', id, ...(options.debugger && { debugger: options.debugger }) })
    }
    if (options.interactive && stdin) {
      stdin.on('error', () => undefined)
      child.once('spawn', () => { if (!startingPdb) deliverInput() })
    }

    let settled = false
    const finish = (code: number | null): void => {
      if (settled) return
      if (run.debuggerProcess) killTree(run.debuggerProcess)
      if (startingPdb) take('stdout', initialOutput)
      take('stdout', out.end())
      take('stderr', err.end())
      settled = true
      if (timer) clearTimeout(timer)
      flush()
      if (missing && code && !run.stopped) {
        send({ kind: 'note', id, text: messages.missingDefinition, tone: 'info' })
      }
      if (run.child === child) run.child = null
      resolve(code)
    }
    child.on('error', (error) => {
      send({ kind: 'note', id, text: messages.failedToStart(errorMessage(error)), tone: 'error' })
      finish(null)
    })
    child.on('close', (code) => finish(code))
  })
}
