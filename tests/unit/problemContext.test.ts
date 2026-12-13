import { describe, expect, it } from 'vitest'
import { problemContext } from '../../src/shared/check/context'
import { setMathMacros } from '../../src/shared/mathMacros'
import type { MathItem } from '../../src/shared/check/steps'

let at = 0
const item = (latex: string, given = false): MathItem => ({ latex, from: (at += 100), section: 0, given, ignored: false, display: false })
const variable = (items: MathItem[], symbol: string) => problemContext(items).variables.find((entry) => entry.symbol === symbol)

describe('the variables and assumptions of a problem', () => {
  it('lists values as written, with the value worked out when the definition does not show it', () => {
    const items = [
      item('m = 2\\,\\mathrm{kg}', true),
      item('g = 9.81\\,\\mathrm{m/s^2}'),
      item('h = 3\\,\\mathrm{m}'),
      item('U = m g h'),
      item('c = 3 \\times 10^{8}\\,\\mathrm{m/s}'),
      item('k = \\frac{1}{3}'),
      item('L = 2.50 \\pm 0.02\\,\\mathrm{m}'),
      item('v = a t')
    ]
    const { variables } = problemContext(items)
    expect(variables.map((entry) => entry.symbol)).toEqual(['m', 'g', 'h', 'U', 'c', 'k', 'L', 'v'])
    expect(variables[0]).toMatchObject({ definition: '2\\,\\mathrm{kg}', relation: '=', given: true })
    expect(variables[0].value).toBeUndefined()
    expect(variable(items, 'U')).toMatchObject({ definition: 'm g h', value: '58.86\\,\\mathrm{J}' })
    // As written already: a number with its unit, a power of ten, an exact fraction, a value with its uncertainty.
    for (const symbol of ['g', 'c', 'k', 'L']) expect(variable(items, symbol)?.value).toBeUndefined()
    // a and t have no values.
    expect(variable(items, 'v')?.value).toBeUndefined()
  })

  it('works out powers of numbers, but not scientific notation or units', () => {
    const items = [item('a = 2.5^2'), item('b = (2.5\\,\\mathrm{m})^2'), item('c = 3 \\times 10^{8}'), item('d = 9.8\\,\\mathrm{m\\,s}^{-2}')]
    expect(variable(items, 'a')?.value).toBe('6.25')
    expect(variable(items, 'b')?.value).toMatch(/^6\.25/)
    expect(variable(items, 'c')?.value).toBeUndefined()
  })

  it('shows an aligned chain on one line, keeping matrices whole', () => {
    const items = [item('\\begin{aligned} v &= a t \\\\ &= 6 \\end{aligned}'), item('A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}')]
    expect(variable(items, 'v')?.definition).toBe('a t = 6')
    expect(variable(items, 'A')?.definition).toBe('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}')
  })

  it('works out a value written with an uncertainty when its value needs working out', () => {
    const items = [item('t = 3'), item('x = 2 t \\pm 0.1'), item('L = 2.50 \\pm 0.02\\,\\mathrm{m}')]
    expect(variable(items, 'x')?.value).toMatch(/^6/)
    expect(variable(items, 'L')?.value).toBeUndefined()
  })

  it('keeps decorations whole', () => {
    const items = [item('x = \\boxed{2}'), item('\\mathbf{v} = \\mathbf{a} t')]
    expect(variable(items, 'x')?.definition).toBe('\\boxed{2}')
    expect(variable([item('y \\overset{\\text{def}}{=} 2')], 'y')?.definition).toBe('2')
    expect(variable([item('z = \\left(2 + 3\\right)')], 'z')?.definition).toBe('\\left(2 + 3\\right)')
    expect(variable([item('w = \\left[ a + b \\right]^2')], 'w')?.definition).toBe('\\left[ a + b \\right]^2')
    const v = problemContext(items).variables.at(-1)
    expect(v?.definition).toBe('\\mathbf{a} t')
    expect(v?.symbol).toBe('\\mathbf{v}')
  })

  it('keeps the last definition, and says when the value comes from an earlier one', () => {
    const items = [item('h = 3\\,\\mathrm{m}'), item('x = 1'), item('x = 4'), item('h := 2y')]
    expect(variable(items, 'x')).toMatchObject({ definition: '4', earlier: 1 })
    const grouped = [item('x = 1'), item('(x) = 2')]
    expect(problemContext(grouped).variables).toMatchObject([{ name: 'x', definition: '2', earlier: 1 }])
    expect(problemContext(grouped).variables[0].valueFrom).toBeUndefined()
    // Given again with `:=`, h is defined as 2y; its value is still the one before, for y has none.
    expect(variable(items, 'h')).toMatchObject({ definition: '2y', earlier: 1, value: '3\\,\\mathrm{m}', valueFrom: items[0].from })
    expect(problemContext(items).variables.map((entry) => entry.symbol)).toEqual(['x', 'h'])
  })

  it('tells which of two definitions in one formula the value comes from', () => {
    const items = [item('x = 1, \\quad x := 2y')]
    expect(variable(items, 'x')).toMatchObject({ definition: '2y', earlier: 1, value: '1', valueFrom: items[0].from })
  })

  it('keeps a function that a later equation does not define again, as symbolic math does', () => {
    const items = [item('f(x) = x^2 + 1'), item('f(x) = 10')]
    expect(problemContext(items).functions).toMatchObject([{ name: 'f', body: 'x^2 + 1', from: items[0].from }])
    const again = [item('f(x) = x^2 + 1'), item('f(x) = x^3')]
    expect(problemContext(again).functions).toMatchObject([{ name: 'f', body: 'x^3', from: again[1].from }])
  })

  it('reads several definitions in one formula, each where it is', () => {
    const items = [item('p = 2, \\quad q = 3p')]
    const { variables } = problemContext(items)
    expect(variables.map((entry) => [entry.symbol, entry.definition, entry.value])).toEqual([
      ['p', '2', undefined],
      ['q', '3p', '6']
    ])
    expect(variables[1].offset).toBe(items[0].latex.indexOf('q ='))
  })

  it('tells functions, matrices and units given alone from values', () => {
    const items = [
      item('f(x) = x^2 + 1'),
      item('A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}'),
      item('[E] = \\mathrm{eV}')
    ]
    const context = problemContext(items)
    expect(context.functions).toMatchObject([{ name: 'f', variable: 'x', body: 'x^2 + 1' }])
    expect(context.variables).toMatchObject([{ kind: 'matrix', symbol: 'A' }])
    expect(context.units).toMatchObject([{ latex: '[E] = \\mathrm{eV}' }])
  })

  it('lists the conditions written down, and which symbolic math takes as positive', () => {
    const items = [item('x > 0'), item('x > 0'), item('0 < t < T'), item('n \\in \\mathbb{Z}'), item('a \\neq 0'), item('2 < 3'), item('y = 2 < 3')]
    const { assumptions, variables } = problemContext(items)
    expect(assumptions.map((entry) => [entry.latex, entry.effect])).toEqual([
      ['x > 0', 'positive'],
      ['0 < t < T', 'noted'],
      ['n \\in \\mathbb{Z}', 'noted'],
      ['a \\neq 0', 'noted']
    ])
    expect(variables.map((entry) => entry.symbol)).toEqual(['y'])
  })

  it('says when the math works with complex numbers', () => {
    expect(problemContext([item('z = 1 + 2i')]).complex).toBe(true)
    expect(problemContext([item('x = 2')]).complex).toBe(false)
  })

  it('gives values with their significant figures when the note counts them', () => {
    const items = [item('m = 2.0\\,\\mathrm{kg}'), item('a = 3.00\\,\\mathrm{m/s^2}'), item('F = m a')]
    expect(problemContext(items, { significant: true }).variables.at(-1)?.value).toBe('6.0\\,\\mathrm{N}')
  })

  it('counts a definition that cannot be worked out, so a later value in the same math is its own', () => {
    const entry = variable([item('x = \\lim_{t \\to 0} t, \\quad x = 2')], 'x')
    expect(entry?.definition).toBe('2')
    expect(entry?.valueFrom).toBeUndefined()
  })

  it('reads definitions written with your own commands, as calculations do', () => {
    setMathMacros('\\newcommand{\\defeq}{=}')
    try {
      const items = [item('x = 1'), item('x \\defeq 2')]
      const entry = variable(items, 'x')
      expect(entry?.definition).toBe('2')
      expect(entry?.from).toBe(items[1].from)
      expect(entry?.offset).toBe(0)
      expect(entry?.valueFrom).toBeUndefined()
      const pair = variable([item('y = 1, \\quad y \\defeq 3'), item('z = y')], 'z')
      expect(pair?.value).toBe('3')
    } finally {
      setMathMacros('')
    }
  })
})
