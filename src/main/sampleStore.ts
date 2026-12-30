import { parseProfile } from '../shared/cppProfiles'
import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { isValidName } from '../shared/paths'
import { MAX_SET_BYTES, parseSampleSet, sampleLanguageOfFile } from '../shared/samples'
import type { SampleRequest, StoredSamples } from '../shared/samples'
import { readRegular } from './sampleFiles'

export function parseSampleRequest(raw: unknown): SampleRequest {
  if (!raw || typeof raw !== 'object') throw new Error('SAMPLES_INVALID')
  const { token, path, set } = raw as Partial<SampleRequest>
  if (typeof token !== 'string' || !token || token.length > 128 || typeof path !== 'string') {
    throw new Error('SAMPLES_INVALID')
  }
  const checked = parseSampleSet(set)
  if (!checked.cases.length) throw new Error('SAMPLES_INVALID')
  const cppProfile = parseProfile(path, (raw as SampleRequest).cppProfile)
  return { token, path, set: checked, ...(cppProfile && { cppProfile }) }
}

/** Follow the chosen root itself, but no links on the way to a source or its samples. */
export async function sampleSource(root: string, source: unknown): Promise<string> {
  if (typeof source !== 'string') throw new Error('SAMPLES_SOURCE')
  if (!sampleLanguageOfFile(source)) throw new Error('SAMPLES_SOURCE')
  const parts = source.split('/')
  if (!parts.every(isValidName)) throw new Error('SAMPLES_SOURCE')
  try {
    let file = await fs.realpath(root)
    for (const [index, part] of parts.entries()) {
      file = path.join(file, part)
      const stat = await fs.lstat(file)
      if (!(index === parts.length - 1 ? stat.isFile() : stat.isDirectory())) throw new Error('SAMPLES_SOURCE')
    }
    return file
  } catch {
    throw new Error('SAMPLES_SOURCE')
  }
}

function revision(bytes: Buffer): string {
  return createHash('sha256').update(bytes).digest('hex')
}

/** Read at most the announced size plus one byte, even if a file grows while being read. */
async function readSet(file: string): Promise<{ stored: StoredSamples; mode: number } | null> {
  const entry = await fs.lstat(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code === 'ENOENT') return null
    throw error
  })
  if (!entry) return null
  if (entry.size > MAX_SET_BYTES) throw new Error('SAMPLES_INVALID')
  const bytes = await readRegular(file, entry, MAX_SET_BYTES)
  if (!bytes) throw new Error('SAMPLES_INVALID')
  try {
    const set = parseSampleSet(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes)))
    return { stored: { set, revision: revision(bytes) }, mode: entry.mode & 0o777 }
  } catch {
    throw new Error('SAMPLES_INVALID')
  }
}

export async function loadSamples(root: string, source: unknown): Promise<StoredSamples> {
  const file = (await sampleSource(root, source)) + '.samples.json'
  return (await readSet(file))?.stored ?? { set: null, revision: null }
}

// Two windows must not both check the same revision and then replace one another's work.
const saving = new Set<string>()

export async function saveSamples(root: string, source: unknown, raw: unknown, expected: unknown): Promise<StoredSamples> {
  if (expected !== null && (typeof expected !== 'string' || !/^[a-f0-9]{64}$/.test(expected))) throw new Error('SAMPLES_INVALID')
  const set = parseSampleSet(raw)
  // The samples are also edited by hand. Keep a previously valid set writable
  // even if the extra indentation would take it past the on-disk limit.
  const pretty = Buffer.from(JSON.stringify(set, null, 2) + '\n')
  const bytes = pretty.length <= MAX_SET_BYTES ? pretty : Buffer.from(JSON.stringify(set) + '\n')
  const file = (await sampleSource(root, source)) + '.samples.json'
  const key = process.platform === 'linux' ? file : file.normalize('NFC').toLowerCase()
  if (saving.has(key)) throw new Error('SAMPLES_CONFLICT')
  saving.add(key)
  try {
    if (expected === null) {
      // Only create. Even a broken link or an unrelated file with this name must survive.
      await fs.writeFile(file, bytes, { flag: 'wx', mode: 0o600 }).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'EEXIST') throw new Error('SAMPLES_CONFLICT')
        throw error
      })
    } else {
      const temp = path.join(path.dirname(file), randomUUID() + '.stemma-tmp')
      const handle = await fs.open(temp, 'wx', 0o600)
      try {
        try {
          await handle.writeFile(bytes)
          const current = await readSet(file)
          if (!current || current.stored.revision !== expected) throw new Error('SAMPLES_CONFLICT')
          await handle.chmod(current.mode)
        } finally {
          await handle.close()
        }
        await fs.rename(temp, file)
      } catch (error) {
        await fs.rm(temp, { force: true })
        throw error
      }
    }
    return { set, revision: revision(bytes) }
  } finally {
    saving.delete(key)
  }
}
