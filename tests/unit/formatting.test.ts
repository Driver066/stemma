import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { applyFormatById } from '../../src/renderer/src/editor/formatting'
import type { FileKind } from '../../src/renderer/src/editor/languages'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { moveStop, tabstopField } from '../../src/renderer/src/editor/snippets/tabstops'
import { allFormatEntries, formatEntry, LATEX_BAR, MARKDOWN_BAR } from '../../src/shared/formatting'
import { parseTemplate } from '../../src/renderer/src/editor/snippets/template'

/** An editor on `text`, in which `|` marks the cursor and `[...]` a selection. */
function editor(text: string): EditorState {
  const open = text.indexOf('[')
  const close = text.indexOf(']')
  const cursor = text.indexOf('|')
  let doc = text
  let selection: EditorSelection
  if (cursor >= 0) {
    doc = text.replace('|', '')
    selection = EditorSelection.single(cursor)
  } else if (open >= 0 && close > open) {
    doc = text.slice(0, open) + text.slice(open + 1, close) + text.slice(close + 1)
    selection = EditorSelection.single(open, close - 1)
  } else {
    selection = EditorSelection.single(text.length)
  }
  return EditorState.create({
    doc,
    selection,
    extensions: [
      markdown({ base: markdownLanguage, extensions: [mathSyntax] }),
      tabstopField,
      EditorState.allowMultipleSelections.of(true)
    ]
  })
}

function format(state: EditorState, id: string, kind: FileKind = 'markdown'): EditorState {
  const spec = applyFormatById(state, id, kind)
  if (!spec) throw new Error(`Nothing to do for ${id}`)
  return state.update(spec).state
}

/** The text with `|` at the cursor, or `[...]` around the selection. */
function show(state: EditorState): string {
  const { from, to } = state.selection.main
  const doc = state.doc.toString()
  if (from === to) return doc.slice(0, from) + '|' + doc.slice(from)
  return doc.slice(0, from) + '[' + doc.slice(from, to) + ']' + doc.slice(to)
}

function tab(state: EditorState): EditorState {
  const spec = moveStop(state, 1)
  if (!spec) throw new Error('No stop to move to')
  return state.update(spec).state
}

describe('the aids', () => {
  it('all parse as templates, and every button names an aid', () => {
    for (const entry of allFormatEntries()) {
      const { action } = entry
      if ('template' in action) {
        expect(() => parseTemplate(action.template)).not.toThrow()
        // Every template uses stops in a way that Tab can walk.
        expect(parseTemplate(action.template).text).not.toMatch(/\$\d|\$\{/)
      }
    }
    for (const item of [...MARKDOWN_BAR, ...LATEX_BAR]) {
      if (item.kind === 'button') expect(formatEntry(item.entry)).toBeDefined()
      if (item.kind === 'choose') for (const id of item.entries) if (id) expect(formatEntry(id), id).toBeDefined()
    }
  })
})

describe('wrapping', () => {
  it('puts markers around the selection and keeps it selected', () => {
    expect(show(format(editor('a [word] b'), 'md.bold'))).toBe('a **[word]** b')
  })

  it('takes markers away when they are already there', () => {
    expect(show(format(editor('a **[word]** b'), 'md.bold'))).toBe('a [word] b')
    expect(show(format(editor('a [**word**] b'), 'md.bold'))).toBe('a [word] b')
  })

  it('does not take one star of bold for italics', () => {
    expect(show(format(editor('a **[word]** b'), 'md.italic'))).toBe('a ***[word]*** b')
    expect(show(format(editor('a [**word**] b'), 'md.italic'))).toBe('a *[**word**]* b')
  })

  it('puts the cursor between new markers, and Tab leaves them', () => {
    const state = format(editor('a |b'), 'md.highlight')
    expect(show(state)).toBe('a ==|==b')
    expect(show(tab(state))).toBe('a ====|b')
  })

  it('takes an empty pair away again', () => {
    expect(show(format(editor('a ==|== b'), 'md.highlight'))).toBe('a | b')
  })
})

describe('line styles', () => {
  it('makes a heading, changes its level and takes it away', () => {
    let state = format(editor('Title|'), 'md.h2')
    expect(state.doc.toString()).toBe('## Title')
    state = format(state, 'md.h3')
    expect(state.doc.toString()).toBe('### Title')
    state = format(state, 'md.h3')
    expect(state.doc.toString()).toBe('Title')
  })

  it('numbers the selected lines and turns a bulleted list into a numbered one', () => {
    const state = format(editor('[- a\n- b\nc]'), 'md.ordered')
    expect(state.doc.toString()).toBe('1. a\n2. b\n3. c')
  })

  it('takes a list away when every line already is one', () => {
    expect(format(editor('[- a\n- b]'), 'md.bullet').doc.toString()).toBe('a\nb')
  })

  it('keeps quote marks in front of a list', () => {
    expect(format(editor('> it|em'), 'md.task').doc.toString()).toBe('> - [ ] item')
  })

  it('quotes lines and unquotes them', () => {
    const quoted = format(editor('[a\nb]'), 'md.quote')
    expect(quoted.doc.toString()).toBe('> a\n> b')
    expect(format(quoted, 'md.quote').doc.toString()).toBe('a\nb')
  })
})

describe('blocks and templates', () => {
  it('puts a block on lines of its own', () => {
    const state = format(editor('before| after'), 'md.hr')
    expect(state.doc.toString()).toBe('before\n---\n after')
  })

  it('wraps the selection in a code block', () => {
    const state = format(editor('[x = 1]'), 'md.codeblock.python')
    expect(state.doc.toString()).toBe('```python\nx = 1\n```\n')
  })

  it('makes the selected lines a callout', () => {
    const state = format(editor('[one\ntwo]'), 'md.callout.tip')
    expect(state.doc.toString()).toBe('> [!tip]\n> one\n> two')
  })

  it('keeps the quote marks of a callout on every line of a block', () => {
    const state = format(editor('> [!note]\n> |'), 'md.table')
    expect(state.doc.toString()).toBe('> [!note]\n> | A | B |\n> | --- | --- |\n> |  |  |\n> ')
    // The first stop holds "A", selected so that typing replaces it.
    expect(show(state).split('\n')[1]).toBe('> | [A] | B |')
  })

  it('keeps the indentation of the line for code', () => {
    const state = format(editor('def f():\n    |'), 'py.forRange', 'python')
    expect(state.doc.toString()).toBe('def f():\n    for i in range(n):\n        ')
  })
})

describe('math', () => {
  it('goes between dollars in the text of a note', () => {
    const state = format(editor('so |'), 'math.frac')
    expect(state.doc.toString()).toBe('so $\\frac{}{}$')
    expect(show(state)).toBe('so $\\frac{|}{}$')
    expect(show(tab(state))).toBe('so $\\frac{}{|}$')
  })

  it('goes in as it is inside math', () => {
    expect(format(editor('$a + |$'), 'math.sqrt').doc.toString()).toBe('$a + \\sqrt{}$')
  })

  it('takes the selection into the formula', () => {
    expect(format(editor('$[x+1]$'), 'math.frac').doc.toString()).toBe('$\\frac{x+1}{}$')
  })

  it('makes a block of math on an empty line, and for a matrix', () => {
    expect(format(editor('|'), 'math.sum').doc.toString()).toBe('$$\n\\sum_{i=1}^{n} \n$$')
    expect(format(editor('see |'), 'math.pmatrix').doc.toString()).toBe(
      'see \n$$\n\\begin{pmatrix}\n &  \\\\\n & \n\\end{pmatrix}\n$$'
    )
  })

  it('goes in as it is in a LaTeX file', () => {
    expect(format(editor('x |'), 'math.greek.alpha', 'latex').doc.toString()).toBe('x \\alpha ')
  })
})

describe('LaTeX', () => {
  it('wraps the selection in a command', () => {
    expect(show(format(editor('a [word]'), 'tex.bold', 'latex'))).toBe('a \\textbf{word}|')
  })

  it('names both ends of an environment at once', () => {
    const state = format(editor('|'), 'tex.environment', 'latex')
    expect(state.doc.toString()).toBe('\\begin{name}\n    \n\\end{name}\n')
    // Both "name"s are selected, so that typing renames the two together.
    expect(state.selection.ranges.length).toBe(2)
  })
})
