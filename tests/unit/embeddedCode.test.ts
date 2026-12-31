import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { newCell } from '../../src/shared/notebook'
import { describe, expect, it, vi } from 'vitest'

// The servers live in the main process; these tests are about how code is laid out for them.
vi.mock('../../src/renderer/src/editor/languageServer', () => ({ readyClient: () => null, serverRoot: () => null, fileUri: (path: string) => path, sameFile: (a: string, b: string) => a === b }))
vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { t: createTranslator('en'), translate: () => undefined }
})

const { magicLines, noteEmbedded, notebookCodeCells, notebookEmbedded } = await import('../../src/renderer/src/editor/embeddedCode')
const { languageSupport } = await import('../../src/renderer/src/editor/languages')

async function note(text: string): Promise<EditorState> {
  const state = EditorState.create({ doc: text, extensions: await languageSupport('markdown') })
  // Publish the completed tree as a mounted editor would before looking up fences.
  ensureSyntaxTree(state, state.doc.length, 5000)
  return state.update({}).state
}

describe('the code blocks of a note', () => {
  it('are one hidden file per language, each line where it is in the note', async () => {
    const text = 'Intro\n\n```python\nx = 1\n```\n\nText\n\n```cpp\nint y;\n```\n\n```python\nprint(x)\n```\n'
    const state = await note(text)
    const layout = noteEmbedded(state, text.indexOf('print'), 'hw/week1.md')!
    expect(layout.path).toBe('hw/.week1.md.stemma.py')
    expect(layout.language).toBe('python')
    const lines = layout.text.split('\n')
    expect(lines[3]).toBe('x = 1')
    expect(lines[13]).toBe('print(x)')
    // The C++ block and the prose are left out.
    expect(layout.text).not.toContain('int y')
    expect(layout.text).not.toContain('Intro')
    expect(layout.toServer(text.indexOf('print') + 2)).toEqual({ line: 13, character: 2 })
    expect(layout.fromServer(3, 4)).toBe(text.indexOf('x = 1') + 4)
    expect(layout.toServer(text.indexOf('Text'))).toBeNull()
    expect(layout.locate(13)).toEqual({ line: 14 })
    expect(noteEmbedded(state, text.indexOf('int y'), 'hw/week1.md')?.languageId).toBe('cpp')
    expect(noteEmbedded(state, text.indexOf('Intro'), 'hw/week1.md')).toBeNull()
  })

  it('leave out the quote marks before the code of a block in a callout', async () => {
    const text = '> [!example]\n> ```python\n> total = 2\n> ```\n'
    const state = await note(text)
    const layout = noteEmbedded(state, text.indexOf('total'), 'n.md')!
    expect(layout.text.split('\n')[2]).toBe('total = 2')
    expect(layout.toServer(text.indexOf('total') + 1)).toEqual({ line: 2, character: 1 })
    expect(layout.fromServer(2, 0)).toBe(text.indexOf('total'))
  })

  it('give the quote marks of a line, for lines added to it', async () => {
    const text = '> [!example]\n> ```python\n> total = 2\n> ```\n'
    const state = await note(text)
    const layout = noteEmbedded(state, text.indexOf('total'), 'n.md')!
    expect(layout.prefixAt(layout.top)).toBe('> ')
  })

  it('leave out the indentation of a list item whose line holds the opening fence', async () => {
    const text = '- ```python\n  x = 1\n  ```\n'
    const state = await note(text)
    const layout = noteEmbedded(state, text.indexOf('x = 1'), 'n.md')!
    expect(layout.text.split('\n')[1]).toBe('x = 1')
    expect(layout.toServer(text.indexOf('x = 1'))).toEqual({ line: 1, character: 0 })
  })

  it('wait for a line of code after an opening fence at the end of the note', async () => {
    const text = 'Intro\n\n```python'
    expect(noteEmbedded(await note(text), text.length, 'n.md')).toBeNull()
  })
})

describe("a notebook's code cells", () => {
  it('shares a revision across views and remaps after edits or reordering', () => {
    const cells = [newCell('markdown', '# First'), newCell('code', 'x = 1'), newCell('code', 'x')]
    const code = { path: 'lab.ipynb', cells: notebookCodeCells(cells), cellId: cells[2].id }
    expect(notebookCodeCells(cells)).toBe(code.cells)
    const state = EditorState.create({ doc: 'x' })
    const layout = notebookEmbedded(state, code)
    expect(notebookEmbedded(state.update({ selection: { anchor: 1 } }).state, { ...code })).toBe(layout)
    expect(layout.toServer(0)).toEqual({ line: 2, character: 0 })
    expect(layout.locate(0)).toEqual({ cell: 1, line: 1 })
    const changed = notebookEmbedded(EditorState.create({ doc: 'x = 2\nx' }), { ...code, cellId: cells[1].id })
    expect(changed.text).toBe('x = 2\nx\n\nx\n')
    expect(notebookEmbedded(state, code).text).toBe('x = 1\n\nx\n')
    const edited = notebookCodeCells([{ ...cells[1], source: 'x = 2\nx' }, cells[2], cells[0]])
    const current = notebookEmbedded(state, { ...code, cells: edited })
    expect(current.text).toBe(changed.text)
    expect(current.toServer(0)).toEqual({ line: 3, character: 0 })
    expect(current.locate(3)).toEqual({ cell: 1, line: 1 })
    expect(notebookEmbedded(state, { ...code, path: 'new.ipynb' }).path).toBe('.new.ipynb.stemma.py')
  })

  it.each(['java', 'cpp', 'c'] as const)('keeps the shared %s line map local to each editor', (language) => {
    const cells = [newCell('code', 'int n = 3;'), newCell('raw'), newCell('code', 'int total = n;')]
    const code = { path: 'lab.ipynb', language, cells: notebookCodeCells(cells), cellId: cells[0].id }
    const first = EditorState.create({ doc: cells[0].source })
    const second = EditorState.create({ doc: cells[2].source })
    const a = notebookEmbedded(first, code)
    const b = notebookEmbedded(second, { ...code, cellId: cells[2].id })
    const at = b.toServer(4)!
    expect(b.text).toBe(a.text)
    expect(b.fromServer(at.line, at.character)).toBe(4)
    expect(a.fromServer(at.line, at.character)).toBeNull()
    expect(a.locate(at.line)).toEqual({ cell: 2, line: 1 })
    expect(notebookEmbedded(first, code)).toBe(a)
    expect(notebookEmbedded(first, { ...code, language: 'python' }).language).toBe('python')
    if (language === 'cpp') expect(notebookEmbedded(first, { ...code, kernelName: 'xcpp17' }).path).toContain('xcpp17')
  })

  it('includes a newly inserted cell before its source list is published', () => {
    const state = EditorState.create({ doc: '%time x\nx' })
    const layout = notebookEmbedded(state, { path: 'lab.ipynb', cellId: 'b', cells: [{ id: 'a', source: 'x = 1', index: 0 }] })
    expect(layout.text).toBe('x = 1\n\n%time x\nx')
    expect(layout.toServer(0)).toEqual({ line: 2, character: 0 })
  })

  it('are one hidden file, the cells one after another, without IPython lines', () => {
    const state = EditorState.create({ doc: 'y = f(2)\ny' })
    const layout = notebookEmbedded(state, {
      path: 'lab/fall.ipynb',
      cellId: 'b',
      cells: [
        { id: 'a', source: '%matplotlib inline\ndef f(x):\n    return x', index: 1 },
        { id: 'b', source: 'old text', index: 3 }
      ]
    })
    expect(layout.path).toBe('lab/.fall.ipynb.stemma.py')
    expect(layout.text).toBe('\ndef f(x):\n    return x\n\ny = f(2)\ny\n')
    expect(layout.toServer(state.doc.line(2).from)).toEqual({ line: 5, character: 0 })
    expect(layout.fromServer(4, 4)).toBe(4)
    // Another cell is not in this editor, but can be named.
    expect(layout.fromServer(1, 0)).toBeNull()
    expect(layout.locate(1)).toEqual({ line: 2, cell: 1 })
    expect(layout.locate(5)).toEqual({ line: 2, cell: 3 })
  })
})

describe("IPython's own lines", () => {
  it('are those that start a statement, not Python continued or in a string', () => {
    expect([...magicLines(['%matplotlib inline', '!pip install numpy', 'x = 1'])]).toEqual([0, 1])
    expect([...magicLines(['value = (10', '    % 3)', 'print(value)'])]).toEqual([])
    expect([...magicLines(['total = 1 + \\', '    % 2'])]).toEqual([])
    expect([...magicLines(['text = """', '!not a command', '"""', '%time x'])]).toEqual([3])
    expect([...magicLines(["s = ')' # (", '%who'])]).toEqual([1])
    // A cell in another language is left out whole; one timed is still Python.
    expect([...magicLines(['%%bash', 'echo "hello (', 'ls'])]).toEqual([0, 1, 2])
    expect([...magicLines(['', '%%time', 'x = 1', '%who'])]).toEqual([1, 3])
  })
})

it('maps JShell imports, members and expressions back to their original cells', () => {
  const code = { path: 'lab/Steps.ipynb', language: 'java' as const, cellId: 'b', cells: [
    { id: 'a', source: 'import java.time.Instant;\nint w = 6;\nint times(int n) { return n * w; }', index: 1 },
    { id: 'b', source: '', index: 3 }
  ] }
  const state = EditorState.create({ doc: 'w * 7' })
  const unit = notebookEmbedded(state, code)
  expect(unit.language).toBe('java')
  expect(unit.path).toBe('lab/.Steps.ipynb.stemma-java-1/StemmaNotebook.java')
  expect(unit.text).toContain('import java.time.Instant;')
  expect(unit.text).toContain('int times(int n) { return n * w; }')
  expect(unit.text).toContain('= w * 7;')
  const point = unit.toServer(3)!
  expect(unit.fromServer(point.line, point.character)).toBe(3)
  expect(unit.locate(point.line)).toEqual({ cell: 3, line: 1 })
  const method = unit.text.split('\n').findIndex((line) => line.includes('int times'))
  expect(unit.locate(method)).toEqual({ cell: 1, line: 3 })
  expect(unit.fromServer(method, 2)).toBeNull()
})

describe('C and C++ notebook analysis', () => {
  it('keeps globals visible, separates statements on one line and maps back through synthetic lines', () => {
    const source = 'int x = 2; values.push_back(x);\nvalues.size() // final value'
    const state = EditorState.create({ doc: source })
    const code = { language: 'cpp' as const, kernelName: 'xcpp20', path: 'lab.ipynb', cellId: 'b', cells: [
      { id: 'a', index: 0, source: '#include <vector>\nstd::vector<int> values;' },
      { id: 'b', index: 2, source: 'stale' }
    ] }
    const layout = notebookEmbedded(state, code)
    expect(layout.path).toBe('.lab.ipynb.stemma.xcpp20.cpp')
    expect(layout.text).toContain('std::vector<int> values;')
    expect(layout.text).toContain('(void)(\nvalues.size() // final value\n);')
    expect(layout.locate(1)).toEqual({ cell: 0, line: 2 })
    expect(layout.fromServer(1, 0)).toBeNull()
    const wrapper = layout.text.split('\n').findIndex((line) => line.startsWith('void stemma_cell_'))
    expect(wrapper).toBeGreaterThan(2)
    expect(layout.locate(wrapper)).toBeNull()
    for (let i = 0; i <= source.length; i++) {
      const pos = layout.toServer(i)!
      expect(layout.fromServer(pos.line, pos.character)).toBe(i)
      expect(layout.locate(pos.line)).toEqual({ cell: 2, line: state.doc.lineAt(i).number })
    }
  })

  it('preserves C directives and full functions while wrapping executable statements', () => {
    const source = '#define SIZE 10\nint square(int x) { return x*x; }\nint *p;\np = malloc(SIZE * sizeof *p);\n'
    const layout = notebookEmbedded(EditorState.create({ doc: source }), {
      language: 'c', kernelName: 'xc23', path: 'lab.ipynb', cellId: 'a', cells: []
    })
    expect(layout.languageId).toBe('c')
    expect(layout.path).toMatch(/\.xc23\.c$/)
    expect(layout.text).toMatch(/^#define SIZE 10\nint square.*\nint \*p;\nvoid stemma_cell_/)
    expect(layout.toServer(source.length)?.character).toBe(0)
  })
})
