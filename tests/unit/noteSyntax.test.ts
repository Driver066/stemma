import { GFM, parser as baseParser } from '@lezer/markdown'
import { describe, expect, it } from 'vitest'
import { cjkEmphasis, flanking } from '../../src/renderer/src/editor/cjkEmphasis'

const parser = baseParser.configure(GFM).configure(cjkEmphasis)

/** The text of each bold span in `doc`. */
function bold(doc: string): string[] {
  const found: string[] = []
  parser.parse(doc).iterate({
    enter(node) {
      if (node.name === 'StrongEmphasis') found.push(doc.slice(node.from + 2, node.to - 2))
    }
  })
  return found
}

describe('cjkEmphasis', () => {
  it('closes bold after Chinese punctuation followed by text', () => {
    expect(bold('**第一条：PODASIP 的分数大部分在 salvage 和它的证明上。**M01P07（假命题）的 243 分')).toEqual([
      '第一条：PODASIP 的分数大部分在 salvage 和它的证明上。'
    ])
    expect(bold('2. **六道练习题，每一道都要能在白纸上写出完整答案。**每题读完')).toEqual([
      '六道练习题，每一道都要能在白纸上写出完整答案。'
    ])
    expect(bold('真考试里有**一题相同、只改数字**，还有**一题相似**。')).toEqual(['一题相同、只改数字', '一题相似'])
  })

  it('opens bold before Chinese punctuation that follows text', () => {
    expect(bold('见**「定理 3」**的证明')).toEqual(['「定理 3」'])
  })

  it('keeps CommonMark for text without CJK', () => {
    expect(bold('a **b** c')).toEqual(['b'])
    expect(bold('**a.**b')).toEqual([])
    expect(bold('2 ** 3 ** 4')).toEqual([])
    expect(flanking('_', 'a', 'b')).toEqual({ open: false, close: false })
  })
})

describe('frontMatter', () => {
  it('reads YAML at the start of a note as front matter, not a heading', async () => {
    const { frontMatter } = await import('../../src/renderer/src/editor/frontMatter')
    const front = baseParser.configure(GFM).configure(frontMatter)
    const doc = '---\ntitle: "Midterm 2"\ntags:\n  - review\n---\n\n# Notes\n\n---\n'
    const names: string[] = []
    front.parse(doc).iterate({ enter: (node) => void names.push(node.name) })
    expect(names).toContain('FrontMatter')
    // The YAML inside, parsed as YAML.
    expect(names).toContain('BlockMapping')
    expect(names).not.toContain('SetextHeading2')
    // A rule later in the note stays a rule.
    expect(names).toContain('HorizontalRule')
    // Only at the very start.
    const later: string[] = []
    front.parse('text\n\n---\na: 1\n---\n').iterate({ enter: (node) => void later.push(node.name) })
    expect(later).not.toContain('FrontMatter')
  })
})
