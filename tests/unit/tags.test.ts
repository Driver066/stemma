import { describe, expect, it } from 'vitest'
import { tagsIn } from '../../src/shared/tags'

const read = (text: string): string[] => tagsIn(text).map((place) => `${place.tag}@${place.line}:${place.column}`)

describe('tags in a note', () => {
  it('finds tags in the text, after a space or at the start of a line', () => {
    expect(read('#physics and #math/linear-algebra\nsee #量子 too')).toEqual(['physics@1:0', 'math/linear-algebra@1:13', '量子@2:4'])
  })

  it('leaves out headings, numbers, anchors, code and math', () => {
    expect(read('# Heading\n## Two\nIssue #12 and a#b\n[link](note.md#part)')).toEqual([])
    expect(read('`#code` and $\\#x$ and $$#y$$\n```\n#not\n```\n$$\n#nor\n$$\n#yes')).toEqual(['yes@8:0'])
  })

  it('reads the tags of the front matter', () => {
    expect(read('---\ntitle: A\ntags: [exam, "week-3"]\n---\n#body')).toEqual(['exam@3:7', 'week-3@3:14', 'body@5:0'])
    expect(read('---\ntags:\n  - exam\n  - 2024\n  - lab\nother: x\n---\n')).toEqual(['exam@3:4', 'lab@5:4'])
    expect(read('---\ntags: [physics] # review later\n---\n')).toEqual(['physics@2:7'])
    expect(read('---\ntags:\n  # topics\n  - physics\n\n  - lab\n---\n')).toEqual(['physics@4:4', 'lab@6:4'])
  })

  it('finds tags in quotes and callouts', () => {
    expect(read('> [!note]\n> about #waves')).toEqual(['waves@2:8'])
    // Display math closed on its own line is no block.
    expect(read('$$x^2$$ is the formula.\n\nReview #physics')).toEqual(['physics@3:7'])
    // A code block in a quote ends at its own closing fence.
    expect(read('> ```python\n> #x = 1\n> ```\n\nAfter #physics')).toEqual(['physics@5:6'])
  })
})
