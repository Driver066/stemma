import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { loadSamples, parseSampleRequest, sampleSource, saveSamples } from '../../src/main/sampleStore'
import { MAX_SET_BYTES } from '../../src/shared/samples'
import type { SampleSet } from '../../src/shared/samples'

const source = '作业 1/count.py'
const set: SampleSet = {
  version: 1,
  cases: [{
    id: 'first', name: 'Three lines', stdin: 'one\ntwo\nthree\n', stdout: null,
    inputs: [{ path: 'data.in', content: '输入' }], outputs: [{ path: 'count.txt', content: '3' }]
  }],
  timeoutMs: 5000
}
let base: string
let root: string
let file: string

beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-samples-'))
  root = path.join(base, 'homework')
  file = path.join(root, source + '.samples.json')
  await fs.mkdir(path.dirname(file), { recursive: true })
  await fs.writeFile(path.join(root, source), 'print("source")')
})

afterEach(async () => {
  await fs.rm(base, { recursive: true, force: true })
})

describe('sample sets beside a source file', () => {
  it('reads without writing, saves explicitly, and can save a set with no cases', async () => {
    expect(await loadSamples(root, source)).toEqual({ set: null, revision: null })
    await expect(fs.stat(file)).rejects.toMatchObject({ code: 'ENOENT' })
    const saved = await saveSamples(root, source, set, null)
    expect(saved.revision).toBeTruthy()
    expect(await fs.readFile(file, 'utf8')).toBe(JSON.stringify(set, null, 2) + '\n')
    expect(await loadSamples(root, source)).toEqual(saved)
    const empty = await saveSamples(root, source, { ...set, cases: [] }, saved.revision)
    expect(empty.revision).not.toBe(saved.revision)
    expect(await loadSamples(root, source)).toEqual(empty)
    expect(await fs.readFile(path.join(root, source), 'utf8')).toBe('print("source")')
  })

  it('keeps a near-limit set readable when indentation alone would exceed the limit', async () => {
    const cases = Array.from({ length: 8 }, (_, i) => ({ ...set.cases[0], id: String(i), stdin: '' }))
    const large = { ...set, cases }
    const size = MAX_SET_BYTES - Buffer.byteLength(JSON.stringify(large)) - 1
    for (const [i, item] of cases.entries()) item.stdin = 'x'.repeat(Math.floor((size + i) / cases.length))
    await saveSamples(root, source, large, null)
    expect((await fs.stat(file)).size).toBe(MAX_SET_BYTES)
    expect((await loadSamples(root, source)).set).toEqual(large)
  })

  it('keeps files that already exist, have been edited or deleted', async () => {
    const initial = await saveSamples(root, source, set, null)
    const edited = { ...set, timeoutMs: 6000 }
    await expect(saveSamples(root, source, edited, null)).rejects.toThrow('SAMPLES_CONFLICT')
    await fs.writeFile(file, JSON.stringify(edited) + '\n')
    await expect(saveSamples(root, source, set, initial.revision)).rejects.toThrow('SAMPLES_CONFLICT')
    expect((await loadSamples(root, source)).set).toEqual(edited)
    await fs.unlink(file)
    await expect(saveSamples(root, source, set, initial.revision)).rejects.toThrow('SAMPLES_CONFLICT')
    expect(await fs.readdir(path.dirname(file))).toEqual(['count.py'])
  })

  it('commits at most one of two simultaneous updates to the same revision', async () => {
    const { revision } = await saveSamples(root, source, set, null)
    const writes = await Promise.allSettled([800, 900].map((timeoutMs) =>
      saveSamples(root, source, { ...set, timeoutMs }, revision)
    ))
    expect(writes.filter((entry) => entry.status === 'fulfilled')).toHaveLength(1)
    expect([800, 900]).toContain((await loadSamples(root, source)).set?.timeoutMs)
  })

  it('rejects malformed, oversized and unrelated data without replacing anything', async () => {
    for (const text of ['not JSON', '{"something":"else"}', 'a'.repeat(MAX_SET_BYTES + 1)]) {
      await fs.writeFile(file, text)
      await expect(loadSamples(root, source)).rejects.toThrow('SAMPLES_INVALID')
      await expect(saveSamples(root, source, set, null)).rejects.toThrow('SAMPLES_CONFLICT')
      expect(await fs.readFile(file, 'utf8')).toBe(text)
    }
    await expect(saveSamples(root, source, { ...set, version: 2 }, null)).rejects.toThrow('SAMPLES_INVALID')
    await expect(saveSamples(root, source, set, undefined)).rejects.toThrow('SAMPLES_INVALID')
  })

  it('only accepts existing Python, Java, C and C++ files within the chosen workspace', async () => {
    await fs.writeFile(path.join(base, 'outside.py'), 'outside')
    await fs.mkdir(path.join(root, 'folder.py'))
    await fs.writeFile(path.join(root, 'note.md'), 'not a program')
    await fs.writeFile(path.join(root, 'steps.jsh'), 'int x = 0;')
    for (const name of [null, 'steps.jsh', 'folder.py', 'note.md', '../outside.py', 'absent.c', path.join(root, source), '作业 1/../作业 1/count.py']) {
      await expect(sampleSource(root, name)).rejects.toThrow('SAMPLES_SOURCE')
    }
    for (const name of ['main.c', 'main.cc', 'main.cpp', 'main.cxx', 'Main.java']) {
      await fs.writeFile(path.join(root, name), 'int main() {}')
      expect(await sampleSource(root, name)).toBe(path.join(await fs.realpath(root), name))
    }
  })

  it('leaves links to sources, directories or other files untouched', async () => {
    const other = path.join(base, 'other.py')
    await fs.writeFile(other, JSON.stringify(set))
    // Directory junctions are available on Windows even without file symlink privileges.
    const windows = process.platform === 'win32'
    await fs.symlink(windows ? base : other, path.join(root, 'alias.py'), windows ? 'junction' : 'file')
    await fs.symlink(base, path.join(root, 'alias'), 'junction')
    await expect(sampleSource(root, 'alias.py')).rejects.toThrow('SAMPLES_SOURCE')
    await expect(sampleSource(root, 'alias/other.py')).rejects.toThrow('SAMPLES_SOURCE')
    const { revision } = await saveSamples(root, source, set, null)
    await fs.unlink(file)
    await fs.symlink(windows ? base : other, file, windows ? 'junction' : 'file')
    await expect(loadSamples(root, source)).rejects.toThrow('SAMPLES_INVALID')
    await expect(saveSamples(root, source, set, revision)).rejects.toThrow('SAMPLES_INVALID')
    await fs.rm(file, { recursive: true })
    await fs.link(other, file)
    await expect(loadSamples(root, source)).rejects.toThrow('SAMPLES_INVALID')
    expect(await fs.readFile(other, 'utf8')).toBe(JSON.stringify(set))
  })
})

it('checks the case list and token before dispatching an IPC run', () => {
  const request = { path: source, token: 'a1', set }
  expect(parseSampleRequest(request)).toEqual(request)
  for (const invalid of [null, { ...request, token: '' }, { ...request, set: { ...set, cases: [] } }, { ...request, token: 'a'.repeat(129) }]) {
    expect(() => parseSampleRequest(invalid)).toThrow('SAMPLES_INVALID')
  }
})
