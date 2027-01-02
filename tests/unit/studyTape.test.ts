import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { mathTables } from '../../src/renderer/src/editor/mathTables'
import { frontMatter } from '../../src/renderer/src/editor/frontMatter'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'
import { clearFormatting } from '../../src/renderer/src/editor/formatting'
import { unlink } from '../../src/renderer/src/editor/unlink'
import { syntaxTree } from '@codemirror/language'
import { erasePairs, stylePairs } from '../../src/renderer/src/editor/inlineStyles'
import { addTape, lineTools, tapeTargets } from '../../src/renderer/src/editor/tapeRanges'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import { withoutHidden } from '../../src/shared/noteMarkdown'

function note(doc: string): EditorState {
  return EditorState.create({ doc, extensions: [
    markdown({ base: markdownLanguage, extensions: [mathSyntax, wikiLinkSyntax, frontMatter, mathTables, obsidianSyntax] })
  ] })
}

function cover(state: EditorState, from = 0, to = state.doc.length) {
  return state.update({ changes: addTape(tapeTargets(state, from, to)) }).state
}

describe('study tape', () => {
  it('covers a backwards drag, preserving the answer through export and removal', () => {
    const before = note('借书用 borrow。')
    const after = cover(before, 10, 4)
    expect(after.doc.toString()).toBe('借书用 %%tape%%borrow%%/tape%%。')
    expect(withoutHidden(after.doc.toString())).toBe(before.doc.toString())
    expect(cover(after, 5, 18).doc.toString()).toBe(after.doc.toString())
    const { tapes } = lineTools(after, after.doc.line(1))
    expect(after.update({ changes: erasePairs(tapes) }).newDoc.toString()).toBe(before.doc.toString())
  })

  it('splits lines and skips list markers, comments, code, links and formulas', () => {
    const before = note('# 复习\n\n- **借入** 和 `lend`\n- $x+y$ [[笔记]] [label](dest) %%why%%\n\n~~~js\nanswer()\n~~~')
    const after = cover(before)
    expect(after.doc.line(1).text).toBe('# %%tape%%复习%%/tape%%')
    expect(after.doc.line(3).text).toBe('- **%%tape%%借入%%/tape%%** %%tape%%和%%/tape%% `lend`')
    for (const n of [4, 6, 7, 8]) expect(after.doc.line(n).text).toBe(before.doc.line(n).text)
    expect(withoutHidden(after.doc.toString())).toBe(withoutHidden(before.doc.toString()))
  })

  it('leaves literal and unpaired markers visible and ignores empty drags', () => {
    const state = note('`%%tape%%a%%/tape%%` %%tape%%b')
    expect(lineTools(state, state.doc.line(1)).tapes).toHaveLength(0)
    expect(tapeTargets(state, 2, 2)).toEqual([])
    expect(cover(note('---\nx: label\n---\n')).doc.toString()).toBe('---\nx: label\n---\n')
  })

  it('targets only paired styles, including nested styles and color, keeping tapes, code and unrelated attributes', () => {
    const state = note('**==%%tape%%力%%/tape%%==** <u>m</u> <span style="color: var(--color-red)">a</span> <span id="b">b</span> `**x**`')
    const formats = stylePairs(state, syntaxTree(state), 0, state.doc.length)
    expect(state.update({ changes: erasePairs(formats) }).newDoc.toString())
      .toBe('%%tape%%力%%/tape%% m a <span id="b">b</span> `**x**`')
  })
})

function sweep(doc: string): string {
  const state = note(doc)
  return state.update({ changes: erasePairs(stylePairs(state, syntaxTree(state), 0, doc.length)) }).newDoc.toString()
}

function clear(doc: string, from = 0, to = doc.length): string {
  const state = note(doc).update({ selection: { anchor: from, head: to } }).state
  return state.update(clearFormatting(state)!).newDoc.toString()
}

describe('formatting without unlinking', () => {
  it('treats styles inside and outside link labels alike and leaves destinations intact', () => {
    const source = '[**paper**](papers/__draft__.pdf "__title__") **[paper](a)** [==name==][__id__] [[__note__|alias]]'
    const result = '[paper](papers/__draft__.pdf "__title__") [paper](a) [name][__id__] [[__note__|alias]]'
    expect(sweep(source)).toBe(result)
    expect(clear(source)).toBe(result)
    const start = source.indexOf('draft')
    expect(clear(source, start, start + 5)).toBe(source)
  })

  it('preserves literal color tags in links and code even after removing its backticks', () => {
    const literal = "<span style='color:red'>x</span>"
    const source = '[label](a "' + literal + '") [[' + literal + '|alias]] '
    expect(clear(source + '`' + literal + '`')).toBe(source + literal)
  })

  it('visits definition and inline footnote bodies without touching their labels', () => {
    const source = '[^__n__]: **important**\n\nSee ^[==details==] and [^__n__].'
    const expected = '[^__n__]: important\n\nSee ^[details] and [^__n__].'
    expect(clear(source)).toBe(expected)
    expect(sweep(source)).toBe(expected)
    const at = source.indexOf('important')
    expect(clear(source, at, at + 9)).toBe(source.replace('**important**', 'important'))
  })

  it('keeps implicit reference keys, math, code, images, tape and embedded notes', () => {
    const source = '[**key**][] [**key**] $a*b$ `**code**` ![**alt**](a) ![[file|100]] %%tape%%text%%/tape%%'
    expect(sweep(source)).toBe(source)
  })

  it('removes paired Markdown styles across lines and only within individual cells', () => {
    expect(sweep('**a\nb** ==c\nd==')).toBe('a\nb c\nd')
    expect(sweep('| **head** | B |\n| --- | --- |\n| <b>one | two</b> ==three== |'))
      .toBe('| head | B |\n| --- | --- |\n| <b>one | two</b> three |')
  })

  it('recognizes rendered HTML styles and combined colors, preserving non-style attributes', () => {
    const keep = '<b id="here">x</b> <span style="color:red; margin:0">y</span> <a id="anchor"></a>'
    const styles = '<strong>bold</strong> <i>i</i> <del>s</del> <mark>m</mark> <font color="red">r</font>'
    const mixed = '<span style="color:red; background-color: yellow">both</span>'
    expect(sweep(styles + ' ' + mixed + ' ' + keep)).toBe('bold i s m r both ' + keep)
  })
})

describe('Remove Link', () => {
  it('renders character references literally after unlinking a wiki alias', () => {
    const state = note('[[Note|R&D &copy; &#65; &#x41;]]')
    const node = syntaxTree(state).topNode.firstChild!.firstChild!
    const result = state.update(unlink(state, node)!).newDoc.toString()
    expect(result).toBe('R&D \\&copy; \\&#65; \\&#x41;')
    const html = renderNote(result, {
      notePath: 'a.md', files: [],
      calloutLook: () => ({ color: 'blue', icon: '' }),
      calloutTitle: kind => kind
    })
    expect(html).toContain('R&amp;D &amp;copy; &amp;#65; &amp;#x41;')
  })

  it.each([
    ['[**label**](a "title")', '**label**'],
    ['[[Note#Section|alias]]', 'alias'],
    ['[[Note#Section]]', 'Note › Section'],
    ['[[#Section]]', 'Section'],
    ['[[Note]]', 'Note'],
    ['[[Note|#topic]]', '\\#topic'],
    ['[[Note|word ^block]]', 'word \\^block'],
    ['[[Note|# Results]]', '\\# Results'],
    ['[[Note|- item]]', '\\- item'],
    ['[[Note|1. item]]', '1\\. item'],
    ['[+ Item](note)', '\\+ Item'],
    ['[paper][] and [paper]\n\n[Paper]: paper.pdf', 'paper and [paper]\n\n[Paper]: paper.pdf'],
    ['[paper] and [paper][]\n\n[paper]: paper.pdf', 'paper and [paper][]\n\n[paper]: paper.pdf'],
    ['[paper][]\n\n~~~\n[paper]: paper.pdf\n~~~', null],
    ['[[Note|a_b]]', 'a_b'],
    ['[[Note|_alias_]]', '\\_alias\\_'],
    ['[[Note\\|alias]]', 'alias'],
    ['![alt](pic.png)', null],
    ['![[Note|embed]]', null],
    ['[ordinary brackets]', null],
    ['[](empty)', null]
  ])('keeps the label of %s or skips unsupported content', (doc, expected) => {
    const state = note(doc)
    const node = syntaxTree(state).topNode.firstChild!.firstChild!
    const spec = unlink(state, node)
    expect(spec ? state.update(spec).newDoc.toString() : null).toBe(expected)
    const reading = EditorState.create({ doc, extensions: [EditorState.readOnly.of(true)] })
    expect(unlink(reading, node)).toBeNull()
  })
})
