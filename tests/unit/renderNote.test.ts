import { describe, expect, it } from 'vitest'
import { labKinds } from '../../src/shared/lab/catalog'
import { fitLines, tableFit } from '../../src/shared/tableFit'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import type { RenderContext } from '../../src/renderer/src/print/renderNote'

const context: RenderContext = {
  notePath: 'notes/hw1.md',
  files: ['notes/hw1.md', 'notes/Newton.md', 'attachments/graph.png'],
  calloutLook: (kind) => ({ color: kind === 'theorem' ? 'purple' : 'blue', icon: 'M0 0' }),
  calloutTitle: (kind) => kind.charAt(0).toUpperCase() + kind.slice(1)
}

const render = (text: string): string => renderNote(text, context)

describe('rendering a note for print', () => {
  it('keeps escaped axis labels and the fit in print without showing the source comment', () => {
    const fit = tableFit({
      prefix: '', hasDelimiter: true, aligns: [null, null], rows: [['<Time> (s)', 'Distance (m)'], ['1', '2'], ['2', '4']]
    }, { x: 0, y: 1, first: 1, last: null })
    if ('problem' in fit) throw new Error(fit.problem)
    const html = render(['```plot local', ...fitLines(fit), '```'].join('\n'))
    expect(html).toContain('x · &lt;Time&gt; (s) / y · Distance (m)')
    expect(html).toContain('<svg')
    expect(html).not.toContain('table-fit')
  })

  it('prints lab values as a labeled table and keeps unrecognized content readable', () => {
    for (const kind of labKinds) {
      const table = render('```lab ' + kind + '\n```\n')
      expect(table).toContain('<table>')
      expect(table).toContain('Simulated data')
      expect(table).not.toMatch(/NaN|undefined|Infinity/)
    }
    const html = render('```lab pendulum\n```\n')
    expect(html).toContain('Simulated data')
    expect(html).toContain('<table>')
    expect(html).toContain('2.1529')
    expect(render('```lab titration\n<bad>\n```\n')).toContain('&lt;bad&gt;')
  })

  it('keeps prices literal before inline math in print', () => {
    const html = render('Items cost $5 and $10. Find $x$. Then $5 + 2$.')
    expect(html).toContain('Items cost $5 and $10. Find <span class="katex">')
    expect(html.match(/class="katex"/g)).toHaveLength(2)
    expect(html).not.toContain('katex-error')
  })

  it('sets math with KaTeX, inline and in blocks, and leaves prices alone', () => {
    const html = render('Newton: $F = ma$, costs $5 and $10.\n\n$$\n\\int_0^1 x\\,dx\n$$\n')
    expect(html).toContain('<span class="katex">')
    expect(html).toContain('costs $5 and $10.')
    expect(html).toMatch(/<div class="math-block"><span class="katex-display">/)
  })

  it('keeps single line breaks and drops front matter and comments', () => {
    const html = render('---\ntags: [hw]\n---\nfirst\nsecond %%hidden%%\n')
    expect(html).toBe('<p>first<br>\nsecond</p>\n')
  })

  it('distinguishes an inline break tag from a source newline in live cells', () => {
    const source = 'one<br />two\nthree'
    const cell = renderNote(source, { ...context, interactiveCell: true, liveCell: true })
    expect(cell).toContain('one<br data-cell-break="&lt;br /&gt;">two<br>\nthree')
    expect(render(source)).toBe('<p>one<br>two<br>\nthree</p>\n')
  })

  it('distinguishes a tight heading from a blank line only in notebook cells', () => {
    const source = '## First\nTight\n\n## Second\n\nSpaced'
    const cell = renderNote(source, { ...context, interactiveCell: true })
    expect(cell).toContain('<p data-source-line="2" data-adjacent="">Tight</p>')
    expect(cell).toContain('<p data-source-line="6">Spaced</p>')
    expect(render(source)).not.toContain('data-adjacent')
  })

  it('keeps block boundaries and original line numbers only in live notebook cells', () => {
    const source = '---\ntitle: Lab\n---\nStart\n\n~~~python\nx = 1\n~~~\n$$x$$\n\n| A |\n| --- |\n| B |'
    const cell = renderNote(source, { ...context, interactiveCell: true, liveCell: true })
    expect(cell).toContain('class="nb-fence" data-source-line="6" data-source-end="8"')
    expect(cell).toContain('class="math-block" data-source-line="9" data-adjacent=""')
    expect(cell).toContain('class="nb-table" data-source-line="11"')
    expect(renderNote(source, { ...context, interactiveCell: true })).not.toMatch(/nb-fence|nb-table/)
    expect(render(source)).not.toContain('data-source-line')
  })

  it('shows wiki links as text and embedded pictures as pictures', () => {
    const html = render('See [[Newton#Laws|the laws]] and [[Newton#Laws]].\n\n![[graph.png|120]] ![graph|60](../attachments/graph.png)')
    expect(html).toContain('<span class="internal-link">the laws</span>')
    expect(html).toContain('<span class="internal-link">Newton › Laws</span>')
    expect(html).toContain('<img src="stemma-file://workspace/attachments/graph.png" alt="graph.png" style="width:120px">')
    expect(html).toContain('<img src="stemma-file://workspace/attachments/graph.png" alt="graph" style="width:60px">')
  })

  it('keeps escaped targets only for interactive table previews', () => {
    const source = '| Note |\n| --- |\n| [[A & B#Say "hi"|alias]] |'
    const html = renderNote(source, { ...context, previewLinks: true })
    expect(html).toContain('data-wiki-target="A &amp; B" data-wiki-heading="Say &quot;hi&quot;">alias</span>')
    expect(render(source)).not.toContain('data-wiki-')
  })

  it('draws `---` under the title of a callout as a rule', () => {
    expect(render('> [!tip] 笔记\n> ---\n> body')).toMatch(/<span>笔记<\/span><\/div>\n<hr>\n<p>body<\/p>\n<\/div>/)
    expect(render('> [!tip]\n> body\n> ---')).toMatch(/<span>Tip<\/span><\/div>\n<h2>body<\/h2>\n<\/div>/)
    expect(render('> plain\n> ---')).toBe('<blockquote>\n<h2>plain</h2>\n</blockquote>\n')
  })

  it('makes callouts into boxes with a title, keeping their content', () => {
    const html = render('> [!theorem]- Pythagoras\n> $a^2 + b^2 = c^2$\n\n> [!note]\n> Plain\n')
    expect(html).toMatch(/^<div class="callout callout-purple" data-callout="theorem">\n<div class="callout-title"><svg[^]*<span>Pythagoras<\/span><\/div>\n<p><span class="katex">/)
    expect(html).toContain('<span>Note</span>')
    expect(html).not.toContain('[!')
    expect(html).not.toContain('<blockquote>')
  })

  it('draws commutative diagrams as grids of math, for their arrows to be laid out', () => {
    const html = renderNote('```tikzcd\nA \\arrow[r, "f"] & B\n```', context)
    expect(html).toContain('<figure class="diagram-figure"><div class="diagram" data-arrows=')
    expect(html).toContain('data-label="0,0"')
    expect(html).not.toContain('\\arrow')
  })

  it('shows task lists as boxes and code as written', () => {
    const html = render('- [ ] todo\n- [x] done\n\n```py\nprint("$x$ [[y]]")\n```\n')
    expect(html).toContain('<li class="task"><input type="checkbox" disabled> todo</li>')
    expect(html).toContain('<input type="checkbox" disabled checked> done')
    expect(html).toContain('print(&quot;$x$ [[y]]&quot;)')
  })
})

describe('review cases', () => {
  it('keeps comment marks inside code', () => {
    expect(render('`%%value%%` and %%gone%% here\n')).toBe('<p><code>%%value%%</code> and  here</p>\n')
    expect(render('Text\n\n    %%kept%%\n')).toContain('<pre><code>%%kept%%')
  })

  it('reads two formulas with text between them on one line', () => {
    const html = render('$$a$$ and $$b$$\n')
    expect(html.match(/katex-display/g)).toHaveLength(2)
    expect(html).toContain(' and ')
    expect(html).not.toContain('katex-error')
  })

  it('makes bold that ends in Chinese punctuation, and tables inside callouts', () => {
    expect(render('**第一条：上。**M01P07')).toContain('<strong>第一条：上。</strong>M01P07')
    const table = render('> [!note] 考试\n> | 项目 | 内容 |\n> | --- | --- |\n> | 日期 | $x^2$ |\n')
    expect(table).toContain('<table>')
    expect(table).toContain('<th>项目</th>')
    expect(table).toContain('katex')
  })

  it('shows pictures from the web at the width written with them', () => {
    expect(render('![syntax|231](https://example.com/a.svg)')).toContain('<img src="https://example.com/a.svg" alt="syntax" style="width:231px">')
  })

  it("shows a notebook cell's attached pictures, and only where a cell has them", () => {
    const withPictures = renderNote('![a plot](attachment:plot%20one.png) ![gone](attachment:gone.png)', {
      ...context,
      attachment: (name) => (name === 'plot one.png' ? 'data:image/png;base64,AAAA' : null)
    })
    expect(withPictures).toContain('<img src="data:image/png;base64,AAAA" alt="a plot">')
    expect(withPictures).toContain('gone')
    expect(withPictures).not.toContain('attachment:gone.png')
    expect(render('![a plot](attachment:plot.png)')).not.toContain('<img')
    const resized = renderNote('![a plot|96](attachment:plot.png)', {
      ...context,
      attachment: () => 'data:image/png;base64,AAAA'
    })
    expect(resized).toContain('<img src="data:image/png;base64,AAAA" alt="a plot" style="width:96px">')
  })

  it('ends a proof with ∎ unless it has one', () => {
    expect(render('> [!proof]\n> Clear.')).toContain('class="callout callout-blue callout-qed"')
    expect(render('> [!proof]\n> Clear. $\\blacksquare$')).not.toContain('callout-qed')
    expect(render('> [!theorem] T\n> True.')).not.toContain('callout-qed')
  })

  it('works out chemistry blocks for print', () => {
    const html = render('```ice\nHA(aq) <=> H+(aq) + A-(aq)\nI: 0.10, 0, 0\nKa = 1.8e-5\n```\n\n```reagents\nNaOH | 2.00 g | 1 equiv\n```')
    expect(html).toContain('chem-ice-table')
    expect(html).toContain('chem-reagents-table')
    expect(html).not.toContain('<code')
  })
})

describe('numbered equations in print', () => {
  const text = (html: string): string => html.replace(/<span class="katex-mathml">[\s\S]*?<\/math><\/span>/g, '').replace(/<[^>]+>/g, '')

  it('numbers a labeled formula and writes references in math and in the text', () => {
    const html = render(
      'By \\eqref{eq:newton} and $\\ref{eq:newton}$:\n\n$$\nF = ma \\label{eq:newton}\n$$\n\n$$\nE = mc^2\n$$\n\nNot \\eqref{eq:none}.'
    )
    expect(html).toContain('<span class="equation-ref">(1)</span>')
    expect(html).toContain('<span class="equation-ref equation-ref-missing">(??)</span>')
    expect(text(html)).toContain('(1)')
    // Only the labeled one has a number.
    expect(html.match(/class="katex-tag"/g)).toHaveLength(1)
    expect(html).not.toContain('katex-error')
  })

  it('numbers the rows of align, also inside a callout and a list', () => {
    const html = render('> [!note]\n> $$\n> \\begin{align}\n> a &= b \\\\\n> c &= d \\notag\n> \\end{align}\n> $$\n\n- item\n\n  $$x \\label{x}$$\n\nSee \\eqref{x}.')
    expect(html).not.toContain('katex-error')
    expect(html).toContain('<span class="equation-ref">(2)</span>')
  })

  it('writes a reference in a callout title with its number', () => {
    const html = render('> [!note] See \\eqref{x}\n> Text.\n\n$$x \\label{x}$$')
    expect(html).toContain('<span class="equation-ref">(1)</span>')
    expect(html).not.toContain('(??)')
  })

  it('numbers formulas in a footnote or a callout title where the note has them', () => {
    const footnote = render('Text^[See $$a \\label{a}$$]\n\n$$b \\label{b}$$\n\nSee \\eqref{a} and \\eqref{b}.')
    expect(footnote).toContain('<span class="equation-ref">(1)</span> and <span class="equation-ref">(2)</span>')
    const title = render('> [!note] $$a \\label{a}$$\n> Text.\n\n$$x \\label{x}$$\n\nSee \\eqref{x}.')
    expect(title).toContain('<span class="equation-ref">(2)</span>')
    expect(title.match(/class="katex-tag"/g)).toHaveLength(2)
  })

  it('numbers the same formula in the text and in a later callout title in that order', () => {
    const html = render('$$\\begin{equation}a\\end{equation}$$\n\n> [!note] $$\\begin{equation}a\\end{equation}$$\n> Text.')
    const shown = text(html)
    expect(shown.indexOf('(1)')).toBeGreaterThan(-1)
    expect(shown.indexOf('(1)')).toBeLessThan(shown.indexOf('(2)'))
  })

  it('typesets a reference to a formula whose tag is TeX', () => {
    const html = render('$$x \\tag{\\textbf{A}} \\label{x}$$\n\nSee \\eqref{x}.')
    const reference = /<span class="equation-ref">([\s\S]*?)<\/span>\.?<\/p>/.exec(html)?.[1] ?? ''
    expect(reference).toContain('katex')
    expect(text(reference)).not.toContain('\\textbf')
    expect(text(reference)).toContain('(A)')
  })

  it('numbers a folded notebook answer in source order and leaves print and outputs static', () => {
    const source = '$$x$$\n\n> [!note]- $$y$$\n> See \\eqref{x}.'
    const html = renderNote(source, {
      ...context,
      interactiveCell: true,
      equationLabels: new Map([['x', '7']]),
      equationDisplay: ['x \\tag{7}', 'y \\tag{8}']
    })
    expect(text(html)).toMatch(/x.*\(7\)[\s\S]*y.*\(8\)/)
    expect(html).toContain('<details')
    expect(html).toContain('<summary class="callout-title">')
    expect(html).toContain('data-equation-label="x">(7)</button>')
    expect(render(source)).not.toMatch(/<details|<summary|<button/)
  })

  it('explains missing values under both empty and partial notebook plots without changing print', () => {
    const source = '~~~plot\ny = g x\n~~~\n\n~~~plot\ny = x\ny = k x\n~~~'
    const html = renderNote(source, { ...context, interactiveCell: true })
    expect(html).toContain('<pre>')
    expect(html).toContain('Line 1: g has no value.')
    expect(html).toContain('<figure class="plot">')
    expect(html).toContain('Line 2: k has no value.')
    expect(render(source)).not.toContain('nb-science-warning')
  })

  it('reports a repeated label as text only in the authored cell', () => {
    const repeatedLabels = new Set(['a<b>'])
    const html = renderNote('$$y$$', { ...context, interactiveCell: true, repeatedLabels })
    expect(html).toContain('already has the label “a&lt;b&gt;”')
    expect(renderNote('$$y$$', { ...context, repeatedLabels })).not.toContain('nb-science-warning')
  })

  it('uses the note’s numbers when given them, as a table of the note does', () => {
    const html = renderNote('| a | b |\n| --- | --- |\n| $$y$$ | \\eqref{x} |', {
      ...context,
      equationLabels: new Map([['x', '7']]),
      equationDisplay: ['y \\tag{8}']
    })
    expect(html).toContain('<span class="equation-ref">(7)</span>')
    expect(html.match(/class="katex-tag"/g)).toHaveLength(1)
  })
})
