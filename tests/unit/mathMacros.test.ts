import { afterEach, describe, expect, it } from 'vitest'
import { checkMath } from '../../src/shared/check/steps'
import type { MathItem, Skipped } from '../../src/shared/check/steps'
import { parseRelation } from '../../src/shared/formulas/expression'
import { expandMacros, katexMacros, parseMathMacros, preambleLines, setMathMacros } from '../../src/shared/mathMacros'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'
import { noteToTex } from '../../src/shared/texExport'

const DEFINITIONS = String.raw`% Sets
\newcommand{\R}{\mathbb{R}}
\newcommand\C{\mathbb{C}}
\newcommand{\abs}[1]{\left\lvert #1 \right\rvert}
\newcommand{\pair}[2]{\langle #1, #2 \rangle}
\DeclareMathOperator{\Hom}{Hom}
\DeclareMathOperator*{\argmax}{arg\,max}
\def\eps{\varepsilon}`

function items(...latex: string[]): MathItem[] {
  let from = 0
  return latex.map((text) => {
    const item = { latex: text, from, section: 0, given: false, ignored: false, display: false }
    from += text.length + 4
    return item
  })
}

afterEach(() => setMathMacros(''))

describe('reading the definitions', () => {
  it('reads commands, arguments and operators', () => {
    const { macros, errors } = parseMathMacros(DEFINITIONS)
    expect(errors).toEqual([])
    expect(macros).toEqual([
      { name: '\\R', params: 0, body: '\\mathbb{R}' },
      { name: '\\C', params: 0, body: '\\mathbb{C}' },
      { name: '\\abs', params: 1, body: '\\left\\lvert #1 \\right\\rvert' },
      { name: '\\pair', params: 2, body: '\\langle #1, #2 \\rangle' },
      { name: '\\Hom', params: 0, body: '\\operatorname{Hom}' },
      { name: '\\argmax', params: 0, body: '\\operatorname*{arg\\,max}' },
      { name: '\\eps', params: 0, body: '\\varepsilon' }
    ])
  })

  it('says what it could not read', () => {
    const { macros, errors } = parseMathMacros('\\newcommand{\\R}\nhello\n\\newcommand{\\x}[2][0]{#1#2}\n\\newcommand{\\N}{\\mathbb{N}}')
    expect(macros.map((macro) => macro.name)).toEqual(['\\N'])
    expect(errors.length).toBeGreaterThan(0)
    expect(errors.join(' ')).toContain('hello')
  })

  it('gives KaTeX the bodies and LaTeX a preamble', () => {
    const { macros } = parseMathMacros(DEFINITIONS)
    expect(katexMacros(macros)['\\Hom']).toBe('\\operatorname{Hom}')
    const preamble = preambleLines(macros)
    expect(preamble).toContain('\\renewcommand{\\Hom}{\\operatorname{Hom}}')
    expect(preamble).toContain('\\renewcommand{\\argmax}{\\operatorname*{arg\\,max}}')
    // One LaTeX already has is made over, not declared again.
    expect(preambleLines(parseMathMacros('\\renewcommand{\\Re}{\\operatorname{Re}}').macros)).toBe(
      '\\providecommand{\\Re}{}\n\\renewcommand{\\Re}{\\operatorname{Re}}'
    )
    expect(preamble).toContain('\\renewcommand{\\abs}[1]{\\left\\lvert #1 \\right\\rvert}')
  })
})

describe('writing math out', () => {
  it('replaces commands with their arguments', () => {
    setMathMacros(DEFINITIONS)
    expect(expandMacros('\\abs{x} + \\abs y \\in \\R')).toBe('\\left\\lvert x \\right\\rvert + \\left\\lvert y \\right\\rvert \\in \\mathbb{R}')
    expect(expandMacros('\\pair{u}{v}')).toBe('\\langle u, v \\rangle')
    // A longer command that starts the same is another command.
    expect(expandMacros('\\Real + \\Hom')).toBe('\\Real + \\operatorname{Hom}')
  })

  it('keeps an argument’s tokens apart from the command before or after it', () => {
    setMathMacros('\\newcommand{\\sine}[1]{\\sin#1}\n\\newcommand{\\twice}[1]{#1x}')
    expect(expandMacros('\\sine{x}')).toBe('\\sin x')
    expect(expandMacros('\\sine{h}x')).toBe('\\sin h x')
    expect(expandMacros('\\twice{\\alpha}')).toBe('\\alpha x')
    expect(parseRelation('\\sine{x}').sides[0]).toMatchObject({ kind: 'call', fn: 'sin' })
  })

  it('reads units in commands of the user’s own', () => {
    setMathMacros('\\newcommand{\\kg}{\\mathrm{kg}}\n\\newcommand{\\R}{\\mathbb{R}}')
    expect(parseRelation('2\\kg').sides[0]).toMatchObject({ kind: 'multiply', right: { kind: 'unit' } })
    expect(() => parseRelation('\\R + 2\\,\\mathrm{kg}')).not.toThrow(/unit/)
  })

  it('stops on definitions that never end', () => {
    setMathMacros('\\newcommand{\\a}{\\a\\a}')
    expect(() => expandMacros('\\a')).not.toThrow()
  })

  it('lets the parser and the step check read the user’s commands', () => {
    setMathMacros('\\newcommand{\\half}[1]{\\frac{#1}{2}}')
    expect(parseRelation('\\half{x}').sides[0]).toEqual({ kind: 'divide', left: { kind: 'symbol', name: 'x' }, right: { kind: 'number', value: 2, text: '2' } })
    expect(checkMath(items('y = \\half{4x} = 2x'))).toEqual([])
    expect(checkMath(items('y = \\half{4x} = 3x')).map((finding) => finding.kind)).toEqual(['unequal'])
  })
})

describe('operators', () => {
  it('works out the ones numbers can stand in for', () => {
    expect(checkMath(items('y = \\operatorname{sgn}(ab) = \\operatorname{sgn}(a)\\operatorname{sgn}(b)'))).toEqual([])
    expect(checkMath(items('y = \\operatorname{Log}(x^2) = 2\\operatorname{Log} x', 'x > 0'))).toEqual([])
  })

  it('compares others written the same on both sides', () => {
    expect(checkMath(items('y = \\operatorname{ord}(g) + \\operatorname{ord}(g) = 2\\operatorname{ord}(g)'))).toEqual([])
    expect(checkMath(items('y = \\operatorname{ord}(g) + \\operatorname{ord}(g) = 3\\operatorname{ord}(g)')).map((f) => f.kind)).toEqual(['unequal'])
  })

  it('passes over a step that needs to know what an operator does, and says why', () => {
    const skipped: Skipped[] = []
    expect(checkMath(items('y = \\operatorname{ord}(g^k) = \\frac{n}{\\gcd(n, k)}'), new Map(), skipped)).toEqual([])
    const steps = [
      'y = S^2 + 2S + \\operatorname{Id} = (S + \\operatorname{Id})^2',
      'y = \\lim_{x \\to 0} f = 2',
      'y = e^{i\\theta} = \\cos\\theta + i\\sin\\theta',
      'y = \\langle u, v \\rangle = \\langle v, u \\rangle'
    ]
    for (const step of steps) expect(checkMath(items(step), new Map(), skipped)).toEqual([])
    expect(skipped.map((note) => note.reason)).toEqual(expect.arrayContaining(['unreadable', 'complex', 'command']))
  })
})

describe('export to LaTeX', () => {
  const context = { notePath: 'note.md', files: [], calloutTitle: (kind: string) => kind }

  it('writes the user’s commands into the preamble', () => {
    const tex = noteToTex('$\\Hom(V, W)$', DEFAULT_TEX_PROFILES[0], { ...context, macros: DEFINITIONS })
    expect(tex).toContain('\\renewcommand{\\Hom}{\\operatorname{Hom}}')
    expect(tex.indexOf('\\renewcommand{\\Hom}')).toBeLessThan(tex.indexOf('\\begin{document}'))
  })

  it('leaves out commands the profile already defines', () => {
    const profile = { ...DEFAULT_TEX_PROFILES[0], preamble: `${DEFAULT_TEX_PROFILES[0].preamble}\n\\newcommand{\\R}{\\mathbb{R}}` }
    const tex = noteToTex('$\\R$', profile, { ...context, macros: '\\newcommand{\\R}{\\mathbb{R}}' })
    expect(tex.match(/\\R\}/g)).toHaveLength(1)
  })

  it('loads amscd for commutative diagrams', () => {
    const tex = noteToTex('$$\n\\begin{CD} A @>f>> B \\end{CD}\n$$', DEFAULT_TEX_PROFILES[0], context)
    expect(tex).toContain('\\usepackage{amscd}')
  })
})
