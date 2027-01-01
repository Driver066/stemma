import { describe, expect, it } from 'vitest'
import { currentItem, headingParts, notebookFocusSection, notebookOutline, notebookSection, outlineOf, pdfOutline, plainHeading, texHeadings, texTitleMarkup } from '../../src/shared/outline'
import { sectionRange } from '../../src/shared/notePreview'
import { countWords, countedText } from '../../src/shared/wordCount'

describe('the outline', () => {
  it("lists a note's headings outside code and front matter, with their lines", () => {
    const text = '---\ntitle: x\n# not\n---\n# Part **A**\n\n```\n# code\n```\n## [[Kepler#Laws]] and $x$ ^b1\n'
    expect(outlineOf('hw.md', text)).toEqual([
      { level: 1, text: 'Part A', line: 5, markup: 'Part **A**' },
      { level: 2, text: 'Kepler › Laws and $x$', line: 10, markup: '[[Kepler#Laws]] and $x$ ^b1' }
    ])
  })

  it('keeps the inline code of a heading, and a heading of code alone', () => {
    expect(outlineOf('n.md', '# The `sort` function\n\n## `#include`\n\n```\n# `not` a heading\n```\n')).toEqual([
      { level: 1, text: 'The sort function', line: 1, markup: 'The `sort` function' },
      { level: 2, text: '#include', line: 3, markup: '`#include`' }
    ])
  })

  it('lists the sections of a LaTeX file from its top level', () => {
    const text = '\\section{Intro}\n% \\section{Hidden}\n\\subsection*[short]{Long {nested} title}\n\\section{Two}'
    expect(texHeadings(text)).toEqual([
      { level: 1, text: 'Intro', line: 1 },
      { level: 2, text: 'Long {nested} title', line: 3 },
      { level: 1, text: 'Two', line: 4 }
    ])
    expect(outlineOf('a.py', '# comment')).toEqual([])
  })

  it('skips inline TeX examples and respects escaped comments without losing later headings', () => {
    const text = [
      '\\verb|\\chapter{Example} %| \\section{A 50\\% share}',
      '\\verb*%\\part{Hidden}% \\subsection{Details}',
      '\\\\section{Not a command} \\\\% \\section{Comment}',
      '\\verb|\\section{Unfinished example}',
      '\\section{Next} % \\begin{verbatim}',
      '\\section{Last}'
    ].join('\n')
    expect(texHeadings(text)).toEqual([
      { level: 1, text: 'A 50\\% share', line: 1 },
      { level: 2, text: 'Details', line: 2 },
      { level: 1, text: 'Next', line: 5 },
      { level: 1, text: 'Last', line: 6 }
    ])
  })

  it.each(['verbatim', 'Verbatim*', 'lstlisting', 'minted', 'comment'])('ignores headings in %s blocks', (env) => {
    const text = [
      '\\section{Real}',
      '\\begin{' + env + '}',
      '\\chapter{Example}',
      '\\end{' + env + '} \\subsection{After}',
      '\\begin{' + env + '} \\section{Still typing}'
    ].join('\n')
    expect(outlineOf('a.tex', text)).toEqual([
      { level: 1, text: 'Real', markup: 'Real', line: 1 },
      { level: 2, text: 'After', markup: 'After', line: 4 }
    ])
  })

  it('shows the markup of LaTeX section titles as Markdown', () => {
    expect(outlineOf('a.tex', '\\section{The \\textbf{dual} of \\(V\\)}')).toEqual([
      { level: 1, text: 'The \\textbf{dual} of \\(V\\)', line: 1, markup: 'The **dual** of $V$' }
    ])
    expect(texTitleMarkup('\\emph{a \\texttt{b}}')).toBe('*a `b`*')
    // Math keeps its LaTeX for KaTeX.
    expect(texTitleMarkup('The $\\textbf{v}$ vector')).toBe('The $\\textbf{v}$ vector')
    expect(texTitleMarkup('\\(\\texttt{abc}\\) and \\textbf{$x$ bold}')).toBe('$\\texttt{abc}$ and **$x$ bold**')
    expect(texTitleMarkup('$$\\emph{a}$$ costs \\$5')).toBe('$$\\emph{a}$$ costs \\$5')
  })

  it('parses headings into math, code and marked runs', () => {
    expect(headingParts('S13P08 · $\\operatorname{Hom}(V,W)$ 的 **维数**')).toEqual([
      { kind: 'text', text: 'S13P08 · ' },
      { kind: 'math', tex: '\\operatorname{Hom}(V,W)' },
      { kind: 'text', text: ' 的 ' },
      { kind: 'strong', parts: [{ kind: 'text', text: '维数' }] }
    ])
    expect(headingParts('*it* and ~~old~~ and ==key== and `x*y*z`')).toEqual([
      { kind: 'em', parts: [{ kind: 'text', text: 'it' }] },
      { kind: 'text', text: ' and ' },
      { kind: 'del', parts: [{ kind: 'text', text: 'old' }] },
      { kind: 'text', text: ' and ' },
      { kind: 'mark', parts: [{ kind: 'text', text: 'key' }] },
      { kind: 'text', text: ' and ' },
      { kind: 'code', text: 'x*y*z' }
    ])
    // Bold around italic, math inside bold, and marks inside math left alone.
    expect(headingParts('***both*** **$a*b$ is** $$x_1 * y$$')).toEqual([
      { kind: 'strong', parts: [{ kind: 'em', parts: [{ kind: 'text', text: 'both' }] }] },
      { kind: 'text', text: ' ' },
      { kind: 'strong', parts: [{ kind: 'math', tex: 'a*b' }, { kind: 'text', text: ' is' }] },
      { kind: 'text', text: ' ' },
      { kind: 'math', tex: 'x_1 * y' }
    ])
    expect(headingParts('$5 and $10. Find $x$.')).toEqual([
      { kind: 'text', text: '$5 and $10. Find ' },
      { kind: 'math', tex: 'x' },
      { kind: 'text', text: '.' }
    ])
    // Not marks: snake_case, a lone star, prices, an escaped star; links show their text.
    expect(headingParts('snake_case_name * 2 costs $5 and $6 \\*no\\* [[a#b]] [**t**](x.md) ^id')).toEqual([
      { kind: 'text', text: 'snake_case_name * 2 costs $5 and $6 *no* a › b ' },
      { kind: 'strong', parts: [{ kind: 'text', text: 't' }] }
    ])
  })

  it("finds a heading's section by its line", () => {
    const text = '# A\n\ntext\n\n## B\n\nb text\n\n# C\nc'
    const headings = outlineOf('n.md', text)
    const shown = (line: number): string | undefined => {
      const range = sectionRange(text, headings, line)
      return range ? text.slice(range.from, range.to) : undefined
    }
    expect(shown(1)).toBe('# A\n\ntext\n\n## B\n\nb text')
    expect(shown(5)).toBe('## B\n\nb text')
    expect(shown(9)).toBe('# C\nc')
    expect(shown(40)).toBeUndefined()
  })

  it('reads headings plainly', () => {
    expect(plainHeading('`code` and *it* and [link](x.md) and [[a|b]]')).toBe('code and it and link and b')
  })
})

describe('counting words', () => {
  it('counts words of spaced scripts and each Chinese character', () => {
    expect(countWords("Newton's second law: F = ma, 2 times.")).toEqual({ words: 7, characters: 30 })
    expect(countWords('牛顿第二定律 F=ma')).toEqual({ words: 8, characters: 10 })
    expect(countedText('---\na: b\n---\nhello %%hidden%% world')).toBe('hello  world')
  })
})

describe('the outline of a notebook or a PDF', () => {
  it("lists a notebook's headings and its code cells under them", () => {
    const cells = [
      { cell_type: 'code', source: '\n\nimport numpy as np\nx = 1', execution_count: 3 },
      { cell_type: 'markdown', source: '# Setup **one**\n\ntext\n\n## Data\n```\n# not a heading\n```' },
      { cell_type: 'code', source: '', execution_count: null },
      { cell_type: 'raw', source: '# raw' },
      { cell_type: 'markdown', source: 'no heading' },
      { cell_type: 'code', source: 'x'.repeat(100) }
    ]
    const items = notebookOutline(cells)
    expect(items.map(({ kind, level, text, cell, line }) => ({ kind, level, text, cell, line }))).toEqual([
      { kind: 'code', level: 1, text: 'import numpy as np', cell: 0, line: 3 },
      { kind: 'heading', level: 1, text: 'Setup one', cell: 1, line: 1 },
      { kind: 'heading', level: 2, text: 'Data', cell: 1, line: 5 },
      { kind: 'code', level: 3, text: '', cell: 2, line: 1 },
      { kind: 'code', level: 3, text: 'x'.repeat(79) + '…', cell: 5, line: 1 }
    ])
    expect(items[0].count).toBe(3)
    // Underlined headings and headings in quotes count as the notebook shows them.
    expect(notebookOutline([{ cell_type: 'markdown', source: 'Intro\n=====\n\n> ## Quoted\n\n# Results' }]).map((item) => [item.level, item.text, item.line])).toEqual([
      [1, 'Intro', 1],
      [2, 'Quoted', 4],
      [1, 'Results', 6]
    ])
    expect(notebookOutline([{ cell_type: 'markdown', source: '%%\n# Hidden\n%%\n\n# Shown' }]).map((item) => item.text)).toEqual(['Shown'])
    expect(items[1].markup).toBe('Setup **one**')
    // The selected cell marks the last entry at or before it.
    expect(currentItem(items, { cell: 1 })).toBe(1)
    expect(currentItem(items, { cell: 2 })).toBe(3)
    expect(currentItem(items, { cell: 4 })).toBe(3)
    expect(currentItem([], { cell: 0 })).toBe(-1)

    // What the preview of an entry shows: a heading's cells up to the next heading at its level, or a code cell.
    expect(notebookSection(items, 0, cells.length)).toEqual({ first: 0, last: 0 })
    expect(notebookSection(items, 1, cells.length)).toEqual({ first: 1, last: 5 })
    expect(notebookSection(items, 2, cells.length)).toEqual({ first: 1, last: 5 })
    expect(notebookSection(items, 3, cells.length)).toEqual({ first: 2, last: 2 })
    expect(notebookSection(items, 9, cells.length)).toBeNull()
    const two = notebookOutline([
      { cell_type: 'markdown', source: '# A\n\n## A1' },
      { cell_type: 'code', source: 'a' },
      { cell_type: 'markdown', source: '## A2' },
      { cell_type: 'code', source: 'b' },
      { cell_type: 'markdown', source: '# B' }
    ])
    expect(two.map((item) => item.text)).toEqual(['A', 'A1', 'a', 'A2', 'b', 'B'])
    expect(notebookSection(two, 0, 5)).toEqual({ first: 0, last: 3 })
    expect(notebookSection(two, 1, 5)).toEqual({ first: 0, last: 1 })
    // A heading followed by one at its level in the same cell: that cell alone.
    expect(notebookSection(notebookOutline([{ cell_type: 'markdown', source: '# X\n\n# Y' }, { cell_type: 'code', source: 'c' }]), 0, 2)).toEqual({ first: 0, last: 0 })
    expect(notebookSection(two, 3, 5)).toEqual({ first: 2, last: 3 })
    expect(notebookSection(two, 5, 5)).toEqual({ first: 4, last: 4 })
  })

  it('focuses whole notebook sections, including nested headings and the preamble', () => {
    const cells = [
      { cell_type: 'code', source: '# Setup' },
      { cell_type: 'markdown', source: 'Introduction' },
      { cell_type: 'markdown', source: 'Falling\n=======' },
      { cell_type: 'code', source: 'g = 9.8' },
      { cell_type: 'markdown', source: '## Distance' },
      { cell_type: 'raw', source: '# Example' },
      { cell_type: 'markdown', source: '## Speed' },
      { cell_type: 'markdown', source: '# Results' }
    ]
    const headings = notebookOutline(cells, false)
    const focus = (cell: number) => notebookFocusSection(headings, cell, cells.length)
    expect(focus(1)).toEqual({ first: 0, last: 1 })
    expect(focus(3)).toEqual({ first: 2, last: 6 })
    expect(focus(5)).toEqual({ first: 4, last: 5 })
    expect(focus(6)).toEqual({ first: 6, last: 6 })
    expect(focus(7)).toEqual({ first: 7, last: 7 })
    expect(notebookFocusSection([], 1, 3)).toEqual({ first: 1, last: 1 })
  })

  it("lists a PDF's bookmarks by depth, and marks the one of the page shown", () => {
    const items = pdfOutline([
      { title: 'Contents', page: 1, items: [] },
      {
        title: '1.\n  Momentum',
        page: 2,
        bold: true,
        count: -1,
        items: [{ title: 'Conservation', page: 3, items: [] }]
      },
      { title: 'Web', page: null, items: [] },
      { title: '2. Energy', page: 3, count: 2, items: [] }
    ])
    expect(items).toEqual([
      { kind: 'bookmark', level: 1, text: 'Contents', page: 1, closed: false, bold: undefined, italic: undefined },
      { kind: 'bookmark', level: 1, text: '1. Momentum', page: 2, closed: true, bold: true, italic: undefined },
      { kind: 'bookmark', level: 2, text: 'Conservation', page: 3, closed: false, bold: undefined, italic: undefined },
      { kind: 'bookmark', level: 1, text: 'Web', page: null, closed: false, bold: undefined, italic: undefined },
      { kind: 'bookmark', level: 1, text: '2. Energy', page: 3, closed: false, bold: undefined, italic: undefined }
    ])
    expect(currentItem(items, { page: 1 })).toBe(0)
    expect(currentItem(items, { page: 2 })).toBe(1)
    // Of two bookmarks of the same page, the later one.
    expect(currentItem(items, { page: 5 })).toBe(4)
  })
})
