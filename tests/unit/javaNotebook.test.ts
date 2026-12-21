import { expect, it } from 'vitest'
import { codeDraftFile, emptyCodeDraft, parseCodeDraft } from '../../src/shared/codeDraft'
import { notebookFunctions } from '../../src/shared/functions'
import { emptyNotebook, JSHELL_SPEC, kernelNameOf, newCell, notebookLanguage, parseNotebook, serializeNotebook, withKernel } from '../../src/shared/notebook'
import { isExportedScript, notebookToJShell } from '../../src/shared/notebookScript'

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
