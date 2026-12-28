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

const { javaLocal, cppCompletion, latexFileCompletion, noteMathCompletion, pythonCompletion, pythonLocal } = await import(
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

  it('are offered on plot lines but not in comments or unrelated code', async () => {
    const markdown = await languageSupport('markdown')
    const inPlot = await complete(noteMathCompletion, '```plot3d local\nz = \\fr|\n```', markdown)
    expect(inPlot?.labels).toContain('\\frac')
    expect(await complete(noteMathCompletion, '```plot\ny = x % \\fr|\n```', markdown)).toBeNull()
    expect(await complete(noteMathCompletion, '```python\ny = \\fr|\n```', markdown)).toBeNull()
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

describe('Symbols the note uses', () => {
  it('offers the symbols with subscripts used elsewhere once a subscript is begun', async () => {
    const markdown = await languageSupport('markdown')
    const note = 'Given $v_0 = 3$ and $v_{max}$, $\\omega_n$ and $\\sum_{i}$.\n\n$v_{|}$'
    const result = await complete(noteMathCompletion, note, markdown)
    expect(result?.labels).toEqual(expect.arrayContaining(['v_{0}', 'v_{max}']))
    expect(result?.labels).not.toContain('\\omega_{n}')
    expect(result?.from).toBe(note.indexOf('$v_{|') + 1)
    // Without the snippet that adds braces too.
    expect((await complete(noteMathCompletion, 'Given $v_0$ then $v_|$', markdown))?.labels).toContain('v_{0}')
  })

  it('offers them among the commands after a backslash, but not limits such as a sum\'s', async () => {
    const markdown = await languageSupport('markdown')
    const labels = (await complete(noteMathCompletion, '$\\omega_n$ and $\\sum_{i}$ then $\\om|$', markdown))?.labels
    expect(labels).toContain('\\omega_{n}')
    expect(labels).toContain('\\omega')
    expect(labels).not.toContain('\\sum_{i}')
  })

  it('leaves out the one being typed and anything outside math', async () => {
    const markdown = await languageSupport('markdown')
    expect(await complete(noteMathCompletion, 'Only $v_{m|}$ here', markdown)).toBeNull()
    expect(await complete(noteMathCompletion, 'Given $v_0$ then snake_|', markdown)).toBeNull()
  })
})

describe("The user's own commands", () => {
  it('are offered with the commands of math, in place of those they redefine', async () => {
    const { setMathMacros } = await import('../../src/shared/mathMacros')
    setMathMacros('\\newcommand{\\R}{\\mathbb{R}}\n\\newcommand{\\abs}[1]{\\left|#1\\right|}\n\\renewcommand{\\vec}[1]{\\mathbf{#1}}')
    try {
      const markdown = await languageSupport('markdown')
      expect((await complete(noteMathCompletion, '$\\R|$', markdown))?.labels).toContain('\\R')
      expect((await complete(noteMathCompletion, '$\\ab|$', markdown))?.labels).toContain('\\abs')
      const vec = (await complete(noteMathCompletion, '$\\ve|$', markdown))?.labels ?? []
      expect(vec.filter((label) => label === '\\vec')).toHaveLength(1)
    } finally {
      setMathMacros('')
    }
  })
})

describe('Typeset samples', () => {
  it('show what each command writes, with sample arguments', async () => {
    const { commandSample } = await import('../../src/renderer/src/editor/mathCompletion')
    expect(commandSample('alpha', null)).toBe('\\alpha')
    expect(commandSample('frac', '\\frac{$0}{$1}$2')).toBe('\\frac{a}{b}')
    expect(commandSample('binom', '\\binom{$0}{$1}$2')).toBe('\\binom{n}{k}')
    expect(commandSample('mathbb', '\\mathbb{$0}$1')).toBe('\\mathbb{R}')
    expect(commandSample('hat', '\\hat{$0}$1')).toBe('\\hat{x}')
    expect(commandSample('left', null)).toBeNull()
    expect(commandSample('text', '\\text{$0}$1')).toBeNull()
    expect(commandSample('begin', '\\begin{$0}\n$1\n\\end{$0}$2')).toBeNull()
  })
})

describe('Python', () => {
  it('leaves the name being defined out of local suggestions, even when completion starts mid-name', async () => {
    const python = await languageSupport('python')
    for (const marked of [
      'def rectangle_are|\n\ndef distance(p, q): pass',
      'async def rectangle_are|',
      'class rectangle_are|',
      'def area(rectangle_are|): pass',
      'rectangle_are| = 10',
      'for rectangle_are| in sizes: pass',
      'import rectangle_are|',
      'from geometry import rectangle_are|',
      'def rectangle_a|re(w, h): pass'
    ]) {
      const result = await complete(pythonLocal, marked, python)
      expect(result?.labels, marked).not.toContain('rectangle_are')
    }
  })

  it('keeps other definitions, built-ins and references when excluding a declaration', async () => {
    const python = await languageSupport('python')
    const result = await complete(pythonLocal, 'def rectangle_area(): pass\ndef rectangle_are|', python)
    expect(result?.labels).toContain('rectangle_area')
    expect(result?.labels).not.toContain('rectangle_are')
    expect((await complete(pythonLocal, 'value = 1\nvalue| = 2', python))?.labels).toContain('value')
    expect((await complete(pythonLocal, 'value = 1\nx = value|', python))?.labels).toContain('value')
    expect((await complete(pythonLocal, 'value = 1\ndef area(x=value|): pass', python))?.labels).toContain('value')
    expect((await complete(pythonLocal, 'import math|', python))?.labels).toContain('math')
    expect((await complete(pythonLocal, 'def print|', python))?.labels).toContain('print')
  })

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

it('offers basic Java library members while JDT LS is unavailable', async () => {
  const java = await languageSupport('java')
  expect((await complete(javaLocal, 'Math.sq|', java))?.labels).toContain('sqrt')
  expect((await complete(javaLocal, 'Scanner input = null;\ninput.ne|', java))?.labels).toContain('nextInt')
  expect((await complete(javaLocal, 'String s = "ok"; s.ch|', java))?.labels).toContain('charAt')
  expect(await complete(javaLocal, '// Math.sq|', java)).toBeNull()
})
