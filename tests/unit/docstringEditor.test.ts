import { python } from '@codemirror/lang-python'
import { indentUnit } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { docLiteral, docTarget, formatDoc, initialDraft } from '../../src/renderer/src/editor/docstring'
import { parseDoc } from '../../src/shared/docstrings'
import { pythonFunctions } from '../../src/shared/functions'

function editor(text: string): EditorState {
  return EditorState.create({
    doc: text.replace('|', ''),
    selection: { anchor: text.indexOf('|') },
    extensions: [python(), indentUnit.of('    ')]
  })
}

describe('writing a docstring', () => {
  it('follows the nested definition, skips defaults and keeps leading comments and indentation', () => {
    const state = editor('class C:\n  @cached\n  async def |f(self, a: int = N, /, *args, b=other(1), **kwargs):\n    # hi\n    return a')
    const target = docTarget(state)!
    expect(target.params.map((p) => p.name)).toEqual(['a', '*args', 'b', '**kwargs'])
    expect(state.update(target.change('Hello')).state.doc.toString()).toContain('# hi\n    """Hello"""\n    return a')
  })

  it('expands inline suites, preserving the original statement, and edits in place', () => {
    const state = editor('def |f(x): return x # ok\n')
    const next = state.update(docTarget(state)!.change('First.')).state
    expect(next.doc.toString()).toBe('def f(x):\n    """First."""\n    return x # ok\n')
    const edit = docTarget(next)!
    expect(edit.doc).toBe('First.')
    expect(next.update(edit.change('Second.')).state.doc.toString()).toBe('def f(x):\n    """Second."""\n    return x # ok\n')
    expect(docTarget(editor('def |f(): "text" "more"'))).toBeNull()
    expect(docTarget(editor('value = |1'))).toBeNull()
    const tuple = editor('def |f(): "text", run()')
    expect(tuple.update(docTarget(tuple)!.change('Doc')).state.doc.toString()).toContain('    "text", run()')
  })

  it('removes explicit line continuations when expanding an inline suite', () => {
    const state = editor('def |f(): \\\n    return 1')
    expect(state.update(docTarget(state)!.change('Doc')).state.doc.toString()).toBe('def f():\n    """Doc"""\n    return 1')
    const joined = editor('def |f():\\\n "Old"; return 1')
    expect(joined.update(docTarget(joined)!.change('New')).state.doc.toString()).toBe('def f():\n    """New"""; return 1')
  })

  it('round trips math, embedded delimiters and a trailing backslash', () => {
    for (const text of ['Area $\\pi r^2$.', 'A """ quote', 'Ends in \\', 'Hello\n\n$\\frac{1}{2}$']) {
      expect(pythonFunctions('def f():\n    ' + docLiteral(text, '    '))[0].doc).toBe(text)
    }
  })

  it.each(['Google', 'NumPy', 'reStructuredText'] as const)('reopens %s fields and reads their usage card', (style) => {
    const draft = {
      description: 'Summary.\n\nMore.',
      params: [{ name: 'x', type: 'float', text: 'Radius' }],
      returns: { type: 'float', text: 'Area' },
      raises: [{ name: 'ValueError', text: 'Negative' }],
      examples: '>>> area(0)\n0'
    }
    const doc = formatDoc(draft, style)
    const target = docTarget(editor('def |area(x):\n    ' + docLiteral(doc, '    ') + '\n    pass'))!
    expect(parseDoc(target.doc)).toMatchObject({ params: draft.params, returns: [draft.returns], raises: draft.raises, examples: [draft.examples] })
    expect(initialDraft(target)).toEqual({ draft, style, freeform: false })
  })

  it('keeps unknown sections and unusual layouts in the text editor', () => {
    const target = docTarget(editor('def |f():\n    """Summary\n\n    Warnings\n    --------\n    Careful!\n    """'))!
    expect(initialDraft(target).freeform).toBe(true)
  })

  it('keeps an untyped NumPy return description when a type is added later', () => {
    const state = editor('def |area(): pass')
    const target = docTarget(state)!
    const { draft } = initialDraft(target)
    draft.returns.text = 'Area of the circle.'
    const text = formatDoc(draft, 'NumPy')
    const reopened = initialDraft(docTarget(state.update(target.change(text)).state)!)
    expect(reopened.freeform).toBe(false)
    expect(reopened.draft.returns).toEqual({ text: 'Area of the circle.' })
    reopened.draft.returns.type = 'float'
    expect(formatDoc(reopened.draft, 'NumPy')).toContain('float\n    Area of the circle.')
  })
})
