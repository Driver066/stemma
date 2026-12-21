import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { checkSample, prepareSample, SampleLimitError } from '../../src/main/sampleFiles'
import { compareText } from '../../src/shared/sampleCompare'
import { MAX_SAMPLE_BYTES, MAX_SAMPLE_FILES } from '../../src/shared/samples'
import type { SampleCase } from '../../src/shared/samples'

describe('comparing sample text', () => {
  it('allows one final line ending but preserves spaces, extra blank lines and required empty output', () => {
    expect(compareText('a\rb', 'a\r\nb\n').verdict).toBe('pass')
    expect(compareText('a\n', 'a').verdict).toBe('pass')
    expect(compareText('', '').verdict).toBe('pass')
    expect(compareText('', '\n').verdict).toBe('different')
    expect(compareText('\n', '').verdict).toBe('different')
    expect(compareText('a', 'a\n\n').verdict).toBe('different')
    expect(compareText('a\n', 'a\n\n')).toMatchObject({ verdict: 'different', line: 2, column: 1 })
    expect(compareText('a\n', 'a\nb')).toMatchObject({ verdict: 'different', line: 2, column: 1 })
    expect(compareText('a b', 'a  b', 1)).toMatchObject({ verdict: 'different', line: 1, column: 3 })
    expect(compareText('a b', 'a b ')).toMatchObject({ verdict: 'different', line: 1, column: 4 })
  })

  it('reports the first differing Unicode character, accounting for aligned numbers of unequal width', () => {
    expect(compareText('a\n🟢1.0 23', 'a\r\n🟢1 24', 0)).toMatchObject({
      verdict: 'different', line: 2, column: 5, expectedColumn: 7
    })
    expect(compareText('🟡', '🟢')).toMatchObject({ line: 1, column: 1 })
    expect(compareText('ok\nnew', 'ok')).toMatchObject({ line: 1, column: 3 })
    expect(compareText('ab', 'abc')).toMatchObject({ line: 1, column: 3 })
  })

  it('applies absolute tolerance to complete numeric tokens, without rounding distinct integers together', () => {
    expect(compareText('答案 = +.50, -2.1E2', '答案 = 0.5, -210', 0).verdict).toBe('pass')
    expect(compareText('1', '1.1', 0.1).verdict).toBe('pass')
    expect(compareText('1', '1.10001', 0.1).verdict).toBe('different')
    expect(compareText('9007199254740992', '9007199254740993', 0.1).verdict).toBe('different')
    expect(compareText('1e-9000', '0', 0).verdict).toBe('different')
    expect(compareText('x1 = 2', 'x2 = 2', 10).verdict).toBe('different')
    expect(compareText('a: 1', 'b: 1', 10).verdict).toBe('different')
    expect(compareText('1,2', '1 2', 10).verdict).toBe('different')
    expect(compareText('1', '1.0').verdict).toBe('different')
  })
})

describe('sample work directories', () => {
  let root: string
  let dir: string
  let sample: SampleCase

  beforeEach(async () => {
    root = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), 'sample-files-'))
    dir = path.join(root, 'case')
    await fs.mkdir(dir)
    sample = { id: 'one', name: 'One', stdin: '', stdout: null, inputs: [], outputs: [] }
  })

  afterEach(async () => {
    await fs.rm(root, { recursive: true, force: true })
  })

  it('prepares nested inputs, reports file changes and checks stdout separately', async () => {
    sample.stdout = 'ok'
    sample.tolerance = 0.1
    sample.inputs = [
      { path: '组/data.in', content: '2 3' },
      { path: '组/log', content: 'before' },
      { path: 'counter', content: '0' },
      { path: 'delete.me', content: 'temp' }
    ]
    sample.outputs = [
      { path: 'sum.txt', content: '5' },
      { path: 'counter', content: '1' },
      { path: '组/data.in', content: '2 3' },
      { path: 'missing.txt', content: 'abc' },
      { path: 'empty', existsOnly: true, content: '' }
    ]
    await prepareSample(dir, sample)
    expect(await fs.readFile(path.join(dir, '组/data.in'), 'utf8')).toBe('2 3')
    await fs.writeFile(path.join(dir, 'sum.txt'), '5.05\r\n')
    await fs.writeFile(path.join(dir, 'counter'), '2')
    await fs.writeFile(path.join(dir, 'empty'), '')
    await fs.writeFile(path.join(dir, 'extra'), 'hello')
    await fs.writeFile(path.join(dir, '组/log'), 'after')
    await fs.unlink(path.join(dir, 'delete.me'))
    expect(await checkSample(dir, sample, 'ok\n')).toMatchObject([
      { path: null, verdict: 'pass' },
      { path: 'sum.txt', change: 'created', verdict: 'pass' },
      { path: 'counter', change: 'modified', verdict: 'different', actual: '2', expected: '1', line: 1, column: 1 },
      { path: '组/data.in', change: 'unchanged', verdict: 'pass' },
      { path: 'missing.txt', change: 'missing', verdict: 'missing', expected: 'abc' },
      { path: 'empty', change: 'created', verdict: 'pass' },
      { path: 'delete.me', change: 'deleted', verdict: 'info' },
      { path: 'extra', change: 'created', verdict: 'info', actual: 'hello' },
      { path: '组/log', change: 'modified', verdict: 'info', actual: 'after' }
    ])
    sample.strictFiles = true
    const checks = await checkSample(dir, sample, 'ok')
    expect(checks.filter((check) => check.verdict === 'unexpected').map((check) => check.path)).toEqual(['delete.me', 'extra', '组/log'])
  })

  it('can check only files, skipping stdout and untouched inputs', async () => {
    sample.inputs = [{ path: 'in', content: '1' }, { path: 'remove', content: 'old' }]
    sample.outputs = [{ path: 'remove', content: 'expected' }]
    await prepareSample(dir, sample)
    await fs.unlink(path.join(dir, 'remove'))
    expect(await checkSample(dir, sample, 'log')).toMatchObject([{ path: 'remove', verdict: 'missing', change: 'deleted' }])
  })

  it('compares binary files byte-for-byte and never decodes invalid UTF-8 as a matching replacement character', async () => {
    const binary = { path: 'data.bin', binary: true, content: Buffer.from([0xff, 0x00]).toString('base64') }
    sample.inputs = [binary]
    sample.outputs = [binary, { path: 'text', content: '\uFFFD' }]
    await prepareSample(dir, sample)
    await fs.writeFile(path.join(dir, 'text'), Buffer.from([0xff]))
    expect(await checkSample(dir, sample, '')).toEqual([
      { path: 'data.bin', change: 'unchanged', verdict: 'pass', binary: true },
      { path: 'text', change: 'created', verdict: 'different', binary: true }
    ])
    await fs.writeFile(path.join(dir, 'data.bin'), Buffer.from([0xff, 0x01]))
    expect((await checkSample(dir, sample, ''))[0]).toMatchObject({ verdict: 'different', binary: true })
  })

  it('rejects escaping paths and refuses to create or read files through links', async () => {
    const outside = path.join(root, 'outside')
    await fs.mkdir(outside)
    sample.inputs = [{ path: '../outside/file', content: 'x' }]
    await expect(prepareSample(dir, sample)).rejects.toThrow()
    await fs.symlink(outside, path.join(dir, 'linked'), 'junction')
    sample.inputs = [{ path: 'linked/file', content: 'x' }]
    await expect(prepareSample(dir, sample)).rejects.toThrow()
    expect(await fs.readdir(outside)).toEqual([])
    await fs.writeFile(path.join(outside, 'file'), 'private')
    await fs.link(path.join(outside, 'file'), path.join(dir, 'hard'))
    sample.inputs = []
    sample.outputs = [{ path: 'hard', content: '', existsOnly: true }]
    expect(await checkSample(dir, sample, '')).toEqual([
      { path: 'hard', change: 'unsafe', verdict: 'unsafe' },
      { path: 'linked', change: 'unsafe', verdict: 'unsafe' }
    ])
  })

  it('refuses a replacement link for the entire working directory', async () => {
    const moved = path.join(root, 'moved')
    await fs.rename(dir, moved)
    await fs.symlink(moved, dir, 'junction')
    await expect(checkSample(dir, sample, '')).rejects.toThrow()
  })

  it('never reports a pass for a prefix of a large or unbounded result', async () => {
    sample.outputs = [{ path: 'large', content: '', existsOnly: true }]
    await fs.writeFile(path.join(dir, 'large'), Buffer.alloc(MAX_SAMPLE_BYTES + 1))
    await expect(checkSample(dir, sample, '')).rejects.toThrow(SampleLimitError)
    await fs.unlink(path.join(dir, 'large'))
    await Promise.all(Array.from({ length: 2 * MAX_SAMPLE_FILES + 1 }, (_, i) => fs.writeFile(path.join(dir, String(i)), '')))
    await expect(checkSample(dir, sample, '')).rejects.toThrow(SampleLimitError)
  })
})
