import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { ensureSyntaxTree } from '@codemirror/language'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { pairCenterTags, readCenterTag } from '../../src/shared/centered'
import { centerPairs } from '../../src/renderer/src/editor/centerBlocks'
import { applyFormatById, centeredBlockAt } from '../../src/renderer/src/editor/formatting'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import type { RenderContext } from '../../src/renderer/src/print/renderNote'
import { noteToTex } from '../../src/shared/texExport'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'

describe('the tags of a centered block', () => {
  it('reads the ways HTML and GitHub center', () => {
    expect(readCenterTag('<div align="center">')).toEqual({ closing: false, name: 'div' })
    expect(readCenterTag("<p align='center'>")).toEqual({ closing: false, name: 'p' })
    expect(readCenterTag('<div align=center>')).toEqual({ closing: false, name: 'div' })
    expect(readCenterTag('<div style="text-align: center;">')).toEqual({ closing: false, name: 'div' })
    expect(readCenterTag('  <CENTER>  ')).toEqual({ closing: false, name: 'center' })
    expect(readCenterTag('</div>')).toEqual({ closing: true, name: 'div' })
    expect(readCenterTag('</center>')).toEqual({ closing: true, name: 'center' })
  })

  it('leaves other HTML and tags with more on the line alone', () => {
    expect(readCenterTag('<div>')).toBeNull()
    expect(readCenterTag('<div align="right">')).toBeNull()
    expect(readCenterTag('<div align="center" onclick="x()">')).toBeNull()
    expect(readCenterTag('<div align="center">text</div>')).toBeNull()
    expect(readCenterTag('text')).toBeNull()
  })

  it('pairs each opening tag with the next closing tag of its name in its container', () => {
    const tag = (closing: boolean, name: string, container = '') => ({ tag: { closing, name }, container })
    const tags = [tag(false, 'div'), tag(false, 'center'), tag(true, 'center'), tag(true, 'div'), tag(true, 'div')]
    expect(pairCenterTags(tags)).toEqual([
      [tags[0], tags[3]],
      [tags[1], tags[2]]
    ])
    // A closing tag in a quote does not close an opening tag outside it.
    const apart = [tag(false, 'div'), tag(true, 'div', 'quote')]
    expect(pairCenterTags(apart)).toEqual([])
  })
})

const context: RenderContext = {
  notePath: 'notes/hw1.md',
  files: ['notes/hw1.md', 'attachments/graph.png'],
  calloutLook: () => ({ color: 'blue', icon: 'M0 0' }),
  calloutTitle: (kind) => kind
}

describe('printing a centered block', () => {
  it('centers what is between the tags, read as Markdown', () => {
    const html = renderNote('<div align="center">\n\n![[graph.png]]\n\n</div>\n\nAfter.', context)
    expect(html).toMatch(/^<div class="note-center">\n<p><img [^>]*graph\.png/)
    expect(html).toContain('</p>\n</div>\n<p>After.</p>')
    expect(html).not.toContain('align')
  })

  it('reads the Markdown between the tags without blank lines too', () => {
    const html = renderNote('Before\n<div align="center">\n**bold**\n</div>', context)
    expect(html).toBe('<p>Before</p>\n<div class="note-center">\n<p><strong>bold</strong></p>\n</div>\n')
  })

  it('centers inside a quote and leaves out a tag without its other half', () => {
    expect(renderNote('> <div align="center">\n>\n> quoted\n>\n> </div>', context)).toContain(
      '<blockquote>\n<div class="note-center">\n<p>quoted</p>\n</div>\n</blockquote>'
    )
    expect(renderNote('<div align="center">\n\nalone', context)).toBe('<p>alone</p>\n')
  })

  it('leaves tags in code alone', () => {
    expect(renderNote('```\n<div align="center">\n```', context)).toContain('&lt;div align=&quot;center&quot;&gt;')
  })
})

describe('a centered block in LaTeX', () => {
  it('is a center environment', () => {
    const profile = { ...DEFAULT_TEX_PROFILES[0], standalone: false }
    const tex = noteToTex('<div align="center">\n\nThe end.\n\n</div>', profile, { notePath: 'a.md', files: [], calloutTitle: (kind) => kind })
    expect(tex).toContain('\\begin{center}\nThe end.\n\\end{center}')
  })
})

/** An editor on `text`, in which `[...]` marks the selection. */
/** `[...]` marks the selection, or `⟦...⟧` where the text has brackets of its own. */
function editor(text: string): EditorState {
  const marks = text.includes('⟦') ? ['⟦', '⟧'] : ['[', ']']
  const open = text.indexOf(marks[0])
  const close = text.indexOf(marks[1])
  const doc = text.slice(0, open) + text.slice(open + 1, close) + text.slice(close + 1)
  const state = EditorState.create({
    doc,
    selection: EditorSelection.single(open, close - 1),
    extensions: [markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })]
  })
  ensureSyntaxTree(state, state.doc.length, 5000)
  // The state's own tree is the one from its creation, which a slow machine may not have
  // parsed to the end in its first few milliseconds: the next state takes the parse finished above.
  return state.update({}).state
}

function shown(state: EditorState): string {
  const { from, to } = state.selection.main
  const doc = state.doc.toString()
  return `${doc.slice(0, from)}[${doc.slice(from, to)}]${doc.slice(to)}`
}

function center(state: EditorState): EditorState {
  const spec = applyFormatById(state, 'md.center', 'markdown')
  if (!spec) throw new Error('Nothing to do')
  const next = state.update(spec).state
  ensureSyntaxTree(next, next.doc.length, 5000)
  return next.update({}).state
}

describe('centered blocks in the editor', () => {
  it('finds the pairs from the syntax tree, the Markdown between still Markdown', () => {
    const state = editor('[]<div align="center">\n![[a.png]]\n</div>\n\n```\n<div align="center">\n```')
    const pairs = centerPairs(state)
    expect(pairs).toHaveLength(1)
    expect(state.sliceDoc(pairs[0][0].from, pairs[0][1].to)).toBe('<div align="center">\n![[a.png]]\n</div>')
  })

  it('centers the paragraph the cursor is in, and takes the tags away again', () => {
    const state = editor('Intro\n\nOne\nt[]wo\n\nOutro')
    const centered = center(state)
    expect(shown(centered)).toBe('Intro\n\n<div align="center">\n\nOne\nt[]wo\n\n</div>\n\nOutro')
    expect(centeredBlockAt(centered)).not.toBeNull()
    expect(shown(center(centered))).toBe('Intro\n\nOne\nt[]wo\n\nOutro')
  })

  it('centers in a quote with its marks, and starts an empty block on a blank line', () => {
    expect(shown(center(editor('> [pic]')))).toBe('> <div align="center">\n>\n> [pic]\n>\n> </div>')
    expect(shown(center(editor('a\n\n[]\n\nb')))).toBe('a\n\n<div align="center">\n\n[]\n\n</div>\n\nb')
  })

  it('keeps a quote and the text beside it apart', () => {
    expect(shown(center(editor('Intro\n> [quote]')))).toBe('Intro\n> <div align="center">\n>\n> [quote]\n>\n> </div>')
    expect(shown(center(editor('[Intro]\n> quote')))).toBe('<div align="center">\n\n[Intro]\n\n</div>\n> quote')
  })

  it('leaves the header of a callout first in it', () => {
    expect(shown(center(editor('> [!note]\n> t⟦⟧ext')))).toBe('> [!note]\n> <div align="center">\n>\n> t[]ext\n>\n> </div>')
    expect(shown(center(editor('> [!note] Ti⟦⟧tle\n> text')))).toBe('> [!note] Ti[]tle\n> <div align="center">\n>\n> text\n>\n> </div>')
  })

  it('centers a quote and the text after it as two blocks', () => {
    expect(center(editor('[> quote\n\nplain]')).doc.toString()).toBe(
      '> <div align="center">\n>\n> quote\n>\n> </div>\n\n<div align="center">\n\nplain\n\n</div>'
    )
  })

  it('centers two quotes apart as two blocks', () => {
    expect(center(editor('[> first\n\n> second]')).doc.toString()).toBe(
      '> <div align="center">\n>\n> first\n>\n> </div>\n\n> <div align="center">\n>\n> second\n>\n> </div>'
    )
  })

  it('takes in a whole code block, blank lines and all', () => {
    expect(center(editor('```py\nx = []1\n\nprint(x)\n```')).doc.toString()).toBe(
      '<div align="center">\n\n```py\nx = 1\n\nprint(x)\n```\n\n</div>'
    )
  })

  it('keeps a callout header first when its body comes after a blank line', () => {
    expect(center(editor('> [!note] Ti⟦⟧tle\n>\n> Body')).doc.toString()).toBe(
      '> [!note] Title\n>\n> <div align="center">\n>\n> Body\n>\n> </div>'
    )
    expect(center(editor('> [!note] Ti⟦⟧tle\n\nAfter')).doc.toString()).toBe('> [!note] Title\n\nAfter')
    expect(center(editor('> [!note] Ti⟦⟧tle')).doc.toString()).toBe('> [!note] Title')
  })

  it('centers the whole code block from a blank line in it', () => {
    expect(center(editor('```py\nx = 1\n[]\nprint(x)\n```')).doc.toString()).toBe(
      '<div align="center">\n\n```py\nx = 1\n\nprint(x)\n```\n\n</div>'
    )
    expect(center(editor('---\ntitle: a\n[]\n---\n\nBody')).doc.toString()).toBe('---\ntitle: a\n\n---\n\nBody')
  })

  it('keeps a fence whole when a line in it starts like a quote', () => {
    expect(center(editor('```sh\necho []hi\n> out.txt\n```')).doc.toString()).toBe(
      '<div align="center">\n\n```sh\necho hi\n> out.txt\n```\n\n</div>'
    )
  })

  it('puts the tags of indented code outside its indentation', () => {
    expect(center(editor('Text\n\n    print([]1)')).doc.toString()).toBe('Text\n\n<div align="center">\n\n    print(1)\n\n</div>')
  })

  it('leaves front matter first in the note', () => {
    expect(center(editor('[---\ntitle: a\n---\n\nBody]')).doc.toString()).toBe('---\ntitle: a\n---\n\n<div align="center">\n\nBody\n\n</div>')
    expect(center(editor('---\nti[]tle: a\n---\n\nBody')).doc.toString()).toBe('---\ntitle: a\n---\n\nBody')
  })

  it('centers two list items apart', () => {
    expect(center(editor('- first\n\n  [second\n\n- third]')).doc.toString()).toBe(
      '- first\n\n  <div align="center">\n\n  second\n\n  </div>\n\n<div align="center">\n\n- third\n\n</div>'
    )
    expect(centerPairs(center(editor('- first\n\n  [second\n\n- third]')))).toHaveLength(2)
  })

  it('centers a list item apart from the paragraph above it in another item', () => {
    const state = center(editor('- first\n\n  [second\n- third]'))
    expect(state.doc.toString()).toBe('- first\n\n  <div align="center">\n\n  second\n\n  </div>\n<div align="center">\n\n- third\n\n</div>')
    expect(centerPairs(state)).toHaveLength(2)
  })

  it('keeps the header of a callout after other text first in its quote, centering the callout whole', () => {
    expect(center(editor('⟦Intro\n\n> [!note] Title\n> Body⟧')).doc.toString()).toBe(
      '<div align="center">\n\nIntro\n\n> [!note] Title\n> Body\n\n</div>'
    )
  })

  it('centers a heading apart from the list item paragraph above it', () => {
    const state = center(editor('- first\n\n  [second\n# Heading]'))
    expect(state.doc.toString()).toBe('- first\n\n  <div align="center">\n\n  second\n\n  </div>\n<div align="center">\n\n# Heading\n\n</div>')
    expect(centerPairs(state)).toHaveLength(2)
  })

  it('keeps a quote nested in a list item with the item', () => {
    expect(center(editor('[- first\n  > quoted]')).doc.toString()).toBe('<div align="center">\n\n- first\n  > quoted\n\n</div>')
  })

  it('keeps a quote nested in a list item after a blank line with the item', () => {
    expect(center(editor('[- first\n\n  > quoted]')).doc.toString()).toBe('<div align="center">\n\n- first\n\n  > quoted\n\n</div>')
  })

  it('takes in the rest of a list item when centering its first paragraph', () => {
    expect(center(editor('- fi[]rst\n\n  > quoted\n\nAfter')).doc.toString()).toBe(
      '<div align="center">\n\n- first\n\n  > quoted\n\n</div>\n\nAfter'
    )
  })

  it('takes in a callout nested in the list item whole', () => {
    expect(center(editor('⟦- first\n\n  > [!note] Title\n  > Body⟧')).doc.toString()).toBe(
      '<div align="center">\n\n- first\n\n  > [!note] Title\n  > Body\n\n</div>'
    )
  })

  it('centers a list with a nested item as one block', () => {
    expect(center(editor('[- a\n  - b]')).doc.toString()).toBe('<div align="center">\n\n- a\n  - b\n\n</div>')
  })

  it('keeps a lazy line of a quote in the quote', () => {
    expect(center(editor('> first\nsec[]ond')).doc.toString()).toBe('> <div align="center">\n>\n> first\nsecond\n>\n> </div>')
    expect(centerPairs(center(editor('> first\nsec[]ond')))).toHaveLength(1)
  })

  it('does not take a line under a quoted heading into the quote', () => {
    expect(center(editor('> # Heading\npla[]in')).doc.toString()).toBe('> # Heading\n<div align="center">\n\nplain\n\n</div>')
  })

  it('keeps the list marker before an opening tag when it takes the tags away', () => {
    expect(shown(center(editor('- <div align="center">\n\n  te[]xt\n\n  </div>\n- next')))).toBe('- te[]xt\n- next')
  })

  it('takes away a block written without blank lines, at the end of the note', () => {
    expect(shown(center(editor('<div align="center">\n[x]\n</div>')))).toBe('[x]')
  })
})

describe('a centered block in a Mathematica notebook', () => {
  it('keeps what is centered', async () => {
    const { noteToNotebook } = await import('../../src/shared/notebookExport')
    expect(noteToNotebook('<div align="center">\n\nKept text\n\n</div>', { name: 'a' })).toContain('Kept text')
  })
})
