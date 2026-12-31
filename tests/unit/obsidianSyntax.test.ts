import { parser as baseParser, GFM } from '@lezer/markdown'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'
import { findFootnotes } from '../../src/shared/footnotes'

const parser = baseParser.configure([GFM, mathSyntax, wikiLinkSyntax, obsidianSyntax])

const NAMES = new Set([
  'Highlight',
  'PercentComment',
  'PercentCommentBlock',
  'FootnoteRef',
  'InlineFootnote',
  'FootnoteDefinition',
  'FootnoteDefLabel',
  'HashTag',
  'BlockId',
  'LinkReference',
  'Link',
  'InlineMath',
  'HorizontalRule',
  'PageBreak',
  'SetextHeading2'
])

/** The nodes this test is about, as `Name:text`. */
function nodes(doc: string): string[] {
  const found: string[] = []
  parser.parse(doc).iterate({
    enter(node) {
      if (NAMES.has(node.name)) found.push(`${node.name}:${doc.slice(node.from, node.to)}`)
    }
  })
  return found
}

describe('Obsidian syntax', () => {
  it('reads highlights, also next to Chinese punctuation', () => {
    expect(nodes('a ==marked== b')).toEqual(['Highlight:==marked=='])
    expect(nodes('这是，==重点==。')).toEqual(['Highlight:==重点=='])
    expect(nodes('a == b == c')).toEqual([])
  })

  it('reads comments inside a line and over several lines', () => {
    expect(nodes('text %%hidden%% more')).toEqual(['PercentComment:%%hidden%%'])
    expect(nodes('%%\nline one\n\nline two\n%%\nafter')).toEqual(['PercentCommentBlock:%%\nline one\n\nline two\n%%'])
    expect(nodes('%% one line %%\nafter')).toEqual(['PercentCommentBlock:%% one line %%'])
  })

  it('reads footnote references, inline footnotes and definitions', () => {
    expect(nodes('Claim[^ex] and more^[said *here*].')).toEqual(['FootnoteRef:[^ex]', 'InlineFootnote:^[said *here*]'])
    // A definition with one word after it is no link reference.
    expect(nodes('[^1]: Morin')).toEqual(['FootnoteDefinition:[^1]: Morin', 'FootnoteDefLabel:[^1]:'])
    expect(nodes('[^ex]: David Morin, p.298\nsecond line [link](a.md)')).toEqual([
      'FootnoteDefinition:[^ex]: David Morin, p.298\nsecond line [link](a.md)',
      'FootnoteDefLabel:[^ex]:',
      'Link:[link](a.md)'
    ])
    // Definitions on consecutive lines are blocks of their own.
    expect(nodes('[^a]: Alpha\n[^b]: Beta')).toEqual([
      'FootnoteDefinition:[^a]: Alpha',
      'FootnoteDefLabel:[^a]:',
      'FootnoteDefinition:[^b]: Beta',
      'FootnoteDefLabel:[^b]:'
    ])
    // Real link references still work.
    expect(nodes('[a]: https://example.com')).toEqual(['LinkReference:[a]: https://example.com'])
  })

  it('leaves math alone', () => {
    expect(nodes('$x^[a]$ and $a==b$')).toEqual(['InlineMath:$x^[a]$', 'InlineMath:$a==b$'])
  })

  it('reads tags but not headings, numbers or anchors', () => {
    expect(nodes('#physics and #数学/分析 here')).toEqual(['HashTag:#physics', 'HashTag:#数学/分析'])
    expect(nodes('# Heading')).toEqual([])
    expect(nodes('issue #12 and a#b')).toEqual([])
  })

  it('reads `---` under the title of a callout as a rule, as Obsidian does', () => {
    const blocks = (doc: string): string[] => nodes(doc).filter((node) => !node.startsWith('Link:'))
    expect(blocks('> [!note] 笔记\n> ---\n> body')).toEqual(['HorizontalRule:---'])
    expect(blocks('> [!tip]\n> ---')).toEqual(['HorizontalRule:---'])
    // Under other lines, `---` still underlines a heading.
    expect(blocks('> [!tip]\n> body\n> ---')).toEqual(['SetextHeading2:body\n> ---'])
    expect(blocks('> plain\n> ---')).toEqual(['SetextHeading2:plain\n> ---'])
    // Only the first line of a quote is the title of a callout.
    expect(blocks('> ordinary\n>\n> [!note] x\n> ---')).toEqual(['SetextHeading2:[!note] x\n> ---'])
    expect(blocks('> [!note]\n> > [!tip] t\n> > ---')).toEqual(['HorizontalRule:---'])
    expect(blocks('[!note] not in a quote\n---')).toEqual(['SetextHeading2:[!note] not in a quote\n---'])
  })

  it('recognizes explicit PDF breaks between lines of prose, outside code, comments and math', () => {
    const div = '<div style="page-break-after: always;"></div>'
    expect(nodes(`one\n\\newpage\ntwo\n\\pagebreak\n${div}\n# three`)).toEqual([
      'PageBreak:\\newpage',
      'PageBreak:\\pagebreak',
      `PageBreak:${div}`
    ])
    expect(nodes('see \\newpage here\n\\pagebreak here\n\n    \\newpage\n\n~~~\n\\pagebreak\n~~~')).toEqual([])
    expect(nodes('$$\n\\newpage\n$$\n%%\n\\pagebreak\n%%')).toEqual(['PercentCommentBlock:%%\n\\pagebreak\n%%'])
  })

  it('reads block ids at the end of a line', () => {
    expect(nodes('Some text ^abc-123')).toEqual(['BlockId:^abc-123'])
    expect(nodes('x ^abc more')).toEqual([])
  })
})

describe('footnote index', () => {
  it('keeps empty indexes independent when adding or removing the only opener', () => {
    const prose = 'Text $x^2$ and [link](page.md)\n'.repeat(200)
    const empty = findFootnotes(prose)
    empty.numbers.set('unused', 1)
    expect(findFootnotes(prose + '^[only]').inline[0].text).toBe('only')
    expect(findFootnotes(prose + '[^only]').references[0].label).toBe('only')
    expect(findFootnotes(prose)).toEqual({
      definitions: new Map(), references: [], inline: [], numbers: new Map(), inlineNumbers: new Map()
    })
  })

  it('numbers footnotes in the order they are referred to', () => {
    const text = 'B[^b] then A[^a], inline^[note] and B again[^b].\n\n[^a]: Alpha\n[^b]: Beta\n  continued\n\n[^c]: unused'
    const notes = findFootnotes(text)
    expect([...notes.numbers]).toEqual([
      ['b', 1],
      ['a', 2],
      ['c', 4]
    ])
    expect([...notes.inlineNumbers.values()]).toEqual([3])
    expect(notes.definitions.get('b')?.text).toBe('Beta\ncontinued')
    expect(notes.references.map((ref) => ref.label)).toEqual(['b', 'a', 'b'])
  })

  it('uses actual blank lines to end a definition while ignoring labels in math and code', () => {
    const content = ['$x$', '`[^literal]: code`', 'last words'].join('\n')
    const notes = findFootnotes('[^a] and [^b]\n\n[^a]:' + content + '\n[^b]: second\n\nAfter.')
    expect([...notes.definitions.keys()]).toEqual(['a', 'b'])
    expect(notes.definitions.get('a')?.text).toBe(content)
    expect(notes.definitions.get('b')?.text).toBe('second')
  })

  it('ends a footnote at a line containing only comments, without absorbing the next paragraph', () => {
    for (const comment of [
      '%% hidden %%', '   %% hidden %%  ', '%% [^fake] %%  %% ^[fake] %%',
      '%%\n[^fake]: hidden\n%%', '%% `sample` and $x$ %%'
    ]) {
      const before = 'Body[^a].\n\n[^a]: First line'
      const text = before + '\n' + comment + '\nAfter words.[^b]\n\n[^b]: Second.'
      const notes = findFootnotes(text)
      expect(notes.definitions.get('a')).toMatchObject({ text: 'First line', to: before.length })
      expect(notes.definitions.get('b')?.from).toBe(text.indexOf('[^b]:'))
      expect([...notes.definitions.keys()]).toEqual(['a', 'b'])
      expect(notes.references.map(ref => ref.label)).toEqual(['a', 'b'])
      expect(notes.inline).toEqual([])
    }
  })

  it('keeps mixed lines and literal comment markers in the editable footnote source', () => {
    const content = [
      'First', '%% [^hidden] %% still here', '$x$ %% ^[hidden] %%', '`code` %% hidden %%',
      '`%% example %%`', '```', '%% example %%', '```', 'Last.'
    ].join('\n')
    const text = 'Body[^a].\n\n[^a]: ' + content + '\n%% stop %%\nAfter.'
    const notes = findFootnotes(text)
    const note = notes.definitions.get('a')!
    expect(note.text).toBe(content)
    expect(text.slice(note.textFrom, note.to)).toBe(content)
    expect(notes.references.map(ref => ref.label)).toEqual(['a'])
    expect(notes.inline).toEqual([])
  })

  it('leaves out footnotes in comments, as the export does', () => {
    const notes = findFootnotes('%% hidden^[draft] [^x] %% Visible^[real]\n\n%%\n[^x]: gone\n%%')
    expect([...notes.inlineNumbers.values()]).toEqual([1])
    expect(notes.references).toEqual([])
    expect(notes.definitions.size).toBe(0)
  })

  it('skips code and math, and finds definitions inside callouts', () => {
    const text = '`[^x]` $a^[b]$ real[^y]\n\n> [!note]\n> [^y]: In a callout'
    const notes = findFootnotes(text)
    expect(notes.references.map((ref) => ref.label)).toEqual(['y'])
    expect(notes.inline).toEqual([])
    expect(notes.definitions.get('y')?.text).toBe('In a callout')
  })
})
