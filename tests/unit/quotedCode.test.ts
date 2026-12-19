import { ensureSyntaxTree, indentUnit, syntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import type { Transaction, TransactionSpec } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { describe, expect, it, vi } from 'vitest'
import { languageSupport } from '../../src/renderer/src/editor/languages'
import { continueQuotedCode, quotedCode, quotedLineStart } from '../../src/renderer/src/editor/quotedCode'

async function note(marked: string): Promise<EditorState> {
  const markdown = await languageSupport('markdown')
  const state = EditorState.create({
    doc: marked.replace('|', ''),
    selection: { anchor: marked.indexOf('|') },
    // As in the app.
    extensions: [quotedCode, markdown, indentUnit.of('    ')]
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  // A slow first parse can exhaust CodeMirror's initial time budget. Like
  // forceParsing in a real view, publish the completed tree to the next state.
  return state.update({}).state
}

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

async function press(marked: string | EditorState, command: (view: EditorView) => boolean): Promise<string | null> {
  let state = typeof marked === 'string' ? await note(marked) : marked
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
  it('keeps the quote when Enter arrives before the parser reaches the code', async () => {
    const doc = 'Earlier paragraph.\n\n'.repeat(200) + '> [!note]\n> ```c++\n> int main()'
    const state = EditorState.create({
      doc,
      selection: { anchor: doc.length },
      extensions: await languageSupport('markdown')
    })
    // Exercise the incomplete-tree path without racing CodeMirror's 50 ms
    // parsing budget on a busy runner.
    expect(syntaxTree(state).length).toBeLessThan(doc.length)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      expect(await press(state, continueQuotedCode)).toBe(doc + '\n> |')
    } finally {
      vi.useRealTimers()
    }
  })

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

describe('Enter between brackets in a code block in a quote', () => {
  it('puts the closing bracket on a line of its own, as outside a quote', async () => {
    expect(await enter('> [!note]\n> ```c++\n> int main()\n> {|}\n> ```')).toBe(
      '> [!note]\n> ```c++\n> int main()\n> {\n>     |\n> }\n> ```'
    )
    expect(await enter('> ```python\n>     f(|)\n> ```')).toBe('> ```python\n>     f(\n>         |\n>     )\n> ```')
    expect(await enter('> > ```c\n> > x = [|]\n> > ```')).toBe('> > ```c\n> > x = [\n> >     |\n> > ]\n> > ```')
  })

  it('leaves brackets that do not match alone', async () => {
    expect(await enter('> ```c\n> {|)\n> ```')).toBe('> ```c\n> {\n>     |)\n> ```')
  })
})

/** Types `text` at `|` through the editor's input handlers, the way a key press does. */
async function type(marked: string, text: string): Promise<string> {
  const { EditorView } = await import('@codemirror/view')
  let state = await note(marked)
  const view = {
    get state() {
      return state
    },
    dispatch(spec: TransactionSpec) {
      state = state.update(spec).state
    }
  } as unknown as EditorView
  const head = state.selection.main.head
  const insert = (): Transaction => state.update({ changes: { from: head, insert: text } })
  const handled = state.facet(EditorView.inputHandler).some((handler) => handler(view, head, head, text, insert))
  if (!handled) state = state.update({ changes: { from: head, insert: text }, selection: { anchor: head + text.length } }).state
  const result = state.doc.toString()
  const at = state.selection.main.head
  return result.slice(0, at) + '|' + result.slice(at)
}

describe('a closing bracket typed in a code block in a quote', () => {
  it('goes back to the indentation of the line that opened it', async () => {
    expect(await type('> ```c\n> int main() {\n>     x();\n>     |\n> ```', '}')).toBe(
      '> ```c\n> int main() {\n>     x();\n> }|\n> ```'
    )
    expect(await type('> ```c\n>     if (a) {\n>         if (b) {}\n>         |\n> ```', '}')).toBe(
      '> ```c\n>     if (a) {\n>         if (b) {}\n>     }|\n> ```'
    )
  })

  it('stays where it is typed after code, or without an opening bracket', async () => {
    expect(await type('> ```c\n> {\n>     x|\n> ```', '}')).toBe('> ```c\n> {\n>     x}|\n> ```')
    expect(await type('> ```c\n>     |\n> ```', '}')).toBe('> ```c\n>     }|\n> ```')
  })
})

/** Pastes `text` at `|` the way the editor does, and gives the note with `|` at the cursor. */
async function paste(marked: string, text: string): Promise<string> {
  let state = await note(marked)
  state = state.update(state.replaceSelection(text), { userEvent: 'input.paste', scrollIntoView: true }).state
  const result = state.doc.toString()
  const at = state.selection.main.head
  return result.slice(0, at) + '|' + result.slice(at)
}

describe('pasting into a quote', () => {
  it('puts the quote marks in front of every pasted line', async () => {
    expect(await paste('> [!note]\n> ```c++\n> |\n> ```', '#include <iostream>\nint main()\n{\n    return 0;\n}')).toBe(
      '> [!note]\n> ```c++\n> #include <iostream>\n> int main()\n> {\n>     return 0;\n> }|\n> ```'
    )
    expect(await paste('> [!note]\n> > [!tip]\n> > |', 'one\n\ntwo')).toBe('> [!note]\n> > [!tip]\n> > one\n> > \n> > two|')
    expect(await paste('> [!note]\n>|', 'a\nb')).toBe('> [!note]\n>a\n> b|')
  })

  it('leaves lines that already have their marks, and text outside quotes', async () => {
    expect(await paste('> [!note]\n> |', 'a\n> b\n> c')).toBe('> [!note]\n> a\n> b\n> c|')
    expect(await paste('```python\n>>> |\n```', 'a\nb')).toBe('```python\n>>> a\nb|\n```')
    expect(await paste('text|', 'a\nb')).toBe('texta\nb|')
  })

  it('leaves text pasted before the quote marks', async () => {
    expect(await paste('> [!note]\n|> x', 'a\nb\n')).toBe('> [!note]\na\nb\n|> x')
  })
})
