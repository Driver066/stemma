import { describe, expect, it } from 'vitest'
import { functionPreview, matchesFunction, parseDoc } from '../../src/shared/docstrings'
import { doxygenStub, cFunctions, changesFunctions, functionSourceOf, functionsOf, pythonFunctions } from '../../src/shared/functions'
import { emptyNotebook, newCell, serializeNotebook } from '../../src/shared/notebook'

describe('Python functions', () => {
  it('finds functions, methods and nested functions with their signature and docstring', () => {
    const code = [
      'import math',
      '',
      '@cache',
      'def kinetic(m: float,',
      '            v: float = 0) -> float:',
      '    """Kinetic energy $E = \\\\frac{1}{2} m v^2$.',
      '',
      '    Args:',
      '        m: mass',
      '    """',
      '    def square(x): return x * x',
      '    return m * square(v) / 2',
      '',
      'class Body:',
      "    async def fall(self, *args, **kw):  # comment",
      "        r'Falls \\\\n.'",
      '',
      "if __name__ == '__main__':",
      '    def main(): pass'
    ].join('\n')
    expect(pythonFunctions(code)).toEqual([
      {
        name: 'kinetic',
        qualifiedName: 'kinetic',
        signature: 'def kinetic(m: float, v: float = 0) -> float',
        doc: 'Kinetic energy $E = \\frac{1}{2} m v^2$.\n\nArgs:\n    m: mass',
        line: 4,
        span: { first: 3, last: 12 },
        language: 'python'
      },
      {
        name: 'square',
        qualifiedName: 'kinetic.square',
        signature: 'def square(x)',
        doc: '',
        line: 11,
        span: { first: 11, last: 11 },
        language: 'python'
      },
      {
        name: 'fall',
        qualifiedName: 'Body.fall',
        signature: 'async def fall(self, *args, **kw)',
        doc: 'Falls \\\\n.',
        line: 15,
        span: { first: 15, last: 16 },
        language: 'python'
      },
      { name: 'main', qualifiedName: 'main', signature: 'def main()', doc: '', line: 19, span: { first: 19, last: 19 }, language: 'python' }
    ])
  })

  it('reads the code cells of a notebook, each function with its cell', () => {
    const notebook = emptyNotebook()
    notebook.cells = [
      newCell('markdown', 'def not_code(): pass', new Set()),
      newCell('code', 'x = 1\n\ndef area(r):\n    "Area of a circle."\n    return 3.14 * r * r', new Set(['a'])),
      newCell('code', 'def nothing(): pass', new Set(['b']))
    ]
    const found = functionsOf('work/hw.ipynb', serializeNotebook(notebook))
    expect(found.map(({ name, cell, line, doc }) => ({ name, cell, line, doc }))).toEqual([
      { name: 'area', cell: 1, line: 3, doc: 'Area of a circle.' },
      { name: 'nothing', cell: 2, line: 1, doc: '' }
    ])
    expect(functionsOf('broken.ipynb', '{')).toEqual([])
  })
})

describe('C and C++ functions', () => {
  it('finds definitions with the comment just above them', () => {
    const code = [
      '#include <stdio.h>',
      '/**',
      ' * Adds two numbers.',
      ' * @param a the first',
      ' */',
      'static inline int add(int a,',
      '                      int b) { return a + b; }',
      '',
      '// Not about the next function.',
      '',
      'int twice(int x);',
      'char *name(void) { return 0; }',
      '/// Points to a function.',
      'int (*pick(void))(int) { return 0; }'
    ].join('\n')
    expect(cFunctions(code, 'c')).toEqual([
      {
        name: 'add',
        qualifiedName: 'add',
        signature: 'static inline int add(int a, int b)',
        doc: 'Adds two numbers.\n@param a the first',
        line: 6,
        span: { first: 6, last: 7 },
        language: 'c'
      },
      { name: 'name', qualifiedName: 'name', signature: 'char *name(void)', doc: '', line: 12, span: { first: 12, last: 12 }, language: 'c' },
      {
        name: 'pick',
        qualifiedName: 'pick',
        signature: 'int (*pick(void))(int)',
        doc: 'Points to a function.',
        line: 14,
        span: { first: 14, last: 14 },
        language: 'c'
      }
    ])
  })

  it('names methods and functions in namespaces, classes and templates', () => {
    const code = [
      'namespace geo {',
      '// Area of a circle.',
      '// In square units.',
      'double area(double r) { return r * r; }',
      '}',
      'struct Shape { virtual ~Shape() {} double size() const { return 0; } };',
      'std::vector<int> geo::Grid::cells(const char *s) const { return {}; }',
      '/// Itself.',
      'template <typename T> T same(T x) { return x; }'
    ].join('\n')
    expect(cFunctions(code, 'cpp').map(({ qualifiedName, signature, doc }) => ({ qualifiedName, signature, doc }))).toEqual([
      { qualifiedName: 'geo::area', signature: 'double area(double r)', doc: 'Area of a circle.\nIn square units.' },
      { qualifiedName: 'Shape::~Shape', signature: 'virtual ~Shape()', doc: '' },
      { qualifiedName: 'Shape::size', signature: 'double size() const', doc: '' },
      { qualifiedName: 'geo::Grid::cells', signature: 'std::vector<int> geo::Grid::cells(const char *s) const', doc: '' },
      { qualifiedName: 'same', signature: 'template <typename T> T same(T x)', doc: 'Itself.' }
    ])
  })

  it('knows which files hold functions', () => {
    expect(functionSourceOf('a/b.py')).toBe('python')
    expect(functionSourceOf('a\\b.C')).toBe('c')
    expect(functionSourceOf('x.hpp')).toBe('cpp')
    expect(functionSourceOf('x.ipynb')).toBe('notebook')
    expect(functionSourceOf('notes.md')).toBeNull()
    expect(functionSourceOf('.py')).toBeNull()
  })

  it('finds functions defined in loops', () => {
    const code = ['for name in names:', '    def show(x=name):', '        return x', 'while True:', '    def tick():', '        pass', '    break'].join('\n')
    expect(pythonFunctions(code).map((entry) => entry.qualifiedName)).toEqual(['show', 'tick'])
  })

  it('knows which changes can change the functions of the folder', () => {
    const indexed = [{ path: 'pkg.v1/module.py' }]
    expect(changesFunctions(['pkg.v1'], indexed)).toBe(true)
    expect(changesFunctions(['lib.v2'], [])).toBe(true)
    expect(changesFunctions(['src'], [])).toBe(true)
    expect(changesFunctions(['a/b.py'], [])).toBe(true)
    expect(changesFunctions([''], [])).toBe(true)
    expect(changesFunctions(['notes/hw1.md', 'attachments/plot.png', 'hw.tex'], indexed)).toBe(false)
  })
})

describe('parseDoc', () => {
  it('reads Google docstrings', () => {
    const doc = parseDoc(
      [
        'Solves $a x^2 + b x + c = 0$.',
        '',
        'Uses the quadratic formula.',
        '',
        'Args:',
        '    a (float): leading',
        '        coefficient',
        '    b: middle',
        '',
        'Returns:',
        '    tuple[float, float]: the two roots',
        '',
        'Raises:',
        '    ValueError: when a is 0',
        '',
        'Example:',
        '    >>> solve(1, 0, -1)',
        '    (1.0, -1.0)'
      ].join('\n')
    )
    expect(doc).toEqual({
      summary: 'Solves $a x^2 + b x + c = 0$.',
      details: 'Uses the quadratic formula.',
      params: [
        { name: 'a', type: 'float', text: 'leading coefficient' },
        { name: 'b', text: 'middle' }
      ],
      returns: [{ type: 'tuple[float, float]', text: 'the two roots' }],
      raises: [{ name: 'ValueError', text: 'when a is 0' }],
      examples: ['>>> solve(1, 0, -1)\n(1.0, -1.0)']
    })
  })

  it('reads NumPy docstrings', () => {
    const doc = parseDoc(
      [
        'Integrate with the trapezoid rule.',
        '',
        'Parameters',
        '----------',
        'f : callable',
        '    The function.',
        'n : int, optional',
        '    How many steps.',
        '',
        'Returns',
        '-------',
        'area : float',
        '    The integral.',
        '',
        'Notes',
        '-----',
        'Exact for straight lines.'
      ].join('\n')
    )
    expect(doc.params).toEqual([
      { name: 'f', type: 'callable', text: 'The function.' },
      { name: 'n', type: 'int, optional', text: 'How many steps.' }
    ])
    expect(doc.returns).toEqual([{ name: 'area', type: 'float', text: 'The integral.' }])
    expect(doc.summary).toBe('Integrate with the trapezoid rule.')
    expect(doc.details).toBe('Exact for straight lines.')
  })

  it('keeps NumPy items apart when blank lines separate them', () => {
    const doc = parseDoc(
      ['Add.', '', 'Parameters', '----------', 'x : int', '    First value.', '', 'y : float', '    Second value.', '', 'Raises', '------', 'ValueError', '    When negative.', '', 'TypeError', '    When not a number.'].join('\n')
    )
    expect(doc.params.map((item) => item.name)).toEqual(['x', 'y'])
    expect(doc.raises.map((item) => item.name ?? item.type ?? item.text)).toHaveLength(2)
    expect(doc.details).toBe('')
  })

  it('reads reST fields and Doxygen commands, and doctests in the prose', () => {
    const rest = parseDoc(
      ['Mean of values.', '', ':param xs: the values,', '    not empty', ':type xs: list[float]', ':returns: the mean', ':rtype: float', ':raises ValueError: if empty', '', '>>> mean([1, 3])', '2.0'].join('\n')
    )
    expect(rest.params).toEqual([{ name: 'xs', type: 'list[float]', text: 'the values, not empty' }])
    expect(rest.returns).toEqual([{ type: 'float', text: 'the mean' }])
    expect(rest.raises).toEqual([{ name: 'ValueError', text: 'if empty' }])
    expect(rest.examples).toEqual(['>>> mean([1, 3])\n2.0'])

    const doxygen = parseDoc(['@brief Adds two numbers.', '@param[in] a the first', 'of two', '\\param b the second', '@return the sum', '@throws std::overflow_error never'].join('\n'))
    expect(doxygen.summary).toBe('Adds two numbers.')
    expect(doxygen.params).toEqual([
      { name: 'a', text: 'the first of two' },
      { name: 'b', text: 'the second' }
    ])
    expect(doxygen.returns).toEqual([{ text: 'the sum' }])
    expect(doxygen.raises).toEqual([{ name: 'std::overflow_error', text: 'never' }])
  })

  it('gives plain prose as summary and details', () => {
    expect(parseDoc('')).toEqual({ summary: '', params: [], returns: [], raises: [], examples: [], details: '' })
    const doc = parseDoc('One line.\nStill the summary.\n\nMore.')
    expect(doc.summary).toBe('One line.\nStill the summary.')
    expect(doc.details).toBe('More.')
  })
})

describe('matchesFunction', () => {
  const entry = { qualifiedName: 'Body.fall', signature: 'def fall(self, height)', doc: 'Drops the body from a height.' }
  it('matches every word anywhere, ignoring case', () => {
    expect(matchesFunction(entry, 'mech/bodies.py', 'FALL height')).toBe(true)
    expect(matchesFunction(entry, 'mech/bodies.py', 'drops mech')).toBe(true)
    expect(matchesFunction(entry, 'mech/bodies.py', 'rise')).toBe(false)
    expect(matchesFunction(entry, 'mech/bodies.py', '  ')).toBe(true)
  })
})

describe('functionPreview', () => {
  it('keeps the usual summary unless a word matches the documentation', () => {
    const doc = '@brief Returns a value.\n@param x Length in metres.'
    expect(functionPreview(doc, [])).toBe('Returns a value.')
    expect(functionPreview(doc, ['other'])).toBe('Returns a value.')
    expect(functionPreview(doc, ['metres'])).toBe('@param x Length in metres.')
  })

  it('shows nearby hits together and distant hits in order without splitting emoji', () => {
    const doc = 'Summary.\n\n' + '🎯' + 'a'.repeat(23) + '面积 (m²)' + 'b'.repeat(80) + 'Result.\n\n>>> measure()'
    const preview = functionPreview(doc, ['result', '面积', '(m²)', '>>>'])
    expect(preview).toBe('🎯' + 'a'.repeat(23) + '面积 (m²)' + 'b'.repeat(32) + ' … ' + 'b'.repeat(24) + 'Result. … >>> measure()')
  })
})

it('inserts Doxygen once for templates, pointers and simple methods', () => {
  const code = '  template <class T>\n  T twice(const T& x, int n = 2) { return n*x; }'
  const stub = doxygenStub(code, code.indexOf('twice'))!
  expect(stub.insert).toContain('  * @brief ')
  expect(stub.insert).toContain('@tparam T')
  expect(stub.insert).toContain('@param x')
  expect(stub.insert).toContain('@param n')
  expect(stub.insert).toContain('@return')
  const written = stub.insert + code
  expect(doxygenStub(written, written.indexOf('twice'))).toBeNull()
  const simple = doxygenStub('void show(int *value) {}', 6)!
  expect(simple.insert).toContain('@param value')
  expect(simple.insert).not.toContain('@return')
})

it('documents named non-type template parameters and array references', () => {
  const code = 'template <class T, int N, int M = 2>\nT sum(const T (&values)[N]) { return values[0]; }'
  const stub = doxygenStub(code, code.indexOf('sum'))!
  expect(stub.insert.match(/@tparam \w+/g)).toEqual(['@tparam T', '@tparam N', '@tparam M'])
  expect(stub.insert.match(/@param \w+/g)).toEqual(['@param values'])
})
