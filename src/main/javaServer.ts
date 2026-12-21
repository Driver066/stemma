import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { promises as fs, mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { promisify } from 'node:util'
import { fileURLToPath, pathToFileURL } from 'node:url'
import type { Settings } from '../shared/settings'
import { javaRoot, javaSource } from '../shared/java'
import { findJdk, jdks } from './jdk'

const version = '1.64.0'
const download = 'https://download.eclipse.org/jdtls/milestones/1.64.0/jdt-language-server-1.64.0-202612071418.tar.gz'
const checksum = '3621cbc4649c676873676bfde8bcf07bf3ed08da19e04bd98ab8aff5debdf6fd'
const temurin = '25.0.5.1_2'
const runtimeChecksums: Record<string, string> = {
  aarch64_linux: 'c6161dcfb365024fbfbcda265343d562d6f821c78dd8e7aeaeaf294893f6ff8b',
  aarch64_mac: '70adbb3ce5cf924c8b60dd84272fdd5fba6d021014aa0c1f5cf66a198bd270c5',
  x64_linux: '2edef9e4f81ec5ee426d023336d4cfbd7b4644e99884e7a73a6a867b70b17acf',
  x64_mac: 'fac7e81bba96b45cfc3381dbc8bbca6ffd129e3e30aed70493245b61dde7d639',
  x64_windows: '3260a1b9899f30ac80d737daafc053042c525249f52d066101fbf81d78d73f25'
}
const windows = process.platform === 'win32'
const mac = process.platform === 'darwin'
const config = 'config_' + (mac ? 'mac' : windows ? 'win' : 'linux') + (process.arch === 'arm64' && !windows ? '_arm' : '')
const executable = (home: string) => path.join(home, 'bin', windows ? 'java.exe' : 'java')
let cache: string
export function setJavaCache(folder: string): void {
  cache = folder
  // A process can outlive the window during app shutdown. Reap its private data on next launch.
  void fs.readdir(folder).then((names) => Promise.all(names.filter((n) => /^session-[a-zA-Z0-9]{6}$/.test(n))
    .map((n) => fs.rm(path.join(folder, n), { recursive: true, force: true })))).catch(() => undefined)
}

async function launcher(folder: string): Promise<string | null> {
  if (!path.isAbsolute(folder)) return null
  try {
    await fs.access(path.join(folder, config, 'config.ini'))
    const plugins = path.join(folder, 'plugins')
    const name = (await fs.readdir(plugins)).find((n) => /^org\.eclipse\.equinox\.launcher_.*\.jar$/.test(n))
    return name ? path.join(plugins, name) : null
  } catch {
    return null
  }
}

async function runtime(settings: Settings, env: NodeJS.ProcessEnv): Promise<string | null> {
  const configured = settings.javaRuntimeHome.trim()
  const homes = configured ? [configured] : [
    settings.javaHome, env.JAVA_HOME, ...(await jdks(env)).map((jdk) => jdk.path),
    path.join(cache, temurin, ...(mac ? ['Contents', 'Home'] : []))
  ]
  for (const home of new Set(homes)) {
    if (!home || !path.isAbsolute(home)) continue
    const release = await fs.readFile(path.join(home, 'release'), 'utf8').catch(() => '')
    if (Number(/^JAVA_VERSION="(\d+)/m.exec(release)?.[1]) >= 25 && await fs.stat(executable(home)).then((stat) => stat.isFile(), () => false)) return home
  }
  return null
}

type Fetch = (url: string, signal: AbortSignal) => Promise<Response>

/** Staged install. Only pinned Eclipse and Temurin distributions can be unpacked. */
async function unpack(fetch: Fetch, url: string, sha: string, dest: string, strip: boolean): Promise<void> {
  await fs.mkdir(cache, { recursive: true })
  const work = await fs.mkdtemp(path.join(cache, 'install-'))
  const archive = path.join(work, url.endsWith('.zip') ? 'download.zip' : 'download.tar.gz')
  const payload = path.join(work, 'payload')
  try {
    const response = await fetch(url, AbortSignal.timeout(240_000))
    if (!response.ok || !response.body) throw new Error('Download failed (' + response.status + ')')
    const hash = createHash('sha256')
    const reader = response.body.getReader()
    const file = await fs.open(archive, 'wx')
    try {
      let size = 0
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        size += value.length
        if (size > 160 * 1024 * 1024) throw new Error('Unexpected archive size')
        hash.update(value)
        await file.writeFile(value)
      }
    } finally {
      await file.close()
      await reader.cancel().catch(() => undefined)
    }
    if (hash.digest('hex') !== sha) throw new Error('SHA-256 mismatch')
    await fs.mkdir(payload)
    // Windows includes bsdtar, which also reads Temurin's zip format.
    await promisify(execFile)('tar', ['-xf', archive, '-C', payload, ...(strip ? ['--strip-components=1'] : [])], { windowsHide: true, cwd: work })
    await fs.rename(payload, dest)
  } finally {
    await fs.rm(work, { recursive: true, force: true }).catch(() => undefined)
  }
}

let installing: Promise<void> | null = null
export function installJavaServer(settings: Settings, env: NodeJS.ProcessEnv, fetch: Fetch): Promise<void> {
  return installing ??= (async () => {
    const folder = path.join(cache, version)
    if (!settings.javaServerPath.trim() && !env.JDTLS_HOME && !await launcher(folder)) await unpack(fetch, download, checksum, folder, false)
    if (!settings.javaRuntimeHome.trim() && !await runtime(settings, env)) {
      const key = (process.arch === 'arm64' && !windows ? 'aarch64' : 'x64') + '_' + (windows ? 'windows' : mac ? 'mac' : 'linux')
      const url = 'https://github.com/adoptium/temurin25-binaries/releases/download/jdk-25.0.5.1%2B2/OpenJDK25U-jre_' +
        key + '_hotspot_' + temurin + (windows ? '.zip' : '.tar.gz')
      await unpack(fetch, url, runtimeChecksums[key], path.join(cache, temurin), true)
    }
  })().finally(() => { installing = null })
}

/** Eclipse needs a file on disk for diagnostics. Keep working copies out of students' folders. */
export class JavaDocuments {
  private roots = new Map<string, string>()
  private originals = new Map<string, string>()
  private documents = new Map<string, { real: string; folder: string }>()
  private nextRoot = 0
  constructor(private readonly work: string) {}

  folder(uri: string): string {
    if (!/\.stemma-java-\d+$/.test(uri)) return uri
    let dir = this.roots.get(uri)
    if (!dir) {
      dir = path.join(this.work, 'sources', String(this.nextRoot++))
      mkdirSync(dir, { recursive: true })
      this.roots.set(uri, dir)
    }
    return pathToFileURL(dir).href
  }

  open(folder: string, uri: string, code: string): void {
    const dir = this.roots.get(folder)
    if (!dir) return
    const name = path.basename(fileURLToPath(uri))
    if (!/^[\p{ID_Start}_$][\p{ID_Continue}$]*\.java$/u.test(name)) return
    const pkg = javaSource(code).packageName
    const file = path.join(dir, ...pkg.split('.'), name)
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, '', { flag: 'a' })
    const real = pathToFileURL(file).href
    this.documents.set(uri, { real, folder })
    this.originals.set(file, uri)
  }

  translate(uri: string): string {
    return this.documents.get(uri)?.real ?? uri
  }

  /** Release only a synthetic root, and only once its last open file has closed. */
  close(uri: string): string | null {
    const item = this.documents.get(uri)
    if (!item) return null
    this.documents.delete(uri)
    this.originals.delete(fileURLToPath(item.real))
    for (const other of this.documents.values()) if (other.folder === item.folder) return null
    const dir = this.roots.get(item.folder)
    if (!dir) return null
    this.roots.delete(item.folder)
    // IDs are monotonic so the next didOpen cannot reuse a directory being removed.
    void fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined)
    return pathToFileURL(dir).href
  }

  restore(body: string): string {
    if (!this.originals.size || !body.includes('file:')) return body
    return JSON.stringify(JSON.parse(body, (key, value) => {
      if ((key === 'uri' || key === 'targetUri') && typeof value === 'string' && value.startsWith('file:')) {
        try { return this.originals.get(fileURLToPath(value)) ?? value } catch { return value }
      }
      return value
    }))
  }
}

export interface JavaSession {
  documents: JavaDocuments
  folders: Map<string, string>
  nextFolder: number
  settings: object
  autoImport: boolean
  dispose(): void
}

/** Eclipse still names the Java 8 execution environment JavaSE-1.8. */
export function javaEnvironment(version: string | null): string | null {
  const release = version?.match(/(?:1\.)?\d+/)?.[0]
  if (!release) return null
  return 'JavaSE-' + (/^[6-8]$/.test(release) ? '1.' : '') + release
}

export async function javaServer(settings: Settings, env: NodeJS.ProcessEnv, start: boolean) {
  const folder = settings.javaServerPath.trim() || env.JDTLS_HOME || path.join(cache, version)
  const jar = await launcher(folder)
  if (!jar) return { missing: 'Eclipse JDT LS' } as const
  const home = await runtime(settings, env)
  if (!home) return { missing: 'Java 25' } as const
  const file = executable(home)
  if (!start) return { file, args: [jar], env }
  const course = await findJdk(settings.javaHome, env)
  const environment = javaEnvironment(course.version)
  await fs.mkdir(cache, { recursive: true })
  const work = await fs.mkdtemp(path.join(cache, 'session-'))
  const dispose = () => { void fs.rm(work, { recursive: true, force: true, maxRetries: 3 }).catch(() => undefined) }
  try {
    // Equinox writes lock and cache files beside config.ini. Keep them private to this window.
    const configuration = path.join(work, 'config')
    await fs.mkdir(configuration)
    await fs.copyFile(path.join(folder, config, 'config.ini'), path.join(configuration, 'config.ini'))
    const session: JavaSession = {
      documents: new JavaDocuments(work), folders: new Map(), nextFolder: 1, autoImport: settings.autoImport, dispose,
      settings: { java: {
        project: { sourcePaths: ['.'], referencedLibraries: settings.javaClasspath.split(path.delimiter).filter(Boolean) },
        configuration: {
          updateBuildConfiguration: 'disabled',
          runtimes: environment && course.path ? [{ name: environment, path: course.path, default: true }] : []
        },
        import: { maven: { enabled: false }, gradle: { enabled: false } },
        autobuild: { enabled: false }, signatureHelp: { enabled: true }, format: { enabled: true }
      } }
    }
    return {
      file, env: { ...env, JAVA_HOME: home }, session,
      args: [
        '-Declipse.application=org.eclipse.jdt.ls.core.id1', '-Dosgi.bundles.defaultStartLevel=4',
        '-Declipse.product=org.eclipse.jdt.ls.core.product', '-Djava.import.generatesMetadataFilesAtProjectRoot=false',
        '-Xms96m', '-Xmx768m', '--add-modules=ALL-SYSTEM', '--add-opens', 'java.base/java.util=ALL-UNNAMED',
        '--add-opens', 'java.base/java.lang=ALL-UNNAMED', '-jar', jar, '-configuration', configuration, '-data', path.join(work, 'data')
      ]
    }
  } catch (error) {
    dispose()
    throw error
  }
}

/** Each course exercise is its own workspace folder, even if the assignments use identical names. */
export function javaFolder(root: string, uri: unknown, text?: unknown): string | null {
  if (typeof uri !== 'string') return null
  try {
    const relative = path.relative(root, fileURLToPath(uri)).split(path.sep).join('/')
    if (relative === '..' || relative.startsWith('../') || path.isAbsolute(relative)) return null
    const folder = typeof text === 'string' ? javaRoot(relative, javaSource(text).packageName) : relative
    return pathToFileURL(path.join(root, folder)).href
  } catch {
    return null
  }
}

/** CodeMirror applies snippets and extra edits through mutually exclusive paths. */
export function javaCompletions(body: string, autoImport: boolean): string {
  if (!body.includes('additionalTextEdits')) return body
  type Item = { additionalTextEdits?: unknown[]; insertTextFormat?: number; insertText?: string; textEditText?: string; textEdit?: { newText: string } }
  const response = JSON.parse(body) as { result?: Item[] | { items?: Item[] } }
  const items = Array.isArray(response.result) ? response.result : response.result?.items
  if (!Array.isArray(items)) return body
  for (const item of items) {
    if (!item.additionalTextEdits?.length) continue
    if (!autoImport) delete item.additionalTextEdits
    else if (!/\$(?:\d|\{)/.test(item.textEdit?.newText ?? item.textEditText ?? item.insertText ?? '')) item.insertTextFormat = 1
  }
  return JSON.stringify(response)
}
