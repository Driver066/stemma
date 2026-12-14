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
    expect(read('---\ntags: # topics\n  - physics\n---\n')).toEqual(['physics@3:4'])
    expect(read('---\ntags: exam, lab\n---\n')).toEqual(['exam@2:6', 'lab@2:12'])
    expect(read('---\nnested:\n  tags: [no]\n---\n')).toEqual([])
    // Block scalars and escapes are read as the values YAML decodes.
    expect(read('---\ntags: >-\n  physics\n  math\n---\n')).toEqual(['physics@3:2', 'math@4:2'])
    expect(read('---\ntags: ["physics\\u002fwaves"]\n---\n')).toEqual(['physics/waves@2:7'])
  })

  it('finds tags in quotes and callouts', () => {
    expect(read('> [!note]\n> about #waves')).toEqual(['waves@2:8'])
    // Display math closed on its own line is no block.
    expect(read('$$x^2$$ is the formula.\n\nReview #physics')).toEqual(['physics@3:7'])
    // A code block in a quote ends at its own closing fence.
    expect(read('> ```python\n> #x = 1\n> ```\n\nAfter #physics')).toEqual(['physics@5:6'])
    // So does one in a list item.
    expect(read('- ```python\n  #code\n  ```\n\n#physics')).toEqual(['physics@5:0'])
    expect(read('1. ```\n   #code\n   ```\n#lab')).toEqual(['lab@4:0'])
  })

  it('reads dollars the way the editor does', () => {
    // Prices are no math: a dollar before a digit does not close one.
    expect(read('Paid $5 for #books and $10 for #food.')).toEqual(['books@1:12', 'food@1:31'])
    expect(read('From $ 5 to #cheap')).toEqual(['cheap@1:12'])
    expect(read('Then $a \\$ #b$ and #c')).toEqual(['c@1:19'])
    expect(read('``a ` #x`` and #y')).toEqual(['y@1:15'])
    // Math and code that go on to the next line.
    expect(read('Text $a +\n#notatag\n b$ and #physics')).toEqual(['physics@3:8'])
    expect(read('Text `a\n#notatag` and #lab')).toEqual(['lab@2:14'])
  })

  it('leaves out indented code', () => {
    expect(read('Example:\n\n    #notatag\n\nActual #physics')).toEqual(['physics@5:7'])
  })
})
