import { parser as baseParser } from '@lezer/markdown'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'

const parser = baseParser.configure([mathSyntax])

/** The math in a document: kind, source text, and the text between the dollars. */
function math(doc: string): { kind: string; text: string; tex: string | null }[] {
  const found: { kind: string; text: string; tex: string | null }[] = []
  parser.parse(doc).iterate({
    enter(node) {
      if (node.name !== 'InlineMath' && node.name !== 'BlockMath') return
      const marks = node.node.getChildren('MathMark')
      found.push({
        kind: node.name,
        text: doc.slice(node.from, node.to),
        tex: marks.length === 2 ? doc.slice(marks[0].to, marks[1].from) : null
      })
    }
  })
  return found
}

function names(doc: string): string[] {
  const found: string[] = []
  parser.parse(doc).iterate({ enter: (node) => void found.push(node.name) })
  return found
}

describe('inline math', () => {
  it('finds math between single dollars', () => {
    expect(math('Newton: $F = ma$ always')).toEqual([
      { kind: 'InlineMath', text: '$F = ma$', tex: 'F = ma' }
    ])
    expect(math('$a$ and $b$').map((entry) => entry.tex)).toEqual(['a', 'b'])
  })

  it('keeps underscores and stars in a formula from becoming emphasis', () => {
    const doc = 'so $a_i * b_j$ and $c_k * d_l$ hold'
    expect(math(doc).map((entry) => entry.tex)).toEqual(['a_i * b_j', 'c_k * d_l'])
    expect(names(doc)).not.toContain('Emphasis')
  })

  it('leaves prices and lone dollars as text', () => {
    expect(math('It costs $5 and $10 today')).toEqual([])
    expect(math('a $ b $ c')).toEqual([])
    expect(math('only one $ here')).toEqual([])
    expect(math('empty $$ here')).toEqual([])
  })

  it('keeps prices apart from the formulas that follow them', () => {
    for (const cost of ['$5', '$5.50', '$5 and $10', '$.75', '\\$5']) {
      for (const expression of ['x', '5 + 2', '\\frac{1}{2}', '|x|']) {
        const doc = `The cost is ${cost}. Find $${expression}$.`
        expect(math(doc).map((entry) => entry.tex)).toEqual([expression])
      }
    }
    expect(math('The cost is $5.\nFind $x$.').map((entry) => entry.tex)).toEqual(['x'])
    expect(math('The price is $5 and $$x^2$$ applies.').map((entry) => entry.tex)).toEqual(['x^2'])
    expect(math('$2|x|$和$2!$都非负。').map((entry) => entry.tex)).toEqual(['2|x|', '2!'])
    expect(math('Use $5 + 2 $. Then $x$.').map((entry) => entry.tex)).toEqual(['5 + 2 ', 'x'])
  })

  it('lets a space come before the closing dollar, but not after the opening one', () => {
    // While a formula that already has its closing dollar is typed, it
    // often ends in a space.
    expect(math('so $a + $ holds').map((entry) => entry.tex)).toEqual(['a + '])
    expect(math('so $ a$ holds')).toEqual([])
  })

  it('does not open or close at an escaped dollar', () => {
    expect(math('\\$5 is not $x$')).toEqual([{ kind: 'InlineMath', text: '$x$', tex: 'x' }])
    expect(math('$a \\$ b$').map((entry) => entry.tex)).toEqual(['a \\$ b'])
  })

  it('finds display math written inside a line', () => {
    expect(math('before $$ x^2 $$ after')).toEqual([
      { kind: 'InlineMath', text: '$$ x^2 $$', tex: ' x^2 ' }
    ])
  })

  it('leaves math alone inside code', () => {
    expect(math('`$x$` and\n\n```\n$y$\n```\n')).toEqual([])
  })
})

describe('block math', () => {
  it('finds math on lines of its own', () => {
    expect(math('Text\n\n$$\na = b\n$$\n\nMore')).toEqual([
      { kind: 'BlockMath', text: '$$\na = b\n$$', tex: '\na = b\n' }
    ])
  })

  it('finds a block written on one line', () => {
    expect(math('$$ E = mc^2 $$')).toEqual([
      { kind: 'BlockMath', text: '$$ E = mc^2 $$', tex: ' E = mc^2 ' }
    ])
  })

  it('accepts text on the opening and closing lines', () => {
    expect(math('$$ a = b\n+ c $$\n').map((entry) => entry.tex)).toEqual([' a = b\n+ c '])
  })

  it('starts right after a paragraph and keeps blank lines inside', () => {
    const doc = 'We get\n$$\nx\n\ny\n$$\nand so on'
    expect(math(doc)).toEqual([{ kind: 'BlockMath', text: '$$\nx\n\ny\n$$', tex: '\nx\n\ny\n' }])
    expect(names(doc).filter((name) => name === 'Paragraph')).toHaveLength(2)
  })

  it('reports math that is not closed yet without a closing mark', () => {
    const [open] = math('$$\na = b\n\nmore text')
    expect(open).toMatchObject({ kind: 'BlockMath', tex: null })
    expect(open.text.startsWith('$$\na = b')).toBe(true)
  })

  it('treats a line that goes on after the closing dollars as a paragraph', () => {
    expect(math('$$ a $$ and then text')).toEqual([
      { kind: 'InlineMath', text: '$$ a $$', tex: ' a ' }
    ])
  })

  it('works inside a quote and stops where the quote ends', () => {
    const doc = '> $$\n> a = b\n> $$\n\nafter'
    expect(math(doc).map((entry) => entry.kind)).toEqual(['BlockMath'])
    expect(math(doc)[0].tex).toBe('\n> a = b\n> ')
    expect(math('> $$\n> a = b\n\nafter $x$').map((entry) => entry.kind)).toEqual([
      'BlockMath',
      'InlineMath'
    ])
  })
})
