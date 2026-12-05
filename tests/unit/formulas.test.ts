import { describe, expect, it } from 'vitest'
import { formulasInNote } from '../../src/shared/formulas/callout'
import {
  applyNotation,
  canonicalText,
  findSymbols,
  formulaExpansion,
  withLinePrefix
} from '../../src/shared/formulas/latex'
import { same } from '../../src/shared/formulas/model'
import type { Formula } from '../../src/shared/formulas/model'
import { PackError, parsePack } from '../../src/shared/formulas/pack'
import { pinyinInitials } from '../../src/shared/formulas/pinyin'
import { indexFormulas, searchFormulas } from '../../src/shared/formulas/search'

function written(latex: string, symbols: string[]): string[] {
  return findSymbols(latex, symbols).map(({ from, to }) => latex.slice(from, to))
}

describe('canonicalText', () => {
  it('reads arguments with and without braces the same', () => {
    expect(canonicalText('x_1')).toBe(canonicalText('x_{1}'))
    expect(canonicalText('\\vec a')).toBe(canonicalText('\\vec{a}'))
    expect(canonicalText('v_{ 0 }')).toBe(canonicalText('v_0'))
    expect(canonicalText('\\vec{F}_{\\text{net}}')).toBe(canonicalText('\\vec F_{\\text{net}}'))
  })
})

describe('findSymbols', () => {
  it('finds each symbol where it is written', () => {
    expect(written('F = m a', ['F', 'm', 'a'])).toEqual(['F', 'm', 'a'])
  })

  it('prefers the longer symbol', () => {
    expect(written('v = v_0 + a t', ['v', 'v_0', 'a', 't'])).toEqual(['v', 'v_0', 'a', 't'])
    expect(written('v = v_{0}', ['v_0', 'v'])).toEqual(['v', 'v_{0}'])
  })

  it('finds a symbol inside an accent, and the accented symbol as a whole', () => {
    expect(written('\\vec{F} = m\\vec a', ['\\vec{F}', 'm', '\\vec{a}'])).toEqual([
      '\\vec{F}',
      'm',
      '\\vec a'
    ])
    expect(written('\\vec{a}', ['a'])).toEqual(['a'])
  })

  it('does not look inside commands or names', () => {
    expect(written('\\alpha + a', ['a'])).toEqual(['a'])
    expect(written('\\frac{\\mathrm{d}x}{\\mathrm{d}t}', ['x', 't', 'd'])).toEqual(['x', 't'])
    expect(written('F_{\\text{net}} = n', ['n', 'F_{\\text{net}}'])).toEqual(['F_{\\text{net}}', 'n'])
  })
})

describe('applyNotation', () => {
  it('leaves arrows alone', () => {
    expect(applyNotation('\\vec{F} = m\\vec{a}', 'arrow')).toBe('\\vec{F} = m\\vec{a}')
  })

  it('writes letters in \\mathbf and Greek in \\boldsymbol', () => {
    expect(applyNotation('\\vec{F} = m\\vec a', 'bold')).toBe('\\mathbf{F} = m\\mathbf{a}')
    expect(applyNotation('\\vec{\\tau} = \\vec\\omega', 'bold')).toBe(
      '\\boldsymbol{\\tau} = \\boldsymbol{\\omega}'
    )
    expect(applyNotation('\\vec{r}_{\\text{cm}}', 'bold')).toBe('\\mathbf{r}_{\\text{cm}}')
  })
})

describe('formulaExpansion', () => {
  it('makes one stop of every copy of a symbol, then one after the end', () => {
    const expansion = formulaExpansion('K = \\frac{1}{2} m v^2 + m', ['m', 'v', 'K'], '$', '$')
    expect(expansion.text).toBe('$K = \\frac{1}{2} m v^2 + m$')
    const slices = expansion.stops.map((stop) => [stop.number, expansion.text.slice(stop.from, stop.to)])
    expect(slices).toEqual([
      [0, 'K'],
      [1, 'm'],
      [2, 'v'],
      [1, 'm'],
      [3, '']
    ])
    expect(expansion.stops.at(-1)?.from).toBe(expansion.text.length)
  })

  it('has no stops without symbols', () => {
    expect(formulaExpansion('e^{i\\pi} + 1 = 0', [])).toEqual({ text: 'e^{i\\pi} + 1 = 0', stops: [] })
  })

  it('keeps the lines of a formula inside the quote it goes in', () => {
    const expansion = withLinePrefix(formulaExpansion('a = b\nc = d', ['a', 'c'], '$$\n', '\n$$'), '> ')
    expect(expansion.text).toBe('$$\n> a = b\n> c = d\n> $$')
    expect(expansion.stops.map((stop) => expansion.text.slice(stop.from, stop.to))).toEqual(['a', 'c', ''])
    expect(expansion.stops[2].from).toBe(expansion.text.length)
  })
})

describe('pinyinInitials', () => {
  it('gives the first letters of Chinese text', () => {
    expect(pinyinInitials('牛顿第二定律')).toEqual(['nddedl'])
    expect(pinyinInitials('动能定理')).toEqual(['dndl'])
    expect(pinyinInitials('洛必达法则')).toEqual(['lbdfz'])
  })

  it('keeps letters and digits and leaves out the rest', () => {
    expect(pinyinInitials('RLC 电路')).toEqual(['rlcdl'])
    expect(pinyinInitials('F=ma')).toEqual([])
  })

  it('gives every reading of a character read more than one way', () => {
    expect(pinyinInitials('长度收缩')).toEqual(expect.arrayContaining(['cdss', 'zdss']))
    expect(pinyinInitials('行列式')).toEqual(expect.arrayContaining(['hls']))
  })
})

function formula(id: string, en: string, zh: string, latex: string, aliases: string[] = []): Formula {
  return {
    id,
    name: { en, zh },
    aliases,
    forms: [{ latex }],
    symbols: [],
    source: { kind: 'builtin', pack: 'test' }
  }
}

describe('searchFormulas', () => {
  const formulas = [
    formula('a', 'Kinetic energy', '动能', 'K = \\frac{1}{2} m v^2'),
    formula('b', "Newton's second law", '牛顿第二定律', '\\vec{F} = m\\vec{a}', ['F=ma', '牛二']),
    formula('c', 'Work-energy theorem', '动能定理', 'W = \\Delta K'),
    formula('d', 'Power rule', '幂函数求导', '\\frac{d}{dx} x^n = n x^{n-1}')
  ]
  const index = indexFormulas(formulas, new Map([['test', ['Mechanics', '力学']]]))
  const ids = (query: string): string[] => searchFormulas(index, query).map((f) => f.id)

  it('finds by name in either language, best match first', () => {
    expect(ids('kinetic')).toEqual(['a'])
    expect(ids('动能')).toEqual(['a', 'c'])
    expect(ids('newtons')).toEqual(['b'])
  })

  it('finds by alias, by pinyin initials and by the formula', () => {
    expect(ids('牛二')).toEqual(['b'])
    expect(ids('nddedl')).toEqual(['b'])
    expect(ids('dndl')).toEqual(['c'])
    expect(ids('f=ma')).toEqual(['b'])
    expect(ids('W=')).toEqual(['c'])
  })

  it('needs every word to match', () => {
    expect(ids('energy theorem')).toEqual(['c'])
    expect(ids('energy power')).toEqual([])
  })

  it('lists everything for an empty query', () => {
    expect(ids('  ')).toEqual(['a', 'b', 'c', 'd'])
  })

  it('puts a name that is the whole query first', () => {
    const chain = indexFormulas([
      formula('several', 'Chain rule in several variables', '多元链式法则', 'x = y'),
      formula('one', 'Chain rule', '链式法则', 'x = y')
    ])
    expect(searchFormulas(chain, 'chain rule').map((f) => f.id)).toEqual(['one', 'several'])
  })
})

describe('parsePack', () => {
  it('reads a pack', () => {
    const pack = parsePack(
      [
        'id: mechanics',
        'name: { en: Mechanics, zh: 力学 }',
        'formulas:',
        '  - id: newton-second-law',
        "    name: { en: Newton's second law, zh: 牛顿第二定律 }",
        '    aliases: [F=ma, 牛二]',
        '    latex: \\vec{F} = m\\vec{a}',
        '    symbols:',
        "      - { latex: '\\vec{F}', en: net force, zh: 合力, unit: N }",
        '      - { latex: m, en: mass, zh: 质量, unit: kg }',
        '  - id: gravity',
        '    name: Gravity',
        '    forms:',
        '      - latex: F = m g',
        '        label: { en: near the ground, zh: 地面附近 }',
        '    symbols:',
        '      - { latex: g, meaning: { en: gravitational acceleration, zh: 重力加速度 }, unit: m/s^2, value: 9.81 }'
      ].join('\n')
    )
    expect(pack.id).toBe('mechanics')
    expect(pack.name).toEqual({ en: 'Mechanics', zh: '力学' })
    expect(pack.formulas[0]).toEqual({
      id: 'mechanics/newton-second-law',
      name: { en: "Newton's second law", zh: '牛顿第二定律' },
      aliases: ['F=ma', '牛二'],
      forms: [{ latex: '\\vec{F} = m\\vec{a}' }],
      symbols: [
        { latex: '\\vec{F}', meaning: { en: 'net force', zh: '合力' }, unit: 'N' },
        { latex: 'm', meaning: { en: 'mass', zh: '质量' }, unit: 'kg' }
      ],
      source: { kind: 'builtin', pack: 'mechanics' }
    })
    expect(pack.formulas[1].name).toEqual(same('Gravity'))
    expect(pack.formulas[1].forms[0].label).toEqual({ en: 'near the ground', zh: '地面附近' })
    expect(pack.formulas[1].symbols[0].value).toBe(9.81)
  })

  it('says where a pack is wrong', () => {
    expect(() => parsePack('id: x\nname: X\nformulas:\n  - id: a\n    name: A\n', 'x.yaml')).toThrow(
      new PackError('x.yaml: formulas[0]: needs latex or forms')
    )
    expect(() => parsePack('id: Bad Id\nname: X\n')).toThrow(PackError)
    expect(() =>
      parsePack('id: x\nname: X\nformulas:\n  - { id: a, name: A, latex: a }\n  - { id: a, name: B, latex: b }')
    ).toThrow(/twice/)
  })
})

describe('formulasInNote', () => {
  it('reads a formula callout', () => {
    const note = [
      '# Mechanics',
      '',
      "> [!formula] Newton's second law",
      '> aliases: F=ma, 牛二',
      '> $$\\vec{F} = m\\vec{a}$$',
      '> - $m$: mass [kg]',
      '> - $\\vec{a}$ — acceleration [m/s^2]',
      '> Holds in an inertial frame.',
      '',
      'Other text $x$.'
    ].join('\n')
    expect(formulasInNote('notes/mech.md', note)).toEqual([
      {
        id: 'note:notes/mech.md:3',
        name: same("Newton's second law"),
        aliases: ['F=ma', '牛二'],
        forms: [{ latex: '\\vec{F} = m\\vec{a}' }],
        symbols: [
          { latex: 'm', meaning: same('mass'), unit: 'kg' },
          { latex: '\\vec{a}', meaning: same('acceleration'), unit: 'm/s^2' }
        ],
        note: same('Holds in an inertial frame.'),
        source: { kind: 'note', path: 'notes/mech.md', line: 3 }
      }
    ])
  })

  it('reads math over several lines, folded callouts and inline math', () => {
    const note = [
      '> [!FORMULA]- ',
      '> $$',
      '> E = m c^2',
      '> $$',
      '',
      '> [!formula] Pythagoras',
      '> $a^2 + b^2 = c^2$'
    ].join('\n')
    const formulas = formulasInNote('a.md', note)
    expect(formulas.map((f) => [f.name.en, f.forms.map((form) => form.latex)])).toEqual([
      ['E = m c^2', ['E = m c^2']],
      ['Pythagoras', ['a^2 + b^2 = c^2']]
    ])
  })

  it('skips callouts without math and examples in code', () => {
    const note = ['> [!formula] Empty', '> nothing here', '```', '> [!formula] X', '> $$x$$', '```'].join('\n')
    expect(formulasInNote('a.md', note)).toEqual([])
  })
})

describe('findSymbols with unit vectors', () => {
  it('leaves the letter of a unit vector alone unless the unit vector is a symbol', () => {
    expect(written('\\frac{q}{r^2} \\hat{r}', ['q', 'r'])).toEqual(['q', 'r'])
    expect(written('x \\hat{x}', ['\\hat{x}', 'x'])).toEqual(['x', '\\hat{x}'])
  })
})
