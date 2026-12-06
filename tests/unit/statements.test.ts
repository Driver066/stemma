import { describe, expect, it } from 'vitest'
import { formulasInNote } from '../../src/shared/formulas/callout'
import { parsePack, PackError } from '../../src/shared/formulas/pack'
import { indexFormulas, searchFormulas } from '../../src/shared/formulas/search'

describe('theorems and definitions in notes', () => {
  const note = [
    '# Week 3',
    '> [!theorem] Cauchy–Schwarz',
    '> aliases: CS, 柯西不等式',
    '> For $u, v$ in an inner product space,',
    '> $$|\\langle u, v\\rangle| \\le \\|u\\| \\|v\\|.$$',
    '',
    '> [!definition]',
    '> A subspace $U$ is **$T$-invariant** if $T(U) \\subseteq U$.',
    '',
    '> [!theorem] Theorem 2',
    '> Every solution on $I$ is unique.',
    '',
    '> [!note] Not a statement',
    '> $x = 1$'
  ].join('\n')

  it('reads their names, statements and display math', () => {
    const found = formulasInNote('week3.md', note)
    expect(found.map((entry) => [entry.kind, entry.name.en])).toEqual([
      ['theorem', 'Cauchy–Schwarz'],
      ['definition', 'A subspace U is T-invariant if T(U) \\subseteq U.'],
      ['theorem', 'Theorem 2: Every solution on I is unique.']
    ])
    const [cs] = found
    expect(cs.aliases).toEqual(['CS', '柯西不等式'])
    expect(cs.statement?.en).toContain('For $u, v$ in an inner product space,')
    expect(cs.forms).toEqual([{ latex: '|\\langle u, v\\rangle| \\le \\|u\\| \\|v\\|.' }])
    expect(cs.source).toEqual({ kind: 'note', path: 'week3.md', line: 2 })
  })

  it('finds them by words of what they state', () => {
    const index = indexFormulas(formulasInNote('week3.md', note))
    expect(searchFormulas(index, 'invariant')[0].kind).toBe('definition')
    expect(searchFormulas(index, '柯西')[0].name.en).toBe('Cauchy–Schwarz')
  })
})

describe('theorems in packs', () => {
  it('reads a statement with or without forms', () => {
    const pack = parsePack(
      [
        'id: algebra',
        'name: Algebra',
        'formulas:',
        '  - id: lagrange',
        '    name: { en: Lagrange, zh: 拉格朗日定理 }',
        '    kind: theorem',
        '    statement: { en: "If $H \\\\le G$ and $G$ is finite, then $|H|$ divides $|G|$.", zh: "若 $H \\\\le G$ 且 $G$ 有限，则 $|H|$ 整除 $|G|$。" }',
        '    latex: "|G| = [G:H]\\\\,|H|"',
        '  - id: normal',
        '    name: Normal subgroup',
        '    kind: definition',
        '    statement: "$N \\\\trianglelefteq G$ if $gNg^{-1} = N$ for all $g \\\\in G$."'
      ].join('\n')
    )
    expect(pack.formulas.map((entry) => [entry.kind, entry.forms.length])).toEqual([
      ['theorem', 1],
      ['definition', 0]
    ])
    expect(pack.formulas[0].statement?.zh).toContain('整除')
  })

  it('needs a kind with a statement, and a known kind', () => {
    const entry = (extra: string): string => `id: p\nname: P\nformulas:\n  - id: a\n    name: A\n${extra}`
    expect(() => parsePack(entry('    statement: hello'))).toThrow(PackError)
    expect(() => parsePack(entry('    kind: axiom\n    statement: hello'))).toThrow(PackError)
    expect(() => parsePack(entry('    kind: theorem'))).toThrow(PackError)
  })
})
