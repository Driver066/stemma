import { closeBrackets, insertBracket } from '@codemirror/autocomplete'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { languageSupport } from '../../src/renderer/src/editor/languages'
import type { FileKind } from '../../src/renderer/src/editor/languages'

/** Types `char` at `|` the way `closeBrackets` does, and gives the text after it with `|` at the cursor. */
async function type(marked: string, char: string, kind: FileKind = 'markdown'): Promise<string> {
  let state = EditorState.create({
    doc: marked.replace('|', ''),
    selection: { anchor: marked.indexOf('|') },
    extensions: [await languageSupport(kind), closeBrackets()]
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  const transaction = insertBracket(state, char)
  if (transaction) state = transaction.state
  else {
    // Left to the editor, which puts the character in plainly.
    const at = state.selection.main.head
    state = state.update({ changes: { from: at, insert: char }, selection: { anchor: at + 1 } }).state
  }
  const head = state.selection.main.head
  return state.sliceDoc(0, head) + '|' + state.sliceDoc(head)
}

describe('quotes in math', () => {
  it('types a second prime without adding a third', async () => {
    expect(await type("$$\n\\begin{align*}\nV'|\n\\end{align*}\n$$", "'")).toBe(
      "$$\n\\begin{align*}\nV''|\n\\end{align*}\n$$"
    )
    expect(await type("$f'|$", "'")).toBe("$f''|$")
    expect(await type("$$\nf'|", "'")).toBe("$$\nf''|")
  })

  it('does not pair quotes in an empty formula or in \\text{}', async () => {
    expect(await type('$|$', "'")).toBe("$'|$")
    expect(await type('$\\text{|}$', '"')).toBe('$\\text{"|}$')
  })

  it('still closes brackets in math', async () => {
    expect(await type('$f| $', '(')).toBe('$f(|) $')
  })

  it('still pairs quotes in text and code', async () => {
    expect(await type('say |', '"')).toBe('say "|"')
    expect(await type("```python\nx = |\n```", "'")).toBe("```python\nx = '|'\n```")
  })
})

describe('quotes in LaTeX files', () => {
  it('are never paired', async () => {
    expect(await type("$f'|$", "'", 'latex')).toBe("$f''|$")
    expect(await type('a |', "'", 'latex')).toBe("a '|")
  })
})
