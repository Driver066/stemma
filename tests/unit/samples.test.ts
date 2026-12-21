import { describe, expect, it } from 'vitest'
import { isSamplePath, MAX_SAMPLE_BYTES, parseSampleSet, SampleDataError } from '../../src/shared/samples'
import type { SampleCase, SampleSet } from '../../src/shared/samples'

const sample: SampleCase = { id: 'a', name: 'A', stdin: '', stdout: null, inputs: [], outputs: [] }
const set: SampleSet = { version: 1, cases: [sample], timeoutMs: 5000 }
const parse = (changes: Partial<SampleCase>) => parseSampleSet({ ...set, cases: [{ ...sample, ...changes }] })
const file = (path: string) => ({ path, content: '' })

describe('assignment sample data', () => {
  it('rejects absolute, escaping, ambiguous and non-portable paths', () => {
    for (const name of ['/tmp/answer', '../file', 'in/../out', 'a/.', './a', 'A//B', 'a\\b', 'C:/out', 'NUL.txt',
      'nul .txt', 'com1', 'foo/lpt2.dat', 'xx:ads', 'foo.', 'x\0y', 'a/'.repeat(12) + 'b']) {
      expect(isSamplePath(name), name).toBe(false)
    }
    expect(isSamplePath('输入 1/数字.txt')).toBe(true)
  })

  it('allows checking a preloaded file after it was changed, but disallows collisions', () => {
    expect(parse({ inputs: [file('a')], outputs: [{ ...file('a'), content: 'yes' }] }).cases).toHaveLength(1)
    expect(() => parse({ inputs: [file('a'), file('A')] })).toThrow(SampleDataError)
    expect(() => parse({ inputs: [file('a')], outputs: [file('a/b')] })).toThrow(SampleDataError)
    expect(() => parse({ outputs: [file('a/b'), file('a')] })).toThrow(SampleDataError)
    expect(() => parse({ inputs: [file('e\u0301')], outputs: [file('é')] })).toThrow(SampleDataError)
  })

  it('enforces limits in bytes, validates binary contents and distinguishes empty from unchecked', () => {
    expect(parse({ stdout: '' }).cases[0].stdout).toBe('')
    expect(parse({}).cases[0].stdout).toBeNull()
    expect(() => parse({ stdin: '你'.repeat(MAX_SAMPLE_BYTES / 2) })).toThrow(SampleDataError)
    const full = Buffer.alloc(MAX_SAMPLE_BYTES).toString('base64')
    expect(parse({ inputs: [{ path: 'a', binary: true, content: full }] }).cases[0].inputs[0].content).toBe(full)
    for (const content of ['AB', '=xx=', '&&&&', 'a'.repeat(full.length + 4)]) {
      expect(() => parse({ outputs: [{ path: 'a', binary: true, content }] })).toThrow(SampleDataError)
    }
  })

  it('rejects malformed, ambiguous or oversized sets, including sparse IPC arrays', () => {
    for (const cases of [[sample, sample], new Array(1), [{ ...sample, inputs: new Array(2) }],
      Array.from({ length: 51 }, (_, i) => ({ ...sample, id: String(i) })),
      Array.from({ length: 9 }, (_, i) => ({ ...sample, id: String(i), stdin: 'a'.repeat(MAX_SAMPLE_BYTES) }))]) {
      expect(() => parseSampleSet({ ...set, cases })).toThrow(SampleDataError)
    }
    for (const timeoutMs of [-1, 0, 99, 100.1, 60001, NaN]) {
      expect(() => parseSampleSet({ ...set, timeoutMs })).toThrow(SampleDataError)
    }
    expect(() => parse({ tolerance: Infinity })).toThrow(SampleDataError)
    expect(() => parse({ name: '  ' })).toThrow(SampleDataError)
    expect(() => parseSampleSet({ ...set, version: 2 })).toThrow(SampleDataError)
    expect(() => parseSampleSet({ ...set, other: true })).toThrow(SampleDataError)
  })
})
