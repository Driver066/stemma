import { expect, it } from 'vitest'
import { codeDraftFile, emptyCodeDraft, parseCodeDraft } from '../../src/shared/codeDraft'
import { notebookFunctions } from '../../src/shared/functions'
import { kernelNameOf, newCell, notebookLanguage, parseNotebook } from '../../src/shared/notebook'

it.each(['xc11', 'xc17', 'xc23', 'xc23-omp', 'xcpp11', 'xcpp14', 'xcpp17', 'xcpp20', 'xcpp23', 'xcpp23-omp'])('keeps %s across scratchpad and notebook saves', (name) => {
  const language = name.startsWith('xcpp') ? 'cpp' : 'c'
  const draft = parseCodeDraft(JSON.stringify({
    ...emptyCodeDraft(), nativeSpec: { name, language, display: name, program: '/private/kernel' },
    cells: [newCell('code', 'int twice(int n) { return 2*n; }')]
  }))
  expect(draft.notebookLanguage).toBe(language)
  const { content } = codeDraftFile(draft, { code: 'code', notebook: 'lab' })
  expect(content).not.toContain('/private')
  const notebook = parseNotebook(content)
  expect(kernelNameOf(notebook)).toBe(name)
  expect(notebookLanguage(notebook)).toBe(language)
  expect(notebookFunctions(content)).toMatchObject([{ cell: 0, qualifiedName: 'twice' }])
})
