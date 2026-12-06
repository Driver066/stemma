import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { cayleyAtCursor, groupText } from '../../src/renderer/src/formulas/cayley'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { GroupError, cayleyTable, cycleLatex, permutationValue, permutationValueLatex, readCycles, readGroup, samePermutationValue } from '../../src/shared/groups'
import type { FiniteGroup } from '../../src/shared/groups'

const product = (group: FiniteGroup, a: string, b: string): string =>
  group.elements[group.times(group.elements.indexOf(a), group.elements.indexOf(b))]

/** The group axioms, checked on the whole table. */
function isGroup(group: FiniteGroup): boolean {
  const n = group.elements.length
  for (let a = 0; a < n; a++) {
    if (group.times(0, a) !== a || group.times(a, 0) !== a) return false
    const row = new Set(Array.from({ length: n }, (_, b) => group.times(a, b)))
    if (row.size !== n) return false
    for (let b = 0; b < n; b++) for (let c = 0; c < n; c++) {
      if (group.times(group.times(a, b), c) !== group.times(a, group.times(b, c))) return false
    }
  }
  return true
}

describe('readCycles', () => {
  it('reads cycles written in several ways', () => {
    expect(readCycles('(1\\,2\\,3)(4\\,5)')).toEqual([[1, 2, 3], [4, 5]])
    expect(readCycles('(1 2)')).toEqual([[1, 2]])
    expect(readCycles('(123)')).toEqual([[1, 2, 3]])
    expect(readCycles('(1, 10)')).toEqual([[1, 10]])
    expect(readCycles('e')).toEqual([])
    expect(readCycles('x^2')).toBeNull()
  })
})

describe('readGroup', () => {
  it('knows the groups of a first course', () => {
    const orders: [string, number][] = [
      ['S_3', 6], ['S_4', 24], ['A_4', 12], ['D_8', 8], ['D_{10}', 10], ['D_5', 10], ['Q_8', 8], ['V_4', 4], ['V', 4],
      ['\\mathbb{Z}/6\\mathbb{Z}', 6], ['\\mathbb{Z}_{12}', 12], ['C_5', 5], ['(\\mathbb{Z}/8\\mathbb{Z})^\\times', 4],
      ['\\mathbb{Z}_{9}^{\\times}', 6], ['U(15)', 8], ['U(30)', 8], ['U(35)', 24], ['(\\mathbb{Z}/30\\mathbb{Z})^\\times', 8], ['\\langle (1\\,2\\,3), (1\\,2) \\rangle', 6], ['\\langle (1\\,2\\,3\\,4) \\rangle', 4]
    ]
    for (const [latex, order] of orders) {
      const group = readGroup(latex)
      expect(group.elements.length, latex).toBe(order)
      expect(isGroup(group), latex).toBe(true)
    }
  })

  it('writes elements as a course does', () => {
    expect(readGroup('(\\mathbb{Z}/8\\mathbb{Z})^\\times').elements).toEqual(['1', '3', '5', '7'])
    const d8 = readGroup('D_8')
    expect(d8.elements).toEqual(['1', 'r', 'r^{2}', 'r^{3}', 's', 'sr', 'sr^{2}', 'sr^{3}'])
    expect(product(d8, 'r', 's')).toBe('sr^{3}')
    expect(product(d8, 's', 's')).toBe('1')
    const q8 = readGroup('Q_8')
    expect(product(q8, 'i', 'j')).toBe('k')
    expect(product(q8, 'j', 'i')).toBe('-k')
    expect(product(q8, 'k', 'k')).toBe('-1')
  })

  it('makes direct products', () => {
    const v = readGroup('\\mathbb{Z}_2 \\times \\mathbb{Z}_2')
    expect(v.elements).toEqual(['(0, 0)', '(0, 1)', '(1, 0)', '(1, 1)'])
    expect(v.symbol).toBe('+')
    expect(product(v, '(0, 1)', '(1, 1)')).toBe('(1, 0)')
    const mixed = readGroup('S_3 \\times \\mathbb{Z}_2')
    expect(mixed.elements.length).toBe(12)
    expect(isGroup(mixed)).toBe(true)
    expect(readGroup('\\mathbb{Z}_2 \\times (\\mathbb{Z}/5)^\\times').elements.length).toBe(8)
    expect(() => readGroup('S_4 \\times \\mathbb{Z}_2')).toThrow(GroupError)
  })

  it('composes permutations right to left', () => {
    const s3 = readGroup('S_3')
    expect(s3.elements[0]).toBe('1')
    // (1 2)(1 3): 1 → 3 → 3, 3 → 1 → 2, 2 → 2 → 1.
    expect(product(s3, '(1\\,2)', '(1\\,3)')).toBe('(1\\,3\\,2)')
    expect(cycleLatex([0, 2, 3, 1])).toBe('(1\\,2\\,3)')
  })

  it('refuses what it does not know or what is too large', () => {
    expect(() => readGroup('G')).toThrow(GroupError)
    try {
      readGroup('S_5')
    } catch (error) {
      expect((error as GroupError).reason).toBe('large')
    }
    expect(() => readGroup('\\mathbb{Z}_{30}')).toThrow(GroupError)
  })
})

describe('cayleyTable', () => {
  it('is a Markdown table, row times column', () => {
    const table = cayleyTable(readGroup('\\mathbb{Z}_{3}')).split('\n')
    expect(table).toEqual([
      '| $+$ | $0$ | $1$ | $2$ |',
      '| --- | --- | --- | --- |',
      '| $0$ | $0$ | $1$ | $2$ |',
      '| $1$ | $1$ | $2$ | $0$ |',
      '| $2$ | $2$ | $0$ | $1$ |'
    ])
  })
})

describe('Cayley Table command', () => {
  const state = (doc: string, at: string): EditorState =>
    EditorState.create({ doc, selection: { anchor: doc.indexOf(at) }, extensions: [markdown({ base: markdownLanguage, extensions: [mathSyntax] })] })
  const run = (doc: string, at: string): string | null => {
    const before = state(doc, at)
    const { change } = cayleyAtCursor(before)
    return change ? before.update(change).state.doc.toString() : null
  }

  it('reads the last side of the formula', () => {
    expect(groupText('G = D_8.')).toBe('D_8')
    expect(groupText('V \\cong \\mathbb{Z}_2 \\times \\mathbb{Z}_2')).toBe('\\mathbb{Z}_2 \\times \\mathbb{Z}_2')
  })

  it('writes the table below the formula, in a quote with its marks', () => {
    expect(run('Let $G = \\mathbb{Z}_2$.\nNext', 'G =')).toBe('Let $G = \\mathbb{Z}_2$.\n\n| $+$ | $0$ | $1$ |\n| --- | --- | --- |\n| $0$ | $0$ | $1$ |\n| $1$ | $1$ | $0$ |\n\nNext')
    expect(run('> $$\n> C_2\n> $$', 'C_2')).toBe('> $$\n> C_2\n> $$\n> \n> | $\\cdot$ | $1$ | $x$ |\n> | --- | --- | --- |\n> | $1$ | $1$ | $x$ |\n> | $x$ | $x$ | $1$ |')
  })

  it('says why when there is no table', () => {
    expect(cayleyAtCursor(state('plain text', 'text')).problem).toBe('notInMath')
    expect(cayleyAtCursor(state('$G$', 'G')).problem).toBe('unknown')
    expect(cayleyAtCursor(state('$S_5$', 'S')).problem).toBe('large')
  })
})

describe('permutationValue', () => {
  const value = (latex: string): string | null => {
    const found = permutationValue(latex)
    return found ? permutationValueLatex(found) : null
  }

  it('works out products, powers, signs and orders, right to left', () => {
    expect(value('(1\\,2\\,3)(1\\,2)')).toBe('(1\\,3)')
    expect(value('(1\\,2)(1\\,2\\,3)')).toBe('(2\\,3)')
    expect(value('(1 2 3)^{-1}')).toBe('(1\\,3\\,2)')
    expect(value('((1\\,2)(3\\,4))^2')).toBe('1')
    expect(value('(1\\,2) \\circ (2\\,3)')).toBe('(1\\,2\\,3)')
    expect(value('\\operatorname{sgn}((1\\,2)(3\\,4\\,5))')).toBe('-1')
    expect(value('\\operatorname{ord}((1\\,2\\,3)(4\\,5))')).toBe('6')
    expect(value('|(1\\,2\\,3\\,4)|')).toBe('4')
    expect(value('e')).toBe('1')
  })

  it('reads nothing else', () => {
    expect(value('x + 1')).toBeNull()
    expect(value('(1\\,1)')).toBeNull()
    expect(value('\\sigma\\tau')).toBeNull()
  })

  it('takes 1 for the identity', () => {
    expect(samePermutationValue(permutationValue('(1\\,2)^2')!, permutationValue('1')!)).toBe(true)
    expect(samePermutationValue(permutationValue('(1\\,2)')!, permutationValue('(1\\,2)(3)')!)).toBe(true)
    expect(samePermutationValue(permutationValue('(1\\,2)')!, permutationValue('(2\\,3)')!)).toBe(false)
  })
})
