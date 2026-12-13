import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { problemContext } from '../../src/shared/check/context'
import type { MathItem } from '../../src/shared/check/steps'
import { quantitiesIn } from '../../src/shared/formulas/calculate'
import { setMathMacros } from '../../src/shared/mathMacros'
import { relationIntent, splitMath } from '../../src/shared/check/structure'
import { symbolDefinitions } from '../../src/shared/symbolicCommands'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { evaluateAtCursor } from '../../src/renderer/src/formulas/insert'

let at = 0
const item = (latex: string, given = false): MathItem => ({ latex, from: (at += 100), section: 0, given, ignored: false, display: false })

/** A double well, as in a homework: E given, V defined, then E = V(x) solved for the turning points. */
const WELL = [
  'm = 2.00\\,\\mathrm{kg}',
  'V_0 = 4.00\\,\\mathrm{J}',
  'a = 2.00\\,\\mathrm{m}',
  'x_0 = 2.00\\,\\mathrm{m}',
  'E = 1.00\\,\\mathrm{J}',
  'V(x) = V_0 \\left[\\left(\\frac{x}{a}\\right)^2 - 1\\right]^2',
  'V(x_0) = 4\\,\\mathrm{J} \\cdot (0)^2 = 0\\,\\mathrm{J}',
  'V(x_0) \\le E',
  'E = V(x)'
]

/** What Work Out Result's numbers write at `|` of `doc`. */
function workedOut(doc: string): string {
  const head = doc.indexOf('|')
  const state = EditorState.create({
    doc: doc.replace('|', ''),
    selection: EditorSelection.cursor(head),
    extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })
  })
  const found = evaluateAtCursor(state, 'section')
  if (!found) return 'not in math'
  const { result } = found
  if (result.kind === 'value' || result.kind === 'solved') return result.text
  return result.kind
}

describe('the value of a function at a point', () => {
  it('gives the function no value', () => {
    const { values } = quantitiesIn(['V(x_0) = 0\\,\\mathrm{J}', 'f(2) = 4', 'f\\left(3\\right) = 5'])
    expect(values.has('V')).toBe(false)
    expect(values.has('f')).toBe(false)
    // `(x) = 2` is x.
    expect(quantitiesIn(['(x) = 2']).values.get('x')).toBe(2)
  })
})

describe('an equation that reads like a value', () => {
  it('is an equation when the symbol has a value and every side a symbol without one', () => {
    const known = quantitiesIn(WELL)
    expect(known.values.get('E')).toBe(1)
    expect(known.equations).toEqual([{ index: 8, occurrence: 1, name: 'E' }])
    const { variables, equations } = problemContext(WELL.map((latex, index) => item(latex, index < 5)))
    expect(variables.find((entry) => entry.symbol === 'E')).toMatchObject({ definition: '1.00\\,\\mathrm{J}', earlier: 0 })
    expect(equations).toMatchObject([{ latex: 'E = V(x)', symbol: 'E', written: false }])
  })

  it('defines the symbol when it has no value before, or when worked out from values', () => {
    expect(quantitiesIn(['F = m a']).equations).toEqual([])
    expect(quantitiesIn(['m = 2', 'a = 3', 'F = 1', 'F = m a']).values.get('F')).toBe(6)
    // A chain whose last side is a number gives it.
    expect(quantitiesIn(['E = 1', 'E = V(x) = 2']).values.get('E')).toBe(2)
  })

  it('is what its writer says: `:=` a value, `\\overset{!}{=}` an equation', () => {
    expect(quantitiesIn(['E = 1', 'E := 2y']).equations).toEqual([])
    const forced = quantitiesIn(['E \\overset{!}{=} 2'])
    expect(forced.values.has('E')).toBe(false)
    expect(forced.equations).toEqual([{ index: 0, occurrence: 1, name: 'E' }])
    expect(quantitiesIn(['E \\stackrel{?}{=} 2']).values.has('E')).toBe(false)
    expect(problemContext([item('E \\overset{!}{=} 2')]).equations).toMatchObject([{ written: true }])
  })

  it('is no definition for symbolic math', () => {
    expect(symbolDefinitions(WELL).has('E')).toBe(false)
    expect(symbolDefinitions(['E = V_0 x^2']).has('E')).toBe(true)
    expect(symbolDefinitions(['E = 1', 'E := V_0 x^2']).has('E')).toBe(true)
  })

  it('leaves the value for the math after it', () => {
    const doc = ['## 2. A double well', ...WELL.map((latex) => `$${latex}$`), '$\\frac{E}{m} = |$'].join('\n\n')
    // Not 0, from E = V(x) read as E = V and V(x_0) = 0 as V = 0.
    expect(workedOut(doc)).toMatch(/^0\.5\\,/)
  })
})

describe('a check and a condition', () => {
  it('checks a relation of values given already', () => {
    const { checks, assumptions } = problemContext(WELL.map((latex, index) => item(latex, index < 5)))
    expect(assumptions).toEqual([])
    expect(checks).toMatchObject([{ latex: 'V(x_0) \\le E', verdict: 'holds', values: '0\\,\\mathrm{J} \\le 1\\,\\mathrm{J}' }])
  })

  it('says when one fails, and keeps conditions on unknowns', () => {
    const { checks, assumptions } = problemContext([item('E = 1'), item('E > 2'), item('x > 0'), item('E \\ne 1'), item('0 < E < 2')])
    expect(checks.map((entry) => [entry.latex, entry.verdict])).toEqual([
      ['E > 2', 'fails'],
      ['E \\ne 1', 'fails'],
      ['0 < E < 2', 'holds']
    ])
    expect(assumptions.map((entry) => entry.latex)).toEqual(['x > 0'])
  })

  it('checks what is written as a check, even with unknowns', () => {
    const { checks, assumptions } = problemContext([item('E = 1'), item('E \\overset{?}{=} 1'), item('y \\overset{?}{<} 2'), item('E \\stackrel{?}{\\ge} 3')])
    expect(checks.map((entry) => [entry.latex, entry.verdict])).toEqual([
      ['E \\overset{?}{=} 1', 'holds'],
      ['y \\overset{?}{<} 2', 'unknown'],
      ['E \\stackrel{?}{\\ge} 3', 'fails']
    ])
    expect(assumptions).toEqual([])
  })

  it('tells relations apart by the note over them', () => {
    const intent = (latex: string): string | null => {
      const statement = splitMath(latex).statements[0]
      return relationIntent(latex, statement.relationRanges[0], statement.relations[0])
    }
    expect(intent('E \\overset{!}{=} V')).toBe('equation')
    expect(intent('E \\overset{?}{\\le} V')).toBe('check')
    expect(intent('E \\overset{\\text{def}}{=} V')).toBe('define')
    expect(intent('E \\coloneqq V')).toBe('define')
    expect(intent('E \\overset{\\text{LHR}}{=} V')).toBeNull()
    expect(intent('E = V')).toBeNull()
  })
})

describe('two values, as the two solutions of an equation', () => {
  it('are a result, not a value to put in', () => {
    const cases = [
      'a = 2.00\\,\\mathrm{m}',
      '\\left(\\frac{x}{a}\\right)^2 = \\frac{1}{2} \\implies x = \\pm\\sqrt{2}\\,\\mathrm{m}',
      '\\left(\\frac{x}{a}\\right)^2 = \\frac{3}{2} \\implies x = \\pm\\sqrt{6}\\,\\mathrm{m}'
    ]
    const known = quantitiesIn(cases)
    expect(known.values.has('x')).toBe(false)
    expect(known.equations).toEqual([])
    const { variables, results } = problemContext(cases.map((latex) => item(latex)))
    expect(variables.map((entry) => entry.symbol)).toEqual(['a'])
    // Each case's solutions, neither in place of the other.
    expect(results).toMatchObject([
      { symbol: 'x', latex: 'x = \\pm\\sqrt{2}\\,\\mathrm{m}' },
      { symbol: 'x', latex: 'x = \\pm\\sqrt{6}\\,\\mathrm{m}' }
    ])
    expect(quantitiesIn(['x = \\pm\\sqrt{2}\\,\\mathrm{m}']).values.has('x')).toBe(false)
    // A value with its uncertainty is one value.
    expect(problemContext([item('L = 2.50 \\pm 0.02\\,\\mathrm{m}')]).variables).toMatchObject([{ symbol: 'L' }])
    expect(quantitiesIn(['L = 2.50 \\pm 0.02\\,\\mathrm{m}']).values.get('L')).toBe(2.5)
  })
})

describe('what review found', () => {
  it('counts a check written as one as calculations count it', () => {
    const { variables, checks, equations } = problemContext([item('x \\overset{?}{=} 2, \\quad x = 3')])
    expect(variables).toMatchObject([{ symbol: 'x', definition: '3' }])
    expect(checks).toHaveLength(1)
    expect(equations).toEqual([])
  })

  it('keeps a measured value at the end of a chain', () => {
    const known = quantitiesIn(['L = d = 2.50 \\pm 0.02\\,\\mathrm{m}'])
    expect(known.values.get('L')).toBe(2.5)
    expect(known.uncertainty?.get('L')).toBeCloseTo(0.02)
    expect(quantitiesIn(['a = 1 \\implies x = \\pm 2']).values.has('x')).toBe(false)
  })

  it('does not take a check for a function defined again', () => {
    const { checks } = problemContext([item('f(x) = x^2'), item('x = 2'), item('f(x) \\overset{?}{=} x^3')])
    expect(checks).toMatchObject([{ verdict: 'fails', values: '4 = 8' }])
  })

  it('does not check math that adds things of different units', () => {
    const { checks } = problemContext([item('a = 1\\,\\mathrm{m}'), item('b = 2\\,\\mathrm{s}'), item('a + b \\overset{?}{=} 3')])
    expect(checks).toMatchObject([{ verdict: 'unknown' }])
  })

  it('takes a check later in a chain for a check', () => {
    expect(quantitiesIn(['x = 2 \\overset{?}{=} 3']).values.has('x')).toBe(false)
    // x has no value, so the check cannot tell; x = 2 is not taken from it either.
    const context = problemContext([item('x = 2 \\overset{?}{=} 3')])
    expect(context.checks).toMatchObject([{ verdict: 'unknown' }])
    expect(context.variables).toEqual([])
  })

  it('does not compare a side with a unit with a symbol whose unit is not known', () => {
    const { checks } = problemContext([item('a = 1\\,\\mathrm{m}'), item('b = 1'), item('a \\overset{?}{=} b'), item('a > 0')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['unknown', 'holds'])
  })

  it('allows for rounding by the size of the numbers worked with', () => {
    const { checks } = problemContext([item('\\sin \\pi \\overset{?}{=} 0'), item('0.1 + 0.2 - 0.3 \\overset{?}{=} 0'), item('E = 1.6 \\times 10^{-19}'), item('E \\overset{?}{=} 0')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['holds', 'holds', 'fails'])
  })

  it('allows for rounding by the size of what is multiplied, not by its exponent', () => {
    const { checks } = problemContext([item('1 \\times 10^{-19} \\overset{?}{=} 2 \\times 10^{-19}'), item('1 \\times 10^{-19} \\overset{?}{=} 0')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['fails', 'fails'])
  })

  it('takes a check later in a chain for no function definition', () => {
    const { checks } = problemContext([item('f(x) = x^2'), item('x = 2'), item('f(x) = x^3 \\overset{?}{=} 8')])
    expect(checks).toMatchObject([{ verdict: 'fails' }])
  })

  it('defines with \\coloneqq for symbolic math', () => {
    expect(symbolDefinitions(['E = 1', 'E \\coloneqq V_0 x^2']).has('E')).toBe(true)
  })

  it('checks with the values given before it, not after', () => {
    const { checks } = problemContext([item('x = 1'), item('x \\overset{?}{=} 1'), item('x = 2'), item('E = 1, \\quad E > 0')])
    expect(checks.map((entry) => [entry.verdict, entry.values])).toEqual([
      ['holds', '1 = 1'],
      ['holds', '1 > 0']
    ])
  })

  it('allows no more rounding for a function than its result needs', () => {
    const { checks } = problemContext([item('\\ln(10^{12}) \\overset{?}{=} 0'), item('\\sin(10^{12}) \\overset{?}{=} 1')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['fails', 'fails'])
  })

  it('allows rounding by the two sides compared, not by the largest of a chain', () => {
    const { checks } = problemContext([item('a = 1'), item('a \\overset{?}{=} 1 = 2 < 10^{12}'), item('1 \\overset{?}{<} 2 < 10^{12}')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['fails', 'holds'])
  })

  it('reads a definition through the user own commands', () => {
    setMathMacros('\\newcommand{\\defeq}{:=}')
    try {
      expect(quantitiesIn(['E = 1', 'E \\defeq 2y']).equations).toEqual([])
    } finally {
      setMathMacros('')
    }
  })

  it('reads a long note once', () => {
    const many = [item('x = 1'), ...Array.from({ length: 1200 }, (_, at) => item(`x < ${at + 2}`))]
    const start = performance.now()
    const { checks } = problemContext(many)
    expect(checks).toHaveLength(1200)
    expect(performance.now() - start).toBeLessThan(3000)
  })

  it('multiplies by brackets after a symbol that is no function', () => {
    const { checks } = problemContext([item('a = 2'), item('a(3) \\overset{?}{=} 6'), item('a(3) \\overset{?}{=} 2')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['holds', 'fails'])
  })

  it('allows for rounding by the result of functions other than sines', () => {
    const { checks } = problemContext([item('\\exp(-30) \\overset{?}{=} 2\\exp(-30)'), item('\\exp(-30) \\overset{?}{=} 0'), item('\\cos \\frac{\\pi}{2} \\overset{?}{=} 0')])
    expect(checks.map((entry) => entry.verdict)).toEqual(['fails', 'fails', 'holds'])
  })
})


describe('checks and marked equations name no matrix', () => {
  it('keeps the matrix a check compares', async () => {
    const { matrixNames } = await import('../../src/shared/symbolic')
    const texts = [
      'A = \\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}',
      'A \\overset{?}{=} \\begin{pmatrix}2&0\\\\0&2\\end{pmatrix}',
      'A \\overset{!}{=} \\begin{pmatrix}3&0\\\\0&3\\end{pmatrix}'
    ]
    const once = matrixNames(texts.slice(0, 1)).get('A')
    expect(matrixNames(texts).get('A')).toEqual(once)
  })
})

describe('a function said to be defined again', () => {
  it('takes a constant body when the definition is said outright', async () => {
    const { definedFunctions } = await import('../../src/shared/symbolic')
    expect(definedFunctions(['f(x) = x^2', 'f(x) = 4']).get('f')?.body).toBe('x^2')
    expect(definedFunctions(['f(x) = x^2', 'f(x) \\overset{\\text{def}}{=} 4']).get('f')?.body).toBe('4')
    expect(definedFunctions(['f(x) = x^2', 'f(x) := 4']).get('f')?.body).toBe('4')
    expect(definedFunctions(['g(x) := x + 1']).get('g')?.body).toBe('x + 1')
  })
})

describe('what symbolic commands assume', () => {
  it('does not take as positive a symbol checked after it is given a number', async () => {
    const { positiveBefore } = await import('../../src/shared/symbolic')
    const item = (latex: string, from: number) => ({ latex, from, section: 0, outer: [], given: false, ignored: false, display: false })
    const items = [item('x = -1', 0), item('x > 0', 10), item('y > 0', 20), item('z = 1', 30)]
    expect(positiveBefore(items as never, 40)).toEqual(['y'])
  })
})
