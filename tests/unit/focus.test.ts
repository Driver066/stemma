import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import type { Extension } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { nextFocusUnit, normalizeSettings } from '../../src/shared/settings'
import type { FocusUnit } from '../../src/shared/settings'
import { focusRange, lineInFocus } from '../../src/renderer/src/editor/focus'
import type { FileKind } from '../../src/renderer/src/editor/languages'

const { languageSupport } = await import('../../src/renderer/src/editor/languages')

/**
 * The lines that focus mode leaves bright, for a text with `|` marking the
 * cursor, as the text of those lines.
 */
async function bright(kind: FileKind, unit: FocusUnit, marked: string): Promise<string> {
  const head = marked.indexOf('|')
  const language: Extension = kind === 'text' ? [] : await languageSupport(kind)
  const state = EditorState.create({ doc: marked.replace('|', ''), selection: { anchor: head }, extensions: language })
  const tree = ensureSyntaxTree(state, state.doc.length, 5000) ?? undefined
  const range = focusRange(state, kind, unit, tree)
  return state.doc.sliceString(range.from, range.to)
}

const NOTE = [
  '# Forces', // 1
  '',
  'Newton said a thing.', // 3
  'It goes on |here.', // marked below
  '',
  '$$',
  'F = ma',
  '$$',
  '',
  '> [!note] Remember',
  '> Mass is not weight.',
  '> - nor is it volume',
  '',
  '- first item',
  '  - inner one',
  '  - inner two',
  '- second item',
  '',
  '## Friction',
  '',
  'Rough surfaces.',
  '',
  '### Static',
  '',
  'Before it moves.',
  '',
  '# Energy',
  '',
  'Kinetic.'
].join('\n')

/** The note with the cursor put after `text`. */
const noteAt = (text: string): string => {
  const plain = NOTE.replace('|', '')
  const at = plain.indexOf(text) + text.length
  return plain.slice(0, at) + '|' + plain.slice(at)
}

describe('selected lines in focus mode', () => {
  const doc = 'first\nsecond\nthird\nfourth\nfifth'
  function brightNumbers(selection: EditorSelection): number[] {
    const state = EditorState.create({ doc, selection, extensions: EditorState.allowMultipleSelections.of(true) })
    const unit = focusRange(state, 'text', 'line')
    return [1, 2, 3, 4, 5].filter((number) => lineInFocus(state, unit, state.doc.line(number)))
  }

  it('includes every selected line in either direction', () => {
    expect(brightNumbers(EditorSelection.single(2, 15))).toEqual([1, 2, 3])
    expect(brightNumbers(EditorSelection.single(15, 2))).toEqual([1, 2, 3])
    // A backwards selection ending at the next line start contains no part of that line.
    expect(brightNumbers(EditorSelection.single(doc.indexOf('third'), 2))).toEqual([1, 2])
  })

  it('keeps separate selections and extra cursors bright without filling the gaps', () => {
    expect(brightNumbers(EditorSelection.create([
      EditorSelection.range(0, 2),
      EditorSelection.cursor(doc.indexOf('third')),
      EditorSelection.range(doc.length, doc.length - 2)
    ], 2))).toEqual([1, 3, 5])
  })
})

describe('focus mode in a note', () => {
  it('leaves the line of the cursor bright in line mode', async () => {
    expect(await bright('markdown', 'line', noteAt('It goes on'))).toBe('It goes on here.')
  })

  it('takes a whole paragraph as a block', async () => {
    expect(await bright('markdown', 'block', noteAt('It goes on'))).toBe('Newton said a thing.\nIt goes on here.')
  })

  it('takes a block of math whole', async () => {
    expect(await bright('markdown', 'block', noteAt('F = '))).toBe('$$\nF = ma\n$$')
  })

  it('takes a callout whole, lists in it too', async () => {
    const callout = '> [!note] Remember\n> Mass is not weight.\n> - nor is it volume'
    expect(await bright('markdown', 'block', noteAt('nor is'))).toBe(callout)
    expect(await bright('markdown', 'block', noteAt('[!note]'))).toBe(callout)
  })

  it('takes an item of a list with the items under it', async () => {
    expect(await bright('markdown', 'block', noteAt('- first'))).toBe('- first item\n  - inner one\n  - inner two')
    expect(await bright('markdown', 'block', noteAt('inner two'))).toBe('  - inner two')
    expect(await bright('markdown', 'block', noteAt('second'))).toBe('- second item')
  })

  it('takes a fenced code block whole', async () => {
    const text = 'Before.\n\n```python\nx = 1\ny| = 2\n```\n\nAfter.'
    expect(await bright('markdown', 'block', text)).toBe('```python\nx = 1\ny = 2\n```')
  })

  it('leaves only a blank line bright when the cursor is on one', async () => {
    expect(await bright('markdown', 'block', 'One.\n|\nTwo.')).toBe('')
  })

  it('takes the text under the heading, with the headings below it, as a section', async () => {
    expect(await bright('markdown', 'section', noteAt('Newton'))).toBe(
      NOTE.replace('|', '').slice(0, NOTE.replace('|', '').indexOf('\n\n# Energy'))
    )
    expect(await bright('markdown', 'section', noteAt('Rough'))).toBe('## Friction\n\nRough surfaces.\n\n### Static\n\nBefore it moves.')
    expect(await bright('markdown', 'section', noteAt('Before it'))).toBe('### Static\n\nBefore it moves.')
    expect(await bright('markdown', 'section', noteAt('Kinetic'))).toBe('# Energy\n\nKinetic.')
  })

  it('takes the text before the first heading as a section of its own', async () => {
    expect(await bright('markdown', 'section', 'Intro |text.\n\n# One\n\nBody.')).toBe('Intro text.')
  })

  it('does not take a heading in a code block for a section', async () => {
    const text = '# Real\n\nText |here.\n\n```python\n# not a heading\n```\n\nMore.'
    expect(await bright('markdown', 'section', text)).toBe(text.replace('|', ''))
  })
})

describe('focus mode in LaTeX', () => {
  const TEX = [
    '\\section{Forces}',
    '',
    'Newton said a thing.',
    '',
    'Before the equation',
    '\\begin{equation}',
    '  F = ma',
    '',
    '  \\label{eq:f}',
    '\\end{equation}',
    'and after it.',
    '',
    '\\subsection{Friction}',
    'Rough.',
    '',
    '\\section{Energy}',
    'Kinetic.'
  ].join('\n')
  const texAt = (text: string): string => {
    const at = TEX.indexOf(text) + text.length
    return TEX.slice(0, at) + '|' + TEX.slice(at)
  }

  it('takes a paragraph as a block, grown to hold an environment whole', async () => {
    expect(await bright('latex', 'block', texAt('Newton'))).toBe('Newton said a thing.')
    const whole = 'Before the equation\n\\begin{equation}\n  F = ma\n\n  \\label{eq:f}\n\\end{equation}\nand after it.'
    expect(await bright('latex', 'block', texAt('F = '))).toBe(whole)
    expect(await bright('latex', 'block', texAt('\\label'))).toBe(whole)
  })

  it('takes a section with its subsections', async () => {
    expect(await bright('latex', 'section', texAt('Newton'))).toBe(TEX.slice(0, TEX.indexOf('\n\n\\section{Energy}')))
    expect(await bright('latex', 'section', texAt('Rough'))).toBe('\\subsection{Friction}\nRough.')
  })
})

describe('focus mode in code', () => {
  const PY = [
    'import math',
    'X = 1',
    '',
    '@cache',
    'def area(r):',
    '    s = r * r',
    '',
    '    return math.pi * s',
    '',
    'class Shape:',
    '    def __init__(self):',
    '        self.n = 0',
    '',
    '    def grow(self):',
    '        self.n += 1',
    '',
    'print(area(2))',
    'print(X)'
  ].join('\n')
  const pyAt = (text: string): string => {
    const at = PY.indexOf(text) + text.length
    return PY.slice(0, at) + '|' + PY.slice(at)
  }

  it('takes the innermost function as a block, decorators too', async () => {
    const area = '@cache\ndef area(r):\n    s = r * r\n\n    return math.pi * s'
    expect(await bright('python', 'block', pyAt('s = r'))).toBe(area)
    // The blank line in the function is in it.
    expect(await bright('python', 'block', pyAt('s = r * r\n'))).toBe(area)
    expect(await bright('python', 'block', pyAt('self.n +'))).toBe('    def grow(self):\n        self.n += 1')
  })

  it('takes the outermost class as a section', async () => {
    expect(await bright('python', 'section', pyAt('self.n +'))).toBe(PY.slice(PY.indexOf('class Shape'), PY.indexOf('\n\nprint')))
  })

  it('takes the code between the definitions outside them', async () => {
    expect(await bright('python', 'block', pyAt('print(X'))).toBe('print(area(2))\nprint(X)')
    expect(await bright('python', 'section', pyAt('X = '))).toBe('import math\nX = 1')
  })

  it('takes a C++ function and class', async () => {
    const CPP = 'namespace n {\nstruct P {\n  int f() {\n    return 1;\n  }\n};\n}\n\nint main() {\n  return 0;\n}\n'
    const at = (text: string): string => {
      const i = CPP.indexOf(text) + text.length
      return CPP.slice(0, i) + '|' + CPP.slice(i)
    }
    expect(await bright('cpp', 'block', at('return 1'))).toBe('  int f() {\n    return 1;\n  }')
    expect(await bright('cpp', 'section', at('return 1'))).toBe('struct P {\n  int f() {\n    return 1;\n  }\n};')
    expect(await bright('cpp', 'block', at('return 0'))).toBe('int main() {\n  return 0;\n}')
  })
})

describe('focus mode on what comes before a definition and around C++ classes', () => {
  it('takes the whole function from its decorator line or template line', async () => {
    const py = '@ca|che\ndef area(r):\n    s = r * r\n\n    return s\n\nprint(area(2))\n'
    expect(await bright('python', 'block', py)).toBe('@cache\ndef area(r):\n    s = r * r\n\n    return s')
    const cpp = 'templ|ate <typename T>\nT twice(T x) {\n  T y = x;\n\n  return y + y;\n}\n\nint main() { return 0; }\n'
    expect(await bright('cpp', 'block', cpp)).toBe('template <typename T>\nT twice(T x) {\n  T y = x;\n\n  return y + y;\n}')
  })

  it('takes a C++ class with its semicolon, and stops the code between definitions at it', async () => {
    const CPP = 'int a = 1;\nint b = 2;\n\nclass P {\n  int f;\n};\n\nint c = 3;\n'
    const at = (text: string): string => {
      const i = CPP.indexOf(text) + text.length
      return CPP.slice(0, i) + '|' + CPP.slice(i)
    }
    expect(await bright('cpp', 'block', at('int f'))).toBe('class P {\n  int f;\n};')
    expect(await bright('cpp', 'section', at('int b'))).toBe('int a = 1;\nint b = 2;')
    expect(await bright('cpp', 'section', at('int c'))).toBe('int c = 3;')
  })
})

describe('the settings of focus mode', () => {
  it('goes through the units in turn', () => {
    expect(nextFocusUnit('line')).toBe('block')
    expect(nextFocusUnit('block')).toBe('section')
    expect(nextFocusUnit('section')).toBe('line')
  })

  it('starts off, by block, without typewriter scrolling, and keeps only valid values', () => {
    const settings = normalizeSettings({})
    expect([settings.focusMode, settings.focusUnit, settings.typewriterScroll]).toEqual([false, 'block', false])
    expect(normalizeSettings({ focusUnit: 'page' }).focusUnit).toBe('block')
    expect(normalizeSettings({ focusMode: true, focusUnit: 'section' })).toMatchObject({ focusMode: true, focusUnit: 'section' })
  })
})
