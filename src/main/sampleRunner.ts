import { javaEntry, javaRoot, javaSource, javaSteps, javacArguments } from '../shared/java'
import { isUtf8 } from 'node:buffer'
import { spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { runSteps } from '../shared/run'
import type { RunLanguage, Step } from '../shared/run'
import { MAX_SAMPLE_BYTES, sampleLanguageOfFile } from '../shared/samples'
import type { SampleCase, SampleEvent, SampleRequest, SampleResult } from '../shared/samples'
import type { Settings } from '../shared/settings'
import { configuredTool, environment, findTool, killTree, needsMathLibrary } from './runner'
import { checkSample, prepareSample, SampleLimitError } from './sampleFiles'

interface SampleContext {
  /** The source file, already resolved inside the workspace. */
  file: string
  extraSources?: string[]
  chooseMain?(entries: string[]): Promise<string | null>
  settings: Settings
  signal: AbortSignal
  send(event: SampleEvent): void
  notFound?(language: RunLanguage, command: string): string
}

const isWindows = process.platform === 'win32'
const COMPILE_TIMEOUT = 60_000

// Freeze the entry script once per batch, as compiling does for C and C++.
// Keep the original path for imports, __file__, argv, and tracebacks. Do not
// import helper modules from the directory of user-supplied input files.
const PYTHON_SAMPLE = String.raw`
def _sample():
    import sys
    source, snapshot = sys.argv[1:]
    sys.argv[:] = [source]
    safe = getattr(sys.flags, 'safe_path', False)
    if not safe:
        sys.path.pop(0)
    import os, linecache, tokenize, traceback
    from importlib.machinery import SourceFileLoader
    if not safe:
        sys.path.insert(0, os.path.dirname(source))
    main = sys.modules['__main__']
    main.__file__ = source
    main.__loader__ = SourceFileLoader('__main__', source)
    del main._sample
    with tokenize.open(snapshot) as f:
        text = f.read()
    lines = text.splitlines(True)
    linecache.cache[source] = (len(text), None, lines, source)
    try:
        exec(compile(text, source, 'exec'), vars(main))
    except Exception as error:
        # Show lines from the snapshot and omit the launcher frame.
        error.__traceback__ = error.__traceback__.tb_next
        if isinstance(error, SyntaxError) and error.filename == source and 0 < (error.lineno or 0) <= len(lines):
            error.text = lines[error.lineno - 1]
        show = traceback.print_exception if sys.excepthook is sys.__excepthook__ else sys.excepthook
        show(type(error), error, error.__traceback__)
        sys.exit(1)

_sample()
`

interface ProcessResult {
  code: number | null
  stdout: string
  stderr: string
  binary: boolean
  interrupted?: 'timeout' | 'limit' | 'stopped'
}

/** Send exactly the supplied bytes followed by EOF. Both output pipes share a byte budget. */
function execute(
  step: Step,
  env: NodeJS.ProcessEnv,
  cwd: string,
  signal: AbortSignal,
  timeout: number,
  input: string
): Promise<ProcessResult> {
  return new Promise((resolve) => {
    signal.throwIfAborted()
    const child = spawn(step.command, step.args, { cwd, env, detached: !isWindows, windowsHide: true })
    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    let room = MAX_SAMPLE_BYTES
    let interrupted: ProcessResult['interrupted']
    let fallback: ReturnType<typeof setTimeout> | undefined
    let failed = false
    const interrupt = (reason: NonNullable<ProcessResult['interrupted']>): void => {
      if (interrupted) return
      interrupted = reason
      killTree(child)
      // The tree walk on Windows runs in PowerShell. If it is unavailable,
      // still terminate the program so a timeout cannot block the whole batch.
      if (isWindows) {
        fallback = setTimeout(() => {
          if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL')
        }, 2000)
      }
      // Descendants can keep a pipe open even after the program itself exits.
      child.stdin.destroy()
      child.stdout.destroy()
      child.stderr.destroy()
    }
    const stop = (): void => interrupt('stopped')
    signal.addEventListener('abort', stop, { once: true })
    const timer = setTimeout(() => interrupt('timeout'), timeout)
    const collect = (target: Buffer[], chunk: Buffer): void => {
      if (interrupted) return
      target.push(chunk.subarray(0, room))
      room -= chunk.length
      if (room < 0) interrupt('limit')
    }
    const fail = (error: Error): void => {
      failed = true
      collect(stderr, Buffer.from(error.message))
    }
    child.on('error', fail)
    child.stdout.on('error', fail)
    child.stderr.on('error', fail)
    child.stdout.on('data', (chunk: Buffer) => collect(stdout, chunk))
    child.stderr.on('data', (chunk: Buffer) => collect(stderr, chunk))
    // The program may exit before it reads the whole input.
    child.stdin.on('error', () => undefined)
    child.stdin.end(input)
    child.once('close', (code) => {
      clearTimeout(timer)
      clearTimeout(fallback)
      signal.removeEventListener('abort', stop)
      const bytes = Buffer.concat(stdout)
      resolve({
        code: interrupted || failed ? null : code,
        stdout: bytes.toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
        binary: !isUtf8(bytes),
        interrupted
      })
    })
  })
}

function emptyResult(id: string): SampleResult {
  return { id, status: 'stopped', ms: 0, code: null, stdout: '', stderr: '', checks: [] }
}

function reportError(result: SampleResult, error: unknown): void {
  if (error instanceof SampleLimitError) result.status = 'limit'
  else {
    result.status = 'error'
    result.stderr += (result.stderr ? '\n' : '') + (error instanceof Error ? error.message : String(error))
  }
}

/** Keep the executable out of every case folder so it never counts as a generated file. */
async function runCase(
  sample: SampleCase,
  program: Step,
  env: NodeJS.ProcessEnv,
  temp: string,
  timeout: number,
  signal: AbortSignal
): Promise<SampleResult> {
  const result = emptyResult(sample.id)
  const dir = await fs.mkdtemp(path.join(temp, 'stemma-sample-'))
  try {
    await prepareSample(dir, sample)
    const start = Date.now()
    const step = await execute(program, env, dir, signal, timeout, sample.stdin)
    result.ms = Date.now() - start
    result.stdout = step.stdout
    result.stderr = step.stderr
    result.code = step.code
    if (step.interrupted) {
      result.status = step.interrupted
      return result
    }
    result.checks = await checkSample(dir, sample, step.stdout)
    // Invalid bytes decoded to a replacement character must never match a literal U+FFFD.
    if (step.binary && sample.stdout !== null) {
      result.checks[0] = { path: null, binary: true, verdict: 'different' }
    }
    const failed = result.checks.some((check) => check.verdict !== 'pass' && check.verdict !== 'info')
    result.status = step.code !== 0 ? 'error' : failed ? 'failed' : 'passed'
  } catch (error) {
    reportError(result, error)
  } finally {
    await fs.rm(dir, { force: true, recursive: true, maxRetries: 3 })
  }
  return result
}

/** Compile once and run cases in order, independently of the normal F5 output panel. */
export async function runSamples(request: SampleRequest, context: SampleContext): Promise<void> {
  const { token, path: source, set } = request
  const { settings, file, signal, send } = context
  const language = sampleLanguageOfFile(source)
  if (!language || !set.cases.length) return
  let current = set.cases[0].id
  const report = (result: SampleResult): void => {
    if (signal.aborted) result.status = 'stopped'
    send({ kind: 'result', token, result })
  }
  let build: string | undefined
  try {
    signal.throwIfAborted()
    const tool = await findTool(language, configuredTool(language, settings))
    if (!tool.path) throw new Error(context.notFound?.(language, tool.command) ?? tool.command)
    signal.throwIfAborted()
    const env = await environment()
    const temp = await fs.realpath(os.tmpdir())
    build = await fs.mkdtemp(path.join(temp, 'stemma-build-'))
    let steps: Step[]
    if (language === 'java') {
      const src = javaSource(await fs.readFile(file, 'utf8'))
      const entry = src.entries.length > 1 && context.chooseMain
        ? await context.chooseMain(src.entries) : javaEntry(src, file)
      if (!entry) { report({ ...emptyResult(current), status: 'stopped' }); return }
      signal.throwIfAborted()
      // Resolve against the source, never against the case's input files.
      const dir = path.dirname(file)
      const root = javaRoot(source, src.packageName)
      const sourcePath = path.resolve(dir, path.posix.relative(path.posix.dirname(source), root || '.'))
      const libraries = settings.javaClasspath.trim().split(path.delimiter).filter(Boolean)
        .map((lib) => path.resolve(dir, lib)).join(path.delimiter)
      steps = javaSteps({
        home: tool.path, file, out: build, sourcePath, windows: isWindows, action: 'run',
        main: [src.packageName, entry].filter(Boolean).join('.'), libraries
      })
      const args = path.join(build, 'javac.args')
      await fs.writeFile(args, javacArguments(steps[0].args), 'utf8')
      steps[0].args = ['-J-Dfile.encoding=UTF-8', '-J-Dstderr.encoding=UTF-8', '@' + args]
    } else steps = runSteps({
      language,
      action: 'run',
      tool: tool.path,
      file,
      shownName: source,
      extraSources: context.extraSources,
      binary: path.join(build, isWindows ? 'program.exe' : 'program'),
      cppFlags: settings.cppFlags,
      cFlags: settings.cFlags,
      mathLibrary: language === 'c' ? await needsMathLibrary(tool.path, env) : undefined
    })
    const program = steps[steps.length - 1]
    if (language === 'python') {
      const snapshot = path.join(build, 'source.py')
      await fs.copyFile(file, snapshot)
      env.PYTHONDONTWRITEBYTECODE = '1'
      env.PYTHONUTF8 = '1'
      program.args = program.args.flatMap((arg) => arg === file ? ['-c', PYTHON_SAMPLE, file, snapshot] : [arg])
    } else {
      send({ kind: 'compiling', token })
      const start = Date.now()
      const compile = await execute(steps[0], env, path.dirname(file), signal, COMPILE_TIMEOUT, '')
      send({ kind: 'compiled', token, log: compile.stdout + compile.stderr })
      if (compile.code !== 0) {
        report({ ...emptyResult(current), status: compile.interrupted ?? 'compile', ms: Date.now() - start, code: compile.code })
        return
      }
    }
    for (const sample of set.cases) {
      current = sample.id
      signal.throwIfAborted()
      send({ kind: 'running', token, id: current })
      report(await runCase(sample, program, env, temp, set.timeoutMs, signal))
      if (signal.aborted) return
    }
  } catch (error) {
    const result = emptyResult(current)
    if (!signal.aborted) reportError(result, error)
    report(result)
  } finally {
    if (build) await fs.rm(build, { force: true, recursive: true, maxRetries: 3 })
  }
}
