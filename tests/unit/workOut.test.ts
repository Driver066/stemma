import { execFileSync } from 'node:child_process'
import { afterAll, describe, expect, it } from 'vitest'
import { stopSymbolic, symbolic } from '../../src/main/symbolic'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'
import { evaluateMath, quantitiesIn } from '../../src/shared/formulas/calculate'
import { definedFunctions, freeSymbols, inlineFunctions, matrixNames, readSymbolic, withValues } from '../../src/shared/symbolic'
import { beforeSolved, complexLatex, givenBy, planEquality, planSymbolic, sameMath, symbolDefinitions, timeDependent } from '../../src/shared/symbolicCommands'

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
    // So is that of a value at a point.
    expect(planSymbolic('evaluate', '\\left. \\frac{d}{dz} z^{*} \\right|_{z=2} =', '', undefined, givenBy(quantitiesIn([])))).toMatchObject({
      symbols: [],
      written: ['z']
    })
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

  it('works out sums and products with bounds, logarithms to a base and angles in degrees with numbers', () => {
    const value = (math: string, known: Map<string, number> = new Map()): string => {
      const result = evaluateMath(math, known)
      return result.kind === 'value' ? result.text : result.kind
    }
    expect(value('\\sum_{k=1}^{100} k =')).toBe(' 5050')
    expect(value('\\sum_{i=1}^{n} i^2 =', new Map([['n', 3]]))).toBe(' 14')
    expect(value('\\prod_{k=1}^{5} k =')).toBe(' 120')
    // A product of quantities with units has the unit to the power of how many there are; not knowing that, no value.
    expect(value('\\prod_{k=1}^{3} (2\\,\\mathrm{m}) =')).toBe(' 8\\,\\mathrm{m^{3}}')
    expect(value('\\prod_{k=1}^{n} (2\\,\\mathrm{m}) =', new Map([['n', 3]]))).toBe('failure')
    // A unit that depends on the index cannot be told: no value, rather than one without its unit.
    expect(value('\\prod_{k=1}^{3} (2\\,\\mathrm{m})^k =')).toBe('failure')
    // Significant figures as for the product written out.
    const figures = evaluateMath('\\prod_{k=1}^{3} (1.20\\,\\mathrm{m}) =', new Map(), { significant: true })
    expect(figures.kind === 'value' ? figures.text : figures.kind).toBe(' 1.73\\,\\mathrm{m^{3}}')
    const added = evaluateMath('\\sum_{k=1}^{3} 1.2k =', new Map(), { significant: true })
    expect(added.kind === 'value' ? added.text : added.kind).toBe(' 7.2')
    // The index has no unit in the term, whatever k has outside.
    const known = quantitiesIn(['k = 2\\,\\mathrm{m}'])
    const withUnit = evaluateMath('\\sum_{k=1}^{3} 0.5k =', known)
    expect(withUnit.kind === 'value' ? withUnit.text : withUnit.kind).toBe(' 3')
    expect(value('\\sum_{k=1}^{4} \\frac{1}{k} =')).toBe(' \\frac{25}{12}')
    // A value for k outside is not that of the index.
    expect(value('\\sum_{k=1}^{3} k =', new Map([['k', 10]]))).toBe(' 6')
    expect(value('\\log_2 8 =')).toBe(' 3')
    expect(value('\\log_{10} 1000 =')).toBe(' 3')
    expect(value('\\sin 30^\\circ =')).toBe(' \\frac{1}{2}')
    expect(value('\\tan(45^{\\circ}) =')).toBe(' 1')
    // A temperature is not an angle.
    expect(value('25^\\circ C + 1 =')).not.toBe(' 26')
  })

  it('reads the functions a note defines and puts them in', () => {
    const functions = definedFunctions(['f(x) = x^2 + 1', 'm(v + u) = p', '\\sin(x) = 2', 'h_1(t) = 2t, \\quad h_1(3) ='], true)
    expect([...functions.keys()]).toEqual(['f', 'h_{1}'])
    expect(definedFunctions(['h_1(t) = 2t, \\quad h_1(3) ='], true).get('h_{1}')).toEqual({ variable: 't', body: '2t' })
    // Either spelling of a subscript calls it; a variable in another symbol's subscript is not put in.
    const h = definedFunctions(['h_1(t) = 2t'])
    expect(inlineFunctions('h_{1}(3) + h_1(4) + h_{12}(5)', h)).toBe('{\\left(2{\\left(3\\right)}\\right)} + {\\left(2{\\left(4\\right)}\\right)} + h_{12}(5)')
    expect(inlineFunctions('f(2)', definedFunctions(['f(x) = a_x + a_{xy} + x']))).toBe('{\\left(a_x + a_{xy} + {\\left(2\\right)}\\right)}')
    // Once defined, `f(x) = 10` is an equation; `f(x) = x^3` defines it again.
    expect(definedFunctions(['f(x) = x^2', 'f(x) = 10']).get('f')).toEqual({ variable: 'x', body: 'x^2' })
    expect(definedFunctions(['f(x) = x^2', 'f(x) = x^3']).get('f')).toEqual({ variable: 'x', body: 'x^3' })
    expect(inlineFunctions('2 f(3)', functions)).toBe('2 {\\left({\\left(3\\right)}^2 + 1\\right)}')
    // Not in the names of other things, nor of a variable with a subscript.
    expect(inlineFunctions('\\operatorname{f}(3) + xf(1)', new Map([['f', { variable: 'x', body: 'x + x_1' }]]))).toBe(
      '\\operatorname{f}(3) + x{\\left({\\left(1\\right)} + x_1\\right)}'
    )
    expect(inlineFunctions('f(2)', new Map([['f', { variable: 'x', body: '\\text{max} + x\'' }]]))).toBe("{\\left(\\text{max} + x'\\right)}")
    // A function defined by itself stops.
    expect(inlineFunctions('f(2)', new Map([['f', { variable: 'x', body: 'f(x - 1)' }]]))).toContain('f(')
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
  // The first request includes starting Python and importing SymPy.
  it('checks known symbolic values from a calculator without solving for a variable', async () => {
    for (const input of ['\\gcd\\left(12,18\\right) = 6', '\\binom{5}{2} = 10', '17 \\bmod 5 = 2']) {
      const check = planEquality(input)
      expect(check).toBeTruthy()
      expect(await symbolic(check!, settings)).toMatchObject({ ok: true, equal: true })
      expect(await symbolic(planEquality(input.replace(/= .+$/, '= 9'))!, settings)).toMatchObject({ ok: true, equal: false })
    }
    expect(planEquality('\\binom{5}{2} = x')).toBeNull()
    expect(planEquality('\\binom{5}{2} = 10\\,\\mathrm{kg}')).toBeNull()
    expect(planEquality('\\binom{5}{2} > 10')).toBeNull()
  }, 60_000)

  it('does not return complex infinity or NaN for an undefined arithmetic operation', async () => {
    for (const input of ['1/0', '0/0', '\\frac{1}{2-2}', '\\ln(0)']) {
      const response = await symbolic({ op: 'simplify', exprs: readSymbolic(input).sides }, settings)
      expect(response).toMatchObject({ ok: false, unsupported: 'undefined' })
    }
    const limit = await symbolic({ op: 'simplify', exprs: readSymbolic('\\lim_{x \\to \\infty} x^2').sides }, settings)
    expect(limit).toMatchObject({ ok: true, latex: '\\infty' })
  })

  /** What Work Out Result writes for `before`, the formula up to the cursor, with the math before it. */
  const workOut = async (before: string, earlier: string[] = []): Promise<string> => {
    const names = matrixNames([...earlier, before], true)
    const given = givenBy(quantitiesIn([...earlier, before]))
    const own = beforeSolved(before, definedFunctions([...earlier, before], true))
    const functions = definedFunctions([...earlier, own], own === before)
    const definitions = symbolDefinitions([...earlier, own], own === before, functions, new Set([...given.values.keys(), ...given.numbersOnly]))
    const moving = timeDependent([...earlier, before])
    const plan = planSymbolic('evaluate', before, before, names, { ...given, functions, definitions, moving })
    if ('error' in plan) return `error: ${plan.error}${plan.error === 'undefinedDerivative' ? ` ${plan.near}` : ''}`
    const coordinates = plan.coordinates?.([])
    const answer = await symbolic(
      {
        op: plan.op,
        exprs: plan.exprs,
        vars: plan.vars([]),
        ...(plan.modulus ? { modulus: plan.modulus } : {}),
        ...(coordinates ? { coordinates: coordinates.all } : {}),
        ...(coordinates?.values ? { timeValues: coordinates.values } : {}),
        ...(plan.present ? { present: true } : {})
      },
      settings
    )
    if (!answer.ok) return `failed: ${answer.unsupported ?? answer.error}`
    const written = plan.write(answer, [])
    if ('error' in written) return `error: ${written.error}`
    return `${written.where === 'cursor' ? '' : '[after] '}${written.remove ? `-${written.remove} ` : ''}${written.text}`
  }

  it('puts in what symbols are defined as, and takes derivatives by time of them', async () => {
    expect.soft(await workOut('\\dot x =', ['x = 3t^2'])).toBe(' 6 t')
    expect.soft(await workOut('\\ddot x =', ['x = 3t^2'])).toBe(' 6')
    expect.soft(await workOut('\\frac{dx}{dt} =', ['x = 3t^2'])).toBe(' 6 t')
    expect.soft(await workOut('x + 1 =', ['x = 3t^2'])).toBe(' 3 t^{2} + 1')
    expect.soft(await workOut('x =', ['x = 3t^2', 't = 2'])).toBe(' 12')
    expect.soft(await workOut('\\dot x =', ['x = 3t^2', 't = 2'])).toBe(' 12')
    // Math without t: every symbol in it changes with time.
    expect.soft(await workOut('\\dot x =', ['x = r\\cos\\theta'])).toBe(' - r \\dot{\\theta} \\sin \\theta + \\dot{r} \\cos \\theta')
    // With t: the others are constants, but for one written with a dot.
    expect.soft(await workOut('\\ddot x =', ['x = A\\cos(\\omega t)'])).toBe(' - A \\omega^{2} \\cos\\left(\\omega t\\right)')
    expect.soft(await workOut('\\ddot x =', ['x = A\\cos(\\omega t)'])).not.toContain('\\dot{A}')
    expect.soft(await workOut('\\dot x =', ['x = A\\cos(\\omega t)', 'A(t) \\ne 0'])).toContain('\\dot{A}')
    // A derivative of a symbol nothing defines is not 0.
    expect.soft(await workOut('\\frac{dy}{dt} =')).toBe('error: undefinedDerivative y')
    expect.soft(await workOut('\\frac{dy}{dx} =')).toBe('error: undefinedDerivative y')
    // Defined in terms of what is defined after it, and with dots written.
    expect.soft(await workOut('\\dot x =', ['x = r\\cos\\theta', 'r = 2\\theta'])).toBe(' 2 \\dot{\\theta} \\left(- \\theta \\sin \\theta + \\cos \\theta\\right)')
    const coordinates = 'x = r\\cos\\theta, \\quad y = r\\sin\\theta, \\quad z = \\alpha r'
    const speeds =
      '\\dot x = \\dot r\\cos\\theta - r\\dot\\theta\\sin\\theta, \\quad \\dot y = \\dot r\\sin\\theta + r\\dot\\theta\\cos\\theta, \\quad \\dot z = \\alpha\\dot r'
    const squared = 'v^{2} = \\dot{x}^{2} + \\dot{y}^{2} + \\dot{z}^{2} ='
    expect.soft(await workOut(squared, [coordinates, speeds])).toBe(' \\alpha^{2} \\dot{r}^{2} + r^{2} \\dot{\\theta}^{2} + \\dot{r}^{2}')
    // Without the dots written: coordinates, as r and θ, change with time, and α is a constant.
    expect.soft(await workOut(squared, [coordinates])).toBe(' \\alpha^{2} \\dot{r}^{2} + r^{2} \\dot{\\theta}^{2} + \\dot{r}^{2}')
    // α changes too when the note says so.
    expect.soft(await workOut(squared, [coordinates, '\\alpha(t) \\ne 0'])).toContain('\\dot{\\alpha}')
    const kinetic = 'T = \\frac{1}{2} m (\\dot r^2 + r^2 \\dot\\theta^2)'
    expect.soft(await workOut(squared, [coordinates, kinetic])).toBe(' \\alpha^{2} \\dot{r}^{2} + r^{2} \\dot{\\theta}^{2} + \\dot{r}^{2}')
    // Worked out at a value of t, in an integral, or with a value given for the dotted symbol.
    expect.soft(await workOut('\\dot x =', ['x = r^2', 'r(t) \\ne 0', 't = 2'])).toBe(' 2 r \\dot{r}')
    expect.soft(await workOut('\\int_0^1 \\dot x\\,dz =', ['x = r^2', 'r(t) \\ne 0'])).toBe(' 2 r \\dot{r}')
    expect.soft(await workOut('\\dot x + y =', ['x = 3t^2', '\\dot x = 7'])).toBe(' y + 7')
    // The values given the dots that a derivative brings, and a subscript after a dot's braces.
    expect.soft(await workOut('\\dot x + y =', ['x = r^2', '\\dot r = 7'])).toBe(' 14 r + y')
    expect.soft(await workOut('\\dot x =', ['x = A_1\\cos t', '\\dot{A}_1 \\ne 0'])).toContain('\\dot{A}_{1}')
    // What dots a derivative brings are defined as; t in a derivative inside; a function the note defines.
    expect.soft(await workOut('\\dot x =', ['x = r^2', '\\dot r = v'])).toBe(' 2 r v')
    expect.soft(await workOut('\\frac{d}{dt}\\left(\\frac{d}{dt}(A\\cos(\\omega t))\\right) =')).toBe(' - A \\omega^{2} \\cos\\left(\\omega t\\right)')
    expect.soft(await workOut('x + 1 =', ['f(u) = u^2', 'x = f(t)'])).toBe(' t^{2} + 1')
    // A dot bound by a derivative by it; a dot given a value, spelled another way.
    expect.soft(await workOut('\\frac{\\partial}{\\partial \\dot x}(\\dot x^2) =', ['x = 3t^2'])).toBe(' 2 \\dot{x}')
    expect.soft(await workOut('\\dot x =', ['x = A_1^2', '\\dot{A_1} = 7'])).toBe(' 14 A_{1}')
    // Values given the dots wait for the outer derivative.
    expect.soft(await workOut('\\frac{d}{dt}\\left(\\frac{d}{dt}(r^2)\\right) =', ['\\dot r = v', '\\ddot r = a'])).toBe(' 2 a r + 2 v^{2}')
    // A definition of a dot that uses one after it; a partial derivative inside; a value at the end of a chain.
    expect.soft(await workOut('\\dot x =', ['x = r^2', '\\dot r = v', 'v = u^2'])).toBe(' 2 r u^{2}')
    expect.soft(await workOut('\\frac{d}{dt}\\left(\\frac{\\partial}{\\partial t}(r^2)\\right) =', ['r(t) \\ne 0'])).toBe(' 0')
    expect.soft(await workOut('x + z =', ['x = y = 2'])).toBe(' z + 2')
    // A coordinate given a value with its dot keeps it until the derivative is taken; a sum's index is no coordinate.
    expect.soft(await workOut('\\dot x =', ['x = r^2', 'r = 2', '\\dot r = 7'])).toBe(' 28')
    expect.soft(await workOut('\\sum_{k=1}^{3} \\frac{d}{dt}(k^2 r) =')).toBe(' 14 \\dot{r}')
    expect.soft(await workOut('\\int_0^1 \\frac{d}{dt}(r^2)\\,dr =')).toBe(' 0')
    expect.soft(await workOut('\\frac{d}{dt}(r^2) + \\int_0^1 \\frac{d}{dt}(r^2)\\,dr =')).toBe(' 2 r \\dot{r}')
    expect.soft(await workOut('\\sum_{k=1}^{3} \\frac{dk}{dt} =')).toBe(' 0')
    expect.soft(await workOut('\\dot x =', ['x = r^2', '\\dot r = \\dot s', 's = t^2'])).toBe(' 4 r t')
    // Two unknowns, r and v, for one equation: not solved for r alone.
    expect.soft(await workOut('\\dot x = 4r', ['x = r^2', '\\dot r = v'])).toBe('failed: unknowns')
    expect.soft(await workOut('\\dot x =', ['x = r^2', '\\dot r = \\dot s', 's = q^2'])).toBe(' 2 r \\dot{r}')
    expect.soft(await workOut('\\frac{d}{dt}\\left(\\frac{\\partial}{\\partial r}(r^2)\\right) =', ['r(t) \\ne 0'])).toBe(' 2 \\dot{r}')
    // A third derivative has no dots to write it with.
    expect.soft(await workOut('\\frac{d^3}{dt^3}(r^2) =', ['r(t) \\ne 0'])).toBe('failed: derivative')
    // y = k is not the k a sum counts with.
    expect.soft(await workOut('\\sum_{k=1}^{3} y =', ['y = k'])).toBe('error: unreadable')
    // A definition by a derivative; a value at a point put in once the derivative is taken; dots with values in a definition.
    expect.soft(await workOut('v + 1 =', ['v = \\frac{d}{dt}(3t^2)'])).toBe(' 6 t + 1')
    expect.soft(await workOut('\\left.\\frac{d}{dt}(r^2)\\right|_{r=2} =', ['r(t) \\ne 0'])).toBe(' 4 \\dot{r}')
    expect.soft(await workOut('\\dot x =', ['x = r\\dot r', 'r = 2', '\\dot r = 7', '\\ddot r = 3'])).toBe(' 55')
    expect.soft(await workOut('\\dot x =', ['x = r\\dot r', '\\dot r = v', '\\ddot r = a'])).toBe(' a r + v^{2}')
    // A value worked out before stays, as the numbers keep it; the dots are still of what it is defined as.
    expect.soft(await workOut('x + z =', ['r = 2', 'x = r^2', 'r = 3'])).toBe(' z + 4')
    expect.soft(await workOut('\\dot x =', ['r = 2', 'x = r^2', '\\dot r = 7'])).toBe(' 28')
    // Two dots spelled either way are the coordinate's: a third derivative.
    expect.soft(await workOut('\\frac{d}{dt}(\\ddot{r_1}) =')).toBe('failed: derivative')
    // The dot a derivative brings is an unknown too: two, for one equation, are not solved; for two they are.
    expect.soft(await workOut('\\frac{d}{dt}(r^2) = 4r')).toBe('failed: unknowns')
    expect.soft(await workOut('\\frac{d}{dt}(\\dot r) = 2')).toBe(' \\quad\\Rightarrow\\quad \\ddot{r} = 2')
    // An integral over t of what moves with time is not taken: its dots would be held fixed.
    expect.soft(await workOut('\\int \\frac{d}{dt}(r^2)\\,dt =', ['r(t) \\ne 0'])).toBe('failed: integral')
    // A value worked out for a dot wins over what it is defined as; t a dot is defined with is an unknown.
    expect.soft(await workOut('\\dot x =', ['a = 2', '\\dot r = a^2', 'a = 3', 'x = r^2'])).toBe(' 8 r')
    expect.soft(await workOut('\\frac{d}{dt}(r^2) = 4r = 4', ['\\dot r = \\frac{d}{dt}(3t^2)'])).toBe(' \\quad\\Rightarrow\\quad r = 1,\\quad t = \\frac{1}{3}')
    // Units and uncertainties kept in what a symbol is defined as; a sum's index in a derivative put in; a dot in a dot's
    // definition kept as it is; a derivative by t inside another moves coordinates too.
    expect.soft(await workOut('x + z =', ['r = 2\\,\\mathrm{m}', 'x = r^2', 'r = 3'])).toBe('error: units')
    expect.soft(await workOut('\\sum_{k=1}^{3} y =', ['y = \\frac{d}{dk}(k^2)'])).toBe('error: unreadable')
    expect.soft(await workOut('\\dot x =', ['x = r^2', '\\dot r = \\frac{d}{dt}(t\\dot s)', '\\dot s = v', '\\ddot s = a'])).toBe(' 2 r \\dot{r}')
    expect.soft(await workOut('\\frac{d}{dt}\\left(\\frac{d}{dt}(r^2)\\right) =')).toBe(' 2 r \\ddot{r} + 2 \\dot{r}^{2}')
    // A sum's index taking a symbol of what a dot is the derivative of; t left by a derivative is an unknown; a dot
    // defined as one that moves another coordinate, so not put in, is one too.
    expect.soft(await workOut('\\sum_{r=1}^{3} \\dot x =', ['x = r^2', 'r(t) \\ne 0'])).toBe('error: unreadable')
    expect.soft(await workOut('\\dot x + a = 12 = a + 6', ['x = 3t^2'])).toBe(' \\quad\\Rightarrow\\quad a = 6,\\quad t = 1')
    expect.soft(await workOut('\\dot x = 4r', ['x = r^2', '\\dot r = \\dot s', 's = q^2'])).toBe('failed: unknowns')
    // A derivative by a symbol another is defined with; what is defined with a value, inside a derivative by t; a sum in a
    // dot's definition that would take a symbol of what is put in.
    expect.soft(await workOut('\\frac{dy}{dx} =', ['x = r^2', 'y = x^2'])).toBe(' 2 x')
    expect.soft(await workOut('\\dot x =', ['t = 2', 'r = t^2', 'x = r^2'])).toBe(' 32')
    expect.soft(await workOut('\\dot x =', ['x = r^2', '\\dot r = \\sum_{k=1}^{3} v', 'v = k'])).toBe(' 2 r \\dot{r}')
    // A dot whose value has a unit.
    expect.soft(await workOut('\\dot x =', ['a = 2\\,\\mathrm{m}', '\\dot r = a^2', 'a = 3', 'x = r^2'])).toBe('error: units')
    expect.soft(await workOut('\\dot x =', ['a = 2\\,\\mathrm{m}', 'r = a^2', 'a = 3', 'x = r t'])).toBe('error: units')
    // A sum's index is not what a symbol of the same name is defined as; definitions that come back round are none.
    expect.soft(await workOut('\\sum_{k=1}^{3} \\frac{d}{dt}(k^2) =', ['t = 2', 'k = t^2'])).toBe(' 0')
    expect.soft(await workOut('x + 1 =', ['x = y + 1', 'y = z + 1', 'z = x + 1'])).toBe(' z + 3')
    // A derivative around one by t is taken after it.
    expect.soft(await workOut('\\frac{\\partial}{\\partial r}\\left(\\frac{d}{dt}(r^2)\\right) =', ['r(t) \\ne 0'])).toBe(' 2 \\dot{r}')
    // A dot's definition written before what uses it still waits; a value inside a dot's definition wins.
    expect.soft(await workOut('\\dot x =', ['\\dot r = v', 'x = r\\dot r', '\\ddot r = a'])).toBe(' a r + v^{2}')
    expect.soft(await workOut('\\dot x =', ['a = 2', 'v = a^2', 'a = 3', '\\dot r = v u', 'x = r^2'])).toBe(' 8 r u')
    // A determinant of a matrix named is no definition of a number.
    expect.soft(await workOut('d + \\det A =', ['A = \\begin{pmatrix}1 & 2 \\\\ 3 & 4\\end{pmatrix}', 'd = \\det A'])).toBe(' d - 2')
    // A value kept in a definition another uses; a derivative in an integral's bound is outside what it binds.
    expect.soft(await workOut('y + 1 =', ['r = 2', 'x = r^2', 'r = 3', 'y = x + z'])).toBe(' z + 5')
    expect.soft(await workOut('\\int_0^{\\frac{d}{dt}(r^2)} 1\\,dr =', ['r(t) \\ne 0'])).toBe(' 2 r \\dot{r}')
    expect.soft(await workOut('\\frac{d}{dt}(r^2) = 4r = 2')).toBe(' \\quad\\Rightarrow\\quad r = \\frac{1}{2},\\quad \\dot{r} = 2')
  }, 60_000)

  it('keeps a complex coordinate complex when it changes with time', async () => {
    const plan = planSymbolic('evaluate', '\\frac{d}{dt}(z z^*) =', '', undefined, { ...givenBy(quantitiesIn([])), moving: new Set(['z']) })
    if ('error' in plan) throw new Error(plan.error)
    const coordinates = plan.coordinates?.([])
    const answer = await symbolic({ op: plan.op, exprs: plan.exprs, vars: [], complex: ['z'], coordinates: coordinates?.all }, settings)
    expect(answer.ok && answer.latex).toBe('z \\overline{\\dot{z}} + \\dot{z} \\overline{z}')
    // The dot of a complex coordinate solved for is complex too, as \\dot z = i of z = 0.
    const solve = planSymbolic('evaluate', '\\frac{d}{dt}(z^2) = i\\dot z + 1 = 2z', '', undefined, { ...givenBy(quantitiesIn([])), moving: new Set(['z']) })
    if ('error' in solve) throw new Error(solve.error)
    const solved = await symbolic({ op: solve.op, exprs: solve.exprs, vars: solve.vars([]), complex: ['z'], coordinates: solve.coordinates?.([]).all }, settings)
    expect(solved.ok && solved.solutions).toContainEqual([['z', '0'], ['\\dot{z}', 'i']])
    // What a dot is defined as is among the symbols written, for its assumptions.
    const earlier = ['x = z z^*', '\\dot z = w']
    const given = { ...givenBy(quantitiesIn(earlier)), definitions: symbolDefinitions(earlier), moving: timeDependent(earlier) }
    expect(planSymbolic('evaluate', '\\dot x =', '', undefined, given)).toMatchObject({ written: expect.arrayContaining(['w']) })
    // And the variables of derivatives a definition puts in, as z of v = \\frac{d}{dz}(z^3).
    const derived = ['v = \\frac{d}{dz}(z^3)']
    const withDerivative = { ...givenBy(quantitiesIn(derived)), definitions: symbolDefinitions(derived), moving: timeDependent(derived) }
    expect(planSymbolic('evaluate', 'v v^* =', '', undefined, withDerivative)).toMatchObject({ written: expect.arrayContaining(['z']) })
  }, 60_000)

  it('works out the determinant of a matrix named in the same formula, after its =', async () => {
    expect.soft(await workOut('A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix},\n\\qquad \\det A =')).toBe(' -2')
    expect.soft(await workOut('\\det A =', ['A = \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}'])).toBe(' -2')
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
    expect(await workOut('\\frac{d}{dx} x^2 + x =', ['x = 3'])).toBe(' 9')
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

  it('works out sums and products with bounds, to infinity and with symbols', async () => {
    expect(await workOut('\\sum_{k=1}^{n} k =')).toBe(' \\frac{n \\left(n + 1\\right)}{2}')
    expect(await workOut('\\sum_{k=1}^{\\infty} \\frac{1}{k^2} =')).toBe(' \\frac{\\pi^{2}}{6}')
    expect(await workOut('\\sum_{n=0}^{\\infty} \\frac{1}{2^n} =')).toBe(' 2')
    expect(await workOut('\\sum_{k=1}^{\\infty} \\frac{1}{k^3} =')).toMatch(/^-2  \\approx 1\.202/)
    expect(await workOut('\\sum_{k=1}^{10} \\frac{1}{k} =')).toBe(' \\frac{7381}{2520}')
    expect(await workOut('\\prod_{k=1}^{n} k =')).toBe(' n!')
    // i as the index is not the imaginary unit.
    expect(await workOut('\\sum_{i=1}^{n} i =')).toBe(' \\frac{n \\left(n + 1\\right)}{2}')
    expect(await workOut('\\sum_{i=1}^{\\infty} \\frac{1}{i^2} + i =')).toBe(' \\frac{\\pi^{2}}{6} + i')
    // A value given for k is not that of the index; one for n is put in.
    expect(await workOut('\\sum_{k=1}^{n} k^2 =', ['k = 7', 'n = 4'])).toBe(' 30')
  }, 60_000)

  it('puts in functions the note defines', async () => {
    expect(await workOut('f(3) =', ['f(x) = x^2 + 1'])).toBe(' 10')
    // An argument a variable of the body would take is not put in; an equation of values is not solved.
    expect(await workOut('f(k) =', ['k = 2', 'f(x) = \\sum_{k=1}^{3} xk'])).toBe('error: unreadable')
    expect(await workOut('f(2) =', ['f(x) = \\sum_{k=1}^{3} xk'])).toBe(' 12')
    expect(await workOut('f(2) = 10', ['f(x) = x^2 + 1'])).toBe('error: noEquation')
    expect(await workOut('f(2) \\pmod{3}', ['f(x) = x^2'])).toBe(' \\equiv 1')
    // Letters side by side are a product, each its own symbol.
    expect(await workOut('f(2) =', ['x = 3', 'y = 4', 'f(x) = xy'])).toBe(' 8')
    expect(await workOut('f(x) = x^2 + 1, \\quad f(2) - f(1) =')).toBe(' 3')
    expect(await workOut('g(f(2)) =', ['f(x) = x^2', 'g(t) = \\sqrt{t}'])).toBe(' 2')
    expect(await workOut('f\\left(\\frac{\\pi}{2}\\right) =', ['f(\\theta) = \\sin\\theta + a'])).toBe(' a + 1')
    expect(await workOut('f(a) =', ['f(x) = e^{x} + \\exp(x)'])).toBe(' 2 e^{a}')
    expect(await workOut('f(x) = 10', ['f(x) = x^2 + 1'])).toBe(' \\quad\\Rightarrow\\quad x = -3\\quad\\text{or}\\quad x = 3')
    // Derivatives at a point, of those and as written.
    expect(await workOut("f'(2) =", ['f(x) = x^3 + x'])).toBe(' 13')
    expect(await workOut("f''(1) + f'(0) =", ['f(x) = x^3 + x'])).toBe(' 7')
    expect(await workOut("f'(x) =", ['f(x) = x^3 + x'])).toBe(' 3 x^{2} + 1')
    expect(await workOut("g'(\\pi) =", ['g(t) = \\sin(2t)'])).toBe(' 2')
    expect(await workOut('\\left. \\frac{d}{dx} \\left(x^2 e^x\\right) \\right|_{x = 1} =')).toBe(' 3 e')
    expect(await workOut('\\left. \\frac{d}{dx} \\left(a x^2\\right) \\right|_{x = 3} =', ['a = 2', 'x = 5'])).toBe(' 12')
  }, 60_000)

  it('works out logarithms to a base and angles in degrees exactly', async () => {
    expect(await workOut('\\cos 45^\\circ =')).toBe(' \\frac{\\sqrt{2}}{2}')
    expect(await workOut('\\cos 45\\degree =')).toBe(' \\frac{\\sqrt{2}}{2}')
    expect(await workOut('\\log_2 10 =')).toMatch(/^-2  \\approx 3\.32/)
  }, 60_000)

  it('solves the equation before a symbol alone for it, as `… \\implies v =`', async () => {
    expect.soft(await workOut('E = \\frac{1}{2} m v^2 \\implies v =')).toBe(' - \\sqrt{2} \\sqrt{\\frac{E}{m}}\\quad\\text{or}\\quad v = \\sqrt{2} \\sqrt{\\frac{E}{m}}')
    // Whatever v was before: it is what the equation leads to.
    expect.soft(await workOut('E = \\frac{1}{2} m v^2 \\implies v = ', ['v = 3'])).toBe('- \\sqrt{2} \\sqrt{\\frac{E}{m}}\\quad\\text{or}\\quad v = \\sqrt{2} \\sqrt{\\frac{E}{m}}')
    expect.soft(await workOut('m g h = \\frac{1}{2} m v^2 \\implies h =', ['g = 10'])).toBe(' \\frac{v^{2}}{20}')
    // What another symbol alone was defined as before is put in; what the equation itself says is not.
    expect.soft(await workOut('a = b \\implies a =', ['b = t^2'])).toBe(' t^{2}')
    expect.soft(await workOut('a = b \\implies b =', ['a = t^2'])).toBe(' t^{2}')
    // The symbol solved for is found in implicit products too.
    expect(beforeSolved('E = mv^2 \\implies v =')).toBe('')
    // Every solution, exactly.
    expect.soft(await workOut('-\\frac{9}{2} r^2 + 36 r - 36 = 0 \\quad\\Rightarrow\\quad r =')).toBe(' 4 - 2 \\sqrt{2}\\quad\\text{or}\\quad r = 2 \\sqrt{2} + 4')
    expect.soft(await workOut('a = u^2, \\quad a = b \\implies b =')).toBe(' u^{2}')
    expect.soft(await workOut('(x - 2)\\left(x - \\frac{201}{100}\\right)(x - 4) = 0 \\implies x =')).toBe(' 2\\quad\\text{or}\\quad x = \\frac{201}{100}\\quad\\text{or}\\quad x = 4')
    // An equation that says what f is is solved, not put in with what f was before.
    expect.soft(await workOut('f(x) = a x + 1 \\implies x =', ['f(x) = 2 a x'])).toBe(' \\frac{1}{a}')
    expect.soft(await workOut('E = f(v) \\implies v =', ['E = 4 u^2', 'f(x) = x^2'])).toMatch(/2 u/)
    expect(beforeSolved('x = 3, \\quad y =')).toBe('x = 3, \\quad y =')
    // With a function the note defines in it.
    expect.soft(await workOut('E = f(v) \\implies v =', ['f(x) = x^2', 'E = 16'])).toBe(' -4\\quad\\text{or}\\quad v = 4')
    expect.soft(await workOut('E = f(v) \\implies v =', ['f(x) = x^2'])).toBe(' - \\sqrt{E}\\quad\\text{or}\\quad v = \\sqrt{E}')
    // A function called with quantities with units is not SymPy's: numbers work it out.
    const well = ['V(x) = V_0\\left[\\left(\\frac{x}{a}\\right)^2 - 1\\right]^2, V_0 = 4.00\\,\\mathrm{J}, a = 2.00\\,\\mathrm{m}', 'x_0 = 2.00\\,\\mathrm{m}']
    expect.soft(await workOut('V(x_{0}) =', well)).toBe('error: units')
    // A dotted symbol spelled as the equation's are once put in.
    expect.soft(await workOut('a = \\dot{x_1}^2 \\implies \\dot{x_1} =', ['z = t^2'])).toContain('\\sqrt{a}')
    // Not when the symbol is not in it: worked out as before.
    expect.soft(await workOut('a = b + c \\implies x =')).toBe('error: unchanged')
  }, 60_000)
})
