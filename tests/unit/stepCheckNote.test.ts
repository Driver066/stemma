import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { mathItems, noteValuesAt } from '../../src/renderer/src/editor/noteMath'
import { checkMath } from '../../src/shared/check/steps'
import type { Skipped } from '../../src/shared/check/steps'
import { setMathMacros } from '../../src/shared/mathMacros'

function stateOf(doc: string): EditorState {
  return EditorState.create({ doc, extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] }) })
}

/** The math of a note checked, as the text each finding marks. */
function marked(doc: string): string[] {
  return checkMath(mathItems(stateOf(doc))).map((finding) => `${finding.kind}: ${doc.slice(finding.from, finding.to).trim()}`)
}

describe('the math of a note', () => {
  it('is read with its sections, Given callouts and marks to leave it alone', () => {
    const doc = [
      '# HW',
      '$a = 1$',
      '## 1',
      '> [!given]',
      '> $$',
      '> k = 2',
      '> $$',
      '',
      'Then $b = c$%%nocheck%% and $d = e$.',
      '',
      '%%nocheck%%',
      '$$',
      'f = g',
      '$$',
      '### 1 (a)',
      '$h = i$'
    ].join('\n')
    const items = mathItems(stateOf(doc))
    expect(items.map((item) => [item.latex.trim(), item.section, item.outer, item.given, item.ignored])).toEqual([
      ['a = 1', 1, [0], false, false],
      ['k = 2', 2, [0, 1], true, false],
      ['b = c', 2, [0, 1], false, true],
      ['d = e', 2, [0, 1], false, false],
      ['f = g', 2, [0, 1], false, true],
      ['h = i', 3, [0, 1, 2], false, false]
    ])
    // Quote marks are blanked, so that offsets are the note's.
    const given = items[1]
    expect(doc.slice(given.from, given.from + given.latex.length)).toBe('\n> k = 2\n> ')
  })

  it('reads only explicit givens from an exercise, including a nested Given', () => {
    const doc = [
      '> [!exercise] Try $x > 0$ %%re /x > 0/%%',
      '> $$',
      '> y = \\sqrt{x^2} = x',
      '> $$',
      '> $a = 5$',
      '>',
      '> > [!given]',
      '> > $b = 3$',
      '>',
      '> $a = 7$',
      '',
      '> [!given]',
      '> $c = 4$',
      '',
      '$y = \\sqrt{x^2} = x$'
    ].join('\n')
    const state = stateOf(doc)
    expect(mathItems(state).map(({ latex, given }) => [latex, given])).toEqual([
      ['b = 3', true], ['c = 4', true], ['y = \\sqrt{x^2} = x', false]
    ])
    for (const scope of ['section', 'file'] as const) {
      expect(noteValuesAt(state, doc.lastIndexOf('$y'), scope)).toEqual(new Map([['b', 3], ['c', 4]]))
    }
    expect(marked(doc)).toEqual(['negative: x'])
    expect(marked(doc.replace('> > $b = 3$', '> > $x > 0$'))).toEqual([])
  })

  it('warns on the square root in both sandbox exercises until the answer assumes positivity', () => {
    for (const file of ['en/B Math and plots/15 Checking working/Exercises - Checking working.md', 'zh-CN/B 数学与绘图/15 核对推导/练习 - 核对推导.md']) {
      const doc = readFileSync(path.join(__dirname, '../../sandbox', file), 'utf8').replace(/\r\n/g, '\n')
      const given = '> $x \\in \\mathbb{R}$'
      expect(marked(doc), file).toContain('negative: x')
      expect(marked(doc.replace(given, given + '\n> $x > 0$')), file).not.toContain('negative: x')
    }
  })

  it('uses what the headings above a problem defined, but not what a problem beside it did', () => {
    const doc = [
      '# HW',
      '$$v = u\\ln\\frac{M}{m}$$',
      '## 1',
      '$$K = \\frac12 m v^2 = \\frac12 u^2 m \\ln^2\\frac{M}{m}$$',
      '$$w = 2u$$',
      '## 2',
      '$$L = w u = 2u^2 \\frac{w}{w}$$'
    ].join('\n')
    // In problem 2, w is not the w of problem 1.
    expect(marked(doc).filter((line) => !line.startsWith('definition'))).toEqual(['unequal: 2u^2 \\frac{w}{w}'])
  })

  it('marks what the abstract algebra sample says, in both languages', () => {
    for (const file of ['en/B Math and plots/20 Upper-level math/Abstract algebra notes.md', 'zh-CN/B 数学与绘图/20 高年级数学/抽象代数笔记.md']) {
      const doc = readFileSync(path.join(__dirname, '../../sandbox', file), 'utf8').replace(/\r\n/g, '\n')
      expect(marked(doc), file).toEqual(['unequal: (1\\,2\\,3)'])
    }
  })

  it('marks what the complex analysis sample says, in both languages', () => {
    for (const file of ['en/B Math and plots/20 Upper-level math/Complex analysis notes.md', 'zh-CN/B 数学与绘图/20 高年级数学/复分析笔记.md']) {
      const doc = readFileSync(path.join(__dirname, '../../sandbox', file), 'utf8').replace(/\r\n/g, '\n')
      expect(marked(doc), file).toEqual([
        'unequal: 5 + 4i',
        'unequal: \\bar z^2',
        'unequal: \\operatorname{Log} z + \\operatorname{Log} w',
        'branch: \\log z + \\log w'
      ])
    }
  })

  it('marks and skips what the upper-level math sample says, in both languages', () => {
    setMathMacros('\\newcommand{\\abs}[1]{\\left\\lvert #1 \\right\\rvert}\n\\newcommand{\\Z}{\\mathbb{Z}}')
    try {
      for (const file of ['en/B Math and plots/20 Upper-level math/Group theory notes.md', 'zh-CN/B 数学与绘图/20 高年级数学/群论笔记.md']) {
        const doc = readFileSync(path.join(__dirname, '../../sandbox', file), 'utf8').replace(/\r\n/g, '\n')
        const skipped: Skipped[] = []
        const findings = checkMath(mathItems(stateOf(doc)), new Map(), skipped)
        expect(findings.map((finding) => `${finding.kind}: ${doc.slice(finding.from, finding.to)}`), file).toEqual(['unequal: 3\\operatorname{Re}(z)'])
        expect(skipped.map((skip) => `${skip.reason}: ${doc.slice(skip.from, skip.to)}`), file).toEqual(['symbols: \\operatorname{ord}(g) + 1 = 3'])
      }
    } finally {
      setMathMacros('')
    }
  })
})

describe('steps that work out a physics problem', () => {
  const given = ['# 1', '> [!given] Given', '> $m = 1\\,\\mathrm{kg}$', '> $M = 3\\,\\mathrm{kg}$', '']
  /** What a note's last display marks, past its definitions. */
  const marks = (lines: string[]): string[] => marked(lines.join('\n')).filter((line) => !line.startsWith('definition'))
  const display = (latex: string): string[] => ['$$', latex, '$$']

  it('checks the value an equation is solved for, written after \\implies', () => {
    expect(marks([...given, ...display('8\\,\\mathrm{J} = \\frac{1}{2} \\cdot M \\cdot v^2 \\implies v = 2.309\\,\\mathrm{m/s}')])).toEqual([])
    expect(marks([...given, ...display('8\\,\\mathrm{J} = \\frac{1}{2} \\cdot M \\cdot v^2 \\implies v = 3\\,\\mathrm{m/s}')])).toEqual([
      'not-implied: v = 3\\,\\mathrm{m/s}'
    ])
  })

  it('takes both signs of \\pm', () => {
    expect(marks(display('8 = \\frac{1}{2} v^2 \\implies v = \\pm 4'))).toEqual([])
    expect(marks(display('8 = \\frac{1}{2} v^2 \\implies v = \\pm 5'))).toEqual(['not-implied: v = \\pm 5'])
    // The sign is that of the first term: `\\pm 1 + 2` is 3 or 1.
    expect(marks(display('(x - 2)^2 = 1 \\implies x = \\pm 1 + 2'))).toEqual([])
    expect(marks(display('(x - 2)^2 = 1 \\implies x = \\pm 1 + 3'))).toEqual(['not-implied: x = \\pm 1 + 3'])
    // Signs on both sides, which go with which unread: left alone.
    expect(marks(display('x^2 = 9 \\implies \\pm x = \\pm 1 + 2'))).toEqual([])
    // Quickly, as it is checked while typing.
    const started = performance.now()
    marks(display('\\sin x = 0.5 \\implies \\cos(2x) = 0.5'))
    expect(performance.now() - started).toBeLessThan(500)
    // Derivatives with primes of a function the section defines, at a value: worked out from it.
    const quartic = ['> [!given]', '> $V(r) = cr^4$, $c = 1.00 \\, \\mathrm{J / m^4}$', '> $r_{c} = 2\\,\\mathrm{m}$', '']
    const taylor = (k: string): string[] => [
      ...quartic,
      ...display(`V(r) \\approx V(r_{c}) + \\frac{1}{2} V''(r_{c}) \\cdot r^2 = 16 \\,\\mathrm{J} + \\frac{1}{2} \\cdot ${k} \\,\\mathrm{\\frac{J}{m^4}}\\cdot 4 \\,\\mathrm{m^2} \\cdot r^2`)
    ]
    expect(marks(taylor('12'))).toEqual([])
    expect(marks(taylor('10'))).toHaveLength(1)
    expect(marks([...quartic, ...display("y = V'(r_{c}) = 32\\,\\mathrm{J/m}")])).toEqual([])
    expect(marks([...quartic, ...display("y = V'(r_{c}) = 30\\,\\mathrm{J/m}")])).toEqual(['unequal: 30\\,\\mathrm{J/m}'])
    // As closely as what the function is made of is given.
    const rough = (v: string): string[] => ['> [!given]', `> $c \\approx 0.33\\,\\mathrm{J/m^2}$, $V(x) = cx^2$, $x_0 = 1\\,\\mathrm{m}$`, '', ...display(`y = V'(x_0) = ${v}\\,\\mathrm{J/m}`)]
    expect(marks(rough('0.6667'))).toEqual([])
    expect(marks(rough('0.900'))).toHaveLength(1)
    // Moved across `<`, a sign would turn it: not read.
    expect(marks(display('x^2 < 1 \\implies \\pm x < 1'))).toEqual([])
    expect(marks(display('x^2 < 1 \\implies x < \\pm 1'))).toEqual([])
    expect(marks(display('\\frac{x}{a} = \\pm \\frac{\\sqrt{6}}{2} \\approx \\pm 1.225'))).toEqual([])
    expect(marks(display('\\frac{x}{a} = \\pm \\frac{\\sqrt{6}}{2} \\approx \\pm 1.5'))).toEqual(['unequal: \\pm 1.5'])
    // Each sign, read as written: for the minus, `\\pm 1 + 2` is 1.
    expect(marks(display('y = \\pm 1 + 2 = \\pm 3'))).toEqual(['unequal: \\pm 3'])
    expect(marks(display('y = \\pm 2 \\cdot 3 = \\pm 6'))).toEqual([])
  })

  it('works out a function the section defines, at a value with a unit', () => {
    const well = [
      '# 2',
      '> [!given] Given',
      '> $V(x) = V_0 \\left[ \\left( \\frac{x}{a} \\right)^2 - 1 \\right]^2$, $V_0 = 4.00\\,\\mathrm{J}$, $a = 2.00\\,\\mathrm{m}$',
      '> $x_0 = 2.00\\,\\mathrm{m}$',
      ''
    ]
    expect(marks([...well, ...display('V(x_0) = 0\\,\\mathrm{J}')])).toEqual([])
    expect(marks([...well, ...display('V(x_0) = 1.00\\,\\mathrm{J}')])).toEqual(['unequal: 1.00\\,\\mathrm{J}'])
    // Another function with the same letter, defined first, does not leave it unknown.
    expect(marks([...display('a = 2'), '', ...display('g(x) = a x'), '', ...display('f(x) = a x'), '', '> [!given]', '> $x_0 = 2\\,\\mathrm{m}$', '', ...display('f(x_0) = 4\\,\\mathrm{m}')])).toEqual([])
    // A definition with `:=` still replaces the function.
    expect(marks([...display('f(t) = 2t'), '', '> [!given]', '> $t = 2\\,\\mathrm{m}$', '> $x_0 = 3\\,\\mathrm{m}$', '', ...display('f(t) := 3t'), '', ...display('K = f(x_0) = 9\\,\\mathrm{m}')])).toEqual([])
    expect(marks([...display('f(t) = 2t'), '', '> [!given]', '> $t = 2\\,\\mathrm{m}$', '> $x_0 = 3\\,\\mathrm{m}$', '', ...display('f(t) \\overset{def}{=} 3t'), '', ...display('K = f(x_0) = 9\\,\\mathrm{m}')])).toEqual([])
    // Worked out at one value, the function is still what it was at the next.
    const two = [...well.slice(0, -1), '> $x_1 = 4.00\\,\\mathrm{m}$', '']
    expect(marks([...two, ...display('V(x_0) = 0\\,\\mathrm{J}'), '', ...display('V(x_1) = 36.0\\,\\mathrm{J}')])).toEqual([])
    expect(marks([...two, ...display('V(x_0) = 0\\,\\mathrm{J}'), '', ...display('V(x_1) = 0\\,\\mathrm{J}')])).toEqual(['unequal: 0\\,\\mathrm{J}'])
    const energy = [...well.slice(0, -1), '> $E = 4.00\\,\\mathrm{J}$', '']
    expect(marks([...energy, ...display('K = E - V(x_0) = 4.00\\,\\mathrm{J}')])).toEqual([])
    expect(marks([...energy, ...display('K = E - V(x_0) = 3.00\\,\\mathrm{J}')])).toEqual(['unequal: 3.00\\,\\mathrm{J}'])
  })

  it('checks a numerical function value once the formula and its argument are fully specified', () => {
    // With a previously defined formula, a numerical result is a calculation.
    expect(marks([...display('f(x) = x^2'), '', ...display('f(1) = 2')])).toEqual(['unequal: 2'])
    expect(marked('$f(x)=2x+3$\n\n$f(5)=11$')).toEqual(['unequal: 11'])
    expect(marked('$f(x)=2x+3,\\quad f(5)=11$')).toEqual(['unequal: 11'])
    expect(marked('$f(x)=2x+3$ and $f(5)=13$')).toEqual([])
    expect(marked('$f(x)=2x+3$ and $f(-1/2)=2$')).toEqual([])
    expect(marked('$f(x)=x+0.1$ and $f(0.2)=0.4$')).toEqual(['unequal: 0.4'])
    // Explicit definitions and equations override this interpretation. An
    // unknown coefficient can be fixed by a boundary condition such as y(0).
    expect(marked('$f(x)=2x+3$ and $f(5)\\overset{!}{=}11$')).toEqual([])
    expect(marked('$f(x)=2x+3$ and $f(5)\\overset{def}{=}11$')).toEqual([])
    expect(marked('$f(x)=2x+3$ and $f(5):=11$')).toEqual([])
    expect(marked('$f(x)=2x+3$ and $f(y)=11$')).toEqual([])
    expect(marked('$f(x)=2x+3$ and $f(5)=a+1$')).toEqual([])
    expect(marked('$y(x)=2x+b$ and $y(0)=11$')).toEqual([])
    expect(marked('$f(x)=2x+3$\n\n> [!given]\n> $f(5)=11$')).toEqual([])
    expect(marked('$f(x)=2x+3$\n\n$f(5)=11$%%nocheck%%')).toEqual([])
    expect(marked('$f(x)=2x+3$\n\n$f(x):=x+6$\n\n$f(5)=11$')).toEqual([])
    expect(marked('# First\n$f(x)=2x+3$\n\n# Second\n$f(5)=11$')).toEqual([])
  })

  it('leaves alone a case supposed and a factor dropped', () => {
    expect(marks(display('m = 2 \\implies m = 3'))).toEqual([])
    expect(marks(display('(1 + \\lambda^2) v = 0 \\implies \\lambda^2 = -1'))).toEqual([])
    // A value on its own can define the function or give a boundary condition.
    expect(marks(display('f(1) = 2'))).toEqual([])
    // A function with unknowns in it: `y(0) = y(1)` is a condition on them.
    expect(marks([...display('y(x) = \\alpha \\sin x + \\beta \\cos x'), '', 'so that $y(0) = y(1) = 0$.'])).toEqual([])
  })
})

describe('checks and marked equations in working', () => {
  it('take no value from a check or a marked equation', () => {
    const plain = marked(['$x = 1$', '', '$x = 2$', '', '$y = x + 1 = 3$'].join('\n'))
    expect(plain.some((each) => each.startsWith('unequal'))).toBe(false)
    const checked = marked(['$x = 1$', '', '$x \\overset{?}{=} 2$', '', '$y = x + 1 = 3$'].join('\n'))
    expect(checked).toContain('unequal: 3')
    const marking = marked(['$x = 1$', '', '$x \\overset{!}{=} 2$', '', '$y = x + 1 = 3$'].join('\n'))
    expect(marking).toContain('unequal: 3')
  })
})

describe('equations to solve in working', () => {
  it('keep a number given, as calculations do', () => {
    const doc = (result: string): string =>
      ['> [!given] Given', '> $x = 1$', '', '$x = 2y$', '', '$y = 2$', '', `$z = x + 1 = ${result}$`].join('\n')
    expect(marked(doc('2')).some((each) => each.startsWith('unequal'))).toBe(false)
    expect(marked(doc('5'))).toContain('unequal: 5')
    // Said to be a definition, it gives x anew.
    const defined = ['> [!given] Given', '> $x = 1$', '', '$x := 2y$', '', '$y = 2$', '', '$z = x + 1 = 5$'].join('\n')
    expect(marked(defined).some((each) => each.startsWith('unequal'))).toBe(false)
  })

  it('take a letter named anew after a number worked out, as math reuses its letters', () => {
    // `y \equiv 0`, a solution, and then y named anew; then a Bernoulli substitution of it.
    const doc = [
      '### First-order equations',
      '',
      "*Example:* $y'=2xy$, $y(0)=3$. If $y\\neq0$: $\\frac{dy}{y}=2x\\,dx$, $\\log|y|=x^2+C$, $y=Ae^{x^2}$ ($A\\neq0$). The $y\\equiv0$ divided out is a solution too, $A=0$. The initial value gives $A=3$: $y=3e^{x^2}$.",
      '',
      "*Example:* $y'+2y=e^x$. $\\mu=e^{2x}$, $(e^{2x}y)'=e^{3x}$, $e^{2x}y=\\frac{e^{3x}}3+C$, $y=\\frac{e^x}{3}+Ce^{-2x}$.",
      '',
      "**Bernoulli.** $y'+p(x)y=q(x)y^n$, $n\\neq0,1$. Let $u=y^{1-n}$ ($y\\neq0$), then",
      '$$',
      "u'=(1-n)y^{-n}y'=(1-n)y^{-n}\\bigl(qy^n-py\\bigr)=(1-n)(q-pu),",
      '$$',
      'a linear equation in $u$.',
      '',
      "*Example:* $y'+y=y^3$ ($n=3$). $u=y^{-2}$, $u'=-2y^{-3}(y^3-y)=-2+2u$, so $u'-2u=-2$."
    ].join('\n')
    expect(marked(doc).filter((each) => !each.startsWith('definition'))).toEqual([])
  })
})
