import { runLanguageOfFile } from './run'

/** JShell scripts are interactive snippets, not Java entry classes. */
export function sampleLanguageOfFile(path: string): 'python' | 'c' | 'cpp' | 'java' | null {
  const language = runLanguageOfFile(path)
  if (language === 'java') return /\.java$/i.test(path) ? language : null
  return language === 'python' || language === 'c' || language === 'cpp' ? language : null
}

/** Assignment samples are data. Opening a set never runs a program. */
export interface SampleFile {
  path: string
  /** UTF-8 text, or base64 when binary is set. */
  content: string
  binary?: boolean
}

export interface ExpectedFile extends SampleFile {
  /** Require the path to exist, ignoring its contents. */
  existsOnly?: boolean
}

export interface SampleCase {
  id: string
  name: string
  stdin: string
  /** null skips the check. An empty string requires empty stdout. */
  stdout: string | null
  inputs: SampleFile[]
  outputs: ExpectedFile[]
  /** Absolute error allowed for numeric tokens. Omit for a text comparison. */
  tolerance?: number
  strictFiles?: boolean
}

export interface SampleSet {
  version: 1
  cases: SampleCase[]
  timeoutMs: number
}

export interface SampleRequest {
  cppProfile?: import('./cppProfiles').CppProfile
  path: string
  set: SampleSet
  /** Identifies this run to the window and to Stop. */
  token: string
}

export type FileChange = 'created' | 'modified' | 'deleted' | 'unchanged' | 'missing' | 'unsafe'
export interface SampleCheck {
  /** null means stdout. */
  path: string | null
  change?: FileChange
  verdict: 'pass' | 'different' | 'missing' | 'unexpected' | 'unsafe' | 'info'
  /** Omitted when checking only existence, absent, or binary. */
  expected?: string
  actual?: string
  binary?: boolean
  /** First differing position, one-based. */
  line?: number
  column?: number
  expectedColumn?: number
}

export type SampleStatus = 'passed' | 'failed' | 'error' | 'timeout' | 'stopped' | 'compile' | 'limit'
export interface SampleResult {
  id: string
  status: SampleStatus
  ms: number
  code: number | null
  stdout: string
  stderr: string
  checks: SampleCheck[]
}
export type SampleEvent =
  | { token: string; kind: 'compiling' }
  | { token: string; kind: 'compiled'; log: string }
  | { token: string; kind: 'running'; id: string }
  | { token: string; kind: 'result'; result: SampleResult }

export interface StoredSamples {
  set: SampleSet | null
  revision: string | null
}

/** Limits apply on both sides of IPC, including files a user opens with a project. */
export const MAX_CASES = 50
export const MAX_SAMPLE_BYTES = 256 * 1024
export const MAX_SET_BYTES = 2 * 1024 * 1024
export const MAX_SAMPLE_FILES = 32
export const DEFAULT_TIMEOUT = 5000

export const MIN_TIMEOUT = 100
export const MAX_TIMEOUT = 60_000

/** Portable regular-file names, relative to the sample's working directory. */
export function isSamplePath(value: string): boolean {
  if (!value || value.length > 200 || /[\x00-\x1f<>:"\\|?*]/.test(value)) return false
  const parts = value.split('/')
  return parts.length <= 12 && parts.every((part) =>
    part.length > 0 && !/[ .]$/.test(part) &&
    !/^(?:con|prn|aux|nul|conin\$|conout\$|com[0-9¹²³]|lpt[0-9¹²³]) *(?:\.|$)/i.test(part)
  )
}

export type SampleProblem = 'invalid' | 'path' | 'duplicate' | 'size' | 'time' | 'tolerance' | 'name'

export class SampleDataError extends Error {
  constructor(readonly reason: SampleProblem, readonly index?: number) {
    super('SAMPLES_INVALID')
  }
}

const encoder = new TextEncoder()
const bytes = (s: string): number => encoder.encode(s).length

function object(value: unknown, keys: string[]): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).some((k) => !keys.includes(k))) {
    throw new SampleDataError('invalid')
  }
  return value as Record<string, unknown>
}

function content(value: unknown, index: number, binary = false): string {
  if (typeof value !== 'string') throw new SampleDataError('invalid', index)
  if (value.length > MAX_SAMPLE_BYTES * 2) throw new SampleDataError('size', index)
  if (binary && (value.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(value))) throw new SampleDataError('invalid', index)
  const size = binary ? value.length * 3 / 4 - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0) : bytes(value)
  if (size > MAX_SAMPLE_BYTES) throw new SampleDataError('size', index)
  return value
}

/** Reject ambiguous entries rather than silently using the last file with a given name. */
function parseFiles(list: unknown, output: boolean, index: number): ExpectedFile[] {
  if (!Array.isArray(list)) throw new SampleDataError('invalid', index)
  if (list.length > MAX_SAMPLE_FILES) throw new SampleDataError('size', index)
  const seen = new Set<string>()
  return Array.from(list, (raw) => {
    const file = object(raw, output ? ['path', 'content', 'binary', 'existsOnly'] : ['path', 'content', 'binary'])
    if (typeof file.path !== 'string' || !isSamplePath(file.path)) throw new SampleDataError('path', index)
    const name = file.path.normalize('NFC').toLowerCase()
    if (seen.has(name)) throw new SampleDataError('duplicate', index)
    seen.add(name)
    for (const flag of [file.binary, file.existsOnly]) {
      if (flag !== undefined && typeof flag !== 'boolean') throw new SampleDataError('invalid', index)
    }
    return {
      path: file.path, content: content(file.content, index, file.binary === true),
      ...(file.binary ? { binary: true } : {}), ...(file.existsOnly ? { existsOnly: true } : {})
    }
  })
}

/** Validate at the IPC boundary too. A set can come from an untrusted project. */
export function parseSampleSet(raw: unknown): SampleSet {
  const data = object(raw, ['version', 'cases', 'timeoutMs'])
  if (data.version !== 1 || !Array.isArray(data.cases)) throw new SampleDataError('invalid')
  if (data.cases.length > MAX_CASES) throw new SampleDataError('size')
  if (typeof data.timeoutMs !== 'number' || !Number.isInteger(data.timeoutMs) || data.timeoutMs < MIN_TIMEOUT || data.timeoutMs > MAX_TIMEOUT) {
    throw new SampleDataError('time')
  }
  const ids = new Set<string>()
  let size = 0
  const cases = Array.from(data.cases, (value, index): SampleCase => {
    const c = object(value, ['id', 'name', 'stdin', 'stdout', 'inputs', 'outputs', 'tolerance', 'strictFiles'])
    if (typeof c.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(c.id) || ids.has(c.id)) throw new SampleDataError('invalid', index)
    ids.add(c.id)
    if (typeof c.name !== 'string' || !c.name.trim() || c.name.length > 100 || /[\x00-\x1f]/.test(c.name)) {
      throw new SampleDataError('name', index)
    }
    if (c.tolerance !== undefined && (typeof c.tolerance !== 'number' || !Number.isFinite(c.tolerance) || c.tolerance < 0)) {
      throw new SampleDataError('tolerance', index)
    }
    if (c.strictFiles !== undefined && typeof c.strictFiles !== 'boolean') throw new SampleDataError('invalid', index)
    const inputs = parseFiles(c.inputs, false, index)
    const outputs = parseFiles(c.outputs, true, index)
    // An input may also be checked after execution. Reject case-only spellings and file/directory conflicts.
    const paths = new Map<string, string>()
    for (const { path } of [...inputs, ...outputs]) {
      const key = path.normalize('NFC').toLowerCase()
      if (paths.has(key) && paths.get(key) !== path) throw new SampleDataError('duplicate', index)
      paths.set(key, path)
    }
    for (const path of paths.keys()) {
      const parts = path.split('/')
      while (parts.pop() && parts.length) {
        if (paths.has(parts.join('/'))) throw new SampleDataError('duplicate', index)
      }
    }
    const sample = {
      id: c.id, name: c.name, stdin: content(c.stdin, index),
      stdout: c.stdout === null ? null : content(c.stdout, index),
      inputs, outputs, ...(c.tolerance !== undefined ? { tolerance: c.tolerance } : {}),
      ...(c.strictFiles ? { strictFiles: true } : {})
    }
    size += bytes(JSON.stringify(sample))
    if (size > MAX_SET_BYTES) throw new SampleDataError('size', index)
    return sample
  })
  const set: SampleSet = { version: 1, cases, timeoutMs: data.timeoutMs }
  if (bytes(JSON.stringify(set)) + 1 > MAX_SET_BYTES) throw new SampleDataError('size')
  return set
}
