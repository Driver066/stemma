import { isUtf8 } from 'node:buffer'
import { constants, promises as fs } from 'node:fs'
import type { Stats } from 'node:fs'
import path from 'node:path'
import { compareText } from '../shared/sampleCompare'
import { isSamplePath, MAX_SAMPLE_BYTES, MAX_SAMPLE_FILES, MAX_SET_BYTES } from '../shared/samples'
import type { ExpectedFile, FileChange, SampleCase, SampleCheck, SampleFile } from '../shared/samples'

export class SampleLimitError extends Error {}

/** The run gets its own canonical directory. Refuse a replacement link, even to another case. */
async function regularDirectory(dir: string): Promise<boolean> {
  return (await fs.lstat(dir)).isDirectory() && path.relative(dir, await fs.realpath(dir)) === ''
}

function bytes(file: SampleFile): Buffer {
  return Buffer.from(file.content, file.binary ? 'base64' : 'utf8')
}

/** Preload only the supplied data, before any of the student's code runs. */
export async function prepareSample(dir: string, sample: SampleCase): Promise<void> {
  if (!(await regularDirectory(dir))) throw new Error('Invalid sample directory')
  for (const input of sample.inputs) {
    if (!isSamplePath(input.path)) throw new Error('Invalid input file name')
    let parent = dir
    for (const part of input.path.split('/').slice(0, -1)) {
      parent = path.join(parent, part)
      try {
        await fs.mkdir(parent)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || !(await regularDirectory(parent))) throw error
      }
    }
    await fs.writeFile(path.join(dir, input.path), bytes(input), { flag: 'wx' })
  }
}

/**
 * Never open links, devices, FIFOs or sockets. Check the opened descriptor too:
 * an entry could have changed since listing. A bounded read prevents a growing
 * file or a misleading size from exhausting memory or passing on a prefix.
 */
export async function readRegular(file: string, stat: Stats, maxBytes = MAX_SAMPLE_BYTES): Promise<Buffer | null> {
  if (!stat.isFile() || stat.nlink !== 1 || path.relative(file, await fs.realpath(file)) !== '') return null
  if (stat.size > maxBytes) throw new SampleLimitError()
  const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0))
  try {
    const opened = await handle.stat()
    if (!opened.isFile() || opened.nlink !== 1 || opened.ino !== stat.ino || opened.dev !== stat.dev) return null
    const data = Buffer.alloc(stat.size + 1)
    let offset = 0
    while (offset < data.length) {
      const { bytesRead } = await handle.read(data, offset, data.length - offset, offset)
      if (!bytesRead) break
      offset += bytesRead
    }
    return offset === stat.size ? data.subarray(0, offset) : null
  } finally {
    await handle.close()
  }
}

// macOS may enumerate the decomposed spelling of an input or expected file.
const key = (name: string): string => name.normalize('NFC')

/** Null denotes a path that could not safely be checked. Do not silently skip it. */
async function collect(dir: string): Promise<Map<string, Buffer | null>> {
  const files = new Map<string, Buffer | null>()
  let count = 0
  let total = 0
  const visit = async (folder: string, parent: string, depth: number): Promise<void> => {
    if (depth > 12) throw new SampleLimitError()
    if (!(await regularDirectory(folder))) throw new Error('Invalid sample directory')
    for await (const entry of await fs.opendir(folder)) {
      // Allow a full set of inputs and another of generated files, including nested folders.
      if (++count > 2 * MAX_SAMPLE_FILES * 12) throw new SampleLimitError()
      const name = key(parent + entry.name)
      if (!isSamplePath(name) || files.has(name)) {
        files.set(name, null)
      } else {
        const absolute = path.join(folder, entry.name)
        const stat = await fs.lstat(absolute)
        if (stat.isDirectory()) {
          await visit(absolute, name + '/', depth + 1)
          continue
        }
        const data = await readRegular(absolute, stat)
        total += data?.length ?? 0
        files.set(name, data)
      }
      if (files.size > 2 * MAX_SAMPLE_FILES || total > MAX_SET_BYTES) throw new SampleLimitError()
    }
  }
  await visit(dir, '', 1)
  return files
}

function compareFile(file: ExpectedFile, data: Buffer | undefined, tolerance?: number): Omit<SampleCheck, 'path'> {
  if (!data) {
    return file.binary || file.existsOnly ? { verdict: 'missing' } : { verdict: 'missing', expected: file.content }
  }
  if (file.existsOnly) return { verdict: 'pass' }
  if (file.binary) return { binary: true, verdict: data.equals(bytes(file)) ? 'pass' : 'different' }
  if (!isUtf8(data)) return { binary: true, verdict: 'different' }
  return compareText(file.content, data.toString('utf8'), tolerance)
}

/** Declared checks appear in the same order as in the editor, followed by the other changes. */
export async function checkSample(dir: string, sample: SampleCase, stdout: string): Promise<SampleCheck[]> {
  const checks: SampleCheck[] = []
  if (sample.stdout !== null) checks.push({ path: null, ...compareText(sample.stdout, stdout, sample.tolerance) })

  const files = await collect(dir)
  const before = new Map(sample.inputs.map((f) => [key(f.path), f]))
  const expected = new Map(sample.outputs.map((f) => [key(f.path), f]))
  const others = new Set([...before.keys(), ...files.keys()])
  for (const name of expected.keys()) others.delete(name)
  for (const name of [...expected.keys(), ...Array.from(others).sort()]) {
    const data = files.get(name)
    if (data === null) {
      checks.push({ path: name, change: 'unsafe', verdict: 'unsafe' })
      continue
    }
    const input = before.get(name)
    const change: FileChange = !data
      ? input ? 'deleted' : 'missing'
      : !input ? 'created' : data.equals(bytes(input)) ? 'unchanged' : 'modified'
    const output = expected.get(name)
    if (output) {
      checks.push({ path: name, change, ...compareFile(output, data, sample.tolerance) })
    } else if (change !== 'unchanged') {
      const verdict = sample.strictFiles ? 'unexpected' : 'info'
      const preview = !data ? {} : isUtf8(data) && !data.includes(0) ? { actual: data.toString('utf8') } : { binary: true }
      checks.push({ path: name, change, verdict, ...preview })
    }
  }
  return checks
}
