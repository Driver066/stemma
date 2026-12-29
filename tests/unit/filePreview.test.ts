import { describe, expect, it } from 'vitest'
import { codeRange, notebookCell, pdfPage, pdfTarget, previewKind } from '../../src/shared/filePreview'
import { emptyNotebook, newCell, serializeNotebook } from '../../src/shared/notebook'

describe('previews of files that are not notes', () => {
  it('knows what each file shows as', () => {
    expect(previewKind('a/Newton.md')).toBe('note')
    expect(previewKind('a/plot.PNG')).toBe('image')
    expect(previewKind('Caffeine.cdxml')).toBe('structure')
    expect(previewKind('Lecture 7.pdf')).toBe('pdf')
    expect(previewKind('hw.ipynb')).toBe('notebook')
    for (const file of ['hw.py', 'main.cpp', 'vec.hpp', 'paper.tex', 'data.csv', 'notes.txt', 'conf.json', 'solver.f90']) {
      expect(previewKind(file), file).toBe('code')
    }
    expect(previewKind('archive.zip')).toBe('other')
    expect(previewKind('Makefile')).toBe('other')
  })

  it('reads the page a PDF link names', () => {
    expect(pdfPage(null)).toBe(1)
    expect(pdfPage('page=3')).toBe(3)
    expect(pdfPage('#page=80')).toBe(80)
    expect(pdfPage('zoom=2&page=4')).toBe(4)
    expect(pdfPage('page=0')).toBe(1)
    expect(pdfPage('Intro')).toBe(1)
  })

  it('limits a PDF preview only when a range is explicit', () => {
    expect(pdfTarget(null)).toEqual({ page: 1 })
    expect(pdfTarget('page=2')).toEqual({ page: 2 })
    expect(pdfTarget('#page=2-5')).toEqual({ page: 2, end: 5 })
    expect(pdfTarget('zoom=2&pages=2-2')).toEqual({ page: 2, end: 2 })
    expect(pdfTarget('pages=5-2')).toEqual({ page: 2, end: 5 })
    expect(pdfTarget('page=0-3')).toEqual({ page: 1 })
    expect(pdfPage('pages=2-5')).toBe(2)
  })

  const code = [
    'import math',
    '',
    '@cache',
    'def area(r):',
    '    """Area."""',
    '    return math.pi * r ** 2',
    '',
    '',
    'class Circle:',
    '    def area(self):',
    '        return 1',
    '',
    'x = 1',
    ''
  ].join('\n')
  const shown = (subpath: string | null): string | null => {
    const range = codeRange('geo.py', code, subpath)
    return range && code.slice(range.from, range.to)
  }

  it('shows all of a code file, or the function or lines a link names', () => {
    expect(shown(null)).toBe(code.trimEnd())
    expect(shown('area')).toBe('@cache\ndef area(r):\n    """Area."""\n    return math.pi * r ** 2')
    expect(shown('Circle.area')).toBe('    def area(self):\n        return 1')
    expect(shown('AREA')).toBe(shown('area'))
    expect(shown('L13')).toBe('x = 1')
    expect(shown('L1-L2')).toBe('import math')
    expect(shown('L9-10')).toBe('class Circle:\n    def area(self):')
    expect(shown('L12-L99')).toBe('\nx = 1')
    expect(shown('L99')).toBeNull()
    expect(shown('nothing')).toBeNull()
    // A text file has no functions, only lines.
    expect(codeRange('notes.txt', 'a\nb\n', 'a')).toBeNull()
    expect(codeRange('notes.txt', 'a\nb\n', 'L2')).toEqual({ from: 2, to: 3 })
  })

  it('finds the cell of a notebook a link names', () => {
    const notebook = emptyNotebook()
    notebook.cells = [
      newCell('markdown', '# Title', new Set()),
      newCell('code', 'def speed(d, t):\n    return d / t', new Set(['a'])),
      newCell('code', 'speed(3, 2)', new Set(['a', 'b']))
    ]
    const text = serializeNotebook(notebook)
    expect(notebookCell(text, null, 3)).toBeUndefined()
    expect(notebookCell(text, 'cell=3', 3)).toBe(2)
    expect(notebookCell(text, 'cell=4', 3)).toBeNull()
    expect(notebookCell(text, 'speed', 3)).toBe(1)
    expect(notebookCell(text, 'nothing', 3)).toBeNull()
  })
})

it('links to a C++ overload by qualified name and type, ignoring names and default values', () => {
  const code = [
    'namespace lib {',
    'int twice(int x) { return 2*x; }',
    'double twice(double value = 0.5) { return 2*value; }',
    'int twice(const std::vector<int>& v, int *p) { return *p; }',
    '}'
  ].join('\n')
  const slice = (name: string) => {
    const range = codeRange('Stats.cpp', code, name)
    return range && code.slice(range.from, range.to)
  }
  expect(slice('twice')).toBeNull()
  expect(slice('twice(float)')).toBeNull()
  expect(slice('twice(int)')).toContain('int x')
  expect(slice('lib::twice(double)')).toContain('double value')
  expect(slice('twice(const std::vector<int> &, int*)')).toContain('return *p')
})

it('resolves call operators and nested callback types without parameter names', () => {
  const code = [
    'struct Functor {',
    '  int operator()(int x) const { return x; }',
    '  double operator()(double y) const { return y; }',
    '};',
    'void visit(void (*callback)(int value, const char *name)) {}',
    'void visit(void (*callback)(long value)) {}'
  ].join('\n')
  const target = (name: string) => {
    const range = codeRange('Functor.cpp', code, name)
    return range && code.slice(range.from, range.to)
  }
  expect(target('Functor::operator()(double)')).toContain('return y')
  expect(target('Functor::operator()(int)')).toContain('return x')
  expect(target('visit(void (*)(int, const char *))')).toContain('char *name')
  expect(target('visit(void (*)(long))')).toContain('long value')
})
