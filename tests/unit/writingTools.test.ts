import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { buildWordnet, readWordnet, synonymsOf } from '../../src/shared/dictionary/wordnet'
import type { WordnetFiles } from '../../src/shared/dictionary/wordnet'
import { findFootnotes } from '../../src/shared/footnotes'
import { countedTextWithout, countNote, countWords, goalOf, goalState, hasTarget } from '../../src/shared/wordCount'

const DICT = join(__dirname, '../../node_modules/wordnet-db/dict')
const files: WordnetFiles[] = (
  [
    ['noun', 'noun'],
    ['verb', 'verb'],
    ['adjective', 'adj'],
    ['adverb', 'adv']
  ] as const
).map(([pos, name]) => ({ pos, data: readFileSync(join(DICT, `data.${name}`), 'utf8'), index: readFileSync(join(DICT, `index.${name}`), 'utf8') }))
const wordnet = readWordnet(buildWordnet(files))

describe('the offline dictionary', () => {
  it('gives senses with definitions, examples and synonyms', () => {
    const entry = wordnet.lookUp('happy')!
    expect(entry.word).toBe('happy')
    expect(entry.senses[0].pos).toBe('adjective')
    expect(entry.senses[0].definition).toBe('enjoying or showing or marked by joy or pleasure')
    expect(entry.senses[0].examples).toContain('a happy smile')
    expect(synonymsOf(entry.senses[0], 'happy')).toContain('blissful')
  })

  it('finds an inflected word under its dictionary form, the part of speech most used first', () => {
    expect(wordnet.lookUp('running')!.word).toBe('run')
    expect(wordnet.lookUp('running')!.senses[0].pos).toBe('verb')
    expect(wordnet.lookUp('studies')!.word).toBe('study')
    expect(wordnet.lookUp('stopped')!.word).toBe('stop')
    expect(wordnet.lookUp('Eigenvalues')!.word).toBe('eigenvalue')
  })

  it('has nothing for words it does not know', () => {
    expect(wordnet.lookUp('xyzzyq')).toBeNull()
    expect(wordnet.lookUp('  ')).toBeNull()
  })
})

describe('word goals', () => {
  it('reads the goal from the front matter, as written in several ways', () => {
    expect(goalOf('---\nword-goal: 1500\n---\nText')).toMatchObject({ words: 1500, wordsPerPage: 275 })
    expect(goalOf('---\nwordGoal: "1,500"\nword_limit: 2000\n---\n')).toMatchObject({ words: 1500, limit: 2000 })
    expect(goalOf('---\nword-goal: 1000-1200\n---\n')).toMatchObject({ words: 1000, limit: 1200 })
    expect(goalOf('---\n目标页数: 5\n每页字数: 500\n---\n')).toMatchObject({ pages: 5, wordsPerPage: 500 })
    expect(goalOf('---\nword-goal: 10\nword-count-skip: [math, references]\n---\n')?.skip).toEqual(['math', 'references'])
    expect(goalOf('---\ntitle: Essay\n---\n')).toBeNull()
    // YAML comments, as the manual's example has them.
    expect(goalOf('---\nword-goal: 1500          # the goal\nword-limit: "1800" # the most\n---\n')).toMatchObject({ words: 1500, limit: 1800 })
    // What to leave out, with no number to reach.
    const skipOnly = goalOf('---\nword-count-skip: [math]\n---\n')!
    expect(skipOnly.skip).toEqual(['math'])
    expect(hasTarget(skipOnly)).toBe(false)
    expect(hasTarget(goalOf('---\npage-goal: 2\n---\n')!)).toBe(true)
    expect(goalOf('No front matter')).toBeNull()
  })

  it('says whether a count is under the goal, has reached it, or is over the limit', () => {
    const goal = goalOf('---\nword-goal: 10\nword-limit: 12\n---\n')!
    expect(goalState(5, goal)).toBe('under')
    expect(goalState(10, goal)).toBe('reached')
    expect(goalState(13, goal)).toBe('over')
  })

  it('leaves out math, code, quotes and the references, as asked', () => {
    const text = [
      'One two $x + y$ three.',
      '$$',
      'E = mc^2',
      '$$',
      '```python',
      'print("hello world")',
      '```',
      '> A quoted sentence here.',
      '',
      '> [!note] A callout',
      '> stays counted.',
      '',
      '## References',
      'Smith, J. (2020). A book.',
      '## Appendix',
      'Kept.'
    ].join('\n')
    const words = (skip: Parameters<typeof countedTextWithout>[1]): number => countWords(countedTextWithout(text, skip)).words
    const all = words([])
    expect(words(['math'])).toBe(all - 2 - 3)
    expect(words(['code'])).toBe(all - countWords('```python print("hello world") ```').words)
    expect(words(['quotes'])).toBe(all - 4)
    expect(words(['references'])).toBe(all - countWords('References Smith, J. (2020). A book.').words)
  })

  it('finds the references under a Setext heading, and ends them at one', () => {
    const refs = (text: string): number => countWords(countedTextWithout(text, ['references'])).words
    expect(refs('Body text.\n\nReferences\n----------\nSmith, J. A book.')).toBe(2)
    expect(refs('Body text.\n\n## References\nSmith, J. A book.\n\nAppendix\n========\nKept here.')).toBe(5)
  })

  it('leaves out a fenced block inside a quote', () => {
    expect(countWords(countedTextWithout('Before.\n\n> ```text\n> hidden words\n> ```\n\nAfter.', ['code'])).words).toBe(2)
  })

  it('leaves out the lazy continuation of a quote', () => {
    expect(countWords(countedTextWithout('Before.\n\n> Quoted first line\ncontinued quote here\n\nAfter.', ['quotes'])).words).toBe(2)
  })

  it('leaves out indented code inside a list item, but not its paragraphs', () => {
    expect(countWords(countedTextWithout('Before.\n\n- item\n\n      hidden code words\n\nAfter.', ['code'])).words).toBe(3)
    expect(countWords(countedTextWithout('Before.\n\n- item\n\n  kept second paragraph\n\n    - nested\n\n      kept nested paragraph\n\nAfter.', ['code'])).words).toBe(10)
    expect(countWords(countedTextWithout('Before.\n\n    hidden code\n\nAfter.', ['code'])).words).toBe(2)
    expect(countWords(countedTextWithout('- item\n\nOutside.\n\n    hidden code\n\nAfter.', ['code'])).words).toBe(3)
  })

  it('does not go on with a quote after a quoted heading or blank line', () => {
    expect(countWords(countedTextWithout('> # Quoted heading\nAfter words.', ['quotes'])).words).toBe(2)
    expect(countWords(countedTextWithout('> Quoted paragraph\n>\nAfter words.', ['quotes'])).words).toBe(2)
  })

  it('keeps the prose of a callout after code in it, when quotes are left out', () => {
    const text = '> [!note]\n> Kept intro.\n> ```\n> x = 1\n> ```\n> Kept outro.'
    expect(countWords(countedTextWithout(text, ['quotes'])).words).toBe(countWords(countedTextWithout(text, [])).words)
  })

  it('ends a fenced block in a quote where the quote ends', () => {
    expect(countWords(countedTextWithout('Before.\n\n> ```text\n> hidden words\n\nAfter words.', ['code'])).words).toBe(3)
  })

  it('leaves out a code span that goes over a line break', () => {
    expect(countWords(countedTextWithout('Before.\n`hidden\nwords`\nAfter.', ['code'])).words).toBe(2)
    expect(countWords(countedTextWithout('Before `$a\nb$` after.', ['math'])).words).toBe(countWords('Before `$a\nb$` after.').words)
  })

  it('leaves out a fenced block in a list item, and the prose after it stays', () => {
    expect(countWords(countedTextWithout('Before.\n\n- ```text\n  hidden words\n  ```\n\nAfter words.', ['code'])).words).toBe(3)
  })

  it('reads word-count-skip as a YAML list, quoted or on lines of its own', () => {
    expect(goalOf('---\nword-count-skip: ["math", "code"]\n---\n')?.skip).toEqual(['math', 'code'])
    expect(goalOf("---\nword-count-skip:\n  - math\n  - 'code'\nword-goal: 500\n---\n")).toMatchObject({ skip: ['math', 'code'], words: 500 })
  })

  it('counts a footnote once, with the same totals for named, repeated and inline forms', () => {
    const note = '访谈记录，第2页。'
    for (const text of [
      `城市记忆。^[${note}]`,
      `城市记忆。[^a]\n\n[^a]: ${note}`,
      `城市[^城2026]记忆。[^城2026]\n\n[^城2026]: ${note}`
    ]) {
      const skip = ['math', 'code', 'quotes', 'references'] as const
      expect(countNote(text, skip)).toEqual({ words: 11, bodyWords: 4, footnoteWords: 7, characters: 14 })
      expect(countNote(text, [...skip, 'footnotes'])).toEqual({ words: 4, bodyWords: 4, footnoteWords: 7, characters: 5 })
      expect(countWords(countedTextWithout(text, ['footnotes'])).words).toBe(4)
    }
    expect(goalOf('---\n字数不计: [脚注, 公式]\n---\n')?.skip).toEqual(['math', 'footnotes'])
    expect(goalOf('---\nword-count-skip: [footnotes]\n---\n')?.skip).toEqual(['footnotes'])
    expect(goalOf('---\nword-count-skip: []\n---\n')?.skip).toEqual([])
  })

  it('handles adjacent words, nested brackets, references within notes, continuations and missing definitions', () => {
    const text = 'First^[see [figure one] and [^a]]second[^missing].\n\n[^a]: Source\n  continued\n[^b]: Other.\n\nAfter.'
    expect(countNote(text, [])).toMatchObject({ words: 10, bodyWords: 3, footnoteWords: 7 })
    expect(countNote(text, ['footnotes'])).toMatchObject({ words: 3, bodyWords: 3, footnoteWords: 7 })
  })

  it('keeps a named note together across a whole line of math or code, even when excluded', () => {
    for (const literal of ['$x$', '`x`', '$$\nx\n$$', '\\[x\\]']) {
      const text = ['Body[^a].', '', '[^a]: First line', literal, 'last words'].join('\n')
      expect(countNote(text, ['footnotes'])).toMatchObject({ words: 1, bodyWords: 1, footnoteWords: 5 })
      expect(countNote(text, ['footnotes', 'math', 'code'])).toMatchObject({ words: 1, bodyWords: 1, footnoteWords: 4 })
    }
  })

  it('distinguishes literal labels inside a fenced example from a new definition and a real blank line', () => {
    const text = ['Body[^a].', '', '[^a]: First', '```text', '[^fake]: sample', '```', '[^b]:$x$', 'last words', '   ', 'After.'].join('\n')
    expect(countNote(text, ['footnotes'])).toMatchObject({ words: 2, bodyWords: 2, footnoteWords: 7 })
    expect(countNote(text, ['code', 'math'])).toMatchObject({ words: 5, bodyWords: 2, footnoteWords: 3 })
  })

  it('ignores quote and reference markers inside multiline literals while finding footnotes', () => {
    for (const literal of ['$$\nx\n> 0\n$$', '\\[\n# References\n\\]', '`x\n> 0`', '`x\n## References`']) {
      const plain = 'Before.\n' + literal + '\nAfter words.'
      const skip = ['math', 'code', 'quotes', 'references'] as const
      expect(countNote(plain, skip).bodyWords).toBe(3)
      expect(countNote(plain + '^[note]', skip)).toMatchObject({ words: 4, bodyWords: 3, footnoteWords: 1 })
      const named = plain + '[^a]\n\n[^a]: First\n' + literal + '\nLast'
      expect(countNote(named, [...skip, 'footnotes'])).toMatchObject({ words: 3, bodyWords: 3, footnoteWords: 2 })
      expect(countNote(named, ['quotes', 'references'])).toEqual(countNote(named, []))
    }
    const comparison = 'Before.\n$$\nx\n> 0\n$$\nAfter words.^[note]'
    expect(countNote(comparison, ['math', 'quotes'])).toMatchObject({ words: 4, bodyWords: 3, footnoteWords: 1 })
    const end = '\n\n> quote^[skip]\n\n# References\nskip^[skip]'
    expect(countNote(comparison + end, ['math', 'quotes', 'references'])).toMatchObject({ words: 4, bodyWords: 3, footnoteWords: 1 })
  })

  it('follows a quoted paragraph made only of a literal, with or without a footnote', () => {
    for (const content of ['`quoted`', '$x$', '\\(x\\)', '`# References`', '`> not a quote`']) {
      for (const suffix of ['', '^[note]', '[^a]']) {
        const quoted = '> ' + content + '\nlazy words.' + suffix
        for (const skip of [['quotes'], ['quotes', 'code', 'math', 'references']] as const) {
          expect(countNote(quoted, skip)).toMatchObject({ words: 0, bodyWords: 0, footnoteWords: 0 })
          expect(countNote(quoted + '\n\nKept.', skip).words).toBe(1)
          expect(countNote('> ' + content + '\n>\nKept.', skip).words).toBe(1)
        }
      }
    }
  })

  it('treats a comment-only line as a boundary except inside a code example', () => {
    const text = ['Body[^a].', '', '[^a]: First', '~~~', '%% example %%', '~~~', 'Last.', '%% hidden %%', 'After words.'].join('\n')
    expect(countNote(text, ['footnotes'])).toMatchObject({ words: 3, bodyWords: 3, footnoteWords: 3 })
    expect(countNote(text, ['code'])).toMatchObject({ words: 5, bodyWords: 3, footnoteWords: 2 })
  })

  it('applies the other exclusions to both subtotals', () => {
    const text = [
      'Body^[visible `code` $x$]. %%hidden^[draft]%%',
      '',
      '> quote^[excluded]',
      '',
      '[^n]: Another $y$',
      '',
      '## References',
      'source^[excluded]'
    ].join('\n')
    const skip = ['math', 'code', 'quotes', 'references'] as const
    expect(countNote(text, skip)).toMatchObject({ words: 3, bodyWords: 1, footnoteWords: 2 })
    expect(countNote(text, [...skip, 'footnotes'])).toMatchObject({ words: 1, bodyWords: 1, footnoteWords: 2 })
  })

  it('recognizes real footnotes between escaped backticks and math delimiters', () => {
    for (const [open, close] of [['`', '`'], ['$', '$'], ['\\(', '\\)'], ['\\[', '\\]']]) {
      for (const n of [0, 1, 2, 3]) {
        const slashes = '\\'.repeat(n)
        const text = 'Use ' + slashes + open + 'one^[note words] two' + slashes + close + ' here.'
        const escaped = n % 2 === 1
        expect(countNote(text, ['footnotes'])).toMatchObject({ words: escaped ? 4 : 6, footnoteWords: escaped ? 2 : 0 })
        expect(countNote(text, ['footnotes', 'math', 'code']).words).toBe(escaped ? 4 : 2)
        if (open === '`' || open === '$') expect(findFootnotes(text).inline).toHaveLength(escaped ? 1 : 0)
      }
    }
  })

  it('keeps escaped punctuation separate from later code and adjacent formulas', () => {
    const text = 'Use \\`one[^a] `code^[literal]` and ``a ` b^[literal]`` $x$$y^[literal]$ here.\n\n[^a]: note words'
    expect(countNote(text, ['code', 'math', 'footnotes'])).toMatchObject({ words: 4, footnoteWords: 2 })
    expect(countNote(text, ['footnotes']).footnoteWords).toBe(2)
    expect(countNote('Use \\`one two\\` here.', ['code']).words).toBe(4)
    expect(countNote('Use `x\\` then^[real] here.', ['code', 'footnotes'])).toMatchObject({ words: 3, footnoteWords: 1 })
  })

  it('keeps footnote examples in code, math and escaped text literal', () => {
    const examples = [
      '`foo^[bar] [^abc]` $a^[x]$ \\(b^[y]\\) \\^[literal] \\[^literal]',
      '',
      '> ```text',
      '> [^ref]: note',
      '> ```',
      '',
      '    ^[kept]',
      '',
      '- ~~~',
      '  ^[code]',
      '  ~~~'
    ].join('\n')
    expect(countNote(examples, ['footnotes'])).toMatchObject({ ...countWords(examples), footnoteWords: 0 })
  })

  it('takes no > in code for a quote, when code is counted', () => {
    const text = 'Before.\n```text\n> sample words\n```\nAfter.'
    expect(countWords(countedTextWithout(text, ['quotes'])).words).toBe(countWords(countedTextWithout(text, [])).words)
  })

  it('takes no $ in code for math, when code is counted', () => {
    const math = (text: string): number => countWords(countedTextWithout(text, ['math'])).words
    expect(math('Use `$x + y$` here.')).toBe(math('Use `x + y` here.'))
    expect(math('Before.\n```\n$$\n```\nMiddle words here.\n$$a$$\nAfter.')).toBe(5)
  })

  it('takes no heading in a code block for the references, when code is counted', () => {
    const text = 'Body text.\n\n```md\n## References\nexample\n```\nAfter that, more prose.'
    expect(countWords(countedTextWithout(text, ['references'])).words).toBe(countWords(countedTextWithout(text, [])).words)
    expect(countWords(countedTextWithout(text, ['references', 'code'])).words).toBe(6)
  })

  it('leaves out every line of a code block, and the prose after it stays', () => {
    const text = ['Before it.', '```', 'one two', 'three four', 'five six', '```', 'After it here.'].join('\n')
    expect(countWords(countedTextWithout(text, ['code'])).words).toBe(5)
    // A block never closed runs to the end.
    expect(countWords(countedTextWithout('Words here.\n```\ncode code\nmore code', ['code'])).words).toBe(2)
    // An indented block, but not the indented lines of a list.
    expect(countWords(countedTextWithout('Before.\n\n    hidden words\n    more\n\nAfter.', ['code'])).words).toBe(2)
    expect(countWords(countedTextWithout('- Item one\n\n    still the item\n\nAfter.', ['code'])).words).toBe(6)
    // An empty block, and one closed by a longer fence.
    expect(countWords(countedTextWithout('Before.\n```\n```\nAfter.', ['code'])).words).toBe(2)
    expect(countWords(countedTextWithout('Before.\n```\ncode\n````\nAfter.', ['code'])).words).toBe(2)
    expect(countWords(countedTextWithout('Before.\n~~~~\ncode\n~~~\nstill code\n~~~~\nAfter.', ['code'])).words).toBe(2)
  })
})

it('counts CJK adjoining numerals or Latin words the same with and without spaces', () => {
  for (const text of ['从1949年到今天', '从 1949 年到今天']) expect(countWords(text).words).toBe(6)
  expect(countWords('用Python算3次').words).toBe(5)
  expect(countWords("读O’Neill的post-war研究").words).toBe(6)
})
