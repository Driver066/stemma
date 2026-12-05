import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { RunLanguage, ToolChoice } from '../shared/run'
import { environment, versionOf } from './runner'

/**
 * Every Python, C compiler or C++ compiler on the computer that the
 * settings can offer: those on the PATH, under any version suffix, and for
 * Python the conda and pyenv environments and a virtual environment in the
 * open folder.
 */

const isWindows = process.platform === 'win32'

const NAMES: Record<RunLanguage, RegExp> = {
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

/** Pythons that live in environments: conda's, pyenv's, and a virtual environment in the open folder. */
async function environments(root: string | null): Promise<{ path: string; label: string }[]> {
  const found: { path: string; label: string }[] = []
  if (root) {
    for (const name of ['.venv', 'venv', 'env']) {
      const python = pythonIn(isWindows ? path.join(root, name, 'Scripts') : path.join(root, name))
      if (await exists(python)) found.push({ path: python, label: `venv: ${name}` })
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
  const candidates = [
    ...(language === 'python' ? await environments(root) : []),
    ...(await onPath(language, env.PATH ?? ''))
  ]
  // The same program can be on the PATH under several names, such as python3 and python3.12.
  const byReal = new Map<string, { path: string; label?: string; aliases: string[] }>()
  for (const candidate of candidates) {
    const real = await realPath(candidate.path)
    const known = byReal.get(real)
    if (known) {
      if (!known.aliases.includes(candidate.path) && known.path !== candidate.path) known.aliases.push(candidate.path)
      continue
    }
    if (byReal.size >= MAX_CHOICES) continue
    byReal.set(real, { ...candidate, aliases: [] })
  }
  const answered = await Promise.all(
    [...byReal.values()].map(async (candidate) => ({ ...candidate, version: await versionOf(candidate.path, env) }))
  )
  return answered.filter((choice): choice is ToolChoice => choice.version !== null)
}
