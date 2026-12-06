import { execFileSync } from 'node:child_process'
import { afterAll, describe, expect, it } from 'vitest'
import { stopSymbolic, symbolic } from '../../src/main/symbolic'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import { positiveBefore, readSymbolic, symbolLatex, symbolTree, tidyLatex } from '../../src/shared/symbolic'
import type { MathItem } from '../../src/shared/check/steps'
import type { SymbolicAnswer, SymbolicRequest } from '../../src/shared/symbolic'
import { planSymbolic } from '../../src/shared/symbolicCommands'
import type { Plan, SymbolicCommand } from '../../src/shared/symbolicCommands'

const side = (latex: string) => readSymbolic(latex).sides[0]
const textOf = (writing: { text: string } | { error: string }): string => ('text' in writing ? writing.text : writing.error)

describe('reading math for SymPy', () => {
  it('reads matrices, determinants and the symbols', () => {
    const read = readSymbolic('A^{-1} + \\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}')
    expect(read.symbols).toEqual(['A', 'a', 'b', 'c', 'd'])
    expect(JSON.stringify(read.sides[0])).toContain('"kind":"matrix"')
    expect(side('\\begin{vmatrix} 1 & 2 \\\\ 3 & 4 \\end{vmatrix}').kind).toBe('det')
    expect(side('\\det\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}').kind).toBe('det')
    expect(() => readSymbolic('\\begin{pmatrix} 1 & 2 \\\\ 3 \\end{pmatrix}')).toThrow()
  })

  it('does not read f(x), which may be f of x or f times x', () => {
    expect(() => readSymbolic('f(x)')).toThrow()
    expect(() => readSymbolic('f(2x)')).toThrow()
    expect(readSymbolic('m(g + a)').sides[0].kind).toBe('multiply')
    // An operator Stemma does not know would lose what it depends on.
    expect(() => readSymbolic('x + \\operatorname{foo}(x)')).toThrow()
  })

  it('takes positive only what the section, or a heading above it, says is', () => {
    const item = (latex: string, from: number, section: number, outer: number[] = [0]): MathItem =>
      ({ latex, from, section, outer, given: false, ignored: false, display: false }) as MathItem
    const items = [item('a > 0', 0, 0, []), item('x > 0', 10, 1), item('y = 1', 20, 2), item('x > 0', 30, 2), item('z = 1', 40, 2)]
    expect(positiveBefore(items, 20)).toEqual(['a'])
    expect(positiveBefore(items, 40)).toEqual(['a', 'x'])
    expect(positiveBefore(items, 12)).toEqual(['a'])
  })

  it('shows symbols as they are written', () => {
    expect(symbolLatex('x _ { 1 }')).toBe('x_{1}')
    expect(symbolLatex('\\theta _ { 0 }')).toBe('\\theta_{0}')
  })

  it('writes functions as a person does', () => {
    expect(tidyLatex('x \\left(x \\cos{\\left(x \\right)} + 2 \\sin{\\left(x \\right)}\\right)')).toBe('x \\left(x \\cos x + 2 \\sin x\\right)')
    expect(tidyLatex('\\sin{\\left(2 \\theta \\right)}')).toBe('\\sin\\left(2 \\theta\\right)')
    expect(tidyLatex('\\cos{\\left(\\theta \\right)}^{2}')).toBe('\\cos^{2} \\theta')
    expect(tidyLatex('\\sin^{2}{\\left(x + y \\right)}')).toBe('\\sin^{2}\\left(x + y\\right)')
  })
})

function plan(command: SymbolicCommand, before: string, whole = before): Plan {
  const made = planSymbolic(command, before, whole)
  if ('error' in made) throw new Error(made.error)
  return made
}

describe('planning a symbolic command', () => {
  it('works on the expression before the cursor and writes = after it', () => {
    const simplify = plan('simplify', 'y = \\cosh^2 x - \\sinh^2 x')
    expect(simplify.exprs).toHaveLength(1)
    expect(simplify.write({ ok: true, latex: '1' }, [])).toEqual({ text: ' = 1', where: 'cursor' })
    // After a relation, only the answer.
    expect(plan('expand', '(a + b)^2 =').write({ ok: true, latex: 'a^{2}' }, [])).toEqual({ text: ' a^{2}', where: 'cursor' })
  })

  it('names the derivative and the integral by what is defined', () => {
    const diff = plan('diff', 'f(x) = x^2 \\sin x')
    expect(diff.choose).toEqual({ symbols: ['x'], chosen: ['x'], multiple: false })
    expect(diff.write({ ok: true, latex: '2 x' }, ['x'])).toEqual({ text: ",\\quad f'(x) = 2 x", where: 'cursor' })
    expect(textOf(plan('diff', 'y = t^2').write({ ok: true, latex: '2 t' }, ['t']))).toBe(',\\quad \\frac{dy}{dt} = 2 t')
    expect(textOf(plan('diff', 'a t^2').write({ ok: true, latex: '2 a t' }, ['t']))).toBe(',\\quad \\frac{d}{dt}\\left(a t^2\\right) = 2 a t')
    expect(textOf(plan('integrate', 'x e^x').write({ ok: true, latex: 'e^{x}' }, ['x']))).toBe(',\\quad \\int x e^x\\,dx = e^{x} + C')
  })

  it('solves every equation of the formula, for the unknowns chosen', () => {
    const solve = plan('solve', '', 'T - m g = m a, \\quad M g - T = M a')
    expect(solve.exprs).toHaveLength(2)
    expect(solve.choose).toEqual({ symbols: ['T', 'm', 'g', 'a', 'M'], chosen: [], multiple: true })
    expect(plan('solve', '', '2x + 3 = 7').choose?.chosen).toEqual(['x'])
    expect(solve.write({ ok: true, solutions: [[['a', '1'], ['T', '2']]] }, ['a', 'T'])).toEqual({ text: 'a = 1,\\quad T = 2', where: 'after' })
    expect(solve.write({ ok: true, solutions: [] }, ['a'])).toEqual({ error: 'noSolution' })
  })

  it('finds the matrix of the formula', () => {
    const charpoly = plan('charpoly', '', 'A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}')
    expect(textOf(charpoly.write({ ok: true, latex: '\\lambda^{2}' }, []))).toBe('\\det(\\lambda I - A) = \\lambda^{2}')
    const eigen = plan('eigen', '', '\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}')
    expect(textOf(eigen.write({ ok: true, eigen: [['1', 1, ['v']], ['3', 2, ['w']]] }, []))).toBe(
      '\\lambda_{1} = 1:\\ v;\\quad \\lambda_{2} = 3\\ (\\times 2):\\ w'
    )
  })

  it('says why it cannot', () => {
    expect(planSymbolic('simplify', '3\\,\\mathrm{m} + 2\\,\\mathrm{m}', '')).toEqual({ error: 'units' })
    expect(planSymbolic('solve', '', 'x + 1')).toEqual({ error: 'noEquation' })
    expect(planSymbolic('eigen', '', 'x + 1')).toEqual({ error: 'noMatrix' })
    expect(planSymbolic('simplify', '', '')).toEqual({ error: 'nothing' })
  })
})

/**
 * A Python with SymPy, by its full path: the one this test runs beside,
 * which the Python found from a login shell (as on a Mac with Homebrew) may not be.
 */
function sympyPython(): string {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sympy, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 30000 }).trim()
    } catch {
      // Not this one.
    }
  }
  throw new Error('These tests need a Python with SymPy: python -m pip install sympy')
}

describe('working out with SymPy', () => {
  afterAll(() => stopSymbolic())
  const settings = { ...DEFAULT_SETTINGS, pythonPath: sympyPython() }
  const ask = (request: SymbolicRequest): Promise<SymbolicAnswer> => symbolic(request, settings)
  const latex = async (request: SymbolicRequest): Promise<string> => {
    const answer = await ask(request)
    if (!answer.ok) throw new Error(JSON.stringify(answer))
    return tidyLatex(answer.latex ?? '')
  }

  it('simplifies, expands, factors and works out derivatives and integrals exactly', async () => {
    expect(await latex({ op: 'simplify', exprs: [side('\\cosh^2 x - \\sinh^2 x')] })).toBe('1')
    expect(await latex({ op: 'simplify', exprs: [side('\\frac{d}{dx}\\left(x^2\\sin x\\right)')] })).toBe('x \\left(x \\cos x + 2 \\sin x\\right)')
    expect(await latex({ op: 'simplify', exprs: [side('\\int_0^1 x^2\\, dx')] })).toBe('\\frac{1}{3}')
    expect(await latex({ op: 'expand', exprs: [side('(a+b)^2')] })).toBe('a^{2} + 2 a b + b^{2}')
    expect(await latex({ op: 'factor', exprs: [side('x^2 - 5x + 6')] })).toBe('\\left(x - 3\\right) \\left(x - 2\\right)')
    expect(await latex({ op: 'diff', exprs: [side('x_1^2')], vars: [symbolTree('x _ { 1 }')] })).toBe('2 x_{1}')
    expect(await latex({ op: 'integrate', exprs: [side('x e^x')], vars: [symbolTree('x')] })).toBe('\\left(x - 1\\right) e^{x}')
    // An odd root of a negative number is real, as Stemma takes it elsewhere.
    expect(await latex({ op: 'simplify', exprs: [side('\\sqrt[3]{-8}')] })).toBe('-2')
    // Decimals in, decimals out.
    expect(await latex({ op: 'simplify', exprs: [side('\\frac12 \\cdot 9.8 \\cdot 2^2')] })).toBe('19.6')
  }, 60_000)

  it('solves equations and systems', async () => {
    const answer = await ask({
      op: 'solve',
      exprs: [
        { kind: 'equation', left: side('T - m g'), right: side('m a') },
        { kind: 'equation', left: side('M g - T'), right: side('M a') }
      ],
      vars: [symbolTree('a'), symbolTree('T')]
    })
    expect(answer).toEqual({ ok: true, solutions: [[['a', '\\frac{g \\left(M - m\\right)}{M + m}'], ['T', '\\frac{2 M g m}{M + m}']]] })
    const roots = await ask({ op: 'solve', exprs: [{ kind: 'equation', left: side('x^2'), right: side('2') }], vars: [symbolTree('x')] })
    expect(roots.ok && roots.solutions?.map((solution) => solution[0][1])).toEqual(['- \\sqrt{2}', '\\sqrt{2}'])
  }, 60_000)

  it('works with matrices', async () => {
    const matrix = '\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}'
    expect(await latex({ op: 'simplify', exprs: [side('\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}')] })).toBe('a d - b c')
    expect(await latex({ op: 'simplify', exprs: [side('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}^{-1}')] })).toBe(
      '\\begin{pmatrix}-2 & 1\\\\\\frac{3}{2} & - \\frac{1}{2}\\end{pmatrix}'
    )
    expect(await latex({ op: 'charpoly', exprs: [side(matrix)], vars: [symbolTree('\\lambda')] })).toBe('\\left(\\lambda - 3\\right) \\left(\\lambda - 1\\right)')
    const eigen = await ask({ op: 'eigen', exprs: [side(matrix)] })
    expect(eigen.ok && eigen.eigen?.map(([value, multiplicity]) => [value, multiplicity])).toEqual([['1', 1], ['3', 1]])
  }, 60_000)

  it('tells whether two sides are equal, as sure as it can be', async () => {
    expect(await ask({ op: 'equal', exprs: [side('\\sqrt{x^2}'), side('x')], positive: ['x'] })).toEqual({ ok: true, equal: true })
    expect(await ask({ op: 'equal', exprs: [side('\\sqrt{x^2}'), side('x')] })).toEqual({ ok: true, equal: null })
    expect(await ask({ op: 'equal', exprs: [side('2 + 2'), side('5')] })).toEqual({ ok: true, equal: false })
  }, 60_000)

  it('starts one program for requests that come at once', async () => {
    stopSymbolic()
    const answers = await Promise.all([1, 2, 3].map((n) => latex({ op: 'simplify', exprs: [side(`${n} + ${n}`)] })))
    expect(answers).toEqual(['2', '4', '6'])
  }, 60_000)

  it('says what it cannot do', async () => {
    expect(await ask({ op: 'simplify', exprs: [side('\\int e^{-x^2} \\sin(x^3)\\, dx')] })).toMatchObject({ ok: false, unsupported: 'integral' })
  }, 60_000)
})
