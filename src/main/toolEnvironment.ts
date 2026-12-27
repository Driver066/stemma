import { existsSync } from 'node:fs'
import path from 'node:path'
import type { Settings } from '../shared/settings'
import { findJdk } from './jdk'
import { joinPaths, locate } from './runner'

type CompilerSettings = Pick<Settings, 'cCompiler' | 'cppCompiler'>
type ShellSettings = CompilerSettings & Pick<Settings, 'pythonPath' | 'javaHome' | 'javaServerPath'>

export interface SelectedCompilers {
  c: string | null
  cpp: string | null
}

/** Resolve explicit settings against the original PATH, before giving any tool priority. */
async function selected(command: string, searchPath: string): Promise<string | null> {
  const wanted = command.trim()
  if (!wanted) return null
  const file = await locate(wanted, searchPath)
  return file && path.isAbsolute(file) ? file : null
}

export async function selectedCompilers(settings: CompilerSettings, searchPath: string): Promise<SelectedCompilers> {
  const [c, cpp] = await Promise.all([selected(settings.cCompiler, searchPath), selected(settings.cppCompiler, searchPath)])
  return { c, cpp }
}

/** A fresh shell gets its own environment. Never change the app's PATH or a running terminal. */
export async function terminalEnvironment(settings: ShellSettings, source: NodeJS.ProcessEnv) {
  const env = { ...source }
  const windows = process.platform === 'win32'
  const pathKey = windows ? Object.keys(env).find((key) => key.toUpperCase() === 'PATH') ?? 'PATH' : 'PATH'
  const searchPath = env[pathKey] ?? ''
  const [python, { c, cpp }, jdk] = await Promise.all([
    selected(settings.pythonPath, searchPath),
    selectedCompilers(settings, searchPath),
    settings.javaHome.trim() ? findJdk(settings.javaHome, env) : null
  ])
  const dirs: string[] = []
  if (python) {
    // Keep the venv path even when its python is a symlink to the base interpreter.
    const dir = path.dirname(python)
    const prefix = windows && path.basename(dir).toLowerCase() !== 'scripts' ? dir : path.dirname(dir)
    dirs.push(dir)
    delete env.PYTHONHOME
    delete env.VIRTUAL_ENV
    if (existsSync(path.join(prefix, 'pyvenv.cfg'))) env.VIRTUAL_ENV = prefix
    if (windows && dir === prefix) {
      for (const extra of [path.join(prefix, 'Scripts'), path.join(prefix, 'Library', 'bin')]) {
        if (existsSync(extra)) dirs.push(extra)
      }
    }
  }
  if (cpp) {
    env.CXX = cpp
    dirs.push(path.dirname(cpp))
  }
  if (c) {
    env.CC = c
    dirs.push(path.dirname(c))
  }
  if (jdk?.path) {
    env.JAVA_HOME = jdk.path
    dirs.push(path.join(jdk.path, 'bin'))
  }
  const server = settings.javaServerPath.trim()
  if (path.isAbsolute(server) && existsSync(server)) env.JDTLS_HOME = server
  if (dirs.length) {
    // Windows commonly spells it Path. Do not send two different values to the PTY.
    if (pathKey !== 'PATH') delete env[pathKey]
    env.PATH = joinPaths(dirs, searchPath)
  }
  return { env, toolPath: joinPaths(dirs) }
}
