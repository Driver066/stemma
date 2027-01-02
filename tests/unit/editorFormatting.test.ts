import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { clearFormatting, isWrapped, toggleWrap } from '../../src/renderer/src/editor/formatting'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { tabstopField } from '../../src/renderer/src/editor/snippets/tabstops'

/** An editor on `text`, in which `[...]` marks the selection. */
function editor(text: string): EditorState {
  const open = text.indexOf('[')
  const close = text.indexOf(']')
  const doc = text.slice(0, open) + text.slice(open + 1, close) + text.slice(close + 1)
  return EditorState.create({
    doc,
    selection: EditorSelection.single(open, close - 1),
    extensions: [markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] }), tabstopField]
  })
}

function shown(state: EditorState): string {
  const { from, to } = state.selection.main
  const doc = state.doc.toString()
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`
}

function apply(state: EditorState, spec: ReturnType<typeof clearFormatting>): EditorState {
  if (!spec) throw new Error('Nothing to do')
  return state.update(spec).state
}

describe('the styles of a selection, for the context menu', () => {
  it('sees marks around the selection, as live preview hides them', () => {
    expect(isWrapped(editor('one **[word]** two'), '**', '**')).toBe(true)
    expect(isWrapped(editor('one [**word**] two'), '**', '**')).toBe(true)
    expect(isWrapped(editor('one [word] two'), '**', '**')).toBe(false)
  })

  it('does not take bold for italics', () => {
    expect(isWrapped(editor('one **[word]** two'), '*', '*')).toBe(false)
    expect(isWrapped(editor('one *[word]* two'), '*', '*')).toBe(true)
  })

  it('sees nothing with nothing selected', () => {
    const state = EditorState.create({ doc: '**word**', selection: EditorSelection.cursor(4) })
    expect(isWrapped(state, '**', '**')).toBe(false)
  })

  it('takes bold away again', () => {
    const state = editor('one **[word]** two')
    expect(shown(state.update(toggleWrap(state, '**', '**')).state)).toBe('one [word] two')
  })

  it('comments a selection out with percent signs', () => {
    const state = editor('one [word] two')
    expect(shown(state.update(toggleWrap(state, '%%', '%%')).state)).toBe('one %%[word]%% two')
  })
})

describe('clearing the formatting of a selection', () => {
  it('takes the marks around the selection away', () => {
    expect(shown(apply(editor('one **[word]** two'), clearFormatting(editor('one **[word]** two'))))).toBe('one [word] two')
  })

  it('takes marks inside the selection away', () => {
    const state = editor('[a **bold** and *italic* and ==marked== and `code` and ~~gone~~]')
    expect(shown(apply(state, clearFormatting(state)))).toBe('[a bold and italic and marked and code and gone]')
  })

  it('takes nested marks away', () => {
    const state = editor('[***both*** and **bold *in* it**]')
    expect(shown(apply(state, clearFormatting(state)))).toBe('[both and bold in it]')
  })

  it('leaves math, comments and words with underscores', () => {
    const state = editor('[$x *y* z$ and %%note%% and snake_case_name]')
    expect(shown(apply(state, clearFormatting(state)))).toBe('[$x *y* z$ and %%note%% and snake_case_name]')
  })

  it('leaves code blocks and the inside of inline code as they are', () => {
    const state = editor('[**a** `x_y_z *p*`\n\n```python\ndef __init__(self, *args):\n    pass\n```\n**b**]')
    expect(shown(apply(state, clearFormatting(state)))).toBe(
      '[a x_y_z *p*\n\n```python\ndef __init__(self, *args):\n    pass\n```\nb]'
    )
  })

  it('does nothing without a selection', () => {
    const state = EditorState.create({ doc: '**word**', selection: EditorSelection.cursor(4) })
    expect(clearFormatting(state)).toBeNull()
  })
})
