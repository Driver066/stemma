import { describe, expect, it } from 'vitest'
import { headingParts, outlineOf, plainHeading, texHeadings, texTitleMarkup } from '../../src/shared/outline'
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

  it('lists the sections of a LaTeX file from its top level', () => {
    const text = '\\section{Intro}\n% \\section{Hidden}\n\\subsection*[short]{Long {nested} title}\n\\section{Two}'
    expect(texHeadings(text)).toEqual([
      { level: 1, text: 'Intro', line: 1 },
      { level: 2, text: 'Long {nested} title', line: 3 },
      { level: 1, text: 'Two', line: 4 }
    ])
    expect(outlineOf('a.py', '# comment')).toEqual([])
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
