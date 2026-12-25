import { spawn } from 'node:child_process'
import type { ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import { dedupeProblems, isTexFile, parseTexLog, texBuildStep, texDirectives, texVersion } from '../shared/latex'
import type { TexEngine, TexEvent, TexProblem, TexTool, TexToolInfo } from '../shared/latex'
import { showCommand } from '../shared/run'
import { parseSynctex, pdfPlaceOf, sourceAt } from '../shared/synctex'
import type { PdfPlace, Synctex } from '../shared/synctex'
import { gunzip } from 'node:zlib'
import { promisify } from 'node:util'
import type { Settings } from '../shared/settings'
import { environment, killTree, locate, pathRewriter, probeVersion } from './runner'
import { isInsideFolder } from './workspace'

/**
 * Builds LaTeX documents into PDFs with latexmk or Tectonic. The files a
 * build makes along the way stay in a folder of Stemma's own, so that the
 * workspace only gains the PDF, next to the document. Each document builds
 * one at a time; asking again while it builds builds it once more after.
 */

const isWindows = process.platform === 'win32'

/** At most this much of what the tool prints is kept. */
const OUTPUT_LIMIT = 400_000

/** Where TeX Live puts its programs on macOS, which an app opened from the Finder may not have on its PATH. */
const EXTRA_PATH = process.platform === 'darwin' ? ['/Library/TeX/texbin'] : []

export interface TexContext {
  /** The absolute path of the workspace. */
  root: string
  /** The window whose page asked for the build, which stops it on closing. */
  owner?: number
  settings: Settings
  /** A folder of Stemma's own where builds keep their files. */
  buildBase: string
  /** The absolute path of a workspace file or folder, never one outside it. */
  resolve(relPath: string): Promise<string>
  messages: {
    notFound(command: string): string
    rootNotFound(root: string): string
    failedToStart(message: string): string
  }
  send(event: TexEvent): void
}

/** The tool that builds would use with these settings. */
export async function findTexTool(settings: Settings): Promise<TexToolInfo> {
  const tool = settings.texTool
  const command = settings.texCommand.trim() || tool
  const env = await environment()
  const searchPath = [env.PATH ?? '', ...EXTRA_PATH].join(path.delimiter)
  const info: TexToolInfo = { tool, command, path: await locate(command, searchPath), version: null }
  if (!info.path) return info
  const { ok, output } = await probeVersion(info.path, { ...env, PATH: searchPath })
  if (ok) info.version = texVersion(tool, output)
  if (!info.version) info.versionError = output.length > 4096 ? output.slice(0, 4096) + '…' : output
  return info
}

/** Where the TeX engine that latexmk runs is, or null if it is not there. */
export async function findTexEngine(settings: Settings): Promise<string | null> {
  const env = await environment()
  return locate(settings.texEngine, [env.PATH ?? '', ...EXTRA_PATH].join(path.delimiter))
}

interface Build {
  id: number
  /** The workspace path of the document. */
  root: string
  /** The window whose page the build reports to. */
  owner: number | null
  child: ChildProcess | null
  stopped: boolean
  /** Whether the build under way was asked for by hand. */
  manual: boolean
  /** Another build of the same document is wanted once this one is over: for this file. */
  again: string | null
  againManual: boolean
}

let nextId = 1
/**
 * The builds under way, by the absolute path of the document: a workspace
 * path alone could name a document of the folder that was open before.
 */
const builds = new Map<string, Build>()

/**
 * The document that building `file` builds: the file itself, or the one its
 * `% !TeX root` comment names.
 */
async function rootOf(file: string, context: TexContext): Promise<{ root: string; absolute: string }> {
  const absolute = await context.resolve(file)
  const text = await fs.readFile(absolute, 'utf8')
  const { root } = texDirectives(text)
  if (!root) return { root: file, absolute }
  const relative = path.posix.normalize(path.posix.join(path.posix.dirname(file), root.replaceAll('\\', '/')))
  try {
    const target = await context.resolve(relative)
    await fs.access(target)
    return { root: relative, absolute: target }
  } catch {
    throw new Error(context.messages.rootNotFound(root))
  }
}

/** Builds the document that `file` belongs to. Resolves to the build's id. */
export async function buildTex(file: string, context: TexContext, manual = true): Promise<number> {
  if (!isTexFile(file)) throw new Error('Not a LaTeX file')
  const id = nextId++
  let target: { root: string; absolute: string }
  try {
    target = await rootOf(file, context)
  } catch (error) {
    const note = errorMessage(error)
    context.send({ kind: 'start', id, file, root: file, command: '', manual })
    context.send(endEvent(id, file, file, manual, { note, ms: 0 }))
    return id
  }
  const running = builds.get(target.absolute)
  if (running) {
    running.again = file
    running.againManual ||= manual
    return running.id
  }
  const build: Build = {
    id,
    root: target.root,
    owner: context.owner ?? null,
    child: null,
    stopped: false,
    manual,
    again: null,
    againManual: false
  }
  builds.set(target.absolute, build)
  void (async () => {
    let wanted: string | null = file
    try {
      while (wanted !== null) {
        try {
          await execute(build, wanted, target, context)
        } catch (error) {
          // Such as a build folder that cannot be made: the build ends, saying why.
          context.send(endEvent(build.id, wanted, target.root, build.manual, { note: errorMessage(error) }))
        }
        wanted = build.stopped ? null : build.again
        build.manual = build.againManual
        build.again = null
        build.againManual = false
        if (wanted !== null) build.id = nextId++
      }
    } finally {
      builds.delete(target.absolute)
    }
  })()
  return id
}

/** Stops the build of a document, by its absolute path, if one is under way. */
export function stopTexBuild(absolute: string): void {
  const build = builds.get(absolute)
  if (!build) return
  build.stopped = true
  build.again = null
  if (build.child) killTree(build.child)
}

export function stopAllTexBuilds(): void {
  for (const root of builds.keys()) stopTexBuild(root)
}

/** Stops the builds that the window `owner` asked for, whose page is gone. */
export function stopTexBuildsOf(owner: number): void {
  for (const [root, build] of [...builds]) if (build.owner === owner) stopTexBuild(root)
}

/** Stops the builds of documents in `folder` or a folder inside it. */
export function stopTexBuildsIn(folder: string): void {
  for (const root of builds.keys()) if (isInsideFolder(folder, root)) stopTexBuild(root)
}

function endEvent(
  id: number,
  file: string,
  root: string,
  manual: boolean,
  parts: Partial<Extract<TexEvent, { kind: 'end' }>>
): TexEvent {
  return {
    kind: 'end',
    id,
    file,
    root,
    manual,
    ok: false,
    stopped: false,
    pdf: null,
    problems: [],
    output: '',
    note: null,
    ms: 0,
    ...parts
  }
}

async function execute(
  build: Build,
  file: string,
  target: { root: string; absolute: string },
  context: TexContext
): Promise<void> {
  const { send, settings, messages } = context
  const { id, manual } = build
  const { root, absolute } = target
  const started = Date.now()
  const finish = (parts: Partial<Extract<TexEvent, { kind: 'end' }>>): void =>
    send(endEvent(id, file, root, manual, { ms: Date.now() - started, ...parts }))

  const tool = await findTexTool(settings)
  if (!tool.path) {
    send({ kind: 'start', id, file, root, command: tool.command, manual })
    finish({ note: messages.notFound(tool.command) })
    return
  }

  const dir = path.dirname(absolute)
  const name = path.basename(absolute)
  const stem = name.replace(/\.[^.]+$/, '')
  const outDir = outDirOf(absolute, context)
  await fs.mkdir(outDir, { recursive: true })
  let text = ''
  try {
    text = await fs.readFile(absolute, 'utf8')
  } catch {
    // The build reports that the file cannot be read.
  }
  const engine: TexEngine = texDirectives(text).program ?? settings.texEngine
  const step = texBuildStep({ tool: settings.texTool as TexTool, engine, command: tool.path, file: name, outDir })
  const shown = { ...step, command: tool.command, args: step.args.map((arg) => arg.replace(outDir, '…')) }
  send({ kind: 'start', id, file, root, command: showCommand(shown), manual })

  const pdfBuilt = path.join(outDir, `${stem}.pdf`)
  const before = await mtime(pdfBuilt)
  const env = await environment()
  env.PATH = [env.PATH ?? '', ...EXTRA_PATH].join(path.delimiter)
  const realRoot = await fs.realpath(context.root).catch(() => context.root)
  const rewrite = pathRewriter([context.root, realRoot], [outDir])

  // Stopped while getting ready: the tool is not started at all.
  if (build.stopped) {
    finish({ stopped: true })
    return
  }

  let output = ''
  let code: number | null = null
  try {
    code = await new Promise<number | null>((resolve, reject) => {
      const child = spawn(step.command, step.args, {
        cwd: dir,
        env,
        detached: !isWindows,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe']
      })
      build.child = child
      const out = new StringDecoder('utf8')
      const err = new StringDecoder('utf8')
      const take = (chunk: string): void => {
        if (output.length < OUTPUT_LIMIT) output += chunk.slice(0, OUTPUT_LIMIT - output.length)
      }
      child.stdout?.on('data', (chunk: Buffer) => take(out.write(chunk)))
      child.stderr?.on('data', (chunk: Buffer) => take(err.write(chunk)))
      child.on('error', reject)
      child.on('close', (exit) => {
        take(out.end())
        take(err.end())
        if (build.child === child) build.child = null
        resolve(exit)
      })
    })
  } catch (error) {
    finish({ note: messages.failedToStart(errorMessage(error)), output: rewrite(output) })
    return
  }

  if (build.stopped) {
    finish({ stopped: true, output: rewrite(output) })
    return
  }

  // A warning names no file. In a document of one file, it can only be that one.
  const single = !/\\(?:input|include|subfile|import|subimport)\b/.test(text)
  const log = await fs.readFile(path.join(outDir, `${stem}.log`), 'utf8').catch(() => '')
  const found = [...parseTexLog(output), ...parseTexLog(log)]
  const problems = dedupeProblems(
    await Promise.all(found.map((problem) => withPath(problem, { dir, absolute, root, single }, context)))
  )

  // TeX usually writes a PDF even past an error, as Overleaf shows it. A
  // successful build may also have found the PDF up to date and left it.
  let pdf: string | null = null
  const after = await mtime(pdfBuilt)
  if (after !== null && (after !== before || code === 0)) {
    const destination = path.join(dir, `${stem}.pdf`)
    const temporary = `${destination}.stemma-tmp`
    try {
      // Copied only when it changed, or when the copy beside the source is gone.
      if (after !== before || (await mtime(destination)) === null) {
        await fs.copyFile(pdfBuilt, temporary)
        // In one step, so that a viewer never reads half a file.
        await fs.rename(temporary, destination)
      }
      pdf = path.posix.join(path.posix.dirname(root), `${stem}.pdf`).replace(/^\.\//, '')
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => undefined)
      problems.unshift({ severity: 'error', file: null, path: null, line: null, message: errorMessage(error) })
    }
  }
  const ok = code === 0 && !problems.some((problem) => problem.severity === 'error')
  finish({ ok, pdf, problems, output: rewrite(output) })
}

/**
 * Names the file of a problem as a workspace path. A problem whose log
 * names no file, such as a warning, is placed in the document only when
 * the document is a single file.
 */
async function withPath(
  problem: Omit<TexProblem, 'path'>,
  document: { dir: string; absolute: string; root: string; single: boolean },
  context: TexContext
): Promise<TexProblem> {
  const { dir, absolute, root, single } = document
  if (problem.file === null) {
    return single && problem.line !== null
      ? { ...problem, file: path.basename(absolute), path: root }
      : { ...problem, path: null }
  }
  const full = path.resolve(dir, problem.file)
  for (const base of [context.root, await fs.realpath(context.root).catch(() => context.root)]) {
    const relative = path.relative(base, full)
    if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
      return { ...problem, path: relative.split(path.sep).join('/') }
    }
  }
  return { ...problem, path: null }
}

/** The folder where the builds of a document keep their files. */
function outDirOf(absolute: string, context: Pick<TexContext, 'buildBase'>): string {
  return path.join(context.buildBase, createHash('sha256').update(absolute).digest('hex').slice(0, 16))
}

const unzip = promisify(gunzip)

/** The SyncTeX files read last, kept while they do not change. */
const synctexCache = new Map<string, { mtimeMs: number; synctex: Synctex }>()

/** The SyncTeX data of the last build of a document, or null if it has none. */
async function loadSynctex(absolute: string, context: TexContext): Promise<Synctex | null> {
  const stem = path.basename(absolute).replace(/\.[^.]+$/, '')
  const dir = outDirOf(absolute, context)
  for (const name of [`${stem}.synctex.gz`, `${stem}.synctex`]) {
    const file = path.join(dir, name)
    let stat
    try {
      stat = await fs.stat(file)
    } catch {
      continue
    }
    const cached = synctexCache.get(file)
    if (cached?.mtimeMs === stat.mtimeMs) return cached.synctex
    const data = await fs.readFile(file)
    const text = (name.endsWith('.gz') ? await unzip(data) : data).toString('utf8')
    const synctex = parseSynctex(text)
    // A file named relative to the folder the build ran in, and through a
    // link as the document spelled it: by its real path, as the editor names it.
    for (const [tag, input] of synctex.inputs) {
      const full = path.isAbsolute(input) ? input : path.resolve(path.dirname(absolute), input)
      synctex.inputs.set(tag, await fs.realpath(full).catch(() => full))
    }
    synctexCache.clear()
    synctexCache.set(file, { mtimeMs: stat.mtimeMs, synctex })
    return synctex
  }
  return null
}

/** The same file under each spelling a program might use for it. */
async function spellings(file: string): Promise<string[]> {
  const real = await fs.realpath(file).catch(() => file)
  return [...new Set([file, real])]
}

/**
 * Where a line of a LaTeX file is in the PDF of its document, as the last
 * build left it. Null if the document has not been built, or the line
 * made nothing on the pages.
 */
export async function texToPdf(
  file: string,
  line: number,
  context: TexContext
): Promise<(PdfPlace & { pdf: string }) | null> {
  const target = await rootOf(file, context)
  const synctex = await loadSynctex(target.absolute, context)
  if (!synctex) return null
  for (const spelling of await spellings(await context.resolve(file))) {
    const place = pdfPlaceOf(synctex, spelling, line)
    if (place) {
      const stem = path.posix.basename(target.root).replace(/\.[^.]+$/, '')
      return { ...place, pdf: path.posix.join(path.posix.dirname(target.root), `${stem}.pdf`).replace(/^\.\//, '') }
    }
  }
  return null
}

/**
 * The line of the source that a point on a page of a built PDF comes
 * from, as a workspace path. Null if the PDF was not built here, or the
 * point comes from a file outside the workspace.
 */
export async function texToSource(
  pdf: string,
  page: number,
  x: number,
  y: number,
  context: TexContext
): Promise<{ path: string; line: number } | null> {
  // The source beside the PDF with its name, as it is spelled on disk (`main.TEX` too).
  const stem = path.posix.basename(pdf).replace(/\.pdf$/i, '')
  const folder = path.posix.dirname(pdf)
  let names: string[] = []
  try {
    names = await fs.readdir(await context.resolve(folder))
  } catch {
    return null
  }
  const sources = names.filter((name) => isTexFile(name) && name.replace(/\.[^.]+$/, '') === stem)
  for (const name of sources) {
    let absolute: string
    try {
      absolute = await context.resolve(folder === '.' ? name : `${folder}/${name}`)
    } catch {
      continue
    }
    const synctex = await loadSynctex(absolute, context)
    if (!synctex) continue
    const place = sourceAt(synctex, page, x, y)
    if (!place) return null
    const full = path.resolve(place.file)
    for (const base of await spellings(context.root)) {
      for (const spelling of await spellings(full)) {
        const relative = path.relative(base, spelling)
        if (relative && !relative.startsWith('..') && !path.isAbsolute(relative)) {
          return { path: relative.split(path.sep).join('/'), line: place.line }
        }
      }
    }
    return null
  }
  return null
}

async function mtime(file: string): Promise<number | null> {
  try {
    return (await fs.stat(file)).mtimeMs
  } catch {
    return null
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}
