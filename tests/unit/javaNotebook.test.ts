import { expect, it } from 'vitest'
import { javaEvents } from '../../src/main/javaKernel'
import { codeDraftFile, emptyCodeDraft, parseCodeDraft } from '../../src/shared/codeDraft'
import { notebookFunctions } from '../../src/shared/functions'
import { emptyNotebook, JSHELL_SPEC, kernelNameOf, newCell, notebookLanguage, parseNotebook, serializeNotebook, withKernel } from '../../src/shared/notebook'
import { isExportedScript, notebookToJShell } from '../../src/shared/notebookScript'

it('decodes split UTF-8 bytes independently for each cell and stream', () => {
  const read = javaEvents()
  const bytes = Buffer.from('你')
  const head = bytes.subarray(0, 1).toString('base64')
  const tail = bytes.subarray(1).toString('base64')
  expect(read('stdout\tYQ==\t' + head)).toBeNull()
  expect(read('stderr\tYQ==\tYg==')).toMatchObject({ id: 'a', output: { name: 'stderr', text: 'b' } })
  expect(read('stdout\tYg==\tYw==')).toMatchObject({ id: 'b', output: { text: 'c' } })
  expect(read('stdout\tYQ==\t' + tail)).toMatchObject({ id: 'a', output: { name: 'stdout', text: '你' } })
})

it('reads the cell duration measured by JShell and leaves skipped cells untimed', () => {
  const read = javaEvents()
  expect(read('done\tYQ==\t' + Buffer.from('12.34').toString('base64')))
    .toEqual({ type: 'done', id: 'a', status: 'ok', durationMs: 12.34 })
  expect(read('aborted\tYg==')).toEqual({ type: 'done', id: 'b', status: 'aborted' })
})

it('uses the requested Java kernel and keeps external kernel names when provided', () => {
  const other = withKernel(emptyNotebook(), { name: 'ijava', display: 'IJava', language: 'java' })
  expect(kernelNameOf(other)).toBe('ijava')
  expect(notebookLanguage(other)).toBe('java')
  delete other.metadata.kernelspec
  expect(kernelNameOf(other)).toBe(JSHELL_SPEC.name)
  expect(notebookLanguage(emptyNotebook())).toBe('python')
})

it('round trips the scratchpad Java kernel independently of its program language', () => {
  const state = parseCodeDraft(JSON.stringify({ ...emptyCodeDraft('notebook', 'cpp'), notebookLanguage: 'java' }))
  state.cells = [newCell('code', 'int value = 21;'), newCell('code', 'value * 2')]
  expect(state.language).toBe('cpp')
  const file = codeDraftFile(state, { code: 'Example', notebook: 'Steps' })
  expect(file.name).toBe('Steps.ipynb')
  expect(kernelNameOf(parseNotebook(file.content))).toBe(JSHELL_SPEC.name)
})

it('indexes free-standing methods and exports Markdown as JShell comments', () => {
  const notebook = withKernel(emptyNotebook(), JSHELL_SPEC)
  notebook.cells = [newCell('markdown', 'Heading\nDetails'), newCell('code', '/** Double */\nint twice(int n) { return 2*n; }')]
  expect(notebookFunctions(serializeNotebook(notebook))).toMatchObject([{ qualifiedName: 'twice', cell: 1, line: 2, language: 'java', doc: 'Double' }])
  const script = notebookToJShell(notebook.cells, 'Steps.ipynb')
  expect(isExportedScript(script)).toBe(true)
  expect(script).toContain('// Heading\n// Details')
  expect(script).toContain('int twice(int n)')
})
