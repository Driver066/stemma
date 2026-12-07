import { CompletionContext } from '@codemirror/autocomplete'
import type { CompletionResult, CompletionSource } from '@codemirror/autocomplete'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'

// The code blocks' buttons are labelled in the interface's language, which needs a window.
vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { t: createTranslator('en'), translate: () => undefined }
})

// The language servers live in the main process; these tests are about the editor's own suggestions.
vi.mock('../../src/renderer/src/editor/languageServer', () => ({ serverSuggestions: async () => null }))
vi.mock('../../src/renderer/src/editor/codeIntelligence', () => ({ noteCodeIntelligence: () => [] }))
vi.mock('../../src/renderer/src/editor/embeddedCode', () => ({ embeddedSuggestions: async () => null }))

const { cppCompletion, latexFileCompletion, noteMathCompletion, pythonCompletion } = await import(
  '../../src/renderer/src/editor/completion'
)
const { languageSupport } = await import('../../src/renderer/src/editor/languages')
const { notePath } = await import('../../src/renderer/src/editor/notePath')

/** The text with `|` marking the cursor. */
async function complete(
  source: CompletionSource,
  marked: string,
  language: Extension = [],
  explicit = false
): Promise<{ from: number; labels: string[] } | null> {
  const pos = marked.indexOf('|')
  const state = EditorState.create({ doc: marked.replace('|', ''), extensions: language })
  ensureSyntaxTree(state, state.doc.length, 5000)
  const result = (await source(new CompletionContext(state, pos, explicit))) as CompletionResult | null
  return result && { from: result.from, labels: result.options.map((option) => option.label) }
}

describe('LaTeX commands', () => {
  it('are offered in the math of a note and not in its text', async () => {
    const markdown = await languageSupport('markdown')
    const inMath = await complete(noteMathCompletion, 'Area $\\fr|$ here', markdown)
    expect(inMath?.from).toBe(6)
    expect(inMath?.labels).toContain('\\frac')
    expect(await complete(noteMathCompletion, 'Area \\fr| here', markdown)).toBeNull()
    expect(await complete(noteMathCompletion, '$$\n\\sq|\n$$', markdown)).not.toBeNull()
  })

  it('wait for a letter after the backslash, and leave line breaks alone', async () => {
    const markdown = await languageSupport('markdown')
    expect(await complete(noteMathCompletion, '$a \\| b$', markdown)).toBeNull()
    expect(await complete(noteMathCompletion, '$a \\| b$', markdown, true)).not.toBeNull()
    expect(await complete(noteMathCompletion, '$$\na \\\\|\n$$', markdown, true)).toBeNull()
  })

  it('are offered in a LaTeX file outside its comments', async () => {
    expect((await complete(latexFileCompletion, '\\sec|'))?.labels).toContain('\\section')
    expect(await complete(latexFileCompletion, '% see \\sec|')).toBeNull()
    expect(await complete(latexFileCompletion, '50\\% \\sec|')).not.toBeNull()
  })
})

describe('Python', () => {
  it('offers keywords, modules after import, and the parts of math after a dot', async () => {
    const python = await languageSupport('python')
    expect((await complete(pythonCompletion, 'ret|', python))?.labels).toContain('return')
    const modules = await complete(pythonCompletion, 'import ma|', python)
    expect(modules?.labels).toContain('math')
    expect(modules?.from).toBe(7)
    const members = await complete(pythonCompletion, 'import math\nmath.sq|', python)
    expect(members?.labels).toContain('sqrt')
    expect(members?.labels).not.toContain('return')
    expect(await complete(pythonCompletion, 'x = "ret|"', python)).toBeNull()
    expect(await complete(pythonCompletion, 'obj.unknown|', python)).toBeNull()
    // Names every JavaScript object has are not modules.
    expect(await complete(pythonCompletion, 'constructor.x|', python)).toBeNull()
    expect(await complete(pythonCompletion, '__proto__.x|', python)).toBeNull()
  })
})

describe('C++', () => {
  it('offers directives, headers and names', async () => {
    const cpp = await languageSupport('cpp')
    expect((await complete(cppCompletion, '#inc|', cpp))?.labels).toContain('include')
    const headers = await complete(cppCompletion, '#include <vec|', cpp)
    expect(headers?.labels).toContain('vector')
    expect(headers?.from).toBe(10)
    expect((await complete(cppCompletion, 'std::co|', cpp))?.labels).toContain('cout')
    expect(await complete(cppCompletion, '// std::co|', cpp)).toBeNull()
  })

  it('offers the headers and names of C in a .c file and in a c block of a note', async () => {
    const cpp = await languageSupport('cpp')
    const cFile = [cpp, notePath.of(() => 'code/hello.c')]
    const headers = await complete(cppCompletion, '#include <std|', cFile)
    expect(headers?.labels).toEqual(expect.arrayContaining(['stdio.h', 'stdlib.h', 'stdbool.h']))
    expect(headers?.labels).not.toContain('cstdio')
    const names = (await complete(cppCompletion, 'pri|', cFile))?.labels
    expect(names).toContain('printf')
    expect((await complete(cppCompletion, 'co|', cFile))?.labels).not.toContain('cout')
    // A C++ file keeps the C++ headers.
    expect((await complete(cppCompletion, '#include <cst|', [cpp, notePath.of(() => 'a.cpp')]))?.labels).toContain('cstdio')

    const markdown = await languageSupport('markdown')
    const note = [markdown, notePath.of(() => 'notes/c.md')]
    expect((await complete(cppCompletion, '```c\n#include <std|\n```', note))?.labels).toContain('stdio.h')
    expect((await complete(cppCompletion, '```cpp\n#include <cst|\n```', note))?.labels).toContain('cstdio')
  })
})
