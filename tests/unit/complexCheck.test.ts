import { describe, expect, it } from 'vitest'
import { checkMath } from '../../src/shared/check/steps'
import type { MathItem, Skipped } from '../../src/shared/check/steps'
import { differByBranch, evaluateComplex, PRINCIPAL } from '../../src/shared/check/complex'
import { parseRelation } from '../../src/shared/formulas/expression'

/** The lines as math of one section, each a display formula, `> ` marking a Given; what is marked, as `kind: text`. */
function marked(lines: string[], skipped?: Skipped[]): string[] {
  let from = 0
  const items: MathItem[] = lines.map((line) => {
    const given = line.startsWith('> ')
    const latex = given ? line.slice(2) : line
    const item = { latex, from, section: 0, given, ignored: false, display: true }
    from += latex.length + 1
    return item
  })
  const text = items.map((item) => item.latex).join('\n')
  return checkMath(items, new Map(), skipped).filter((finding) => finding.kind !== 'definition').map((finding) => `${finding.kind}: ${text.slice(finding.from, finding.to)}`)
}

const value = (latex: string) => evaluateComplex(parseRelation(latex, [], { functions: new Set() }).sides[0], new Map(), { branch: PRINCIPAL, multivalued: false })

describe('complex numbers', () => {
  it('works out the elementary functions on the principal branch', () => {
    expect(value('i^{2}')).toEqual({ re: -1, im: 0 })
    const euler = value('e^{i\\pi}')
    expect(euler.re).toBeCloseTo(-1)
    expect(euler.im).toBeCloseTo(0)
    expect(value('\\operatorname{Log}(-1)').im).toBeCloseTo(Math.PI)
    expect(value('\\sqrt{-4}').im).toBeCloseTo(2)
    expect(value('\\operatorname{Arg}(-i)')).toEqual({ re: -Math.PI / 2, im: 0 })
    expect(value('\\cos(i)').re).toBeCloseTo(Math.cosh(1))
    expect(value('|3 + 4i|')).toEqual({ re: 5, im: 0 })
  })

  it('tells a difference of branch from a wrong value', () => {
    expect(differByBranch({ re: 1, im: 2 * Math.PI + 0.5 }, { re: 1, im: 0.5 }, 1e-7)).toBe(true)
    expect(differByBranch({ re: -1, im: 2 }, { re: 1, im: -2 }, 1e-7)).toBe(true)
    expect(differByBranch({ re: 1, im: 2 }, { re: 1, im: 2.5 }, 1e-7)).toBe(false)
    // Nearly the same value is not a choice of branch.
    expect(differByBranch({ re: 1, im: 1e-8 }, { re: 1, im: 0 }, 1e-10)).toBe(false)
  })

  it('checks working with i, and marks what is wrong', () => {
    expect(marked(['A = (1+i)^{2} = 1 + 2i + i^{2} = 2i'])).toEqual([])
    expect(marked(['A = (1+i)^{2} = 1 + 2i + i^{2} = 2 + 2i'])).toEqual(['unequal: 2 + 2i'])
    expect(marked(['e^{i\\theta} = \\cos\\theta + i\\sin\\theta = \\cos\\theta - i\\sin\\theta'])).toEqual(['unequal: \\cos\\theta - i\\sin\\theta'])
    expect(marked(['B = \\frac{1}{1 + i} = \\frac{1 - i}{2} = \\frac{1 + i}{2}'])).toEqual(['unequal: \\frac{1 + i}{2}'])
  })

  it('reads a bar as the conjugate', () => {
    expect(marked(['A = |z|^{2} = z\\overline{z} = \\bar{z} z'])).toEqual([])
    expect(marked(['A = |z|^{2} = z\\overline{z} = \\overline{z}^{2}'])).toEqual(['unequal: \\overline{z}^{2}'])
    expect(marked(['A = \\operatorname{Re}(z) = \\frac{z + \\overline{z}}{2} = \\frac{z - \\overline{z}}{2}'])).toEqual(['unequal: \\frac{z - \\overline{z}}{2}'])
  })

  it('holds principal values to their branch, and lets many values differ by a branch', () => {
    expect(marked(['L = \\operatorname{Log}(z w) = \\operatorname{Log} z + \\operatorname{Log} w'])).toEqual(['unequal: \\operatorname{Log} z + \\operatorname{Log} w'])
    expect(marked(['> z, w \\in \\mathbb{C}', 'L = \\log(z w) = \\log z + \\log w'])).toEqual(['branch: \\log z + \\log w'])
    expect(marked(['> z, w \\in \\mathbb{C}', 'P = (z w)^{1/2} = z^{1/2} w^{1/2}'])).toEqual(['branch: z^{1/2} w^{1/2}'])
    expect(marked(['> z, w \\in \\mathbb{C}', 'S = \\sqrt{z w} = \\sqrt{z}\\sqrt{w}'])).toEqual(['unequal: \\sqrt{z}\\sqrt{w}'])
    expect(marked(['> z, w \\in \\mathbb{C}', 'L = \\log(z^{2}) = 2\\log z + 2\\pi i'])).toEqual(['branch: 2\\log z + 2\\pi i'])
    expect(marked(['> z, w \\in \\mathbb{C}', 'E = e^{\\log z} = z'])).toEqual([])
    // Logarithms differ by adding 2πik, not by a factor: a sign is wrong.
    expect(marked(['> z \\in \\mathbb{C}', 'A = \\log z = -\\log z'])).toEqual(['unequal: -\\log z'])
  })

  it('takes the branch a Given chooses', () => {
    expect(marked(['L = \\log(-i) = \\frac{3\\pi i}{2}'])).toEqual(['branch: \\frac{3\\pi i}{2}'])
    expect(marked(['> 0 < \\arg z \\le 2\\pi', 'L = \\log(-i) = \\frac{3\\pi i}{2}'])).toEqual([])
    expect(marked(['> \\arg z \\in (0, 2\\pi]', 'L = \\log(-i) = -\\frac{\\pi i}{2}'])).toEqual(['unequal: -\\frac{\\pi i}{2}'])
  })

  it('uses what the section defines', () => {
    expect(marked(['z = x + iy', 'A = |z|^{2} = x^{2} + y^{2}'])).toEqual([])
    expect(marked(['z = x + iy', 'A = |z|^{2} = x^{2} - y^{2}'])).toEqual(['unequal: x^{2} - y^{2}'])
    expect(marked(['f(z) = z^{2} + 1', 'B = f(1 + i) = 1 + 2i'])).toEqual([])
    expect(marked(['f(z) = z^{2} + 1', 'B = f(1 + i) = 2i'])).toEqual(['unequal: 2i'])
    // A function made of another is left alone.
    expect(marked(['f(z) = z^{2} + 1', 'g(z) = f(z) + 1', 'B = g(1 + i) = 2 + 2i'])).toEqual([])
  })

  it('takes a real range the note gives for a complex name, and leaves complex findings to itself', () => {
    expect(marked(['> z \\in \\mathbb{C}', '> 1 \\le z \\le 2', 'A = \\sqrt{z^{2}} = z'])).toEqual([])
    const items: MathItem[] = [{ latex: 'z \\in \\mathbb{C}', from: 0, section: 0, given: true, ignored: false, display: true }]
    items.push({ latex: 'A = \\operatorname{Re}(z) = z', from: 20, section: 0, given: false, ignored: false, display: true })
    // SymPy would take z as real and call the sides equal: it is not asked.
    expect(checkMath(items, new Map()).find((finding) => finding.kind === 'unequal')).not.toHaveProperty('sides')
  })

  it('leaves alone what leans on an equation or a function it does not know', () => {
    expect(marked(['|z| = 1', 'B = \\overline{z} = \\frac{1}{z}'])).toEqual([])
    expect(marked(['B = f(z) + i = i + f(z)'])).toEqual([])
  })

  it('keeps i as an index, and z as a real number outside complex math', () => {
    const skipped: Skipped[] = []
    expect(marked(['x_i = 2i + 1 = 3i'], skipped)).toEqual([])
    expect(skipped.map((skip) => skip.reason)).toEqual(['complex'])
    expect(marked(['h = \\sqrt{z^{2}} = z'])).toEqual(['negative: z'])
  })
})
