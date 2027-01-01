import { describe, expect, it } from 'vitest'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import type { RenderContext } from '../../src/renderer/src/print/renderNote'
import { previewRange } from '../../src/shared/notePreview'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'
import { noteToTex } from '../../src/shared/texExport'

const context: RenderContext = {
  notePath: 'notes/hw1.md',
  files: ['notes/hw1.md'],
  calloutLook: () => ({ color: 'blue', icon: 'M0 0' }),
  calloutTitle: (kind) => kind
}

const render = (text: string): string => renderNote(text, context)
const tex = (text: string): string =>
  noteToTex(text, { ...DEFAULT_TEX_PROFILES[0], standalone: false }, { notePath: 'notes/hw1.md', files: [], calloutTitle: (kind: string) => kind })
    .split('\n\n')
    .slice(1)
    .join('\n\n')
    .trim()

describe('Obsidian syntax in print', () => {
  it('numbers footnotes and lists them at the end', () => {
    const html = render('Claim[^ex] and $x$^[inline *note*].\n\n[^ex]: Morin, p.298 with $v_0$')
    expect(html).toContain('<sup class="footnote-ref"><a href="#fn1" id="fnref1">1</a></sup>')
    expect(html).toContain('<a href="#fn2" id="fnref2">2</a>')
    expect(html).toMatch(/<li id="fn1" class="footnote-item"><p>Morin, p.298 with <span class="katex">/)
    expect(html).toContain('<em>note</em>')
    expect(html).not.toContain('↩')
  })

  it('shows highlights, tags and formatting HTML, and drops block ids', () => {
    const html = render('A ==key== idea #physics <u>under</u> <span style="color: red; position: fixed">red</span><br>next ^block-1')
    expect(html).toBe(
      '<p>A <mark>key</mark> idea <span class="tag">#physics</span> <span style="text-decoration: underline">under</span> ' +
        '<span style="color: red">red</span><br>next</p>\n'
    )
  })

  it('omits anchor markers in exports and keeps examples literal', () => {
    const source = '<a id="start"></a>\n\nTry <a name="here"></a>H8.'
    expect(render(source)).toBe('<p>Try H8.</p>\n')
    expect(tex(source)).toBe('Try H8.')
    expect(render('`<a id="start"></a>`')).toContain('&lt;a id=')
  })

  it('leaves other HTML as text', () => {
    expect(render('<script>alert(1)</script> <u>open')).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt; &lt;u&gt;open</p>\n')
  })
})

describe('Obsidian syntax in LaTeX', () => {
  it('turns footnotes into \\footnote', () => {
    expect(tex('A[^1] and B[^1].\n\n[^1]: See $x$.')).toBe(
      'A\\footnote{See $x$.\\label{stemma-fn-1}} and B\\textsuperscript{\\ref{stemma-fn-1}}.'
    )
    expect(tex('A^[inline].')).toBe('A\\footnote{inline\\label{stemma-fn-1}}.')
  })

  it('keeps footnotes in callouts, in the title and the first paragraph', () => {
    expect(tex('> [!note] About[^a]\n> Claim[^a] and^[aside].\n\n[^a]: Alpha')).toBe(
      '\\begin{remark}[{About\\footnote{Alpha\\label{stemma-fn-1}}}]\n' +
        'Claim\\textsuperscript{\\ref{stemma-fn-1}} and\\footnote{aside\\label{stemma-fn-2}}.\n\\end{remark}'
    )
  })

  it('turns highlights, tags and formatting HTML into commands', () => {
    expect(tex('==key== #tag <u>u</u> <sup>2</sup>a<br>b ^id')).toBe(
      '\\providecommand{\\hl}[1]{#1}\n\\hl{key} \\#tag \\underline{u} \\textsuperscript{2}a\\\\\nb'
    )
  })
})

describe('link previews', () => {
  const note = '---\ntags: x\n---\n# A\nintro\n## B\nb text\n### C\nc text\n## D\nd text\n\nPara one\nwith id ^p1\n\nother'

  const shown = (subpath: string | null): string | null => {
    const range = previewRange(note, subpath)
    return range && note.slice(range.from, range.to)
  }

  it('shows a note without front matter, a section, or a block', () => {
    expect(shown(null)?.startsWith('# A')).toBe(true)
    expect(shown('B')).toBe('## B\nb text\n### C\nc text')
    expect(shown('A#D')).toBe('## D\nd text\n\nPara one\nwith id ^p1\n\nother')
    expect(shown('^p1')).toBe('Para one\nwith id ^p1')
    expect(shown('Nowhere')).toBeNull()
  })
})
