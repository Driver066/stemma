import { promisify } from 'node:util'
import { javaDocEntries } from '../shared/javaDocs'
import { execFile } from 'node:child_process'
import { createWriteStream, promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import { inflateSync } from 'node:zlib'
import yauzl from 'yauzl'
import { cppreferenceKind, cppreferenceNames, DOCS_IDS, docsLanguageFor, parseInventory, searchDocs } from '../shared/docs'
import type { DocsEntrance, DocsEntry, DocsEvent, DocsHit, DocsId, DocsLanguage, DocsSource, PackageDoc } from '../shared/docs'

/**
 * Downloads, unpacks and indexes the reference documentation, and finds
 * names in it. Each set lives in a folder of its own under `root`: the
 * pages in `files`, with `manifest.json` and `index.json` beside them.
 */

export interface DocsHost {
  /** Frozen for the duration of a download, even if settings change. */
  pythonRuntime?: { path: string; version: string; series: string; legacy?: boolean }
  jdk?: { path: string; version: string }
  /** The folder the sets are kept in. */
  root: string
  /** The language of the interface, which a set is downloaded in when it has a translation. */
  language(): DocsLanguage
  /** The Python of the settings, whose version decides which Python documentation is fetched. */
  python(): Promise<string | null>
  /** Fetches a URL, through the system's proxy settings. */
  fetch(url: string, signal?: AbortSignal): Promise<Response>
  send(event: DocsEvent): void
}

/** Where cppreference's offline book is published, as releases of a GitHub repository. */
const CPPREFERENCE_RELEASES = 'https://api.github.com/repos/PeterFeicht/cppreference-doc/releases/latest'
export const CPPREFERENCE_ARCHIVES = 'https://en.cppreference.com/w/Cppreference:Archives'
/**
 * The Chinese cppreference has no offline book of its own: this is a mirror
 * of the one built from zh.cppreference.com, kept as the pages of a GitHub
 * repository (`zh/` and `common/`), downloaded as GitHub's zip of it.
 */
export const CPPREFERENCE_ZH_ZIP = 'https://github.com/hengxin666/cppreference-zh-cn/archive/refs/heads/main.zip'

/** Nothing bigger is unpacked: the documentation sets are a few hundred megabytes at most. */
const MAX_UNPACKED_BYTES = 1_500_000_000

interface Manifest {
  id: DocsId
  version: string
  /** Missing in sets installed before languages were told apart; read from their pages then. */
  language?: DocsLanguage
  start: string
  size: number
  entries: number
}

const indexes = new Map<string, DocsEntry[]>()
const progress = new Map<DocsId, { received: number; total: number | null }>()
const errors = new Map<DocsId, string>()
const running = new Map<DocsId, AbortController>()

function folder(host: DocsHost, id: DocsId): string {
  if (id === 'python' && host.pythonRuntime && !host.pythonRuntime.legacy) {
    return path.join(host.root, 'python-' + host.pythonRuntime.series)
  }
  if (id === 'java') return path.join(host.root, id, host.jdk?.version.match(/\d+/)?.[0] ?? 'local')
  return path.join(host.root, id)
}

async function readManifest(host: DocsHost, id: DocsId): Promise<Manifest | null> {
  try {
    return JSON.parse(await fs.readFile(path.join(folder(host, id), 'manifest.json'), 'utf8')) as Manifest
  } catch {
    return null
  }
}

async function index(host: DocsHost, id: DocsId): Promise<DocsEntry[]> {
  const known = indexes.get(folder(host, id))
  if (known) return known
  try {
    const entries = JSON.parse(await fs.readFile(path.join(folder(host, id), 'index.json'), 'utf8')) as DocsEntry[]
    indexes.set(folder(host, id), entries)
    return entries
  } catch {
    return []
  }
}

export async function pythonDocsRuntime(host: DocsHost): Promise<DocsHost['pythonRuntime']> {
  const python = await host.python()
  if (!python) return
  const version = await pythonVersion({ ...host, python: async () => python })
  const series = version?.match(/^\d+\.\d+/)?.[0]
  if (!series || !version) return
  // Pre-versioned installations remain usable in place, only for a matching series.
  const old = await readManifest({ ...host, pythonRuntime: undefined }, 'python')
  const legacy = old?.version.match(/\d+\.\d+/)?.[0] === series
  return { path: python, version, series, legacy }
}

export async function listDocs(host: DocsHost): Promise<DocsSource[]> {
  return Promise.all(
    DOCS_IDS.map(async (id) => {
      const manifest = await readManifest(host, id)
      const files = path.join(folder(host, id), 'files')
      const language = manifest ? (manifest.language ?? (await languageOf(files, id))) : 'en'
      return {
        id,
        ...(id === 'python' && host.pythonRuntime ? { runtimeVersion: host.pythonRuntime.version } : {}),
        installed: manifest && {
          version: manifest.version,
          language,
          start: manifest.start,
          entrances: await entrances(files, id, language),
          size: manifest.size,
          entries: manifest.entries
        },
        progress: progress.get(id) ?? null,
        error: errors.get(id) ?? null
      }
    })
  )
}

/** The file of a page of an installed set, or null if the path leaves its folder. */
export function docsFile(host: DocsHost, id: string, parts: string[]): string | null {
  if (!(DOCS_IDS as readonly string[]).includes(id)) return null
  const files = path.join(folder(host, id as DocsId), 'files')
  const file = path.resolve(files, ...parts)
  return file.startsWith(files + path.sep) ? file : null
}

export async function searchAllDocs(host: DocsHost, query: string, only?: DocsId): Promise<DocsHit[]> {
  const hits: DocsHit[] = []
  for (const id of only ? [only] : DOCS_IDS) {
    for (const entry of searchDocs(await index(host, id), query)) hits.push({ ...entry, id })
  }
  return hits
}

export async function removeDocs(host: DocsHost, id: DocsId): Promise<void> {
  running.get(id)?.abort()
  indexes.delete(folder(host, id))
  errors.delete(id)
  await fs.rm(folder(host, id), { recursive: true, force: true })
}

// ---------------------------------------------------------------- Installing

/**
 * Downloads a set, or unpacks it from `zipFile` when the user picked one, and
 * indexes it. A download is in `only` when given, otherwise in the
 * interface's language when the set has it, and in English if not.
 */
export async function installDocs(host: DocsHost, id: DocsId, zipFile?: string, only?: DocsLanguage): Promise<void> {
  if (running.has(id)) return
  const controller = new AbortController()
  running.set(id, controller)
  errors.delete(id)
  const work = path.join(host.root, `.${id}-${Date.now()}`)
  try {
    await fs.mkdir(work, { recursive: true })
    let archive = zipFile
    let version = 'local'
    if (!archive && id !== 'java') {
      archive = path.join(work, 'docs.zip')
      version = await downloadIn(host, id, only ? [only] : [...new Set([host.language(), 'en' as const])], archive, controller.signal)
    }
    if (id === 'java') {
      progress.set(id, { received: 0, total: null })
      host.send({ id, kind: 'progress', received: 0, total: null })
    } else {
      host.send({ id, kind: 'extracting' })
      progress.delete(id)
    }
    const files = path.join(work, 'files')
    if (archive) await unzip(archive, files, controller.signal)
    else {
      if (!host.jdk) throw new Error('Choose a JDK with lib/src.zip or open a Javadoc zip file.')
      await generateJavaDocs(host.jdk.path, work, controller.signal)
      version = host.jdk.version
    }
    controller.signal.throwIfAborted()
    let top = await soleFolder(files)
    if (id === 'java' && await firstExisting(top, ['api/index.html'])) top = path.join(top, 'api')
    const entries = id === 'java' ? await javaIndex(top) : id === 'python' ? await pythonIndex(top) : await cppreferenceIndex(top)
    if (!entries.length && id === 'java') throw new Error('No Javadoc search indexes found. Choose a Javadoc 11+ archive.')
    if (entries.length === 0) throw new Error(id === 'python' ? 'This is not the Python documentation.' : 'This is not the cppreference book.')
    const language = await languageOf(top, id)
    const start =
      id === 'python' || id === 'java'
        ? 'index.html'
        : ((await firstExisting(top, cppreferencePaths(language, ['index.html', 'Main_Page.html', 'cpp.html']))) ?? entries[0].path)
    if (zipFile) version = (await versionFrom(top, id)) ?? path.basename(zipFile).replace(/\.zip$/i, '')
    else if (version === '') version = (await versionFrom(top, id)) ?? language
    // The pages move to their place, with the index and what the set is beside them.
    controller.signal.throwIfAborted()
    const target = folder(host, id)
    await fs.rm(target, { recursive: true, force: true })
    await fs.mkdir(target, { recursive: true })
    await fs.rename(top, path.join(target, 'files'))
    await fs.writeFile(path.join(target, 'index.json'), JSON.stringify(entries))
    const manifest: Manifest = { id, version, language, start, size: await sizeOf(path.join(target, 'files')), entries: entries.length }
    await fs.writeFile(path.join(target, 'manifest.json'), JSON.stringify(manifest, null, 1))
    indexes.set(folder(host, id), entries)
    progress.delete(id)
    host.send({ id, kind: 'done' })
  } catch (error) {
    const message = controller.signal.aborted ? 'Stopped.' : error instanceof Error ? error.message : String(error)
    errors.set(id, message)
    host.send({ id, kind: 'failed', message })
  } finally {
    progress.delete(id)
    running.delete(id)
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}

export function stopDocs(id: DocsId): void {
  running.get(id)?.abort()
}

/**
 * Downloads a set into `file` in the first of `languages` it can be had in,
 * and returns its version: empty when it is only known from the pages.
 */
async function downloadIn(host: DocsHost, id: DocsId, languages: DocsLanguage[], file: string, signal: AbortSignal): Promise<string> {
  let failure: unknown = null
  for (const language of languages) {
    try {
      const found = await locate(host, id, language, signal)
      await download(host, id, found.urls, file, signal)
      return found.version
    } catch (error) {
      if (signal.aborted) throw error
      failure = error
    }
  }
  if (languages.length === 1 && languages[0] !== 'en') {
    const reason = failure instanceof Error ? ` ${failure.message}` : ''
    throw new Error(`There is no Chinese version of this documentation to download.${reason}`)
  }
  throw failure instanceof Error ? failure : new Error('Could not download the documentation.')
}

/** Where to download a set in a language from, the most fitting address first, and its version. */
async function locate(host: DocsHost, id: DocsId, language: DocsLanguage, signal: AbortSignal): Promise<{ urls: string[]; version: string }> {
  if (id === 'python') {
    const full = host.pythonRuntime?.version ?? (await pythonVersion(host)) ?? '3.13'
    const short = full.split('.').slice(0, 2).join('.')
    // The translations are published for each minor version only, as the English one is besides.
    if (language === 'zh') return { urls: [`https://docs.python.org/zh-cn/${short}/archives/python-${short}-docs-html.zip`], version: full }
    const urls = [
      ...(full !== short ? [`https://www.python.org/ftp/python/doc/${full}/python-${full}-docs-html.zip`] : []),
      `https://docs.python.org/${short}/archives/python-${short}-docs-html.zip`
    ]
    return { urls, version: full }
  }
  if (language === 'zh') return { urls: [CPPREFERENCE_ZH_ZIP], version: '' }
  const response = await host.fetch(CPPREFERENCE_RELEASES, signal)
  if (!response.ok) throw new Error(`Could not find the latest cppreference book (${response.status}).`)
  const release = (await response.json()) as { tag_name?: string; assets?: { name?: string; browser_download_url?: string }[] }
  const asset = release.assets?.find((candidate) => /html.*book.*\.zip$/i.test(candidate.name ?? ''))
  if (!asset?.browser_download_url) throw new Error('The latest cppreference release has no HTML book to download.')
  return { urls: [asset.browser_download_url], version: (release.tag_name ?? asset.name ?? '').replace(/^v/, '') }
}

/** The version of the Python of the settings, such as `3.12.7`, or null without one. */
async function pythonVersion(host: DocsHost): Promise<string | null> {
  const python = await host.python()
  if (!python) return null
  return new Promise((resolve) => {
    execFile(python, ['-c', 'import sys; print("%d.%d.%d" % sys.version_info[:3])'], { timeout: 10000, encoding: 'utf8' }, (error, stdout) => {
      const version = typeof stdout === 'string' ? stdout.trim() : ''
      resolve(error || !/^\d+\.\d+\.\d+$/.test(version) ? null : version)
    })
  })
}

async function download(host: DocsHost, id: DocsId, urls: string[], file: string, signal: AbortSignal): Promise<void> {
  let failure = ''
  for (const url of urls) {
    // The signal reaches the request and the stream, so Stop ends a download that has stalled too.
    const response = await host.fetch(url, signal)
    if (!response.ok || !response.body) {
      failure = `${url} answered ${response.status}.`
      continue
    }
    const total = Number(response.headers.get('content-length')) || null
    let received = 0
    let lastSent = 0
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        received += chunk.byteLength
        const now = Date.now()
        if (now - lastSent > 150) {
          lastSent = now
          progress.set(id, { received, total })
          host.send({ id, kind: 'progress', received, total })
        }
        done(null, chunk)
      }
    })
    // An error on either side, such as a full disk, ends both and fails the install.
    await pipeline(Readable.fromWeb(response.body as WebReadableStream<Uint8Array>), counter, createWriteStream(file), { signal })
    return
  }
  throw new Error(`Could not download the documentation: ${failure}`)
}

/** Unpacks a zip file into `target`, refusing entries that would land outside it. */
export function unzip(archive: string, target: string, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    yauzl.open(archive, { lazyEntries: true, decodeStrings: true }, (error, zip) => {
      if (error || !zip) {
        reject(new Error('The file is not a zip archive.'))
        return
      }
      let unpacked = 0
      const fail = (reason: Error): void => {
        zip.close()
        reject(reason)
      }
      zip.on('error', fail)
      zip.on('end', () => resolve())
      zip.on('entry', (entry: yauzl.Entry) => {
        if (signal?.aborted) return fail(new Error('Stopped.'))
        const name = entry.fileName.replace(/\\/g, '/')
        const file = path.resolve(target, name)
        if (!file.startsWith(path.resolve(target) + path.sep) || name.includes('\0')) {
          fail(new Error(`The archive holds a file outside its folder: ${name}`))
          return
        }
        unpacked += entry.uncompressedSize
        if (unpacked > MAX_UNPACKED_BYTES) {
          fail(new Error('The archive is too big.'))
          return
        }
        if (name.endsWith('/')) {
          void fs.mkdir(file, { recursive: true }).then(() => zip.readEntry(), fail)
          return
        }
        zip.openReadStream(entry, (streamError, stream) => {
          if (streamError || !stream) {
            fail(streamError ?? new Error('Could not read the archive.'))
            return
          }
          void fs
            .mkdir(path.dirname(file), { recursive: true })
            .then(() => pipeline(stream, createWriteStream(file)))
            .then(() => zip.readEntry(), fail)
        })
      })
      zip.readEntry()
    })
  })
}

/** An archive usually holds one folder with everything in it; that folder, or `dir` itself. */
async function soleFolder(dir: string): Promise<string> {
  const entries = (await fs.readdir(dir, { withFileTypes: true })).filter((entry) => !entry.name.startsWith('.') && entry.name !== '__MACOSX')
  return entries.length === 1 && entries[0].isDirectory() ? soleFolder(path.join(dir, entries[0].name)) : dir
}

async function firstExisting(dir: string, candidates: string[]): Promise<string | null> {
  for (const candidate of candidates) {
    if (await fs.stat(path.join(dir, candidate)).then((stat) => stat.isFile(), () => false)) return candidate
  }
  return null
}

async function sizeOf(dir: string): Promise<number> {
  let total = 0
  for (const entry of await fs.readdir(dir, { withFileTypes: true, recursive: true })) {
    if (entry.isFile()) total += (await fs.stat(path.join(entry.parentPath, entry.name))).size
  }
  return total
}

/** The names of the Python documentation, from its Sphinx inventory. */
/** Build the public Java SE API from this exact installation. No network or workspace build scripts. */
async function generateJavaDocs(home: string, work: string, signal: AbortSignal): Promise<void> {
  const source = path.join(home, 'lib', 'src.zip')
  const javadoc = path.join(home, 'bin', process.platform === 'win32' ? 'javadoc.exe' : 'javadoc')
  if (!await fs.stat(source).then((s) => s.isFile(), () => false)) throw new Error('Missing JDK lib/src.zip. Install the JDK sources or import a Javadoc zip file.')
  await unzip(source, path.join(work, 'src'), signal)
  await promisify(execFile)(javadoc, [
    '-J-Xmx1024m', '-J-XX:ActiveProcessorCount=2', '-quiet', '-notimestamp', '-Xdoclint:none',
    '-encoding', 'UTF-8', '--module-source-path', 'src', '--module', 'java.se', '--expand-requires', 'transitive', '-d', 'files'
  ], { cwd: work, windowsHide: true, signal, maxBuffer: 4 * 1024 * 1024, timeout: 600000 })
}

export async function javaIndex(dir: string): Promise<DocsEntry[]> {
  const read = async (part: string) => {
    const file = path.join(dir, part + '-search-index.js')
    const info = await fs.stat(file).catch(() => null)
    if (!info || !info.isFile() || info.size > 64 * 1024 * 1024) return ''
    return fs.readFile(file, 'utf8')
  }
  if (!await firstExisting(dir, ['index.html'])) return []
  const [module, pkg, type, member] = await Promise.all(['module', 'package', 'type', 'member'].map(read))
  return javaDocEntries({ module, package: pkg, type, member })
}

export async function pythonIndex(dir: string): Promise<DocsEntry[]> {
  let data: Buffer
  try {
    data = await fs.readFile(path.join(dir, 'objects.inv'))
  } catch {
    return []
  }
  // Four lines of header, then the rest compressed.
  let at = 0
  for (let line = 0; line < 4; line++) at = data.indexOf(0x0a, at) + 1
  if (at <= 0) return []
  return parseInventory(inflateSync(data.subarray(at)).toString('utf8'))
}

/** The names of cppreference's pages, from their titles. */
export async function cppreferenceIndex(dir: string): Promise<DocsEntry[]> {
  const entries: DocsEntry[] = []
  for (const entry of await fs.readdir(dir, { withFileTypes: true, recursive: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.html')) continue
    const file = path.join(entry.parentPath, entry.name)
    const relative = path.relative(dir, file).split(path.sep).join('/')
    // Only the reference pages, not the wiki's own.
    if (!/(^|\/)(c|cpp)(\/|\.html$)/.test(relative)) continue
    const head = (await fs.readFile(file, 'utf8')).slice(0, 4000)
    const title = /<title>([^<]*)<\/title>/i.exec(head)?.[1]
    if (!title) continue
    for (const name of cppreferenceNames(decodeEntities(title))) entries.push({ name, kind: cppreferenceKind(relative), path: relative })
  }
  return entries
}

/** The language a set's pages are in: Sphinx writes it on the start page, cppreference in its folder's name. */
async function languageOf(dir: string, id: DocsId): Promise<DocsLanguage> {
  if (id === 'cpp') {
    const isFolder = (name: string): Promise<boolean> => fs.stat(path.join(dir, name)).then((stat) => stat.isDirectory(), () => false)
    const hasLanguage = async (language: DocsLanguage): Promise<boolean> =>
      (await isFolder(language)) || (await isFolder(`reference/${language}`))
    return !(await hasLanguage('en')) && (await hasLanguage('zh')) ? 'zh' : 'en'
  }
  const head = await fs.readFile(path.join(dir, 'index.html'), 'utf8').then((text) => text.slice(0, 2000), () => '')
  return docsLanguageFor(/<html[^>]*\blang="([^"]*)"/i.exec(head)?.[1] ?? 'en')
}

/**
 * The English zip keeps Doxygen files beside reference/, so soleFolder leaves
 * that prefix intact. Other books start at en/ or zh/, or at the pages themselves.
 * Resolve paths in place so older installs and their search indexes still work.
 */
function cppreferencePaths(language: DocsLanguage, pages: string[]): string[] {
  const other = language === 'en' ? 'zh' : 'en'
  return [`${language}/`, `reference/${language}/`, `${other}/`, `reference/${other}/`, ''].flatMap((prefix) =>
    pages.map((page) => prefix + page)
  )
}

/** The C++ and C references of a cppreference set, each where it starts. */
async function entrances(dir: string, id: DocsId, language: DocsLanguage): Promise<DocsEntrance[]> {
  if (id !== 'cpp') return []
  const found: DocsEntrance[] = []
  for (const part of ['cpp', 'c'] as const) {
    const page = await firstExisting(dir, cppreferencePaths(language, [`${part}.html`]))
    if (page) found.push({ part, path: page })
  }
  return found
}

function decodeEntities(text: string): string {
  return text.replace(/&(lt|gt|amp|quot|#39);/g, (_, name: string) => ({ lt: '<', gt: '>', amp: '&', quot: '"', '#39': "'" })[name] ?? '')
}

/** The version a set picked from a file says it is. */
async function versionFrom(dir: string, id: DocsId): Promise<string | null> {
  if (id === 'java') {
    const html = await fs.readFile(path.join(dir, 'index.html'), 'utf8').catch(() => '')
    return /Generated by javadoc \(([\d.]+)/.exec(html)?.[1] ?? null
  }
  if (id === 'cpp') {
    // The Chinese mirror says which book it was made from, as `中文离线镜像 (2026-05-02)`.
    const readme = await fs.readFile(path.join(dir, 'README.md'), 'utf8').catch(() => '')
    const date = /\((\d{4})-(\d{2})-(\d{2})\)/.exec(readme)
    return date ? date.slice(1).join('') : null
  }
  try {
    const data = await fs.readFile(path.join(dir, 'objects.inv'), 'latin1')
    return /# Version: (\S+)/.exec(data)?.[1] ?? null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------- Installed packages

/** Reads what a name in an installed package says about itself, with `inspect`. */
const INSPECT = String.raw`
import importlib, inspect, json, sys
name = sys.argv[1]
parts = name.split('.')
found = None
for i in range(len(parts), 0, -1):
    try:
        found = importlib.import_module('.'.join(parts[:i]))
    except Exception:
        continue
    try:
        for part in parts[i:]:
            found = getattr(found, part)
    except AttributeError:
        found = None
    break
if found is None:
    print('null')
    sys.exit(0)
try:
    signature = str(inspect.signature(found))
except (TypeError, ValueError):
    signature = ''
kind = 'module' if inspect.ismodule(found) else 'class' if inspect.isclass(found) else 'function' if callable(found) else type(found).__name__
module = getattr(found, '__module__', None) if not inspect.ismodule(found) else found.__name__
print(json.dumps({'name': name, 'kind': kind, 'signature': signature, 'doc': inspect.getdoc(found) or '', 'module': module if isinstance(module, str) else None}))
`

export async function inspectPackage(
  python: string | null,
  name: string,
  env: NodeJS.ProcessEnv
): Promise<PackageDoc | null> {
  if (!python || !/^[A-Za-z_][\w.]*$/.test(name)) return null
  // Away from the open folder, so that a file there named like the package is not imported instead.
  const options = { timeout: 15000, encoding: 'utf8' as const, maxBuffer: 4_000_000, cwd: os.tmpdir(), env: { ...env, PYTHONSAFEPATH: '1' } }
  return new Promise((resolve) => {
    execFile(python, ['-c', INSPECT, name], options, (error, stdout) => {
      if (error) {
        resolve(null)
        return
      }
      try {
        resolve(JSON.parse(String(stdout).trim().split('\n').pop() ?? 'null') as PackageDoc | null)
      } catch {
        resolve(null)
      }
    })
  })
}
