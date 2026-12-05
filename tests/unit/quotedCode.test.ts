import { ensureSyntaxTree, indentUnit } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Transaction } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { describe, expect, it } from 'vitest'
import { languageSupport } from '../../src/renderer/src/editor/languages'
import { continueQuotedCode, quotedCode, quotedLineStart } from '../../src/renderer/src/editor/quotedCode'

/** Presses Enter at `|` in a note, and gives the note after it with `|` at the cursor, or null if Enter is left to Markdown. */
async function enter(marked: string): Promise<string | null> {
  return press(marked, (view) => continueQuotedCode(view))
}

/** Presses Tab, or Shift-Tab, the way the keymap of `quotedCode` binds it. */
async function tab(marked: string, shift = false): Promise<string | null> {
  const { keymap } = await import('@codemirror/view')
  return press(marked, (view) => {
    const bindings = view.state.facet(keymap).flat()
    const binding = bindings.find((entry) => entry.key === 'Tab')
    return (shift ? binding?.shift : binding?.run)?.(view) ?? false
  })
}

async function press(marked: string, command: (view: EditorView) => boolean): Promise<string | null> {
  const markdown = await languageSupport('markdown')
  let state = EditorState.create({
    doc: marked.replace('|', ''),
    selection: { anchor: marked.indexOf('|') },
    // As in the app.
    extensions: [quotedCode, markdown, indentUnit.of('    ')]
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  const view = {
    get state() {
      return state
    },
    dispatch(transaction: Transaction) {
      state = transaction.state
    }
  } as unknown as EditorView
  if (!command(view)) return null
  const head = state.selection.main.head
  const text = state.doc.toString()
  return text.slice(0, head) + '|' + text.slice(head)
}

describe('Enter in a code block in a quote', () => {
  it('keeps the new line in the callout after the opening fence', async () => {
    expect(await enter('> [!note]\n> ```python|')).toBe('> [!note]\n> ```python\n> |')
    expect(await enter('> [!note]\n> ```python|\n> ```')).toBe('> [!note]\n> ```python\n> |\n> ```')
  })

  it('keeps the indentation of the code, and indents after a colon', async () => {
    expect(await enter('> ```python\n>     x = 1|\n> ```')).toBe('> ```python\n>     x = 1\n>     |\n> ```')
    expect(await enter('> ```python\n> def f():|\n> ```')).toBe('> ```python\n> def f():\n>     |\n> ```')
  })

  it('carries every level of a nested quote', async () => {
    expect(await enter('> [!note]\n> > [!tip]\n> > ```c|')).toBe('> [!note]\n> > [!tip]\n> > ```c\n> > |')
  })

  it('splits a line of code at the cursor', async () => {
    expect(await enter('> ```\n> ab|cd\n> ```')).toBe('> ```\n> ab\n> |cd\n> ```')
  })

  it('leaves Enter to Markdown outside code blocks and in code outside quotes', async () => {
    expect(await enter('> [!note]\n> text|')).toBeNull()
    expect(await enter('```python\nx = 1|\n```')).toBeNull()
  })
})

describe('Tab in a code block in a quote', () => {
  it('indents the code after the quote marks', async () => {
    expect(await tab('> ```\n> x|\n> ```')).toBe('> ```\n>     x|\n> ```')
    expect(await tab('> > ```\n> > x|\n> > ```')).toBe('> > ```\n> >     x|\n> > ```')
  })

  it('takes the indentation back with Shift', async () => {
    expect(await tab('> ```\n>       x|\n> ```', true)).toBe('> ```\n>   x|\n> ```')
    expect(await tab('> ```\n> x|\n> ```', true)).toBe('> ```\n> x|\n> ```')
  })

  it('leaves Tab to the editor elsewhere', async () => {
    expect(await tab('> text|')).toBeNull()
    expect(await tab('```\nx|\n```')).toBeNull()
  })
})

describe('the start of the new line', () => {
  it('adds the space after a bare quote mark', () => {
    expect(quotedLineStart('>code', 5, 1, '    ', false)).toBe('> ')
  })

  it('takes no more quote marks than there are quotes', () => {
    expect(quotedLineStart('> > not a quote', 15, 1, '    ', false)).toBe('> ')
  })
})
