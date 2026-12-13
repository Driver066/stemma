import { describe, expect, it } from 'vitest'
import type { MathItem } from '../../src/shared/check/steps'
import { checkUnits, declarationIn, unitLabel } from '../../src/shared/check/units'
import { parseUnit } from '../../src/shared/formulas/units'

function items(...latex: (string | (Partial<MathItem> & { latex: string }))[]): MathItem[] {
  let from = 0
  return latex.map((entry) => {
    const item = typeof entry === 'string' ? { latex: entry } : entry
    const made: MathItem = { from, section: 1, given: false, ignored: false, display: true, ...item }
    from += item.latex.length + 10
    return made
  })
}

/** What each finding marks, with its kind and units. */
function marked(list: MathItem[]): string[] {
  return checkUnits(list).map((finding) => {
    const item = [...list].reverse().find((candidate) => candidate.from <= finding.from) as MathItem
    const text = item.latex.slice(finding.from - item.from, finding.to - item.from).trim()
    const units =
      finding.kind === 'units-inside'
        ? unitLabel(finding.unit)
        : finding.kind === 'units-changed'
          ? `${unitLabel(finding.before)} → ${unitLabel(finding.after)}`
          : `${unitLabel(finding.left)} | ${unitLabel(finding.right)}`
    return `${finding.kind}: ${text} (${units})`
  })
}

const UNITS = ['[m] = [M] = \\mathrm{kg}', '[v] = [u] = \\mathrm{m/s}', '[g] = \\mathrm{m/s^2}', '[h] = [x] = \\mathrm{m}', '[t] = \\mathrm{s}']

describe('declaring units', () => {
  it('reads units written out, as dimensions, or as none', () => {
    expect(declarationIn('[m] = [M] = \\mathrm{kg}')).toEqual({ names: ['m', 'M'], dimension: parseUnit('kg'), unit: '\\mathrm{kg}' })
    expect(declarationIn('[v] = LT^{-1}')?.dimension).toEqual(parseUnit('m/s'))
    expect(declarationIn('[E] = \\frac{ML^2}{T^2}')?.dimension).toEqual(parseUnit('J'))
    expect(declarationIn('[F] = \\mathrm{N}')?.dimension).toEqual(parseUnit('N'))
    expect(declarationIn('[\\theta] = 1')?.dimension).toEqual(parseUnit('m/m'))
  })

  it('leaves alone what is not a declaration', () => {
    expect(declarationIn('[x] = [1\\ \\ 0]M')).toBeNull()
    expect(declarationIn('M([1]) = [x]')).toBeNull()
    expect(declarationIn('[a, b] = x')).toBeNull()
  })
})

describe('checking units', () => {
  it('marks nothing where the units agree', () => {
    expect(
      marked(
        items(
          ...UNITS,
          'E = \\frac12 m v^2 + mgh',
          'p = mv',
          'K = \\frac{p^2}{2m} = \\frac12 m v^2',
          'v = u\\ln\\frac{M}{m}',
          'x = x_0 + v t - \\frac12 g t^2',
          'g = 9.8\\,\\mathrm{m/s^2}'
        )
      )
    ).toEqual([])
  })

  it('marks a side in another unit', () => {
    expect(marked(items(...UNITS, 'K = \\frac12 m v^2 = \\frac12 m v'))).toEqual(['units-sides: \\frac12 m v (J | kg·m/s)'])
  })

  it('marks a sum of different units', () => {
    expect(marked(items(...UNITS, 'E = \\frac12 m v^2 + mg'))).toEqual(['units-terms: \\frac12 m v^2 + mg (J | N)'])
  })

  it('marks a unit inside a function or an exponent', () => {
    expect(marked(items(...UNITS, 'y = \\sin(x)', 'z = e^{-t}'))).toEqual(['units-inside: \\sin(x) (m)', 'units-inside: e^{-t} (s)'])
  })

  it('gives a defined symbol the unit of what defines it', () => {
    expect(marked(items(...UNITS, 'p = mv', 'F = p / t', 'F = m g = p'))).toEqual(['units-sides: p (N | kg·m/s)'])
  })

  it('says when a symbol defined again has another unit', () => {
    expect(marked(items(...UNITS, 'w = v t', 'w = v'))).toEqual(['units-changed: w (m → m/s)'])
  })

  it('holds a declared unit against a definition', () => {
    expect(marked(items(...UNITS, '[F] = \\mathrm{N}', 'F = m v'))).toEqual(['units-sides: m v (N | kg·m/s)'])
  })

  it('goes on from the line before in aligned working', () => {
    expect(marked(items(...UNITS, '\\begin{aligned} E &= \\frac12 m v^2 \\\\ &= \\frac12 m v \\end{aligned}'))).toEqual([
      'units-sides: \\frac12 m v (J | kg·m/s)'
    ])
  })

  it('leaves alone what it cannot tell', () => {
    expect(
      marked(
        items(
          ...UNITS,
          // A number whose unit was left out.
          'x = 3',
          'h = x + 1',
          // A symbol with no unit.
          'E = \\frac12 m v^2 + k y',
          // A slash before a product, or before a number with a unit.
          'E = p^2/2m + mg',
          '\\omega = 2\\pi/86164\\ \\mathrm s \\approx 7.29\\times10^{-5}\\ \\mathrm{s^{-1}}',
          // Ignored.
          { latex: 'E = m + v', ignored: true }
        )
      )
    ).toEqual([])
  })

  it('takes dots as derivatives in time only when t is a time', () => {
    // In math, t is often another variable: y = \tan x has no unit, and its dots none either.
    expect(marked(items('y = \\tan x', '\\ddot y - \\dot y + y = 0'))).toEqual([])
    expect(marked(items('[x] = \\mathrm{m}', '[t] = \\mathrm{s}', 'E = \\ddot x + \\dot x'))).toEqual(['units-terms: \\ddot x + \\dot x (m/s² | m/s)'])
  })

  it('keeps sums of numbers, as in exponents and denominators', () => {
    expect(marked(items(...UNITS, '[A] = \\mathrm{m^2}', 'A = x^{1+1}'))).toEqual([])
    expect(marked(items(...UNITS, 'E = x/(1+1) + t'))).toEqual(['units-terms: x/(1+1) + t (m | s)'])
  })

  it('does not tell x(t) from x times t', () => {
    expect(marked(items(...UNITS, 'x(t) = v t', 'h = m(g + v)'))).toEqual(['units-terms: m(g + v) (m/s² | m/s)'])
  })

  it('reads units given to bold symbols as the working does', () => {
    // The mark spans the letters inside the bold, as step marks do.
    expect(marked(items('[\\mathbf{v}] = LT^{-1}', '[\\mathbf{a}] = LT^{-2}', 'E = \\mathbf{v} + \\mathbf{a}'))).toEqual(['units-terms: v} + \\mathbf{a (m/s | m/s²)'])
  })

  it('keeps the units of a problem to it, and those of the headings above', () => {
    const list = items(
      { latex: '[m] = \\mathrm{kg}', section: 1 },
      { latex: '[w] = \\mathrm{m}', section: 2, outer: [0, 1] },
      { latex: 'E = m + w', section: 3, outer: [0, 1] }
    )
    expect(marked(list)).toEqual([])
    list[2] = { ...list[2], latex: 'E = m + m^2' }
    expect(marked(list)).toEqual(['units-terms: m + m^2 (kg | kg²)'])
  })
})

describe('checks and marked equations', () => {
  it('compare their sides and define no unit', () => {
    const found = marked(items('x = 1\\,\\mathrm{m}', 'x \\overset{?}{=} 1\\,\\mathrm{s}', 'y = x + 1\\,\\mathrm{s}'))
    expect(found.some((each) => each.startsWith('units-changed'))).toBe(false)
    expect(found.filter((each) => each.startsWith('units-sides'))).toHaveLength(1)
    expect(found.some((each) => each.startsWith('units-terms'))).toBe(true)
    const marking = marked(items('x = 1\\,\\mathrm{m}', 'x \\overset{!}{=} 2t', 'y = x + 1\\,\\mathrm{s}'))
    expect(marking.some((each) => each.startsWith('units-terms'))).toBe(true)
  })
})
