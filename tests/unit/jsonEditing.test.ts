import { foldable } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { describe, expect, it, vi } from 'vitest'
import { formatJson, jsonDiagnostics, jsonPathAt } from '../../src/renderer/src/editor/jsonEditing'
import { languageSupport } from '../../src/renderer/src/editor/languages'

vi.mock('../../src/renderer/src/i18n', () => ({ getLocale: () => 'en' }))

describe.each(['json', 'jsonc'])('editing %s', extension => {
  async function read(doc: string) {
    return EditorState.create({ doc, extensions: await languageSupport('text', 'config.' + extension) })
  }

  it('tracks keys, indices, nested arrays and duplicate names without searching the text', async () => {
    const doc = '{"cases":[{"name":1},{"name":2,"name":[[42]]}]}'
    const state = await read(doc)
    expect(jsonPathAt(state, doc.indexOf('42'))).toEqual([
      { label: 'cases', from: 1 },
      { label: '[1]', index: 1, from: doc.indexOf('{"name":2') },
      { label: 'name', from: doc.lastIndexOf('"name"') },
      { label: '[0]', index: 0, from: doc.indexOf('[42') },
      { label: '[0]', index: 0, from: doc.indexOf('42') }
    ])
    expect(jsonPathAt(state, doc.indexOf('name')).map(c => c.label)).toEqual(['cases', '[0]', 'name'])
    expect(jsonPathAt(state, doc.indexOf('1') + 1).map(c => c.label)).toEqual(['cases', '[0]', 'name'])
    expect(jsonPathAt(state, 0)).toEqual([])
  })

  it('keeps the active field at the end of a line with or without a trailing comma', async () => {
    const state = await read('{\n  "first": 1,\n  "last": 2\n}')
    expect(jsonPathAt(state, state.doc.line(2).to).map(c => c.label)).toEqual(['first'])
    expect(jsonPathAt(state, state.doc.line(3).to).map(c => c.label)).toEqual(['last'])
  })

  it('recognizes escaped keys, key-like strings and commas in strings', async () => {
    const state = await read('["a,b",\n  {"na\\u006de":"x",\n    "":0}]')
    expect(jsonPathAt(state, state.doc.line(3).from).map(c => c.label)).toEqual(['[1]', '""'])
    expect(jsonPathAt(state, state.doc.line(2).from + 5).map(c => c.label)).toEqual(['[1]', 'name'])
  })

  it('counts neighbours in nested arrays independently when the parent was already visited', async () => {
    const state = await read('[[1],[2,3]]')
    expect(jsonPathAt(state, 5).map(c => c.label)).toEqual(['[1]'])
    expect(jsonPathAt(state, 6).map(c => c.label)).toEqual(['[1]', '[0]'])
    expect(jsonPathAt(state, 8).map(c => c.label)).toEqual(['[1]', '[1]'])
  })

  it('provides foldable object and array ranges', async () => {
    const state = await read('{\n  "names": [\n    "A", "B"\n  ]\n}')
    for (const number of [1, 2]) {
      const line = state.doc.line(number)
      const range = foldable(state, line.from, line.to)
      expect(range?.from).toBe(line.to)
      expect(range?.to).toBe(state.doc.line(6 - number).to - 1)
    }
  })

  it('formats whitespace while preserving duplicate keys, escapes, numeric spelling and comments', async () => {
    const comments = extension === 'jsonc'
    const note = comments ? '// keep this\n' : ''
    const view = {
      state: await read(note + '{"a":12345678901234567890,"a":1.2300e-5,"b":"\\u0061"}\n'),
      dispatch(spec: TransactionSpec) { this.state = this.state.update(spec).state },
      focus() {}
    }
    expect(formatJson(view as unknown as EditorView, comments)).toBe(true)
    expect(view.state.doc.toString()).toBe(note + '{\n  "a": 12345678901234567890,\n  "a": 1.2300e-5,\n  "b": "\\u0061"\n}\n')
  })
})

it('reports syntax errors with source offsets, allowing comments and trailing commas only in JSONC', () => {
  const text = '{/* test */ "answer": 42,}'
  expect(jsonDiagnostics(text, false)[0]).toMatchObject({ from: 1, source: 'JSON', severity: 'error' })
  expect(jsonDiagnostics(text, true)).toEqual([])
  expect(jsonDiagnostics('{"x": 1 "y": 2}', false)).toEqual([
    expect.objectContaining({ from: 8, message: expect.stringContaining('comma') })
  ])
  expect(jsonDiagnostics('{"x": 1', true)).toEqual([
    expect.objectContaining({ from: 7, to: 7, source: 'JSONC' })
  ])
})

it('rejects malformed numbers and bounds the size of expanded indentation', () => {
  for (const value of ['01', '1e+', '.5', '+1', '1.', '0xff']) {
    expect(jsonDiagnostics(value, false).length).toBeGreaterThan(0)
  }
  const compact = '['.repeat(200) + '1,'.repeat(15000) + '2' + ']'.repeat(200)
  expect(jsonDiagnostics(compact, false)).toEqual([])
  expect(jsonDiagnostics(compact, false, true)[0].message).toContain('too large')
})
