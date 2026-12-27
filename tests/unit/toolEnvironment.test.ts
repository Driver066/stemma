import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { terminalEnvironment } from '../../src/main/toolEnvironment'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

const windows = process.platform === 'win32'
let root: string

beforeEach(() => {
  // Match fs.promises.realpath in findJdk, including Windows' long name for RUNNER~1.
  root = realpathSync.native(mkdtempSync(path.join(os.tmpdir(), 'stemma tools-')))
})

afterEach(() => rmSync(root, { recursive: true, force: true }))

function program(dir: string, name: string): string {
  mkdirSync(dir, { recursive: true })
  const file = path.join(dir, name + (windows ? '.exe' : ''))
  writeFileSync(file, '', { mode: 0o755 })
  return file
}

it('prefers the selected venv, compiler directories and JDK only in new shells', async () => {
  const pythonRoot = path.join(root, 'course env')
  const scripts = path.join(pythonRoot, windows ? 'Scripts' : 'bin')
  const pythonPath = program(scripts, 'python')
  writeFileSync(path.join(pythonRoot, 'pyvenv.cfg'), 'home = /base')
  const cpp = path.join(root, 'cpp')
  const cppCompiler = program(cpp, 'g++')
  const cc = path.join(root, 'c')
  const cCompiler = program(cc, 'gcc')
  const javaHome = path.join(root, 'jdk')
  const javaBin = path.join(javaHome, 'bin')
  program(javaBin, 'javac')
  program(javaBin, 'java')
  writeFileSync(path.join(javaHome, 'release'), 'JAVA_VERSION="25"')
  const pathKey = windows ? 'Path' : 'PATH'
  const source = { [pathKey]: root, VIRTUAL_ENV: 'old', PYTHONHOME: 'old', JAVA_HOME: 'old', KEEP: 'yes' }
  const settings = { ...DEFAULT_SETTINGS, pythonPath, cCompiler, cppCompiler, javaHome }
  const { env, toolPath } = await terminalEnvironment(settings, source)
  expect(toolPath.split(path.delimiter)).toEqual([scripts, cpp, cc, javaBin])
  expect(env).toMatchObject({ CC: cCompiler, CXX: cppCompiler, VIRTUAL_ENV: pythonRoot, JAVA_HOME: javaHome, KEEP: 'yes' })
  expect(env.PYTHONHOME).toBeUndefined()
  expect(env.PATH?.split(path.delimiter)).toEqual([scripts, cpp, cc, javaBin, root])
  expect(Object.keys(env).filter((key) => key.toUpperCase() === 'PATH')).toEqual(['PATH'])
  expect(await terminalEnvironment(DEFAULT_SETTINGS, source)).toEqual({ env: source, toolPath: '' })
  expect(source[pathKey]).toBe(root)
  expect(source.VIRTUAL_ENV).toBe('old')
})

it('resolves commands on the original PATH and deduplicates a shared compiler folder', async () => {
  const dir = path.join(root, 'bin')
  const cc = program(dir, 'gcc')
  const cpp = program(dir, 'g++')
  const source = { PATH: [root, dir].join(path.delimiter) }
  const { env, toolPath } = await terminalEnvironment({ ...DEFAULT_SETTINGS, cCompiler: 'gcc', cppCompiler: 'g++' }, source)
  expect(toolPath).toBe(dir)
  expect(env).toMatchObject({ CC: cc, CXX: cpp, PATH: [dir, root].join(path.delimiter) })
})

it('does not add nonexistent tools or their parent directories to PATH', async () => {
  const missing = path.join(root, 'missing')
  const env = { PATH: root, JAVA_HOME: 'old', CC: 'cc' }
  expect(await terminalEnvironment({
    ...DEFAULT_SETTINGS, pythonPath: missing, cppCompiler: missing, cCompiler: missing, javaHome: missing
  }, env)).toEqual({ env, toolPath: '' })
})
