import { describe, expect, it } from 'vitest'
import { scoped, visibleBefore } from '../../src/shared/check/scope'
import type { MathItem } from '../../src/shared/check/steps'
import { checkUnits } from '../../src/shared/check/units'
import { quantitiesIn } from '../../src/shared/formulas/calculate'
import { positiveBefore } from '../../src/shared/symbolic'

/**
 * A note: math before the first heading, then `# HW` (section 1) with
 * `## Problem 1` (section 2) and `## Problem 2` (section 3) under it.
 */
function note(): MathItem[] {
  const made: Omit<MathItem, 'from'>[] = [
    { latex: 'g = 9.8\\,\\mathrm{m/s^2}', section: 0 },
    { latex: 'm = 2\\,\\mathrm{kg}', section: 1, outer: [0] },
    { latex: 'h = 3\\,\\mathrm{m}', section: 2, outer: [0, 1] },
    { latex: 'x > 0', section: 2, outer: [0, 1] },
    { latex: 'U = m g h', section: 3, outer: [0, 1] }
  ].map((item) => ({ given: false, ignored: false, display: false, ...item }))
  return made.map((item, index) => ({ ...item, from: index * 100 }))
}

const latexOf = (items: MathItem[]): string[] => items.map((item) => item.latex)

describe('the values a formula can use', () => {
  it('takes those of its section and of the headings above it', () => {
    const items = note()
    expect(latexOf(visibleBefore(items, 400))).toEqual(['g = 9.8\\,\\mathrm{m/s^2}', 'm = 2\\,\\mathrm{kg}'])
    expect(latexOf(visibleBefore(items, 300))).toEqual(['g = 9.8\\,\\mathrm{m/s^2}', 'm = 2\\,\\mathrm{kg}', 'h = 3\\,\\mathrm{m}'])
  })

  it('takes everything before it with the whole file chosen', () => {
    const items = scoped(note(), 'file')
    expect(latexOf(visibleBefore(items, 400))).toHaveLength(4)
    expect(items.every((item) => item.section === 0 && item.outer === undefined)).toBe(true)
  })

  it('is the same for working out math, positive symbols and the checks', () => {
    for (const scope of ['section', 'file'] as const) {
      const items = scoped(note(), scope)
      const known = quantitiesIn(latexOf(visibleBefore(items, 400)))
      expect(known.values.has('h')).toBe(scope === 'file')
      expect(positiveBefore(items, 400)).toEqual(scope === 'file' ? ['x'] : [])
    }
    // h from Problem 1 is not known in Problem 2, so its unit is not checked there.
    const wrong = [...note(), { latex: 'U = m g h = 5\\,\\mathrm{s}', section: 3, outer: [0, 1], from: 500, given: false, ignored: false, display: false }]
    expect(checkUnits(scoped(wrong, 'section'))).toEqual([])
    expect(checkUnits(scoped(wrong, 'file')).map((finding) => finding.kind)).toContain('units-sides')
  })
})
