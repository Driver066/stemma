import { ensureSyntaxTree } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { evaluateAtCursor } from '../../src/renderer/src/formulas/insert'
import { quantitiesIn, solveLedTo } from '../../src/shared/formulas/calculate'
import type { ValueScope } from '../../src/shared/check/scope'

/** What Work Out Result's numbers write at `|` of `doc`, or why they cannot. */
function workedOut(doc: string, scope: ValueScope = 'section'): string {
  const head = doc.indexOf('|')
  const state = EditorState.create({
    doc: doc.replace('|', ''),
    selection: EditorSelection.cursor(head),
    extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })
  })
  // Wait for the initial Markdown parse as a mounted editor would before a command.
  ensureSyntaxTree(state, state.doc.length, 1000)
  const found = evaluateAtCursor(state, scope)
  if (!found) return 'not in math'
  const { result } = found
  if (result.kind === 'value' || result.kind === 'solved') return result.text
  return result.kind === 'failure' ? `${result.reason}${'missing' in result ? ` ${result.missing.join(', ')}` : ''}` : result.kind
}

const note = (last: string): string =>
  [
    '# 1. A collision',
    '> [!given] 已知',
    '> $v \\ge 0$',
    '> $m = 1\\,\\mathrm{kg}$',
    '> $M = 3\\,\\mathrm{kg}$',
    '',
    '## 1.1 The lighter moves first',
    '$$',
    '8 \\,\\mathrm{J} = \\frac{1}{2} \\cdot 1\\,\\mathrm{kg} \\cdot v^2 \\implies v = 4\\,\\mathrm{m/s}',
    '$$',
    '$$',
    'm \\cdot v = (m + M) \\cdot v_c \\implies v_c = \\frac{m \\cdot v}{m + M} = 1\\,\\mathrm{m/s}',
    '$$',
    '',
    '## 1.2 The heavier moves first',
    '$$',
    last,
    '$$'
  ].join('\n')

describe('a symbol alone after the equation it is worked out from', () => {
  it('is what the equation is solved for, as `… \\implies v =`', () => {
    const heavier = note('8 \\,\\mathrm{J} = \\frac{1}{2} \\cdot M \\cdot v^2 \\implies v = |')
    expect(workedOut(heavier)).toBe('2.309\\,\\mathrm{m/s}')
    expect(workedOut(heavier.replace('v = |', 'v =|'))).toBe(' 2.309\\,\\mathrm{m/s}')
    // Not the value v had in another section, when the whole file is read.
    expect(workedOut(heavier, 'file')).toBe('2.309\\,\\mathrm{m/s}')
  })

  it('keeps both signs unless a visible condition excludes one of them', () => {
    const equation = '$x^2 = 9 \\implies x =|$'
    expect(workedOut(equation)).toBe(' -3 \\quad\\text{or}\\quad x = 3')
    expect(workedOut('$x < 0$\n\n' + equation)).toBe(' -3')
    expect(workedOut('$x < 0\\quad\\text{or}\\quad x > 0$\n\n' + equation)).toBe(workedOut(equation))
    expect(workedOut('$x < 0\\quad\\text{或}\\quad x > 4$\n\n' + equation)).toBe(' -3')
    expect(workedOut('$-4<x<0 \\lor 0<x<3$\n\n' + equation)).toBe(' -3')
    expect(workedOut('$x < 0 \\lor x > 0$\n\n$x>1$\n\n' + equation)).toBe(' 3')
    expect(workedOut('$-3 < x \\le 3$\n\n' + equation)).toBe(' 3')
    expect(workedOut('$x \\in [-3,3)$\n\n' + equation)).toBe(' -3')
    expect(workedOut('$x \\ne 3$\n\n' + equation)).toBe(' -3')
    expect(workedOut('$x \\ge 0$, $x < 3$\n\n' + equation)).toBe('no-solution')
    expect(workedOut('$x \\in \\mathbb{Z}$\n\n$2x = 1 \\implies x =|$')).toBe('no-solution')
    expect(workedOut('# A\n$x > 0$\n\n# B\n' + equation)).toBe(' -3 \\quad\\text{or}\\quad x = 3')
    const signed = note('8 \\,\\mathrm{J} = \\frac{1}{2} \\cdot M \\cdot v^2 \\implies v = |').replace('> $v \\ge 0$', '')
    expect(workedOut(signed)).toBe('-2.309\\,\\mathrm{m/s} \\quad\\text{or}\\quad v \\approx 2.309\\,\\mathrm{m/s}')
  })

  it('never adopts a branch of a solution as the next line’s known value', () => {
    const solutions = 'x^2 = 9 \\implies x = -3 \\quad\\text{or}\\quad x = 3'
    expect(workedOut('$' + solutions + '$\n\n$x+1 =|$')).toBe('missing x')
    expect(quantitiesIn(['x = -3,\\quad y = -4\\quad\\text{or}\\quad x = 3,\\quad y = 4']).values.size).toBe(0)
    expect(quantitiesIn(['m = 2,\\quad ' + solutions]).values).toEqual(new Map([['m', 2]]))
    expect(workedOut('$' + solutions + '$\n\n$x = -3$\n\n$x+1 =|$')).toBe(' -2')
    expect(solveLedTo('x = 2 1/3', 'x =', quantitiesIn(['x = 5']))?.result).toMatchObject({ kind: 'failure', near: 'ambiguousMixedNumber' })
  })

  it('uses what was worked out just before, not what the symbol was earlier', () => {
    const solved = note('8 \\,\\mathrm{J} = \\frac{1}{2} \\cdot M \\cdot v^2 \\implies v = 2.309\\,\\mathrm{m/s}')
    const momentum = `${solved}\n$$\nM \\cdot v = (m + M) \\cdot v_{c} \\implies v_{c} = |\n$$`
    expect(workedOut(momentum)).toBe('1.732\\,\\mathrm{m/s}')
    expect(workedOut(momentum, 'file')).toBe('1.732\\,\\mathrm{m/s}')
  })

  it('is not the equation when the symbol is not in it', () => {
    expect(workedOut('$$\nx = 3, \\quad x^2 =|\n$$')).toBe(' 9')
    expect(workedOut('$$\nx = 3, \\quad y = 2x, \\quad y =|\n$$')).toBe(' 6')
    // In it, the equation is what it is worked out from, with what is given before it.
    expect(workedOut('$$\nx = 3 \\implies y = 2x, \\quad x =|\n$$')).toBe('too-many-unknowns y, x')
    expect(workedOut('$$\ny = 6 \\implies y = 2x, \\quad x =|\n$$')).toBe(' 3')
    expect(solveLedTo('x = 3', 'y =', quantitiesIn([]))).toBeNull()
    expect(solveLedTo('x = 3', 'x^2 =', quantitiesIn([]))).toBeNull()
    expect(solveLedTo('x < 3', 'x =', quantitiesIn([]))).toBeNull()
  })

  it('says which symbols have no value, for SymPy to solve with', () => {
    expect(workedOut('$$\nE = \\frac{1}{2} m v^2 \\implies v =|\n$$')).toBe('too-many-unknowns E, m, v')
    const solved = solveLedTo('v^2 = 16', 'v =', quantitiesIn(['v = 7', 'u = 2']))
    expect(solved?.result).toMatchObject({ kind: 'solved', text: ' -4 \\quad\\text{or}\\quad v = 4' })
    // What SymPy is given, without v's value.
    expect([...(solved?.known.values.keys() ?? [])]).toEqual(['u'])
  })

  it('takes nothing from the equation itself, and gives a decimal after \\approx', () => {
    // E is not what the equation makes of the earlier v.
    expect(workedOut('$m = 2$, $E = 16$, $v = 3$\n\n$$\nE = \\frac{1}{2} m v^2 \\implies v =|\n$$')).toBe(' -4 \\quad\\text{or}\\quad v = 4')
    expect(workedOut('$$\n3x = 1 \\implies x =|\n$$')).toBe(' \\frac{1}{3}')
    expect(workedOut('$$\n3x = 1 \\implies x \\approx|\n$$')).toBe(' 0.3333')
  })

  it('gives SymPy no figures of the value it had before', () => {
    const doc = '---\nsigfigs: true\n---\n$v = 3.00\\,\\mathrm{m/s}$\n\n$$\nE = \\frac{1}{2} m v^2 \\implies v =|\n$$'
    const head = doc.indexOf('|')
    const state = EditorState.create({
      doc: doc.replace('|', ''),
      selection: EditorSelection.cursor(head),
      extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })
    })
    const found = evaluateAtCursor(state, 'section')
    expect(found?.result.kind).toBe('failure')
    expect(found?.known.significance?.has('v')).toBe(false)
    expect(found?.known.values.has('v')).toBe(false)
  })
})

describe('a function the note defines, called with quantities with units', () => {
  const well = (last: string, front = ''): string =>
    [
      front,
      '## 2. A double well',
      '> [!given] 已知',
      '> $m = 2.00\\,\\mathrm{kg}$',
      '> $V(x) = V_0\\left[\\left(\\frac{x}{a}\\right)^2 - 1\\right]^2, V_0 = 4.00\\,\\mathrm{J}, a = 2.00\\,\\mathrm{m}$',
      '> $E = 1.00\\,\\mathrm{J}$',
      '> $x_0 = 2.00\\,\\mathrm{m}$',
      '',
      '$$',
      last,
      '$$'
    ].join('\n')

  it('is put in and worked out with the units', () => {
    expect(workedOut(well('V(x_{0}) =|'))).toBe(' 0\\,\\mathrm{J}')
    expect(workedOut(well('V(1.00\\,\\mathrm{m}) =|'))).toBe(' 2.25\\,\\mathrm{J}')
    expect(workedOut(well('E - V(1.00\\,\\mathrm{m}) =|'))).toBe(' -1.25\\,\\mathrm{J}')
    // And in the equation a symbol is worked out from.
    expect(workedOut(well('E = V(x) \\implies x =|'))).toMatch(/\\mathrm\{m\}$/)
  })

  it('keeps significant figures where the note counts them', () => {
    expect(workedOut(well('V(x_{0}) =|', '---\nsigfigs: true\n---'))).toBe(' 0.00\\,\\mathrm{J}')
  })
})

describe('math that starts with \\pm', () => {
  it('is worked out with both signs', () => {
    expect(workedOut('$$\n\\left( \\frac{x}{a} \\right)^2 = \\frac{3}{2} \\implies \\frac{x}{a} =\n\\pm \\frac{\\sqrt{ 6 }}{2} \\approx|\n$$')).toBe(' \\pm 1.225')
    expect(workedOut('$\\pm \\sqrt{2} =|$')).toBe(' \\pm 1.414')
    expect(workedOut('$\\mp 3 \\cdot 2 =|$')).toBe(' \\mp 6')
    expect(workedOut('$y = \\pm 2\\,\\mathrm{m} \\cdot 3 =|$')).toBe(' \\pm 6\\,\\mathrm{m}')
    expect(workedOut('$\\pm \\sqrt{2}|$')).toBe(' \\approx \\pm 1.414')
    // Not opposites: not written as one.
    expect(workedOut('$\\pm 1 + 2 =|$')).toBe('cannot-work-out')
    expect(workedOut('$\\pm 1\\,\\mathrm{eV} + 1\\,\\mathrm{eV} \\approx|$')).toBe('cannot-work-out')
    // An uncertainty is not a sign.
    expect(workedOut("$a = 2.0 \\pm 0.1$\n\n$2 a =|$")).toMatch(/\\pm/)
  })
})

describe('an orbit problem, as Edison wrote it', () => {
  const orbit = (last: string[]): string =>
    [
      '# 4. An inverse-square orbit with inward launch velocity',
      '',
      '> [!given] 已知',
      '> $m = 2.00\\,\\mathrm{kg}$',
      '> $V = -\\frac{\\kappa}{r}$, $\\kappa = 36.0\\,\\mathrm{J \\cdot m}$',
      '> $r_0 = 4.00\\,\\mathrm{m}$, $v_{r,0} = -1.50\\,\\frac{\\mathrm{m}}{\\mathrm{s}}$, $v_{\\theta,0} = +1.50\\,\\frac{\\mathrm{m}}{\\mathrm{s}}$',
      '',
      'Find the energy:',
      '',
      '$$',
      ...last,
      '$$'
    ].join('\n')

  it('works out a line that goes on from the one above, with V of r at r_0', () => {
    const energy = 'E = \\frac{1}{2} m \\cdot (v_{r, 0}^2 + v_{\\theta, 0}^2) + V(r_{0})'
    expect(workedOut(orbit([energy, '=|']))).toBe(' -4.5\\,\\mathrm{J}')
    expect(workedOut(orbit([`${energy} =|`]))).toBe(' -4.5\\,\\mathrm{J}')
    expect(workedOut(orbit(['V(r_0) =|']))).toBe(' -9\\,\\mathrm{J}')
    // Not from a check or an equation said outright.
    for (const said of ['?', '!']) {
      expect(workedOut(orbit([`V \\overset{${said}}{=} -\\frac{2\\kappa}{r} \\\\`, 'V(r_0) =|']))).toBe(' -9\\,\\mathrm{J}')
    }
  })

  it('reads a name before brackets as a product otherwise', () => {
    // m has a value: m(…) is m times.
    expect(workedOut(orbit(['m(v_{r,0} + 1\\,\\mathrm{m/s}) =|']))).toBe(' -1\\,\\mathrm{kg\\cdot m/s}')
    // Not at r marked: V(2) is not V at r = 2.
    expect(workedOut(orbit(['V(2) =|']))).not.toBe(' -18\\,\\mathrm{J}')
  })

  it('does not join lines across a line break', () => {
    expect(workedOut(orbit(['\\begin{aligned}', 'a &= m \\\\', '&= m =|', '\\end{aligned}']))).toBe(' 2\\,\\mathrm{kg}')
  })
})

describe('an equation with more than one solution', () => {
  it('keeps both inputs of a defined function unless the input is known to be positive', () => {
    const fn = '$f(x) = x^2 + 1$\n\n$f(3) = 10$\n\n'
    const solve = '$f(x) = 10 \\implies x =|$'
    const earlier = '$x^2 - 5x + 6 = 0 \\quad\\Rightarrow\\quad x = 2 \\quad\\text{or}\\quad x = 3$\n\n'
    expect(workedOut(earlier + fn + solve)).toBe(' -3 \\quad\\text{or}\\quad x = 3')
    const sections = '## 1\n\n$x > 0$\n\n## 2\n\n' + fn + solve
    expect(workedOut(sections)).toBe(' -3 \\quad\\text{or}\\quad x = 3')
    expect(workedOut(sections, 'file')).toBe(' 3')
    expect(workedOut(fn + '$f(x) = 1 \\implies x =|$')).toBe(' 0')
    expect(workedOut(fn + '$10 = f(t) \\implies t \\approx|$')).toBe(' -3 \\quad\\text{or}\\quad t \\approx 3')
    expect(workedOut(fn + '$x > 0$\n\n' + solve)).toBe(' 3')
    expect(workedOut(fn + '$x > 0$\n\n$f(x) = 1 \\implies x =|$')).toBe('no-solution')
  })

  it('gives each, and asks for exact forms when the numbers are exact', () => {
    const quadratic = '$$\n-\\frac{9}{2} r^2 + 36 r - 36 = 0 \\quad\\Rightarrow\\quad r =|\n$$'
    expect(workedOut(quadratic)).toBe(' 1.172 \\quad\\text{or}\\quad r \\approx 6.828')
    expect(exactWanted(quadratic)).toBe(true)
    expect(workedOut(quadratic.replace('r =|', 'r \\approx|'))).toBe(' 1.172 \\quad\\text{or}\\quad r \\approx 6.828')
    expect(exactWanted(quadratic.replace('r =|', 'r \\approx|'))).toBe(false)
    expect(workedOut('$x^2 - 5x + 6 = 0 \\implies x =|$')).toBe(' 2 \\quad\\text{or}\\quad x = 3')
    expect(exactWanted('$x^2 - 5x + 6 = 0 \\implies x =|$')).toBe(false)
    // No restriction to nonnegative speeds is written here.
    expect(workedOut('$8 = \\frac{1}{2} v^2 \\implies v =|$')).toBe(' -4 \\quad\\text{or}\\quad v = 4')
    // Both, though one is before the throw: which is meant is for the writer to say.
    expect(workedOut('$0 = 5 t - \\frac{1}{2} \\cdot 9.8 \\cdot t^2 + 1 \\implies t =|$')).toBe(' -0.1713 \\quad\\text{or}\\quad t \\approx 1.192')
  })

  it('keeps a restriction written after the equation, without solving a separate check', () => {
    expect(workedOut('$x^2=9, x<0|$')).toContain('x = -3')
    expect(workedOut('$x^2=9, x>0|$')).toMatch(/x = 3$/)
    expect(workedOut('$x^2=9, x>4|$')).toBe('no-solution')
    expect(workedOut('$x^2=9, y>0|$')).toBe('condition')
    expect(workedOut('$a=2, a>1|$')).toBe('comparison')
  })

  it('finds a root the sides touch without crossing', () => {
    expect(workedOut('$(x - 2)^2 (x - 3)(x - 4) = 0 \\implies x =|$')).toBe(' 2 \\quad\\text{or}\\quad x = 3 \\quad\\text{or}\\quad x = 4')
    expect(workedOut('$x^2 - 2.4 x + 1.44 = 0 \\implies x \\approx|$')).toBe(' 1.2')
    // Where it only comes near zero, nothing.
    expect(workedOut('$x^2 + 1 = 0 \\implies x =|$')).toBe('no-solution')
    expect(workedOut('$(x - 2)^2 + 10^{-12} = 0 \\implies x =|$')).toBe('no-solution')
    // Two roots in one step of the search, looked for more finely; with exact numbers SymPy is asked too, as
    // some could still be missed.
    expect(workedOut('$(x - 2)(x - 2.01)(x - 4) = 0 \\implies x =|$')).toBe(' 2 \\quad\\text{or}\\quad x = 2.01 \\quad\\text{or}\\quad x = 4')
    expect(exactWanted('$(x - 2)\\left(x - \\frac{201}{100}\\right)(x - 4) = 0 \\implies x =|$')).toBe(true)
    expect(exactWanted('$(x - 2)^2 (x - 3)(x - 4) = 0 \\implies x =|$')).toBe(true)
    // Not where it changes sign across a pole.
    expect(workedOut('$\\frac{(x - 2)(x - 2.01)(x - 2.03)}{x - 1.9} = 0 \\implies x =|$')).toBe(
      ' 2 \\quad\\text{or}\\quad x = 2.01 \\quad\\text{or}\\quad x = 2.03'
    )
    expect(workedOut('$(x - 2)^2 + 10^{-12} = 0 \\implies x \\approx|$')).toBe('no-solution')
    expect(workedOut('$(x - 1000)^2 = 0 \\implies x =|$')).toBe(' 1000')
    expect(workedOut('$(x - 0.001)^2 (x + 5) = 0 \\implies x \\approx|$')).toBe(' -5 \\quad\\text{or}\\quad x \\approx 0.001')
  })

  it('defers a periodic equation to symbolic solving instead of giving a single sample', () => {
    expect(workedOut('$\\sin x = 0.5 \\implies x \\approx|$')).toBe('cannot-work-out')
    expect(workedOut('$x = x \\implies x =|$')).toBe('cannot-work-out')
    expect(workedOut('$x/x = x+1 \\implies x =|$')).not.toContain(' 0')
  })

  it('gives each solution its own uncertainty', () => {
    expect(workedOut('---\nsigfigs: true\n---\n\n$a = 4.0 \\pm 0.1$\n\n$x^2 - a x + 3 = 0 \\implies x \\approx|$')).toBe(
      ' 1.00 \\pm 0.05 \\quad\\text{or}\\quad x \\approx 3.00 \\pm 0.15'
    )
  })

  it('solves an equation that says what a function is, not with what it said before', () => {
    expect(workedOut('$f(x) = 2x$\n\n$f(x) = x + 1 \\implies x =|$')).toBe(' 1')
    // Called after it, as before, with what it said before.
    expect(workedOut('$f(x) = 2x$\n\n$y = 1, \\quad f(3) =|$')).toBe(' 6')
  })
})

function exactWanted(doc: string): boolean {
  const head = doc.indexOf('|')
  const state = EditorState.create({
    doc: doc.replace('|', ''),
    selection: EditorSelection.cursor(head),
    extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })
  })
  const result = evaluateAtCursor(state, 'section')?.result
  return result !== undefined && 'exactWanted' in result && result.exactWanted === true
}

describe('the relation written by Work Out Result', () => {
  function write(math: string): { latex: string; kind: string; valid?: boolean } {
    const doc = `$${math}$`
    const state = EditorState.create({
      doc,
      selection: EditorSelection.cursor(doc.length - 1),
      extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })
    })
    const { result, change } = evaluateAtCursor(state, 'section')!
    const after = change ? state.update(change).state : state
    expect(after.selection.main.head).toBe(after.doc.length - 1)
    return {
      latex: after.doc.toString().slice(1, -1),
      kind: result.kind === 'failure' ? result.reason : result.kind,
      valid: result.kind === 'comparison' ? result.holds : result.kind === 'check' ? result.equal : undefined
    }
  }

  it('replaces a trailing equals sign on rounding and checks the result without adding another value', () => {
    for (const input of ['\\sqrt{2}', '\\sqrt{2}=', '\\sqrt{2} =  ']) {
      const { latex } = write(input)
      expect(latex).toBe('\\sqrt{2} \\approx 1.414')
      expect(write(latex)).toEqual({ latex, kind: 'comparison', valid: true })
    }
    expect(write('1.0/7=')).toMatchObject({ latex: '1.0/7 \\approx 0.1429' })
    expect(write('0.1+0.2 =')).toMatchObject({ latex: '0.1+0.2 = 0.3' })
    expect(write('1/7 =')).toMatchObject({ latex: '1/7 = \\frac{1}{7}' })
    expect(write('3.0x=1 \\implies x =')).toMatchObject({ latex: '3.0x=1 \\implies x \\approx 0.3333' })
    expect(write('5\\,\\mathrm{m}/3 =')).toMatchObject({ latex: '5\\,\\mathrm{m}/3 \\approx 1.667\\,\\mathrm{m}' })
  })

  it('checks a comparison at the cursor without solving or appending an equals sign', () => {
    for (const [latex, valid] of [
      ['2>3', false], ['2>3=', false], ['2<3', true], ['3\\ne 3', false], ['1<2\\le 3', true], ['1<2>3', false],
      ['1/3\\approx 0.33', true], ['1/3\\approx 0.34', false], ['1/3\\approx 0.330', false]
    ] as const) {
      expect(write(latex)).toEqual({ latex, kind: 'comparison', valid })
    }
    expect(write('2x+3<11')).toMatchObject({ latex: '2x+3<11', kind: 'condition' })
    expect(write('1\\,\\mathrm{m}<2\\,\\mathrm{s}')).toMatchObject({ kind: 'units' })
    expect(write('0^0=')).toMatchObject({ latex: '0^0=', kind: 'zero-power' })
  })

  it('rechecks data summaries and cumulative probabilities from the calculator', () => {
    expect(write('\\operatorname{round}\\left(-2.5\\right)=-3')).toMatchObject({ kind: 'check', valid: true })
    expect(write('\\operatorname{round}(1.005,2)=1.01')).toMatchObject({ kind: 'check', valid: true })
    expect(write('round(1.005,2)=1.00')).toMatchObject({ kind: 'check', valid: false })
    const data = '\\operatorname{mean}\\left(2,3,3,8\\right)'
    expect(write(data + '=4')).toMatchObject({ kind: 'check', valid: true })
    expect(write(data + '=5')).toMatchObject({ kind: 'check', valid: false })
    expect(write(data.replace('mean', 'median') + '=3')).toMatchObject({ kind: 'check', valid: true })
    expect(write('\\operatorname{binomcdf}\\left(10,0.3,3\\right)=0.6496107184')).toMatchObject({ kind: 'check', valid: true })
    expect(write('\\operatorname{binomcdf}(10,2,3)=0').kind).not.toBe('check')
    expect(write('\\operatorname{mean}(1\\,\\mathrm{m},3\\,\\mathrm{s})=2').kind).not.toBe('check')
    expect(write('\\operatorname{mean}(x,2)=2').kind).not.toBe('check')
  })
})
