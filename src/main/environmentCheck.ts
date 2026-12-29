import { execFile } from 'node:child_process'
import { ENVIRONMENT_ITEMS, PYTHON_PACKAGES } from '../shared/environment'
import type { EnvironmentItem, EnvironmentReport, EnvironmentStatus } from '../shared/environment'
import type { Settings } from '../shared/settings'
import { nativeLanguage } from '../shared/nativeKernel'
import { nativeRuntime, listSpecs } from './kernels'
import { findServer } from './languageServers'
import { findTexEngine, findTexTool } from './latex'
import { environment, findTools, locate } from './runner'

/**
 * Looks for what each item of the environment check needs, with the
 * current settings: the Python, compilers and LaTeX they choose, and the
 * Python packages that Python has.
 */

/** Prints the version of each package named, or null for one that cannot be imported. */
const PACKAGE_VERSIONS = String.raw`
import importlib, json, sys
found = {}
for name in sys.argv[1:]:
    try:
        module = importlib.import_module(name)
        found[name] = str(getattr(module, "__version__", "") or "?")
    except Exception:
        found[name] = None
print(json.dumps(found))
`

/** The versions of `packages` in the Python at `python`; null for those it lacks. */
export function packageVersions(python: string, packages: string[], env: NodeJS.ProcessEnv): Promise<Record<string, string | null>> {
  return new Promise((resolve) => {
    execFile(python, ['-c', PACKAGE_VERSIONS, ...packages], { env, timeout: 30_000, encoding: 'utf8', windowsHide: true }, (error, stdout) => {
      const none = Object.fromEntries(packages.map((name) => [name, null]))
      if (error) return resolve(none)
      try {
        const parsed = JSON.parse(stdout.trim().split('\n').pop() ?? '{}') as Record<string, unknown>
        resolve(Object.fromEntries(packages.map((name) => [name, typeof parsed[name] === 'string' ? (parsed[name] as string) : null])))
      } catch {
        resolve(none)
      }
    })
  })
}

function status(id: EnvironmentItem, path: string | null, version: string | null, missing: string[] = []): EnvironmentStatus {
  return { id, found: path !== null && missing.length === 0, path, version, missing }
}

async function probe(command: string, args: string[], env: NodeJS.ProcessEnv): Promise<string | null> {
  return new Promise((resolve) => {
    execFile(command, args, { env, timeout: 5000, encoding: 'utf8', windowsHide: true }, (error, out, err) =>
      resolve(error ? null : ((out || err).trim().split('\n')[0] || null)))
  })
}

async function formatter(id: 'clangFormat' | 'ruff' | 'black', python: string | null, env: NodeJS.ProcessEnv): Promise<EnvironmentStatus> {
  const command = await locate(id === 'clangFormat' ? 'clang-format' : id, env.PATH ?? '')
  const version = command && await probe(command, ['--version'], env)
  if (version) return status(id, command, version)
  if (id !== 'clangFormat' && python) {
    const module = await probe(python, ['-m', id, '--version'], env)
    if (module) return status(id, python, module)
  }
  return status(id, null, null)
}

/** Probe only the requested formatter. Entering a cell should not launch a full environment check. */
export async function hasFormatter(language: 'python' | 'cpp', settings: Settings): Promise<boolean> {
  const env = await environment()
  if (language === 'cpp') return (await formatter('clangFormat', null, env)).found
  const python = settings.pythonPath.trim() || null
  for (const id of ['ruff', 'black'] as const) {
    if (settings.pythonFormatter !== 'auto' && settings.pythonFormatter !== id) continue
    if ((await formatter(id, python, env)).found) return true
  }
  return false
}

export async function checkEnvironment(settings: Settings): Promise<EnvironmentReport> {
  const [tools, tex, engine, clangd, jdt, env] = await Promise.all([
    findTools(settings, true),
    findTexTool(settings),
    settings.texTool === 'latexmk' ? findTexEngine(settings) : Promise.resolve(null),
    findServer('cpp').catch(() => null),
    findServer('java', settings).catch(() => null),
    environment()
  ])
  const python = tools.python.path
  const [ruff, black, clangFormat, pyright] = await Promise.all([
    formatter('ruff', settings.pythonPath.trim() ? python : null, env),
    formatter('black', settings.pythonPath.trim() ? python : null, env),
    formatter('clangFormat', null, env),
    findServer('python').catch(() => null)
  ])
  const runtime = await nativeRuntime(settings, env)
  const specs = runtime ? await listSpecs(runtime.program, runtime.env) : []
  const consoleVersion = runtime ? (await packageVersions(runtime.program, ['jupyter_console'], runtime.env)).jupyter_console : null
  const wanted = Object.values(PYTHON_PACKAGES).flat()
  const versions = python ? await packageVersions(python, wanted, env) : null

  const items = ENVIRONMENT_ITEMS.map((id): EnvironmentStatus => {
    const packages = PYTHON_PACKAGES[id]
    if (packages) {
      const installedPackages = []
      const missing = []
      for (const name of packages) {
        const version = versions?.[name]
        if (version == null) missing.push(name)
        else installedPackages.push({ name, version })
      }
      return { ...status(id, python, null, missing), installedPackages }
    }
    switch (id) {
      case 'python':
        return status(id, python, tools.python.version)
      case 'ruff': return ruff
      case 'black': return black
      case 'clangFormat': return clangFormat
      case 'pyright': return status(id, pyright, null)
      case 'javaNotebook': {
        const { path, version } = tools.java
        return status(id, path, version, Number(version?.match(/\d+/)?.[0] ?? 0) >= 17 ? [] : ['JDK 17+'])
      }
      case 'jdt':
        return status(id, jdt, null)
      case 'java':
        return status(id, tools.java.path, tools.java.version)
      case 'nativeConsole':
        return status(id, runtime?.program ?? null, consoleVersion, consoleVersion ? [] : ['jupyter_console'])
      case 'cNotebook':
      case 'cppNotebook': {
        const language = id === 'cNotebook' ? 'c' : 'cpp'
        const installed = specs.filter((spec) => nativeLanguage(spec.language, spec.name) === language)
        return status(id, installed.length ? runtime?.program ?? null : null, installed.map((s) => s.display).join(', '))
      }
      case 'cpp':
        return status(id, tools.cpp.path, tools.cpp.version)
      case 'c':
        return status(id, tools.c.path, tools.c.version)
      case 'latex': {
        // latexmk runs a TeX engine, which has to be there too.
        const missing = tex.path && settings.texTool === 'latexmk' && !engine ? [settings.texEngine] : []
        const item = status(id, tex.path, tex.version, missing)
        return tex.versionError === undefined ? item : { ...item, found: false, versionError: tex.versionError }
      }
      case 'clangd':
        return status(id, clangd, null)
      default:
        return status(id, null, null)
    }
  })
  return { platform: process.platform, python, texTool: settings.texTool, items }
}
