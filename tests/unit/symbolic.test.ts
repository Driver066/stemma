import { rootBounds } from '../../src/shared/formulas/rootBounds'
import { quantitiesIn } from '../../src/shared/formulas/calculate'
import { execFileSync } from 'node:child_process'
import { afterAll, describe, expect, it } from 'vitest'
import { stopSymbolic, symbolic } from '../../src/main/symbolic'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import type { Expr } from '../../src/shared/formulas/expression'
import { exactRequest } from '../../src/shared/plot/exact'
import type { ExactQuery } from '../../src/shared/plot/inspect'
import { readPlot } from '../../src/shared/plot/read'
import { environment } from '../../src/shared/plot/scene'
import { complexAt, complexSymbols, matrixNames, positiveBefore, readPoint, readSymbolic, symbolLatex, symbolTree, tidyLatex } from '../../src/shared/symbolic'
import type { MathItem } from '../../src/shared/check/steps'
import type { SymbolicAnswer, SymbolicRequest, Tree } from '../../src/shared/symbolic'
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

  it('reads limits and residues, and the point they are at', () => {
    const limit = side('\\lim_{z \\to 0} \\frac{\\sin z}{z}')
    expect(limit).toMatchObject({ kind: 'limit', by: { kind: 'symbol', name: 'z' }, to: { kind: 'number', value: 0 } })
    expect(readSymbolic('\\lim_{x \\to 0^{+}} \\frac{a}{x}').symbols).toEqual(['a'])
    expect(side('\\lim_{x \\to 0^+} \\frac{1}{x}')).toMatchObject({ side: '+' })
    expect(side('\\lim_{n \\to \\infty} \\frac{1}{n}')).toMatchObject({ to: { kind: 'infinity', sign: 1 } })
    const residue = side('\\operatorname{Res}_{z = i} \\frac{1}{z^2 + 1}')
    expect(residue).toMatchObject({ kind: 'residue', at: { kind: 'symbol', name: 'i' } })
    expect(readPoint('-\\infty')).toEqual({ point: { kind: 'infinity', sign: -1 } })
    expect(() => readPoint('1, 2')).toThrow()
  })

  it('takes z, w and ζ as complex where the math works with complex numbers', () => {
    expect(complexSymbols(['x', 'z', 'z _ { 0 }', '\\zeta', 'w', 'u'])).toEqual(['z', 'z _ { 0 }', '\\zeta', 'w'])
    const item = (latex: string, from: number, section: number): MathItem =>
      ({ latex, from, section, outer: [0], given: false, ignored: false, display: false }) as MathItem
    const items = [item('z \\in \\mathbb{C}', 0, 1), item('z^2', 10, 1), item('z^2', 20, 2), item('x_i = 2i', 30, 3), item('z^2', 40, 3)]
    expect(complexAt(items, 10, 'z^2')).toBe(true)
    expect(complexAt(items, 20, 'z^2')).toBe(false)
    expect(complexAt(items, 20, 'e^{i z}')).toBe(true)
    // i as an index is not the imaginary unit.
    expect(complexAt(items, 40, 'z^2')).toBe(false)
    // A conjugate written as z^* or a conjugate transpose.
    expect(complexAt([], 0, 'z^* z')).toBe(true)
    expect(complexAt([], 0, 'A^\\dagger A')).toBe(true)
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

  it('asks for the bounds of a definite integral and writes them', () => {
    const definite = plan('definite', 'x^2 + 1')
    expect(definite.op).toBe('integrate')
    expect(definite.asksBounds).toBe(true)
    expect(definite.choose).toEqual({ symbols: ['x'], chosen: ['x'], multiple: false })
    expect(textOf(definite.write({ ok: true, latex: '\\frac{4}{3}' }, ['x'], ['0', '1']))).toBe(',\\quad \\int_{0}^{1} \\left(x^2 + 1\\right)\\,dx = \\frac{4}{3}')
    // With no closed form, the decimal SymPy works out.
    expect(textOf(plan('definite', 'x^x').write({ ok: true, latex: '0.7834305107', approx: true }, ['x'], ['0', '1']))).toBe(
      ',\\quad \\int_{0}^{1} x^x\\,dx \\approx 0.7834305107'
    )
    expect(textOf(plan('definite', 'f(t) = t^2').write({ ok: true, latex: '9' }, ['t'], ['0', '3']))).toBe(',\\quad \\int_{0}^{3} f(t)\\,dt = 9')
    // A constant is integrated by x.
    expect(plan('definite', '5').choose).toEqual({ symbols: ['x'], chosen: ['x'], multiple: false })
    // An integral written with no bounds: its integrand and variable, between the bounds given.
    const written = plan('definite', '\\int t e^{-t}\\, dt')
    expect(written.choose?.chosen).toEqual(['t'])
    expect(written.exprs[0]).toEqual(side('t e^{-t}'))
    expect(textOf(written.write({ ok: true, latex: '1' }, ['t'], ['0', '\\infty']))).toBe(',\\quad \\int_{0}^{\\infty} t e^{-t}\\,dt = 1')
    // By the variable written, though the integrand has none of it.
    expect(plan('definite', '\\int a\\,dt').choose).toEqual({ symbols: ['t', 'a'], chosen: ['t'], multiple: false })
  })

  it('works out what is written as an integral or a derivative instead of taking it again', () => {
    const definite = plan('integrate', 'A = \\int_0^1 x^2\\, dx')
    expect(definite.op).toBe('integrate')
    expect(definite.choose).toBeNull()
    expect(definite.vars([])).toEqual([])
    expect(definite.write({ ok: true, latex: '\\frac{1}{3}' }, [])).toEqual({ text: ' = \\frac{1}{3}', where: 'cursor' })
    expect(textOf(plan('definite', '\\int_0^\\infty e^{-x^2}\\,dx').write({ ok: true, latex: '\\frac{\\sqrt{\\pi}}{2}' }, []))).toBe(' = \\frac{\\sqrt{\\pi}}{2}')
    expect(textOf(plan('integrate', '\\int_0^1 x^x\\,dx').write({ ok: true, latex: '0.7834305107', approx: true }, []))).toBe(' \\approx 0.7834305107')
    // With no bounds, the constant.
    expect(textOf(plan('integrate', '\\int x \\cos x\\,dx').write({ ok: true, latex: 'x \\sin x + \\cos x' }, []))).toBe(' = x \\sin x + \\cos x + C')
    // After `=`, only the answer; a decimal worked out numerically takes the place of the `=` with \approx.
    expect(textOf(plan('integrate', '\\int_0^1 x\\,dx =').write({ ok: true, latex: '\\frac{1}{2}' }, []))).toBe(' \\frac{1}{2}')
    expect(plan('integrate', '\\int_0^1 x^x\\,dx = ').write({ ok: true, latex: '0.7834305107', approx: true }, [])).toEqual({
      text: ' \\approx 0.7834305107',
      where: 'cursor',
      remove: 3
    })
    // Math that only has an integral or a derivative in it is still integrated or differentiated.
    expect(plan('integrate', 'x + \\int_0^1 t\\,dt').choose?.chosen).toEqual(['x'])
    expect(plan('diff', 'x + \\frac{d}{dx}\\left(x^2\\right)').op).toBe('diff')
    const derivative = plan('diff', '\\frac{d}{dx}\\left(x^3\\right)')
    expect(derivative.op).toBe('simplify')
    expect(derivative.choose).toBeNull()
    expect(textOf(derivative.write({ ok: true, latex: '3 x^{2}' }, []))).toBe(' = 3 x^{2}')
  })

  it('integrates a sum in brackets', () => {
    expect(textOf(plan('integrate', 'x^2 + 1').write({ ok: true, latex: 'x' }, ['x']))).toBe(',\\quad \\int \\left(x^2 + 1\\right)\\,dx = x + C')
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

  it('works modulo n, in F_p, and on congruences', () => {
    const power = plan('simplify', '2^{100} \\pmod{13}')
    expect(power.modulus).toBe(13)
    expect(power.write({ ok: true, latex: '9' }, [])).toEqual({ text: ' \\equiv 9', where: 'cursor', back: 10 })
    const field = plan('factor', 'x^4 + 1 \\in \\mathbb{F}_2[x]')
    expect(field.modulus).toBe(2)
    expect(textOf(field.write({ ok: true, latex: '(x + 1)^{4}' }, []))).toBe(',\\quad x^4 + 1 = (x + 1)^{4}')
    expect(plan('factor', 'x^2 + 1 \\ (\\mathrm{mod}\\ 5)').modulus).toBe(5)
    const crt = plan('solve', 'x \\equiv 2 \\pmod{3}, \\quad x \\equiv 3 \\pmod 5')
    expect(crt.op).toBe('congruence')
    expect(crt.exprs.map((each) => each.modulus)).toEqual([3, 5])
    expect(crt.choose?.chosen).toEqual(['x'])
    const cases = plan('solve', '\\begin{cases} x \\equiv 1 \\pmod{4} \\\\ x \\equiv 2 \\pmod{5} \\end{cases}')
    expect(cases.exprs).toHaveLength(2)
    // `(\text{mod}\ 7)` is a modulus too, not words to leave out.
    const text = plan('solve', 'x \\equiv 2 \\pmod{5},\\quad x \\equiv 3 \\ (\\text{mod}\\ 7)')
    expect(text.exprs.map((each) => each.modulus)).toEqual([5, 7])
  })

  it('names the minimal polynomial and the Galois group', () => {
    expect(textOf(plan('minpoly', '\\alpha = \\sqrt{2} + \\sqrt{3}').write({ ok: true, latex: 'x^{4} - 10 x^{2} + 1' }, []))).toBe(
      ',\\quad m_{\\alpha}(x) = x^{4} - 10 x^{2} + 1'
    )
    expect(planSymbolic('minpoly', 'x + 1', 'x + 1')).toEqual({ error: 'notNumber' })
    // i is a number.
    expect(plan('minpoly', '\\sqrt{2} + i').op).toBe('minpoly')
    expect(textOf(plan('galois', 'f(x) = x^4 - 2').write({ ok: true, latex: 'D_{8}', order: 8 }, []))).toBe(
      ',\\quad \\operatorname{Gal}(f) \\cong D_{8},\\quad \\left|\\operatorname{Gal}(f)\\right| = 8'
    )
    expect(planSymbolic('galois', 'x^2 + y', 'x^2 + y')).toEqual({ error: 'notPolynomial' })
  })

  it('analyzes the last side and keeps asymptote equations out of subsequent variable assignments', () => {
    const analyze = plan('analyze', 'f(t) = t + 1/t')
    expect(analyze.vars([])).toEqual([symbolTree('t')])
    expect(analyze.exprs).toEqual([side('t + 1/t')])
    const writing = analyze.write({
      ok: true,
      analysis: { domain: 'D', range: null, zeros: null, holes: [], poles: ['0', '1'], line: '2' }
    }, [])
    expect(writing).toMatchObject({ where: 'after' })
    const text = textOf(writing)
    expect(text).toContain('\\operatorname{Range} &= ?')
    expect(text).toContain('t &\\longmapsto t + 1/t')
    expect(text).toContain('t = 0,\\; t = 1,\\; y = 2')
    expect(text).not.toContain('\n')
    expect(quantitiesIn([text]).values.size).toBe(0)
    expect(planSymbolic('analyze', 'x + a', 'x + a')).toEqual({ error: 'notRationalFunction' })
    expect(planSymbolic('analyze', 'f(t)=a', 'f(t)=a')).toEqual({ error: 'notRationalFunction' })
  })

  it('asks for the variable and the point of a series', () => {
    const series = plan('series', 'f(z) = \\frac{1}{z(z-1)}')
    expect(series.asksPoint).toBe(true)
    expect(series.choose).toEqual({ symbols: ['z'], chosen: ['z'], multiple: false })
    expect(textOf(series.write({ ok: true, latex: '- \\frac{1}{z} - 1 + O\\left(z\\right)' }, ['z']))).toBe(' = - \\frac{1}{z} - 1 + O\\left(z\\right)')
  })

  it('takes the coordinates of a Lagrangian from the dots written', () => {
    const lagrange = plan('lagrange', '', 'L = \\frac12 m(\\dot r^2 + r^2\\dot\\phi^2) + \\frac{k}{r}')
    expect(lagrange.choose).toEqual({ symbols: ['r', '\\phi'], chosen: ['r', '\\phi'], multiple: true })
    // Those not chosen still move; only the chosen are wanted.
    expect(lagrange.coordinates?.(['\\phi'])).toEqual({
      all: [
        [symbolTree('\\phi'), symbolTree('\\dot { \\phi }'), symbolTree('\\ddot { \\phi }')],
        [symbolTree('r'), symbolTree('\\dot { r }'), symbolTree('\\ddot { r }')]
      ],
      wanted: 1
    })
    // The dot as it is written: over the subscript, or beside it, or both.
    const subscript = plan('lagrange', '', 'L = \\frac12 m\\dot{x_1}^2 + \\frac12 m\\dot x_1^2 - \\frac12 k x_1^2')
    expect(subscript.choose?.symbols).toEqual(['x _ { 1 }'])
    expect(subscript.coordinates?.(['x _ { 1 }']).all).toEqual([
      ['x _ { 1 }', '\\dot { x _ { 1 } }', '\\ddot { x _ { 1 } }', '\\dot { x } _ { 1 }'].map(symbolTree)
    ])
    expect(lagrange.write({ ok: true, equations: [['\\ddot{r}', 'a'], ['\\ddot{\\phi}', 'b']] }, ['r', '\\phi'])).toEqual({
      text: '\\ddot{r} = a,\\quad \\ddot{\\phi} = b',
      where: 'after'
    })
    // A cyclic coordinate, whose dot alone is written, is one too.
    expect(plan('lagrange', '', 'L = T - V = \\frac12 m \\dot x_1^2, \\quad V = 0').choose?.symbols).toEqual(['x _ { 1 }'])
    const hamilton = plan('hamilton', '', 'L = \\frac12 m l^2\\dot\\theta^2 + m g l\\cos\\theta')
    expect(
      hamilton.write({ ok: true, momenta: [['p_{\\theta}', 'P']], latex: 'H_0', equations: [['\\dot{\\theta}', 'u'], ['\\dot{p}_{\\theta}', 'v']] }, ['\\theta'])
    ).toEqual({
      text: 'p_{\\theta} = P,\\quad H = H_0',
      where: 'after',
      more: ['\\dot{\\theta} = \\frac{\\partial H}{\\partial p_{\\theta}} = u,\\quad \\dot{p}_{\\theta} = -\\frac{\\partial H}{\\partial \\theta} = v']
    })
  })

  it('says why it cannot', () => {
    expect(planSymbolic('lagrange', '', 'L = \\frac12 m v^2 - m g h')).toEqual({ error: 'noVelocity' })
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

const A = 'A = \\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}'

describe('named matrices', () => {
  it('reads the matrices named before, in the formula or earlier math', () => {
    const names = matrixNames(['x = 2', A, 'B = A^T A, \\quad \\mathbf{M}_1 = 3'])
    expect([...names.keys()]).toEqual(['A', 'B'])
    expect(names.get('B')).toMatchObject({ kind: 'multiply' })
    // A^{-1} is of the matrix, not 1/A.
    const inverse = readSymbolic('A^{-1}', names)
    expect(inverse.sides[0]).toMatchObject({ kind: 'power', base: { kind: 'matrix' } })
    expect(inverse.symbols).toEqual([])
    expect(readSymbolic('\\det A + \\operatorname{tr}(B) + \\operatorname{rank} A', names).sides[0]).toMatchObject({
      kind: 'add',
      left: { kind: 'add', left: { kind: 'det', operand: { kind: 'matrix' } }, right: { kind: 'matrixFn', fn: 'trace' } }
    })
    // Transposes and conjugate transposes however they are written.
    for (const written of ['A^T', 'A^{\\top}', 'A^\\top', 'A^{\\mathsf{T}}', 'A^{\\intercal}']) {
      expect(readSymbolic(written, names).sides[0]).toMatchObject({ kind: 'power', exponent: { kind: 'symbol', name: 'T' } })
    }
    expect(readSymbolic('z^* + A^\\dagger', names).symbols).toEqual(['z'])
    // Of anything in brackets.
    expect(readSymbolic('\\det(\\lambda I - A)', names).sides[0]).toMatchObject({ kind: 'det', operand: { kind: 'subtract', right: { kind: 'matrix' } } })
    expect(readSymbolic('\\det\\left(A B\\right)', names).symbols).toEqual([])
    expect(readSymbolic('(\\det A)^2', names).sides[0]).toMatchObject({ kind: 'power', base: { kind: 'det' } })
  })

  it('plans the matrix commands on the matrix before the cursor', () => {
    const names = matrixNames([A])
    const inverse = plan('inverse', A)
    expect(inverse.exprs[0].kind).toBe('matrix')
    expect(inverse.write({ ok: true, latex: 'X' }, [])).toEqual({ text: ',\\quad A^{-1} = X', where: 'cursor' })
    expect(textOf((planSymbolic('transpose', 'A', 'A', names) as Plan).write({ ok: true, latex: 'X' }, []))).toBe(',\\quad A^{T} = X')
    const det = plan('det', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}')
    expect(textOf(det.write({ ok: true, latex: 'a d - b c' }, []))).toBe(',\\quad \\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix} = a d - b c')
    expect(textOf(plan('rank', A).write({ ok: true, latex: '2' }, []))).toBe(',\\quad \\operatorname{rank}(A) = 2')
    expect(textOf(plan('trace', A).write({ ok: true, latex: '4' }, []))).toBe(',\\quad \\operatorname{tr} A = 4')
    expect(textOf(plan('nullspace', A).write({ ok: true, vectors: [] }, []))).toBe(',\\quad \\ker A = \\left\\{\\mathbf{0}\\right\\}')
    expect(textOf(plan('columnspace', A).write({ ok: true, vectors: ['u', 'v'] }, []))).toBe(',\\quad \\operatorname{im} A = \\operatorname{span}\\left\\{u,\\ v\\right\\}')
    const similar = { p: 'P_0', d: 'J_0', jordan: true }
    expect(textOf(plan('diagonalize', A).write({ ok: true, similar }, []))).toBe(',\\quad A = PJP^{-1},\\quad P = P_0,\\quad J = J_0')
    expect(textOf(plan('exp', A).write({ ok: true, latex: 'X' }, []))).toBe(',\\quad e^{tA} = X')
    // What is not a matrix before the cursor: the matrix of the formula, and the answer after it.
    expect(planSymbolic('inverse', `${A}, x`, `${A}, x`, names)).toMatchObject({ exprs: [{ kind: 'matrix' }] })
    expect((planSymbolic('inverse', `${A}, x`, `${A}, x`, names) as Plan).write({ ok: true, latex: 'X' }, [])).toEqual({ text: 'A^{-1} = X', where: 'after' })
    // After an = the line ends with, that is taken out.
    expect((planSymbolic('inverse', 'A^T =', 'A^T =', names) as Plan).write({ ok: true, latex: 'X' }, [])).toEqual({
      text: ',\\quad \\left(A^T\\right)^{-1} = X',
      where: 'cursor',
      remove: 1
    })
    expect(planSymbolic('inverse', 'x^2', 'x^2', names)).toEqual({ error: 'noMatrix' })
    // Definite Integral keeps the named matrices.
    const diagonal = matrixNames(['A = \\begin{pmatrix} x & 0 \\\\ 0 & x \\end{pmatrix}'])
    expect(planSymbolic('definite', '\\operatorname{tr}(A)', '\\operatorname{tr}(A)', diagonal)).toMatchObject({ exprs: [{ kind: 'matrixFn', operand: { kind: 'matrix' } }] })
    // Solve keeps them, and leaves out the statement that names one.
    const solve = planSymbolic('solve', '', `${A}, \\quad x = \\det A`, names) as Plan
    expect(solve.exprs).toHaveLength(1)
    expect(solve.choose?.symbols).toEqual(['x'])
    // A product of matrices written out is written in brackets, not as if it were one.
    const product = '\\begin{pmatrix} 2 & 0 \\\\ 0 & 2 \\end{pmatrix} \\begin{pmatrix} 3 & 0 \\\\ 0 & 3 \\end{pmatrix}'
    expect(textOf(plan('inverse', product).write({ ok: true, latex: 'X' }, []))).toBe(`,\\quad \\left(${product}\\right)^{-1} = X`)
    expect(textOf(plan('det', product).write({ ok: true, latex: '36' }, []))).toBe(`,\\quad \\det\\left(${product}\\right) = 36`)
    // A^T is a transpose though a matrix is named T.
    const withT = matrixNames([A, 'T = \\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}'])
    expect(readSymbolic('A^{\\top} T', withT).sides[0]).toMatchObject({ kind: 'multiply', left: { kind: 'power', exponent: { kind: 'symbol', name: 'T' } }, right: { kind: 'matrix' } })
    // Named a number after: no longer a matrix; a decomposition keeps it one.
    expect(matrixNames([A, 'A = 3']).has('A')).toBe(false)
    expect(matrixNames([A, 'A = PDP^{-1}']).has('A')).toBe(true)
    // A number made of a matrix names no matrix, so Solve still has x = \\det A.
    expect(matrixNames([A, 'x = \\det A']).has('x')).toBe(false)
    const solveDet = planSymbolic('solve', '', 'x = \\det A', matrixNames([A, 'x = \\det A'], true)) as Plan
    expect(solveDet.exprs).toHaveLength(1)
    // The statement worked on is not applied to itself: A = 2A doubles the A before it once.
    expect(matrixNames([A, 'A = 2 A'], true).get('A')).toMatchObject({ kind: 'matrix' })
    // \\det and \\operatorname{tr} of a named matrix in a cell.
    expect(readSymbolic('\\begin{pmatrix} \\det A & 0 \\\\ 0 & \\operatorname{tr} A \\end{pmatrix}', names).sides[0]).toMatchObject({
      kind: 'matrix',
      rows: [[{ kind: 'det', operand: { kind: 'matrix' } }, { kind: 'number' }], [{ kind: 'number' }, { kind: 'matrixFn', fn: 'trace' }]]
    })
    // 2 \\cdot A is a matrix; u \\cdot v of two vectors is not.
    expect(matrixNames([A, 'B = 2 \\cdot A']).has('B')).toBe(true)
    expect(planSymbolic('inverse', '2 \\cdot A', '2 \\cdot A', names)).toMatchObject({ exprs: [{ kind: 'multiply' }] })
    expect(matrixNames([A, 'B = A \\cdot A']).has('B')).toBe(true)
    expect(planSymbolic('inverse', 'A \\cdot A^{T}', 'A \\cdot A^{T}', names)).toMatchObject({ exprs: [{ kind: 'multiply' }] })
    const vectors = matrixNames(['u = \\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix}, \\quad v = \\begin{pmatrix} 3 \\\\ 4 \\end{pmatrix}', 'c = u \\cdot v'])
    expect(vectors.has('u')).toBe(true)
    expect(vectors.has('c')).toBe(false)
    // Conjugates in the cells of a matrix.
    expect(readSymbolic('\\begin{pmatrix} z^* & 0 \\\\ 0 & w^{\\dagger} \\end{pmatrix}').symbols).toEqual(['z', 'w'])
    // Eigenvalues of a named matrix.
    expect(planSymbolic('eigen', 'A', 'A', names)).toMatchObject({ exprs: [{ kind: 'matrix' }] })
  })
})

describe('working out with SymPy', () => {
  afterAll(() => stopSymbolic())
  const settings = { ...DEFAULT_SETTINGS, pythonPath: sympyPython() }
  const ask = (request: SymbolicRequest): Promise<SymbolicAnswer> => symbolic(request, settings)
  const latex = async (request: SymbolicRequest): Promise<string> => {
    const answer = await ask(request)
    if (!answer.ok) throw new Error(JSON.stringify(answer))
    return tidyLatex(answer.latex ?? '')
  }

  // The first request includes starting Python and importing SymPy.
  it('retains holes after cancellation without restricting a bound variable or duplicating a pole', async () => {
    const simplify = (source: string) => ask({ op: 'simplify', exprs: [side(source)] })
    expect(await simplify('\\frac{x^2-1}{x-1}')).toMatchObject({ ok: true, latex: 'x + 1', domain: 'x \\ne 1' })
    expect(await simplify('x/x')).toMatchObject({ ok: true, latex: '1', domain: 'x \\ne 0' })
    expect(await simplify('\\frac{x-1}{x^2-1}')).toMatchObject({ ok: true, domain: 'x \\ne 1' })
    expect(await simplify('1/(x+1)')).not.toHaveProperty('domain')
    expect(await simplify('\\lim_{x\\to0}\\frac{\\sin x}{x}')).toMatchObject({ ok: true, latex: '1' })
  }, 60_000)

  it('analyzes the original real domain and the image of its separate branches', async () => {
    const analyze = async (source: string) => {
      const made = plan('analyze', source)
      const answer = await ask({ op: made.op, exprs: made.exprs, vars: made.vars([]), positive: ['x'] })
      if (!answer.ok) throw new Error(JSON.stringify(answer))
      return answer.analysis
    }
    const except = (n: string) => '\\mathbb{R} \\setminus \\left\\{' + n + '\\right\\}'
    expect(await analyze('f(x) = \\frac{x^2-1}{x-1}')).toEqual({
      domain: except('1'), range: except('2'), zeros: '\\left\\{-1\\right\\}', holes: [['1', '2']], poles: [], line: null
    })
    // A different preimage may give the same value as the missing point.
    expect(await analyze('x^2(x-1)/(x-1)')).toMatchObject({
      range: '\\left[0, \\infty\\right)', holes: [['1', '1']]
    })
    expect(await analyze('1/(1/x)')).toMatchObject({
      range: except('0'), zeros: '\\emptyset', holes: [['0', '0']]
    })
    expect(await analyze('0/x')).toMatchObject({ domain: except('0'), zeros: except('0'), range: '\\left\\{0\\right\\}' })
    expect(await analyze('f(t)=3')).toMatchObject({ domain: '\\mathbb{R}', zeros: '\\emptyset', range: '\\left\\{3\\right\\}' })
    expect(await analyze('x^{-1}')).toMatchObject({ range: except('0'), poles: ['0'], line: '0', holes: [] })
    expect(await analyze('x + 1/x')).toMatchObject({
      range: '\\left(-\\infty, -2\\right] \\cup \\left[2, \\infty\\right)', poles: ['0'], line: 'x', zeros: '\\emptyset'
    })
    expect(await analyze('(x-1)/(x^2-1)')).toMatchObject({ holes: [['1', '\\frac{1}{2}']], poles: ['-1'], line: '0' })
    expect(await analyze('x/(x-0.5)')).toMatchObject({ domain: except('\\frac{1}{2}'), line: '1' })
  })

  it('leaves implicit roots unresolved and declines unsupported domains', async () => {
    const analyze = (source: string) => ask({ op: 'analyze', exprs: [side(source)], vars: [symbolTree('x')] })
    expect(await analyze('x^5-x-1')).toMatchObject({ ok: true, analysis: { zeros: null } })
    expect(await analyze('1/(x^5-x-1)')).toMatchObject({ ok: false, unsupported: 'analysis' })
    expect(await analyze('1/(x-x)')).toMatchObject({ ok: false, unsupported: 'undefined' })
    expect(await analyze('\\sqrt{x}')).toMatchObject({ ok: false, unsupported: 'rational-function' })
    expect(await analyze('\\sin x')).toMatchObject({ ok: false, unsupported: 'rational-function' })
    expect(await analyze('x + \\pi')).toMatchObject({ ok: false, unsupported: 'rational-function' })
    expect(await analyze('((x+1)^{32})^{32}')).toMatchObject({ ok: false, unsupported: 'analysis-size' })
  })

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

  it('works out definite and improper integrals, numerically when there is no closed form', async () => {
    const x = symbolTree('x')
    expect(await latex({ op: 'integrate', exprs: [side('x^2 + 1')], vars: [x], lower: side('0'), upper: side('1') })).toBe('\\frac{4}{3}')
    expect(await latex({ op: 'integrate', exprs: [side('e^{-x}')], vars: [x], lower: side('0'), upper: { kind: 'infinity', sign: 1 } })).toBe('1')
    expect(await latex({ op: 'integrate', exprs: [side('\\sin x')], vars: [x], lower: side('0'), upper: side('\\pi') })).toBe('2')
    // The integrals written are worked out.
    expect(await latex({ op: 'integrate', exprs: [side('\\int_0^1 x^2\\, dx')] })).toBe('\\frac{1}{3}')
    expect(await latex({ op: 'integrate', exprs: [side('\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx')] })).toBe('\\sqrt{\\pi}')
    expect(await latex({ op: 'integrate', exprs: [side('\\int x\\cos x\\,dx')] })).toBe('x \\sin x + \\cos x')
    // x^x has no closed form: its value.
    const numeric = await ask({ op: 'integrate', exprs: [side('x^x')], vars: [x], lower: side('0'), upper: side('1') })
    expect(numeric).toMatchObject({ ok: true, approx: true })
    expect(Number((numeric as { latex: string }).latex)).toBeCloseTo(0.7834305107, 9)
    const written = await ask({ op: 'integrate', exprs: [side('\\int_0^1 x^x\\,dx')] })
    expect(written).toMatchObject({ ok: true, approx: true })
    // With a symbol left, no number: SymPy cannot.
    expect(await ask({ op: 'integrate', exprs: [side('x^{a x}')], vars: [x], lower: side('0'), upper: side('1') })).toMatchObject({ ok: false, unsupported: 'integral' })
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

  it('checks every root against the stated domain and the original operands', async () => {
    const solve = (equation: string, ...conditions: string[]) =>
      ask({ op: 'solve', exprs: plan('solve', '', equation).exprs, vars: [symbolTree('x')], rootBounds: rootBounds(conditions) })
    const both = { ok: true, solutions: [[['x', '-3']], [['x', '3']]] }
    const none = { ok: true, solutions: [] }
    expect(await solve('x^2 = 9')).toEqual(both)
    expect(await solve('|x| = 3')).toEqual(both)
    expect(await solve('x^2 = 9', 'x < 0\\quad\\text{or}\\quad x > 0')).toEqual(both)
    expect(await solve('x^2 = 9', 'x < -4 \\lor x > 0')).toEqual({ ok: true, solutions: [[['x', '3']]] })
    expect(await solve('x^2 = 9', 'x < -4 \\lor x > 4')).toEqual(none)
    expect(await solve('x^2 = 9', 'x < 0 \\lor y > 0')).toEqual(both)
    expect(await solve('x^2 = 9', '-3 \\le x < 3')).toEqual({ ok: true, solutions: [[['x', '-3']]] })
    expect(await solve('x^2 = 9', 'x \\ge 0', 'x < 3')).toEqual(none)
    expect(await solve('x^2 = -1')).toEqual(none)
    expect(await solve('x^2 = 2', 'x \\in \\mathbb{Z}')).toEqual(none)
    expect(await solve('x^2 = 9', 'x, y > 0')).toEqual({ ok: true, solutions: [[['x', '3']]] })
    expect(await solve('x = a', 'x > 5')).toMatchObject({ ok: false, unsupported: 'unresolved-roots' })
    const complex = await ask({ op: 'solve', exprs: plan('solve', '', 'x^2 = -1').exprs, vars: [symbolTree('x')], complex: ['x'] })
    expect(complex.ok && complex.solutions?.length).toBe(2)
    expect(await solve('x = x + 1')).toEqual(none)
    expect(await solve('x = x')).toMatchObject({ ok: false, unsupported: 'identity' })
    expect(await solve('x/x = 1+x')).toEqual(none)
    expect(await solve('\\sqrt{x+2} = x')).toEqual({ ok: true, solutions: [[['x', '2']]] })
    expect(await solve('\\sin x = 0')).toMatchObject({ ok: false, unsupported: 'infinite-roots' })
    expect(await solve('\\sin x = 0', '0 \\le x < 2\\pi')).toEqual({ ok: true, solutions: [[['x', '0']], [['x', '\\pi']]] })
    expect(await solve('\\cos x = x')).toMatchObject({ ok: false, unsupported: 'unresolved-roots' })
  }, 60_000)

  it('works with matrices', async () => {
    const matrix = '\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}'
    expect(await latex({ op: 'simplify', exprs: [side('\\begin{vmatrix} a & b \\\\ c & d \\end{vmatrix}')] })).toBe('a d - b c')
    expect(await latex({ op: 'simplify', exprs: [side('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}^{-1}')] })).toBe(
      '\\frac{1}{2} \\begin{pmatrix}-4 & 2\\\\3 & -1\\end{pmatrix}'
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

  it('works out limits, residues and series', async () => {
    expect(await latex({ op: 'simplify', exprs: [side('\\lim_{z \\to 0} \\frac{\\sin z}{z}')], complex: ['z'] })).toBe('1')
    expect(await latex({ op: 'simplify', exprs: [side('\\lim_{x \\to \\infty} \\left(1 + \\frac{1}{x}\\right)^x')] })).toBe('e')
    expect(await latex({ op: 'simplify', exprs: [side('\\lim_{x \\to 0^{-}} \\frac{1}{x}')] })).toBe('-\\infty')
    expect(await latex({ op: 'simplify', exprs: [side('\\operatorname{Res}_{z = i} \\frac{1}{z^2 + 1}')], complex: ['z'] })).toBe('- \\frac{i}{2}')
    expect(await latex({ op: 'simplify', exprs: [side('\\operatorname{Res}_{z = 0} \\frac{e^z}{z^3}')], complex: ['z'] })).toBe('\\frac{1}{2}')
    const series = (math: string, point: string): Promise<string> =>
      latex({ op: 'series', exprs: [side(math)], vars: [symbolTree('z')], complex: ['z'], point: readPoint(point).point })
    expect(await series('\\frac{1}{z(z-1)}', '0')).toBe('- \\frac{1}{z} - 1 - z - z^{2} + O\\left(z^{3}\\right)')
    expect(await series('\\frac{1}{z(z-1)}', '1')).toBe(
      '\\frac{1}{z - 1} - 1 + \\left(z - 1\\right) - \\left(z - 1\\right)^{2} + O\\left(\\left(z - 1\\right)^{3}\\right)'
    )
    expect(await series('z^2 + 1', '0')).toBe('1 + z^{2}')
    expect(await series('\\frac{\\sin z}{z^3}', '0')).toBe('\\frac{1}{z^{2}} - \\frac{1}{6} + \\frac{z^{2}}{120} + O\\left(z^{3}\\right)')
    // About -∞ the odd powers keep their sign.
    expect(await series('\\frac{1}{z} + z', '-\\infty')).toBe('z + \\frac{1}{z}')
    // About infinity, in falling powers of z.
    expect(await series('\\frac{1}{z^2 - z}', '\\infty')).toBe('\\frac{1}{z^{2}} + \\frac{1}{z^{3}} + \\frac{1}{z^{4}} + O\\left(\\frac{1}{z^{5}}\\right)')
    // In complex analysis log is the natural logarithm.
    expect(await latex({ op: 'simplify', exprs: [side('\\log e^2')], complex: ['z'] })).toBe('2')
    // Also with no complex symbol in the math.
    expect(await latex({ op: 'simplify', exprs: [side('\\log e^2')], complex: [] })).toBe('2')
    expect(await ask({ op: 'simplify', exprs: [side('\\operatorname{Res}_{z = 0} e^{1/z}')], complex: ['z'] })).toMatchObject({ ok: false })
  }, 60_000)

  it('works out number theory and algebra', async () => {
    expect(await latex({ op: 'simplify', exprs: [side('3^{-1} \\bmod 7')] })).toBe('5')
    expect(await latex({ op: 'simplify', exprs: [side('2^{1000000} \\bmod 13')] })).toBe('3')
    expect(await latex({ op: 'simplify', exprs: [side('(17 + 5 \\cdot 3) \\bmod 6')] })).toBe('2')
    expect(await latex({ op: 'simplify', exprs: [side('x^5 \\bmod (x^2 + 1)')] })).toBe('x')
    expect(await latex({ op: 'simplify', exprs: [side('\\gcd(12, 18) + \\operatorname{lcm}(4, 6) + \\varphi(12)')] })).toBe('22')
    expect(await latex({ op: 'simplify', exprs: [side('\\gcd(x^2 - 1, x^2 + 2x + 1)')] })).toBe('x + 1')
    expect(await latex({ op: 'factor', exprs: [side('x^4 + 1')], modulus: 2 })).toBe('\\left(x + 1\\right)^{4}')
    expect(await latex({ op: 'factor', exprs: [side('x^4 + 1')], modulus: 3 })).toBe('\\left(x^{2} + x + 2\\right) \\left(x^{2} + 2 x + 2\\right)')
    expect(await latex({ op: 'expand', exprs: [side('(x + 1)^3')], modulus: 3 })).toBe('x^{3} + 1')
    expect(await latex({ op: 'simplify', exprs: [side('2^{100}')], modulus: 13 })).toBe('3')
    expect(await latex({ op: 'minpoly', exprs: [side('\\sqrt{2} + \\sqrt{3}')], vars: [symbolTree('x')] })).toBe('x^{4} - 10 x^{2} + 1')
    expect(await latex({ op: 'minpoly', exprs: [side('\\sqrt{2} + i')], vars: [symbolTree('x')] })).toBe('x^{4} - 2 x^{2} + 9')
    // A \gcd in what \bmod takes.
    expect(await latex({ op: 'simplify', exprs: [side('\\gcd(12, 18) + 1 \\bmod 5')] })).toBe('2')
    expect(await ask({ op: 'galois', exprs: [side('x^4 - 2')], vars: [symbolTree('x')] })).toMatchObject({ ok: true, latex: 'D_{8}', order: 8 })
    expect(await ask({ op: 'galois', exprs: [side('x^5 - x - 1')], vars: [symbolTree('x')] })).toMatchObject({ ok: true, latex: 'S_{5}', order: 120 })
    expect(await ask({ op: 'galois', exprs: [side('x^4 - 4')], vars: [symbolTree('x')] })).toMatchObject({ ok: false, unsupported: 'reducible' })
    const congruences = (...lines: [string, string, number][]): SymbolicRequest => ({
      op: 'congruence',
      exprs: lines.map(([left, right, modulus]) => ({ kind: 'congruence', left: side(left), right: side(right), modulus })),
      vars: [symbolTree('x')]
    })
    expect(await latex(congruences(['x', '2', 3], ['x', '3', 5], ['x', '2', 7]))).toBe('x \\equiv 23 \\pmod{105}')
    expect(await latex(congruences(['3x', '2', 7]))).toBe('x \\equiv 3 \\pmod{7}')
    expect(await latex(congruences(['x^2', '1', 8]))).toBe('x \\equiv 1, 3, 5, 7 \\pmod{8}')
    expect(await ask(congruences(['2x', '1', 4]))).toEqual({ ok: true, solutions: [] })
  }, 60_000)

  it('expands in series, in rising powers', async () => {
    expect(await latex({ op: 'series', exprs: [side('\\cos x')], vars: [symbolTree('x')] })).toBe('1 - \\frac{x^{2}}{2} + \\frac{x^{4}}{24} + O\\left(x^{5}\\right)')
    expect(await latex({ op: 'series', exprs: [side('m c^2\\left(\\frac{1}{\\sqrt{1 - v^2/c^2}} - 1\\right)')], vars: [symbolTree('v')] })).toBe(
      '\\frac{m v^{2}}{2} + \\frac{3 m v^{4}}{8 c^{2}} + \\frac{5 m v^{6}}{16 c^{4}} + O\\left(v^{7}\\right)'
    )
  }, 60_000)

  it('writes the equations of motion and the Hamiltonian of a Lagrangian', async () => {
    const coordinates = (...names: string[]): Tree[][] => names.map((name) => [name, `\\dot { ${name} }`, `\\ddot { ${name} }`].map(symbolTree))
    const pendulum = side('\\frac12 m l^2\\dot\\theta^2 + m g l\\cos\\theta')
    expect(await ask({ op: 'lagrange', exprs: [pendulum], coordinates: coordinates('\\theta') })).toEqual({
      ok: true,
      equations: [['\\ddot{\\theta}', '- \\frac{g \\sin{\\left(\\theta \\right)}}{l}']]
    })
    const polar = side('\\frac12 m(\\dot r^2 + r^2\\dot\\phi^2) + \\frac{k}{r}')
    const motion = await ask({ op: 'lagrange', exprs: [polar], coordinates: coordinates('r', '\\phi') })
    expect(motion.ok && motion.equations?.map(([left, right]) => `${left} = ${tidyLatex(right)}`)).toEqual([
      '\\ddot{r} = - \\frac{k}{m r^{2}} + r \\dot{\\phi}^{2}',
      '\\ddot{\\phi} = - \\frac{2 \\dot{\\phi} \\dot{r}}{r}'
    ])
    const hamilton = await ask({ op: 'hamilton', exprs: [polar], coordinates: coordinates('r', '\\phi') })
    if (!hamilton.ok) throw new Error(JSON.stringify(hamilton))
    expect(hamilton.momenta).toEqual([['p_{r}', 'm \\dot{r}'], ['p_{\\phi}', 'm r^{2} \\dot{\\phi}']])
    expect(hamilton.latex).toBe('- \\frac{k}{r} + \\frac{p_{\\phi}^{2}}{2 m r^{2}} + \\frac{p_{r}^{2}}{2 m}')
    // The angle is cyclic: its momentum is conserved.
    expect(hamilton.equations?.at(-1)).toEqual(['\\dot{p}_{\\phi}', '0'])
    // The angle's equation alone: the radius still moves.
    const angle = await ask({ op: 'lagrange', exprs: [polar], coordinates: coordinates('\\phi', 'r'), wanted: 1 })
    expect(angle.ok && angle.equations?.map(([left, right]) => `${left} = ${tidyLatex(right)}`)).toEqual(['\\ddot{\\phi} = - \\frac{2 \\dot{\\phi} \\dot{r}}{r}'])
    // Two spellings of one velocity are one velocity.
    const spelled = await ask({
      op: 'lagrange',
      exprs: [side('\\frac12 m\\dot{x_1}^2 - \\frac12 k x_1^2')],
      coordinates: [['x _ { 1 }', '\\dot { x } _ { 1 }', '\\ddot { x } _ { 1 }', '\\dot { x _ { 1 } }'].map(symbolTree)]
    })
    expect(spelled.ok && spelled.equations?.[0][1]).toBe('- \\frac{k x_{1}}{m}')
    // A driven oscillator: time written in L stays time.
    const driven = await ask({ op: 'lagrange', exprs: [side('\\frac12 m\\dot x^2 - \\frac12 k x^2 + F x\\cos(\\omega t)')], coordinates: coordinates('x') })
    expect(driven.ok && driven.equations?.[0][0]).toBe('\\ddot{x}')
    expect(driven.ok && driven.equations?.[0][1]).toContain('\\omega t')
  }, 60_000)

  it('works out named matrices and the matrix commands', async () => {
    const names = matrixNames([A, 'B = \\begin{pmatrix} 1 & 2 & 3 \\\\ 4 & 5 & 6 \\end{pmatrix}'])
    const named = (latex: string) => readSymbolic(latex, names).sides[0]
    expect(await latex({ op: 'simplify', exprs: [named('A^{-1}')] })).toBe('\\frac{1}{3} \\begin{pmatrix}2 & -1\\\\-1 & 2\\end{pmatrix}')
    expect(await latex({ op: 'simplify', exprs: [named('A^T B')] })).toBe('\\begin{pmatrix}6 & 9 & 12\\\\9 & 12 & 15\\end{pmatrix}')
    expect(await latex({ op: 'simplify', exprs: [named('\\det A + \\operatorname{tr} A + \\operatorname{rank}(B)')] })).toBe('9')
    expect(await latex({ op: 'simplify', exprs: [named('A - 3 I')] })).toBe('\\begin{pmatrix}-1 & 1\\\\1 & -1\\end{pmatrix}')
    expect(await latex({ op: 'simplify', exprs: [named('\\det(A - \\lambda I)')] })).toBe('\\lambda^{2} - 4 \\lambda + 3')
    // A function of a power is of the power; a function in a cell of a matrix is worked out.
    expect(await latex({ op: 'simplify', exprs: [named('\\operatorname{tr} A^{-1}')] })).toBe('\\frac{4}{3}')
    expect(await latex({ op: 'simplify', exprs: [named('\\operatorname{rank} A^2 + \\operatorname{tr} A^T')] })).toBe('6')
    expect(await latex({ op: 'simplify', exprs: [named('\\begin{pmatrix} \\det(A) & 0 \\\\ 0 & 1 \\end{pmatrix}')] })).toBe('\\begin{pmatrix}3 & 0\\\\0 & 1\\end{pmatrix}')
    expect(await latex({ op: 'simplify', exprs: [named('\\det(A - 0 I)')] })).toBe('3')
    expect(await ask({ op: 'simplify', exprs: [named('A + 2')] })).toMatchObject({ ok: false, unsupported: 'shape' })
    expect(await ask({ op: 'simplify', exprs: [named('B A')] })).toMatchObject({ ok: false, unsupported: 'shape' })
    const general = side('\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}')
    expect(await latex({ op: 'inverse', exprs: [general] })).toBe('\\frac{1}{a d - b c} \\begin{pmatrix}d & - b\\\\- c & a\\end{pmatrix}')
    expect(await ask({ op: 'inverse', exprs: [side('\\begin{pmatrix} 1 & 2 \\\\ 2 & 4 \\end{pmatrix}')] })).toMatchObject({ ok: false, unsupported: 'singular' })
    expect(await ask({ op: 'det', exprs: [named('B')] })).toMatchObject({ ok: false, unsupported: 'square' })
    expect(await latex({ op: 'rref', exprs: [named('B')] })).toBe('\\begin{pmatrix}1 & 0 & -1\\\\0 & 1 & 2\\end{pmatrix}')
    expect(await ask({ op: 'nullspace', exprs: [named('B')] })).toMatchObject({ vectors: ['\\begin{pmatrix}1\\\\-2\\\\1\\end{pmatrix}'] })
    expect(await ask({ op: 'columnspace', exprs: [named('B')] })).toMatchObject({ vectors: ['\\begin{pmatrix}1\\\\4\\end{pmatrix}', '\\begin{pmatrix}2\\\\5\\end{pmatrix}'] })
    expect(await ask({ op: 'diagonalize', exprs: [named('A')] })).toMatchObject({
      similar: { p: '\\begin{pmatrix}-1 & 1\\\\1 & 1\\end{pmatrix}', d: '\\begin{pmatrix}1 & 0\\\\0 & 3\\end{pmatrix}', jordan: false }
    })
    expect(await ask({ op: 'diagonalize', exprs: [side('\\begin{pmatrix} 1 & 1 \\\\ 0 & 1 \\end{pmatrix}')] })).toMatchObject({ similar: { jordan: true } })
    expect(await latex({ op: 'exp', exprs: [side('\\begin{pmatrix} 0 & -1 \\\\ 1 & 0 \\end{pmatrix}')] })).toBe('\\begin{pmatrix}\\cos t & - \\sin t\\\\\\sin t & \\cos t\\end{pmatrix}')
    expect(await latex({ op: 'exp', exprs: [named('A')] })).toBe('\\frac{1}{2} \\begin{pmatrix}e^{3 t} + e^{t} & e^{3 t} - e^{t}\\\\e^{3 t} - e^{t} & e^{3 t} + e^{t}\\end{pmatrix}')
  }, 60_000)

  it('finds the exact points a plot marks', async () => {
    const spec = readPlot('y = \\sin x\ny = a\\cos x\na = 1\ny = x^2 - 2\ny = e^x - x')
    const env = environment(spec)
    const point = async (query: ExactQuery): Promise<[string, string] | undefined> => {
      const request = exactRequest(query, spec, env)
      if (!request) throw new Error('no request')
      const answer = await ask(request)
      return answer.ok ? answer.point!.map(tidyLatex) as [string, string] : undefined
    }
    const [sin, cos, parabola, other] = spec.items.map((item) => (item as { expr: Expr }).expr)
    // Where sin x = cos x, near 5π/4: one of infinitely many.
    expect(await point({ kind: 'intersection', f: sin, g: cos, variable: 'x', near: (5 * Math.PI) / 4 })).toEqual([
      '\\frac{5 \\pi}{4}',
      '- \\frac{\\sqrt{2}}{2}'
    ])
    expect(await point({ kind: 'zero', f: parabola, variable: 'x', near: -1.41421356 })).toEqual(['- \\sqrt{2}', '0'])
    expect(await point({ kind: 'extremum', f: sin, variable: 'x', near: Math.PI / 2 })).toEqual(['\\frac{\\pi}{2}', '1'])
    expect(await point({ kind: 'at', f: other, variable: 'x', near: 0 })).toEqual(['0', '1'])
    // The lowest point of e^x - x is at 0; a guess far from any solution has none.
    expect(await point({ kind: 'extremum', f: other, variable: 'x', near: 0 })).toEqual(['0', '1'])
    expect(await point({ kind: 'zero', f: parabola, variable: 'x', near: 1 })).toBeUndefined()
  }, 60_000)

  it('says what it cannot do', async () => {
    expect(await ask({ op: 'simplify', exprs: [side('\\int e^{-x^2} \\sin(x^3)\\, dx')] })).toMatchObject({ ok: false, unsupported: 'integral' })
  }, 60_000)
})
