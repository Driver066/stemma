import { describe, expect, it } from 'vitest'
import {
  anchorsOf,
  attachmentFolder,
  attachmentName,
  blocksOf,
  freePath,
  imageSize,
  pastedImageName,
  findMarkdownLinks,
  findWikiLinks,
  headingsOf,
  lineOfSubpath,
  suggestLinkTargets,
  webImageAddress,
  markdownAddressFor,
  maskCode,
  resolveMarkdownAddress,
  resolveWikiTarget,
  rewriteLinks,
  wikiTargetFor,
  withImagePath,
  withImageWidth
} from '../../src/shared/links'
import { pathAfterMove } from '../../src/shared/paths'

const FILES = [
  'Physics/Newton.md',
  'Physics/Energy.md',
  'Math/Energy.md',
  'Math/Calculus/Limits.md',
  'attachments/graph.png',
  'Index.md'
]

describe('finding links', () => {
  it('reads targets, headings, shown text and embeds', () => {
    const text = 'See [[Newton]], [[Physics/Energy#Work|work]] and ![[graph.png]] or [[#Top]].'
    expect(findWikiLinks(text).map(({ embed, target, heading, alias }) => [embed, target, heading, alias])).toEqual([
      [false, 'Newton', null, null],
      [false, 'Physics/Energy', 'Work', 'work'],
      [true, 'graph.png', null, null],
      [false, '', 'Top', null]
    ])
    const [first] = findWikiLinks(text)
    expect(text.slice(first.from, first.to)).toBe('[[Newton]]')
    expect(text.slice(first.targetFrom, first.targetTo)).toBe('Newton')
  })

  it('leaves links in code alone', () => {
    const text = 'a `[[Not]]` b\n```\n[[Neither]]\n```\n[[Yes]] ``x [[No]] x``'
    expect(findWikiLinks(text).map((link) => link.target)).toEqual(['Yes'])
    expect(maskCode('x\n```py\ncode\n')).toBe('x\n     \n    \n')
  })

  it('keeps links after an escaped backtick and skips links inside the next code span', () => {
    const text = 'Ctrl+Shift+\\` [[Terminal]] `[[Code]]` and \\\\`[[Also code]]`'
    expect(findWikiLinks(text).map((link) => link.target)).toEqual(['Terminal'])
    expect(maskCode(text).length).toBe(text.length)
  })

  it('closes spans at the same backtick width and leaves unmatched runs literal', () => {
    const text = 'One `a `` [[Code]]` then ``b ` [[Also code]]`` and ``[[Visible]]`\n\n[[Next]]'
    expect(findWikiLinks(text).map((link) => link.target)).toEqual(['Visible', 'Next'])
    expect(maskCode(text).length).toBe(text.length)
  })

  it('finds Markdown links to files, not to the web or the same note', () => {
    const text = '[a](Physics/Newton.md) [b](https://x.org) [c](#top) ![d](<attachments/my graph.png>) [e](mailto:x@y)'
    expect(findMarkdownLinks(text).map((link) => link.address)).toEqual(['Physics/Newton.md', 'attachments/my graph.png'])
    expect(findMarkdownLinks(text, true).map((link) => link.address)).toContain('#top')
    expect(resolveMarkdownAddress('#top', 'Index.md', [])).toBe('Index.md')
    const [, picture] = findMarkdownLinks(text)
    expect(text.slice(picture.from, picture.to)).toBe('attachments/my graph.png')
  })
})

describe('resolving links', () => {
  it('keeps file-list order, duplicate names and relative paths across lookups', () => {
    const files = ['deep/z/note.md', 'z/Note.md', 'z/note', 'z/Note.md.md', 'A/Note.md', 'z/笔记.md']
    expect(resolveWikiTarget('z/note', 'x.md', files)).toBe('z/Note.md')
    expect(resolveWikiTarget('z/note', 'x.md', [...files].reverse())).toBe('z/note')
    expect(resolveWikiTarget('note', 'A/work.md', files)).toBe('A/Note.md')
    expect(resolveWikiTarget('note', 'z/work.md', files)).toBe('z/note')
    expect(resolveWikiTarget('../Z/笔记', 'A/work.md', files)).toBe('z/笔记.md')
    expect(resolveWikiTarget('./note.md', 'z/work.md', files)).toBe('z/Note.md')
    expect(resolveMarkdownAddress('../z/%E7%AC%94%E8%AE%B0.md', 'A/work.md', files)).toBe('z/笔记.md')
    expect(wikiTargetFor('A/Note.md', files)).toBe('A/Note')
    const moved = files.map((file) => file === 'A/Note.md' ? 'A/other.md' : file)
    expect(resolveWikiTarget('other', 'A/work.md', files)).toBeNull()
    expect(resolveWikiTarget('other', 'A/work.md', moved)).toBe('A/other.md')
    expect(resolveMarkdownAddress('Note.md', 'A/work.md', moved)).toBeNull()
  })

  it('finds a note by name, the closest one first, in any letter case', () => {
    expect(resolveWikiTarget('Newton', 'Index.md', FILES)).toBe('Physics/Newton.md')
    expect(resolveWikiTarget('newton', 'Index.md', FILES)).toBe('Physics/Newton.md')
    expect(resolveWikiTarget('Energy', 'Math/Calculus/Limits.md', FILES)).toBe('Math/Energy.md')
    expect(resolveWikiTarget('Energy', 'Physics/Newton.md', FILES)).toBe('Physics/Energy.md')
    expect(resolveWikiTarget('Missing', 'Index.md', FILES)).toBeNull()
  })

  it('finds a note or file by path, and the note itself for an empty target', () => {
    expect(resolveWikiTarget('Math/Energy', 'Physics/Newton.md', FILES)).toBe('Math/Energy.md')
    expect(resolveWikiTarget('Calculus/Limits', 'Index.md', FILES)).toBe('Math/Calculus/Limits.md')
    expect(resolveWikiTarget('graph.png', 'Index.md', FILES)).toBe('attachments/graph.png')
    expect(resolveWikiTarget('../Energy', 'Math/Calculus/Limits.md', FILES)).toBe('Math/Energy.md')
    expect(resolveWikiTarget('', 'Index.md', FILES)).toBe('Index.md')
  })

  it('names a file by its name when that is unique, else by its path', () => {
    expect(wikiTargetFor('Physics/Newton.md', FILES)).toBe('Newton')
    expect(wikiTargetFor('Math/Energy.md', FILES)).toBe('Math/Energy')
    expect(wikiTargetFor('attachments/graph.png', FILES)).toBe('graph.png')
  })

  it('resolves and writes relative Markdown addresses', () => {
    expect(resolveMarkdownAddress('../Physics/Newton.md#Laws', 'Math/Energy.md', FILES)).toBe('Physics/Newton.md')
    expect(resolveMarkdownAddress('Newton.md', 'Index.md', FILES)).toBeNull()
    expect(markdownAddressFor('attachments/my graph.png', 'Math/Calculus/Limits.md')).toBe(
      '../../attachments/my%20graph.png'
    )
    expect(markdownAddressFor('Physics/Newton.md', 'Physics/Energy.md')).toBe('Newton.md')
  })
})

describe('links after a move', () => {
  const moveOf = (from: string, to: string) => ({
    before: FILES,
    after: FILES.map((file) => pathAfterMove(file, from, to) ?? file),
    moved: (path: string) => pathAfterMove(path, from, to) ?? path
  })

  it('follows a renamed note, keeping headings and shown text', () => {
    const move = moveOf('Physics/Newton.md', 'Physics/Newton laws.md')
    expect(rewriteLinks('[[Newton#First|first law]] and [[Newton]]', 'Index.md', 'Index.md', move)).toBe(
      '[[Newton laws#First|first law]] and [[Newton laws]]'
    )
  })

  it('changes nothing when the name still leads to the note', () => {
    const move = moveOf('Physics/Newton.md', 'Mechanics/Newton.md')
    expect(rewriteLinks('[[Newton]]', 'Index.md', 'Index.md', move)).toBeNull()
  })

  it('writes a path when the new name is shared, and keeps writing paths', () => {
    const move = moveOf('Physics/Newton.md', 'Physics/Energy 2.md')
    expect(rewriteLinks('[[Physics/Newton]]', 'Index.md', 'Index.md', move)).toBe('[[Physics/Energy 2]]')
    const clash = moveOf('Math/Calculus/Limits.md', 'Math/Calculus/Energy.md')
    expect(rewriteLinks('[[Limits]]', 'Index.md', 'Index.md', clash)).toBe('[[Math/Calculus/Energy]]')
  })

  it('follows a moved folder and embeds, and fixes relative links of a moved note', () => {
    const move = moveOf('attachments', 'media')
    expect(rewriteLinks('![[attachments/graph.png]] ![x](attachments/graph.png)', 'Index.md', 'Index.md', move)).toBe(
      '![[media/graph.png]] ![x](media/graph.png)'
    )
    const note = moveOf('Index.md', 'Notes/Index.md')
    expect(rewriteLinks('[n](Physics/Newton.md#Laws) [[Newton]]', 'Index.md', 'Notes/Index.md', note)).toBe(
      '[n](../Physics/Newton.md#Laws) [[Newton]]'
    )
  })

  it('leaves links it cannot resolve, and links in code', () => {
    const move = moveOf('Physics/Newton.md', 'Physics/Isaac.md')
    expect(rewriteLinks('[[Nowhere]] `[[Newton]]`', 'Index.md', 'Index.md', move)).toBeNull()
  })
})

describe('places inside a note', () => {
  const note = '# Laws\nIntro\n```\n# not a heading\n```\n## First law  ##\nA body at rest. ^rest\n\nTable\n\n^table\n'

  it('lists headings outside code', () => {
    expect(headingsOf(note)).toEqual([
      { level: 1, text: 'Laws', line: 1 },
      { level: 2, text: 'First law', line: 6 }
    ])
  })

  it('lists inline and standalone block ids and jumps past examples with the same id', () => {
    const text = [
      '---', 'title: Example ^demo', '---',
      '```md', 'Code ^demo', '```',
      '$$', 'x ^demo', '$$',
      '%%', 'Comment ^demo', '%%',
      'A ^demo `suffix`', 'No space^demo', 'Body ^Demo  ',
      'Table', '', '^table-1'
    ].join('\r\n')
    expect(blocksOf(text)).toEqual([{ id: 'Demo', line: 15 }, { id: 'table-1', line: 16 }])
    expect(lineOfSubpath(text, '^demo')).toBe(15)
    expect(lineOfSubpath(text, '^TABLE-1')).toBe(16)
  })

  it('finds empty id and name anchors in prose, skipping examples, comments and unsafe tags', () => {
    const anchor = '<a id="instructor-trial"></a>'
    const text = [
      '---', 'title: ' + anchor, '---', '~~~', anchor, '~~~', '',
      '    ' + anchor, '', '`' + anchor + '`', '$' + anchor + '$', '%%' + anchor + '%%',
      '<!--', anchor, '-->', '\\' + anchor, '<a id="x" onclick="alert(1)"></a>',
      '<a href="#x"></a>', '<a id="x">text</a>', anchor, '', 'Try H8.',
      "Then <A NAME = '步骤_2'> </A> continue.", '<a id="end"></a>'
    ].join('\r\n')
    expect(anchorsOf(text)).toEqual([
      { id: 'instructor-trial', marker: 20, line: 22 },
      { id: '步骤_2', marker: 23, line: 23 },
      { id: 'end', marker: 24, line: 24 }
    ])
    expect(lineOfSubpath(text, '#instructor-trial')).toBe(22)
    expect(lineOfSubpath(text, '步骤_2')).toBe(23)
  })

  it('uses the first exact anchor and skips adjacent markers', () => {
    const note = '# Start\n<a id="start"></a>\n<a name="other"></a>\nBody\n<a id="start"></a>\nMore'
    expect(lineOfSubpath(note, 'start')).toBe(4)
    expect(lineOfSubpath(note, 'other')).toBe(4)
    expect(lineOfSubpath(note, 'Start')).toBe(1)
  })

  it('finds a heading or a block by its id', () => {
    expect(lineOfSubpath(note, 'first  LAW')).toBe(6)
    expect(lineOfSubpath(note, 'Laws#First law')).toBe(6)
    expect(lineOfSubpath(note, '^rest')).toBe(7)
    expect(lineOfSubpath(note, '^table')).toBe(9)
    expect(lineOfSubpath(note, 'Missing')).toBeNull()
  })
})

describe('suggesting link targets', () => {
  it('puts names that start with what was typed first, notes before other files', () => {
    expect(suggestLinkTargets('ene', FILES)).toEqual(['Math/Energy.md', 'Physics/Energy.md'])
    expect(suggestLinkTargets('calc', FILES)).toEqual(['Math/Calculus/Limits.md'])
    expect(suggestLinkTargets('', FILES).slice(0, 2)).toEqual(['Index.md', 'Math/Energy.md'])
    expect(suggestLinkTargets('gr', FILES)).toEqual(['attachments/graph.png'])
    expect(suggestLinkTargets('g', FILES)[0]).toBe('attachments/graph.png')
  })
})

describe('attachments', () => {
  it('finds the attachment folder from the vault setting', () => {
    expect(attachmentFolder('/', 'Math/Energy.md')).toBe('')
    expect(attachmentFolder('', 'Math/Energy.md')).toBe('')
    expect(attachmentFolder('./', 'Math/Energy.md')).toBe('Math')
    expect(attachmentFolder('./assets', 'Math/Energy.md')).toBe('Math/assets')
    expect(attachmentFolder('./assets', 'Index.md')).toBe('assets')
    expect(attachmentFolder('attachments', 'Math/Energy.md')).toBe('attachments')
  })

  it('picks a free name and names pasted pictures as Obsidian does', () => {
    expect(freePath('attachments', 'graph.png', FILES)).toBe('attachments/graph 1.png')
    expect(freePath('', 'graph.png', FILES)).toBe('graph.png')
    expect(pastedImageName(new Date(2026, 11, 5, 9, 4, 7), 'png')).toBe('Pasted image 20261205090407.png')
  })

  it('reads the size written with a picture', () => {
    expect(imageSize('300')).toEqual({ width: 300, height: null })
    expect(imageSize('graph|300x200')).toEqual({ width: 300, height: 200 })
    expect(imageSize('a graph')).toBeNull()
    expect(imageSize(null)).toBeNull()
  })
})

describe('review cases', () => {
  it('finds the address after a label with brackets of its own', () => {
    const text = '[value (SI)](old.md)'
    const [link] = findMarkdownLinks(text)
    expect(text.slice(link.from, link.to)).toBe('old.md')
  })

  it('leaves indented code and inline code over several lines alone', () => {
    const text = 'Text\n\n    [[Indented]]\n\n- item\n\n    [[InList]]\n\nA `span\n[[Spanned]]` and [[Real]]'
    expect(findWikiLinks(text).map((link) => link.target)).toEqual(['InList', 'Real'])
    expect(findWikiLinks('`a` [[b]] `c`').map((link) => link.target)).toEqual(['b'])
  })

  it('prefers the exact path from the root', () => {
    const files = ['Folder/note.md', 'Deep/Folder/note.md', 'Deep/Folder/Index.md']
    expect(resolveWikiTarget('Folder/note', 'Deep/Folder/Index.md', files)).toBe('Folder/note.md')
  })

  it('round-trips names with reserved characters in Markdown links', () => {
    const files = ['Chapter#1.md', 'Index.md']
    const address = markdownAddressFor('Chapter#1.md', 'Index.md')
    expect(address).toBe('Chapter%231.md')
    expect(resolveMarkdownAddress(address, 'Index.md', files)).toBe('Chapter#1.md')
    expect(resolveMarkdownAddress('a%2F..%2FIndex.md', 'Index.md', files)).toBeNull()
  })

  it('keeps the .markdown extension when following a move', () => {
    const before = ['notes/Old.markdown', 'Index.md']
    const move = {
      before,
      after: ['notes/New.markdown', 'Index.md'],
      moved: (path: string) => (path === 'notes/Old.markdown' ? 'notes/New.markdown' : path)
    }
    expect(rewriteLinks('[[notes/Old.markdown]]', 'Index.md', 'Index.md', move)).toBe('[[notes/New.markdown]]')
  })
})

describe('attachment names', () => {
  it('replaces what wiki links and file systems cannot carry', () => {
    expect(attachmentName('graph#1.png')).toBe('graph-1.png')
    expect(attachmentName('a|b [c].png')).toBe('a-b -c-.png')
    expect(attachmentName('Pasted image 20261205090407.png')).toBe('Pasted image 20261205090407.png')
    expect(attachmentName('.png')).toBe('file.png')
  })
})

describe('webImageAddress', () => {
  it('finds the address of a picture on the web', () => {
    const url = 'https://swcarpentry.github.io/shell-novice/fig/shell_command_syntax.svg'
    expect(webImageAddress(`![General syntax of a shell command|231](${url})`)).toBe(url)
    expect(webImageAddress(`![](<${url}>)`)).toBe(url)
    expect(webImageAddress(`![a](${url} "title")`)).toBe(url)
    expect(webImageAddress('![a](http://example.com/a.png)')).toBe('http://example.com/a.png')
  })

  it('leaves workspace files and other links alone', () => {
    expect(webImageAddress('![a](pics/a.png)')).toBeNull()
    expect(webImageAddress('[a](https://example.com)')).toBeNull()
    expect(webImageAddress('![a](file:///etc/passwd)')).toBeNull()
  })
})

describe('retargeting the edited picture in a note', () => {
  const copy = 'assets/Fig (1).png'
  const files = [copy, 'other/Fig (1).png']
  const replace = (source: string, reshape = true) => withImagePath(source, copy, 'lab/one.md', files, reshape)

  it('keeps a wiki caption, escapes and width, disambiguating the new name', () => {
    expect(replace('![[img.jpg\\|Fig. 1\\|320x80]]')).toBe('![[assets/Fig (1).png\\|Fig. 1\\|320]]')
    expect(replace('![[img.jpg|320x80]]', false)).toBe('![[assets/Fig (1).png|320x80]]')
    expect(replace('![[img.jpg|a caption]]')).toBe('![[assets/Fig (1).png|a caption]]')
  })

  it('keeps Markdown titles, angle brackets and alt text, and escapes the path', () => {
    const target = '../assets/Fig%20%281%29.png'
    expect(replace('![Force|300x200](<old photo.jpg> "sample")')).toBe('![Force|300](<' + target + '> "sample")')
    expect(replace('![](photo.jpg)')).toBe('![](' + target + ')')
    expect(replace('![Force](https://example.org/a.png)')).toBeNull()
    expect(replace('[[photo.jpg]]')).toBeNull()
    expect(replace('![[a.png]]![[a.png]]')).toBeNull()
  })
})

describe('setting the width of an embedded picture', () => {
  it('adds or replaces the size of a wiki embed, keeping shown text', () => {
    expect(withImageWidth('![[a.png]]', 300)).toBe('![[a.png|300]]')
    expect(withImageWidth('![[a.png|120]]', 300.4)).toBe('![[a.png|300]]')
    expect(withImageWidth('![[a.png|100x50]]', 240)).toBe('![[a.png|240]]')
    expect(withImageWidth('![[a.png|A graph]]', 240)).toBe('![[a.png|A graph|240]]')
    expect(withImageWidth('![[a.png|A graph|80]]', 240)).toBe('![[a.png|A graph|240]]')
    expect(withImageWidth('![[sub/a b.png]]', 90, true)).toBe('![[sub/a b.png\\|90]]')
    expect(withImageWidth('![[a.png\\|80]]', 90, true)).toBe('![[a.png\\|90]]')
  })

  it('adds or replaces the size of a Markdown picture', () => {
    expect(withImageWidth('![](a.png)', 200)).toBe('![|200](a.png)')
    expect(withImageWidth('![graph](../a.png)', 200)).toBe('![graph|200](../a.png)')
    expect(withImageWidth('![graph|50](https://x.org/a.svg)', 200)).toBe('![graph|200](https://x.org/a.svg)')
    expect(withImageWidth('![graph](a.png)', 200, true)).toBe('![graph\\|200](a.png)')
    expect(withImageWidth('[[a.png]]', 200)).toBeNull()
  })
})
