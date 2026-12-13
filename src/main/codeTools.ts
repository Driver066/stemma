import { execFile, spawn } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { PythonChoice } from '../shared/languageMenu'
import type { FormatResult } from '../shared/api'
import type { Settings } from '../shared/settings'
import { environment, locate, versionOf } from './runner'

/**
 * Helpers behind the language menus: finding the Pythons on this computer,
 * formatting code with the formatter the user has, and opening the
 * documentation of TeX packages.
 */

const isWindows = process.platform === 'win32'

/** The Python program inside an environment folder, such as a conda environment or a venv. */
function pythonIn(dir: string): string {
  return isWindows ? path.join(dir, 'python.exe') : path.join(dir, 'bin', 'python')
}

function venvPython(dir: string): string {
  return isWindows ? path.join(dir, 'Scripts', 'python.exe') : path.join(dir, 'bin', 'python')
}

async function exists(file: string): Promise<boolean> {
  try {
    return (await fs.stat(file)).isFile()
  } catch {
    return false
  }
}

async function subfolders(dir: string): Promise<string[]> {
  try {
    const entries = await fs.readdir(dir, { withFileTypes: true })
    return entries.filter((entry) => entry.isDirectory() && !entry.name.startsWith('.')).map((entry) => path.join(dir, entry.name))
  } catch {
    return []
  }
}

/** The conda environments that conda itself knows of, if conda is there. */
function condaEnvironments(env: NodeJS.ProcessEnv, conda: string): Promise<string[]> {
  return new Promise((resolve) => {
    execFile(conda, ['env', 'list', '--json'], { timeout: 8000, env, encoding: 'utf8' }, (error, stdout) => {
      if (error) {
        resolve([])
        return
      }
      try {
        const parsed = JSON.parse(stdout) as { envs?: unknown }
        resolve(Array.isArray(parsed.envs) ? parsed.envs.filter((dir): dir is string => typeof dir === 'string') : [])
      } catch {
        resolve([])
      }
    })
  })
}

/** Folders where conda is often installed, for when it is not on the PATH. */
function condaRoots(): string[] {
  const home = os.homedir()
  const names = ['miniconda3', 'anaconda3', 'miniforge3', 'mambaforge', 'micromamba', 'opt/miniconda3', 'opt/anaconda3']
  return [
    ...names.map((name) => path.join(home, name)),
    '/opt/miniconda3',
    '/opt/anaconda3',
    '/opt/homebrew/Caskroom/miniconda/base',
    '/opt/homebrew/Caskroom/miniforge/base',
    '/usr/local/Caskroom/miniconda/base'
  ]
}

/** What kind of Python a path is, for its label: a conda environment, a venv, pyenv. */
function describeOrigin(file: string, condaDirs: Map<string, string>, workspace: string | null): string | null {
  if (workspace && file.startsWith(workspace + path.sep)) {
    return `venv: ${path.relative(workspace, file).split(path.sep)[0]}`
  }
  // The longest folder first, so that an environment wins over the conda it is in.
  for (const [dir, name] of [...condaDirs].sort(([a], [b]) => b.length - a.length)) {
    const rest = file.startsWith(dir + path.sep) ? file.slice(dir.length + 1) : null
    if (rest !== null && (isWindows ? !rest.includes(path.sep) : rest.startsWith(`bin${path.sep}`))) return `conda: ${name}`
  }
  const pyenv = /[\\/]\.pyenv[\\/]versions[\\/]([^\\/]+)[\\/]/.exec(file)
  if (pyenv) return `pyenv: ${pyenv[1]}`
  return null
}

/**
 * The Pythons on this computer: those on the PATH of the login shell, the
 * conda environments, pyenv's versions, and a virtual environment in the
 * open folder. The same Python reached by two paths is listed once.
 */
export async function findPythons(workspace: string | null): Promise<PythonChoice[]> {
  const env = await environment()
  const searchPath = env.PATH ?? ''
  const candidates: string[] = []

  for (const dir of searchPath.split(path.delimiter)) {
    if (!dir) continue
    for (const name of isWindows ? ['python.exe'] : ['python3', 'python']) {
      candidates.push(path.join(dir, name))
    }
  }

  const condaDirs = new Map<string, string>()
  const conda = (await locate('conda', searchPath)) ?? (await locate('mamba', searchPath))
  const known = conda ? await condaEnvironments(env, conda) : []
  const roots = new Set<string>()
  for (const dir of known) {
    roots.add(path.basename(path.dirname(dir)) === 'envs' ? path.dirname(path.dirname(dir)) : dir)
  }
  for (const root of condaRoots()) if (await exists(pythonIn(root))) roots.add(root)
  for (const root of roots) {
    condaDirs.set(root, 'base')
    for (const dir of await subfolders(path.join(root, 'envs'))) condaDirs.set(dir, path.basename(dir))
  }
  for (const dir of known) if (!condaDirs.has(dir)) condaDirs.set(dir, path.basename(dir))
  for (const dir of condaDirs.keys()) candidates.push(pythonIn(dir))

  for (const dir of await subfolders(path.join(os.homedir(), '.pyenv', 'versions'))) candidates.push(pythonIn(dir))
  if (workspace) {
    for (const name of ['.venv', 'venv', 'env']) candidates.push(venvPython(path.join(workspace, name)))
  }

  const seen = new Set<string>()
  const found: { path: string; real: string }[] = []
  for (const candidate of candidates) {
    if (seen.has(candidate) || !(await exists(candidate))) continue
    seen.add(candidate)
    // A venv's python links to the one it was made from, but runs with the venv's packages.
    const venv = workspace !== null && candidate.startsWith(workspace + path.sep)
    const real = venv ? candidate : await fs.realpath(candidate).catch(() => candidate)
    if (found.some((other) => other.real === real)) continue
    found.push({ path: candidate, real })
  }

  const choices = await Promise.all(
    found.slice(0, 30).map(async ({ path: file }) => {
      const version = await versionOf(file, env)
      // macOS has a /usr/bin/python3 that only offers to install the developer tools.
      if (!version) return null
      const origin = describeOrigin(file, condaDirs, workspace)
      const shown = file.startsWith(os.homedir()) ? `~${file.slice(os.homedir().length)}` : file
      return { path: file, label: [version, origin, shown].filter(Boolean).join('  ·  ') }
    })
  )
  return choices.filter((choice): choice is PythonChoice => choice !== null)
}

// ---------------------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------------------

interface Formatter {
  /** Shown when none is found. */
  name: string
  command: string
  args: (file: string) => string[]
}

function formattersFor(language: 'python' | 'cpp', settings: Settings): Formatter[] {
  if (language === 'cpp') {
    return [{ name: 'clang-format', command: 'clang-format', args: (file) => [`--assume-filename=${file}`] }]
  }
  const python = settings.pythonPath.trim()
  const all: Formatter[] = [
    { name: 'ruff', command: 'ruff', args: (file) => ['format', '--stdin-filename', file, '-'] },
    { name: 'black', command: 'black', args: (file) => ['-q', '--stdin-filename', file, '-'] },
    // Installed in the chosen Python, though not on the PATH.
    ...(python
      ? [
          { name: 'ruff', command: python, args: (file: string) => ['-m', 'ruff', 'format', '--stdin-filename', file, '-'] },
          { name: 'black', command: python, args: (file: string) => ['-m', 'black', '-q', '--stdin-filename', file, '-'] }
        ]
      : [])
  ]
  const chosen = settings.pythonFormatter
  return chosen === 'auto' ? all : all.filter((formatter) => formatter.name === chosen)
}

function runWithInput(
  file: string,
  args: string[],
  input: string,
  options: { cwd: string; env: NodeJS.ProcessEnv }
): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, args, { cwd: options.cwd, env: options.env, windowsHide: true })
    const stdout: Buffer[] = []
    const stderr: Buffer[] = []
    const timer = setTimeout(() => child.kill(), 20_000)
    child.stdout.on('data', (chunk: Buffer) => stdout.push(chunk))
    child.stderr.on('data', (chunk: Buffer) => stderr.push(chunk))
    child.on('error', (error) => {
      clearTimeout(timer)
      reject(error)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      resolve({ code, stdout: Buffer.concat(stdout).toString('utf8'), stderr: Buffer.concat(stderr).toString('utf8') })
    })
    child.stdin.on('error', () => undefined)
    child.stdin.end(input, 'utf8')
  })
}

/**
 * Formats code with the first formatter found: ruff or black for Python,
 * clang-format for C++. `file` is the absolute path of the file the code
 * is from, which formatters read their settings by.
 */
export async function formatCode(
  language: 'python' | 'cpp',
  text: string,
  file: string,
  settings: Settings
): Promise<FormatResult> {
  const env = await environment()
  const formatters = formattersFor(language, settings)
  for (const formatter of formatters) {
    const command = await locate(formatter.command, env.PATH ?? '')
    if (!command) continue
    let result
    try {
      result = await runWithInput(command, formatter.args(file), text, { cwd: path.dirname(file), env })
    } catch {
      continue
    }
    // `python -m black` without black installed says "No module named".
    if (/No module named/.test(result.stderr)) continue
    if (result.code === 0) return { ok: true, text: result.stdout, tool: formatter.name }
    return { ok: false, tool: formatter.name, message: result.stderr.trim() || `exit code ${result.code}` }
  }
  const names = [...new Set(formatters.map((formatter) => formatter.name))]
  return { ok: false, tool: null, message: names.join(' / ') }
}

// ---------------------------------------------------------------------------
// TeX documentation
// ---------------------------------------------------------------------------

/**
 * Opens the documentation of a TeX package, or of a topic such as
 * `symbols-a4`, with texdoc, which comes with TeX Live and opens it in the
 * PDF reader. Resolves to false if texdoc is not there or knows nothing of it.
 */
export async function openTexdoc(name: string): Promise<boolean> {
  if (!/^[\w.+-]{1,80}$/.test(name)) return false
  const env = await environment()
  const texdoc = await locate('texdoc', env.PATH ?? '')
  if (!texdoc) return false
  return new Promise((resolve) => {
    execFile(texdoc, [name], { timeout: 15_000, env, encoding: 'utf8' }, (error, _stdout, stderr) => {
      resolve(!error && !/Sorry, no documentation found/i.test(stderr ?? ''))
    })
  })
}
