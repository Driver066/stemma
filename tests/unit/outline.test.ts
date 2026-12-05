import { describe, expect, it } from 'vitest'
import { outlineOf, plainHeading, texHeadings } from '../../src/shared/outline'
import { countWords, countedText } from '../../src/shared/wordCount'

describe('the outline', () => {
  it("lists a note's headings outside code and front matter, with their lines", () => {
    const text = '---\ntitle: x\n# not\n---\n# Part **A**\n\n```\n# code\n```\n## [[Kepler#Laws]] and $x$ ^b1\n'
    expect(outlineOf('hw.md', text)).toEqual([
      { level: 1, text: 'Part A', line: 5 },
      { level: 2, text: 'Kepler › Laws and $x$', line: 10 }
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
