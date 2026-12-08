import { execFileSync } from 'node:child_process'
import { afterAll, describe, expect, it } from 'vitest'
import { stopSymbolic, symbolic } from '../../src/main/symbolic'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import { evaluateMath, quantitiesIn } from '../../src/shared/formulas/calculate'
import { freeSymbols, matrixNames, readSymbolic, withValues } from '../../src/shared/symbolic'
import { complexLatex, givenBy, planSymbolic, sameMath } from '../../src/shared/symbolicCommands'

/** A Python with SymPy, by its full path. */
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

describe('values put into math for SymPy', () => {
  it('puts the values in, but not for the variables of integrals, derivatives and limits', () => {
    const values = new Map([
      ['x', { kind: 'number', value: 3 }],
      ['a', { kind: 'number', value: 2 }]
    ])
    const sum = withValues(readSymbolic('a x + b').sides[0], values)
    expect(freeSymbols([sum])).toEqual(['b'])
    const limit = withValues(readSymbolic('\\lim_{x \\to 0} \\frac{\\sin(a x)}{x}').sides[0], values)
    expect(freeSymbols([limit])).toEqual([])
    expect(JSON.stringify(limit)).toContain('"name":"x"')
    const integral = withValues(readSymbolic('\\int_0^1 a x^2\\,dx').sides[0], values)
    expect(JSON.stringify(integral)).toContain('"name":"x"')
    expect(JSON.stringify(integral)).not.toContain('"name":"a"')
    // Bound only where it is bound: the x after the derivative takes its value.
    const both = withValues(readSymbolic('\\frac{d}{dx} x^2 + x').sides[0], values)
    expect(freeSymbols([both])).toEqual([])
    expect(JSON.stringify(both)).toContain('"value":3')
    expect(freeSymbols([readSymbolic('\\int_0^1 x\\,dx + x').sides[0]])).toEqual(['x'])
    // i is the imaginary unit.
    expect(freeSymbols([readSymbolic('(1 + 2i)(3 - i)').sides[0]])).toEqual([])
  })

  it('gives values as written when they are exact, and leaves out those with units', () => {
    const given = givenBy(quantitiesIn(['k = \\frac{1}{3}', 'g = 9.81', 'm = 2\\,\\mathrm{kg}']))
    expect(given.values.get('k')).toMatchObject({ kind: 'divide' })
    expect(given.values.get('g')).toMatchObject({ kind: 'number', value: 9.81 })
    expect(given.values.has('m')).toBe(false)
    expect(given.numbersOnly.has('m')).toBe(true)
    // Nor those with an uncertainty, which SymPy would lose.
    expect(givenBy(quantitiesIn(['a = 2 \\pm 1'])).numbersOnly.has('a')).toBe(true)
    // The variable of a derivative is written, for its assumptions, though it is bound.
    const plan = planSymbolic('evaluate', '\\frac{d}{dz} z^2 =', '', undefined, givenBy(quantitiesIn([])))
    expect(plan).toMatchObject({ symbols: [], written: ['z'] })
  })

  it('says when numbers can try an exact form', () => {
    expect(evaluateMath('\\arctan 1 =', new Map())).toMatchObject({ kind: 'value', exactWanted: true })
    expect(evaluateMath('\\frac{1}{2} + \\frac{1}{3} =', new Map())).not.toHaveProperty('exactWanted')
    expect(evaluateMath('\\arctan 1 \\approx', new Map())).not.toHaveProperty('exactWanted')
    expect(evaluateMath('\\arctan 0.5 =', new Map())).not.toHaveProperty('exactWanted')
  })

  it('writes numbers and compares math as written', () => {
    expect(complexLatex([0.5, 0])).toBe('0.5')
    expect(complexLatex([5, 5])).toBe('5 + 5i')
    expect(complexLatex([1.5, -2])).toBe('1.5 - 2i')
    expect(complexLatex([0, -1])).toBe('-i')
    expect(sameMath('e^{2}', 'e^2')).toBe(true)
    expect(sameMath('2 \\pi', '2\\cdot\\pi')).toBe(true)
    expect(sameMath('\\frac{\\pi}{4}', '\\arctan 1')).toBe(false)
  })
})

describe('working out with SymPy what numbers cannot', () => {
  afterAll(() => stopSymbolic())
  const settings = { ...DEFAULT_SETTINGS, pythonPath: sympyPython() }
  /** What Work Out Result writes for `before`, the formula up to the cursor, with the math before it. */
  const workOut = async (before: string, earlier: string[] = []): Promise<string> => {
    const names = matrixNames([...earlier, before], true)
    const plan = planSymbolic('evaluate', before, before, names, givenBy(quantitiesIn([...earlier, before])))
    if ('error' in plan) return `error: ${plan.error}`
    const answer = await symbolic({ op: plan.op, exprs: plan.exprs, vars: plan.vars([]), ...(plan.modulus ? { modulus: plan.modulus } : {}) }, settings)
    if (!answer.ok) return `failed: ${answer.unsupported ?? answer.error}`
    const written = plan.write(answer, [])
    if ('error' in written) return `error: ${written.error}`
    return `${written.where === 'cursor' ? '' : '[after] '}${written.remove ? `-${written.remove} ` : ''}${written.text}`
  }

  it('works out the determinant of a matrix named in the same formula, after its =', async () => {
    expect(await workOut('A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix},\n\\qquad \\det A =')).toBe(' -2')
    expect(await workOut('\\det A =', ['A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}'])).toBe(' -2')
    expect(await workOut('A^{-1} = ', ['A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}'])).toMatch(/^\\frac\{1\}\{2\}\s*\\begin\{pmatrix\}/)
    expect(await workOut('\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}\\begin{pmatrix} 1 \\\\ 1 \\end{pmatrix} =')).toMatch(/\\begin\{[pb]matrix\}3\\\\7\\end/)
  }, 60_000)

  it('works out limits, complex numbers, number theory and math with symbols', async () => {
    expect(await workOut('\\lim_{x \\to 0} \\frac{\\sin x}{x} =')).toBe(' 1')
    expect(await workOut('(1 + 2i)(3 - i) =')).toBe(' 5 + 5 i')
    expect(await workOut('e^{i\\pi} =')).toBe(' -1')
    expect(await workOut('\\gcd(12, 18) =')).toBe(' 6')
    expect(await workOut('\\binom{5}{2} =')).toBe(' 10')
    expect(await workOut('(x + 1)^2 - x^2 =')).toBe(' 2 x + 1')
    // With a value given before for a, not for x, the variable of the limit.
    expect(await workOut('\\lim_{x \\to 0} \\frac{\\sin(a x)}{x} =', ['a = 3', 'x = 5'])).toBe(' 3')
    expect(await workOut('\\frac{d}{dx} x^2 + x =', ['x = 3'])).toBe(' 2 x + 3')
    // T is a transpose only of a matrix: of a number, a power.
    expect(await workOut('\\binom{5}{2} 2^T =', ['T = 3'])).toBe(' 80')
    expect(await workOut('\\det A^T =', ['A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}', 'T = 3'])).toBe(' -2')
    // Modulo n, with the values given.
    expect(await workOut('a^2 \\pmod{3}', ['a = 2'])).toBe(' \\equiv 1')
    // A sum spaced out with \quad is one sum, not its last term.
    expect(await workOut('x + \\quad y =')).toBe('error: unreadable')
    // Nothing to work out: as written.
    expect(await workOut('x + y =')).toBe('error: unchanged')
  }, 60_000)

  it('gives decimals after \\approx, with decimals written, and for numbers with no closed form', async () => {
    expect(await workOut('\\arctan 1 =')).toBe(' \\frac{\\pi}{4}')
    expect(await workOut('\\arctan 1 \\approx')).toBe(' 0.7854')
    expect(await workOut('\\sqrt{2} + i =')).toBe('-2  \\approx 1.414 + i')
    expect(await workOut('\\det\\begin{pmatrix} 1.5 & 2 \\\\ 3 & 4 \\end{pmatrix} =')).toBe(' 0')
  }, 60_000)

  it('solves an equation for its unknowns, every solution, after it', async () => {
    expect(await workOut('x^2 - 5x + 6 = 0')).toBe(' \\quad\\Rightarrow\\quad x = 2\\quad\\text{or}\\quad x = 3')
    expect(await workOut('a x = 6', ['a = 2'])).toBe(' \\quad\\Rightarrow\\quad x = 3')
    // More unknowns than equations: numbers say which have no value.
    expect(await workOut('y = x^2 + 1')).toBe('error: noEquation')
    // A matrix named is not solved for.
    expect(await workOut('A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}')).toBe('error: noEquation')
  }, 60_000)

  it('works out integrals, with + C when they have no bounds', async () => {
    expect(await workOut('\\int x e^x\\,dx =')).toBe(' \\left(x - 1\\right) e^{x} + C')
    expect(await workOut('\\int_0^1 x^x\\,dx =')).toMatch(/^-2  \\approx 0\.78343/)
    expect(await workOut('\\int_0^1 \\sqrt{1 - x^2}\\,dx \\approx')).toBe(' 0.7854')
    // An indefinite integral in a larger expression would lose its constant: not worked out.
    expect(await workOut('2 \\int x\\,dx =')).toBe('error: unreadable')
  }, 60_000)
})
