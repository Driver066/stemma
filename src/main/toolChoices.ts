import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { RunLanguage, ToolChoice } from '../shared/run'
import { jdks } from './jdk'
import { environment, versionOf } from './runner'

/**
 * Every Python, C compiler or C++ compiler on the computer that the
 * settings can offer: those on the PATH, under any version suffix, and for
 * Python the conda and pyenv environments and a virtual environment in the
 * open folder.
 */

const isWindows = process.platform === 'win32'

const NAMES: Record<RunLanguage, RegExp> = {
  java: /^javac$/,
  python: /^python(?:3(?:\.\d+)?)?$/,
  cpp: /^(?:clang\+\+|g\+\+|c\+\+)(?:-\d+(?:\.\d+)*)?$/,
  c: /^(?:clang|gcc|cc)(?:-\d+(?:\.\d+)*)?$/
}

/** Where conda is usually installed, under the home folder or for everyone. */
const CONDA_ROOTS = [
  '~/miniconda3',
  '~/anaconda3',
  '~/miniforge3',
  '~/mambaforge',
  '~/opt/miniconda3',
  '~/opt/anaconda3',
  '~/micromamba',
  '/opt/miniconda3',
  '/opt/anaconda3',
  '/opt/homebrew/Caskroom/miniconda/base',
  '/opt/homebrew/Caskroom/miniforge/base',
  '/usr/local/Caskroom/miniconda/base',
  '/usr/local/miniconda3',
  '/usr/local/anaconda3',
  ...(isWindows ? ['C:/ProgramData/miniconda3', 'C:/ProgramData/anaconda3', 'C:/ProgramData/Miniconda3', 'C:/ProgramData/Anaconda3'] : [])
]

/** At most this many are asked their version, so that a crowded PATH cannot hold up the settings. */
const MAX_CHOICES = 40

/**
 * Versions are asked this many at a time, each given this long to answer.
 * Started all at once on a busy computer, the first start of a Python can
 * take longer than a single question would be given, and the Python in use
 * then went missing from the list.
 */
const VERSION_ASKS = 4
const VERSION_TIMEOUT_MS = 15_000

function home(file: string): string {
  return file.startsWith('~/') ? path.join(os.homedir(), file.slice(2)) : file
}

async function exists(file: string): Promise<boolean> {
  try {
    return (await fs.stat(file)).isFile()
  } catch {
    return false
  }
}

async function folders(dir: string): Promise<string[]> {
  try {
    return (await fs.readdir(dir, { withFileTypes: true })).filter((entry) => entry.isDirectory()).map((entry) => entry.name)
  } catch {
    return []
  }
}

/** The Python of an environment folder. */
function pythonIn(env: string): string {
  return isWindows ? path.join(env, 'python.exe') : path.join(env, 'bin', 'python')
}

/** The programs named for `language` in each folder of the PATH, in its order. */
async function onPath(language: RunLanguage, searchPath: string): Promise<{ path: string }[]> {
  const found: { path: string }[] = []
  for (const dir of searchPath.split(path.delimiter)) {
    if (!dir) continue
    let names: string[]
    try {
      names = await fs.readdir(dir)
    } catch {
      continue
    }
    for (const name of names.sort()) {
      const bare = isWindows ? name.replace(/\.exe$/i, '') : name
      if (isWindows && bare === name) continue
      if (NAMES[language].test(bare)) found.push({ path: path.join(dir, name) })
    }
  }
  return found
}

interface Candidate {
  path: string
  label?: string
  /** For a program of the open folder: what its folder says its version is, as it is not run to ask. */
  version?: string
}

/** The folder of the virtual environment a Python belongs to, which holds pyvenv.cfg; null for none. */
async function venvOf(python: string): Promise<string | null> {
  const folder = path.dirname(path.dirname(python))
  return (await exists(path.join(folder, 'pyvenv.cfg'))) ? folder : null
}

/** The Python version a virtual environment's pyvenv.cfg gives, or an empty string. */
async function venvVersion(folder: string): Promise<string> {
  try {
    const text = await fs.readFile(path.join(folder, 'pyvenv.cfg'), 'utf8')
    const version = /^\s*(?:version|version_info)\s*=\s*([\w.+-]+)/m.exec(text)?.[1]
    return version ? `Python ${version}` : ''
  } catch {
    return ''
  }
}

/** Pythons that live in environments: conda's, pyenv's, and a virtual environment in the open folder. */
async function environments(root: string | null): Promise<Candidate[]> {
  const found: Candidate[] = []
  if (root) {
    for (const name of ['.venv', 'venv', 'env']) {
      const folder = path.join(root, name)
      const python = pythonIn(isWindows ? path.join(folder, 'Scripts') : folder)
      // A file of the open folder, which could be anything a downloaded
      // project put there: it is listed, but not run until it is chosen.
      if (await exists(python)) found.push({ path: python, label: `venv: ${name}`, version: await venvVersion(folder) })
    }
  }
  for (const condaRoot of CONDA_ROOTS.map(home)) {
    const base = pythonIn(condaRoot)
    if (!(await exists(base))) continue
    found.push({ path: base, label: 'conda: base' })
    for (const env of (await folders(path.join(condaRoot, 'envs'))).sort()) {
      const python = pythonIn(path.join(condaRoot, 'envs', env))
      if (await exists(python)) found.push({ path: python, label: `conda: ${env}` })
    }
  }
  const pyenv = home('~/.pyenv/versions')
  for (const version of (await folders(pyenv)).sort()) {
    const python = pythonIn(path.join(pyenv, version))
    if (await exists(python)) found.push({ path: python, label: `pyenv: ${version}` })
  }
  return found
}

async function realPath(file: string): Promise<string> {
  try {
    return await fs.realpath(file)
  } catch {
    return file
  }
}

/**
 * The installations of `language` that can be chosen in the settings, each
 * once, with what it says its version is. One that does not answer, such
 * as the stand-in for Python that macOS has before its developer tools are
 * installed, is left out.
 */
export async function toolChoices(language: RunLanguage, root: string | null): Promise<ToolChoice[]> {
  const env = await environment()
  if (language === 'java') return jdks(env)
  const candidates = [
    ...(language === 'python' ? await environments(root) : []),
    ...(await onPath(language, env.PATH ?? ''))
  ]
  // The same program can be on the PATH under several names, such as python3 and python3.12.
  // A virtual environment's Python is a link to another one, but runs with
  // its own packages, so it is one choice of its own.
  const byReal = new Map<string, Candidate & { aliases: string[] }>()
  for (const candidate of candidates) {
    const venv = language === 'python' ? await venvOf(candidate.path) : null
    const real = venv !== null ? `venv:${await realPath(venv)}` : await realPath(candidate.path)
    const known = byReal.get(real)
    if (known) {
      if (!known.aliases.includes(candidate.path) && known.path !== candidate.path) known.aliases.push(candidate.path)
      continue
    }
    if (byReal.size >= MAX_CHOICES) continue
    byReal.set(real, { ...candidate, aliases: [] })
  }
  const asking = [...byReal.values()]
  const answered: (Omit<Candidate, 'version'> & { aliases: string[]; version: string | null })[] = []
  let next = 0
  const ask = async (): Promise<void> => {
    while (next < asking.length) {
      const index = next++
      const candidate = asking[index]
      answered[index] = { ...candidate, version: candidate.version ?? (await versionOf(candidate.path, env, VERSION_TIMEOUT_MS)) }
    }
  }
  await Promise.all(Array.from({ length: Math.min(VERSION_ASKS, asking.length) }, ask))
  return answered.filter((choice): choice is ToolChoice => choice.version !== null)
}
