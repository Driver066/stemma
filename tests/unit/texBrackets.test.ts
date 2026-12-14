import { describe, expect, it } from 'vitest'
import { bracketAt, texBrackets } from '../../src/shared/texBrackets'

/** Each bracket as its text, its depth and the text of its partner, or '-' without one. */
function read(source: string): string[] {
  const brackets = texBrackets(source)
  return brackets.map((bracket) => {
    const partner = bracket.partner === -1 ? '-' : source.slice(brackets[bracket.partner].from, brackets[bracket.partner].to)
    return `${source.slice(bracket.from, bracket.to)}${bracket.depth}${partner}`
  })
}

describe('brackets in TeX', () => {
  it('pairs nested braces and gives each level its depth', () => {
    expect(read('\\frac{a}{\\sqrt{b^{2}}}')).toEqual(['{0}', '}0{', '{0}', '{1}', '{2}', '}2{', '}1{', '}0{'])
  })

  it('pairs round and square brackets with each other, for intervals', () => {
    expect(read('[0, 1)')).toEqual(['[0)', ')0['])
    expect(read('(a, b]')).toEqual(['(0]', ']0('])
  })

  it('pairs escaped braces and named brackets by name', () => {
    expect(read('\\{ x \\}')).toEqual(['\\{0\\}', '\\}0\\{'])
    expect(read('\\langle a, b \\rangle')).toEqual(['\\langle0\\rangle', '\\rangle0\\langle'])
    expect(read('\\lVert v \\rVert')).toEqual(['\\lVert0\\rVert', '\\rVert0\\lVert'])
    // A named bracket of another name is not its partner.
    expect(read('\\lfloor x \\rceil')).toEqual(['\\lfloor0-', '\\rceil1-'])
  })

  it('leaves escaped characters and comments out', () => {
    expect(read('\\( a \\[ b \\% (c)')).toEqual(['(0)', ')0('])
    expect(read('a % (b\n(c)')).toEqual(['(0)', ')0('])
    // A line break followed by a brace: the brace counts.
    expect(read('a \\\\{b}')).toEqual(['{0}', '}0{'])
  })

  it('closes what is left open inside braces with them', () => {
    // \left\{ … \right. leaves the escaped brace without a partner, which is no mistake.
    const brackets = texBrackets('f{\\left\\{ x \\right.}')
    expect(brackets.map((bracket) => bracket.partner)).toEqual([2, -1, 0])
    expect(brackets[1].strict).toBe(false)
    // A round bracket does not look past a brace for its partner.
    expect(read('( {a ) }')).toEqual(['(0-', '{1}', ')2-', '}1{'])
  })

  it('marks braces left alone as mistakes', () => {
    const brackets = texBrackets('\\frac{a}{b')
    expect(brackets.map((bracket) => [bracket.partner, bracket.strict])).toEqual([
      [1, true],
      [0, true],
      [-1, true]
    ])
    expect(read('a}')).toEqual(['}0-'])
  })

  it('finds the bracket at the cursor, the one before it first', () => {
    const brackets = texBrackets('(a)(b)')
    expect(bracketAt(brackets, 0)).toBe(0)
    expect(bracketAt(brackets, 3)).toBe(1)
    expect(bracketAt(brackets, 1)).toBe(0)
    expect(bracketAt(brackets, 2)).toBe(1)
    expect(texBrackets('\\langle')[bracketAt(texBrackets('\\langle'), 7)].from).toBe(0)
  })
})
