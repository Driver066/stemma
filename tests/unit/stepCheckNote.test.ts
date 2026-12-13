import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { mathItems } from '../../src/renderer/src/editor/noteMath'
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
    for (const file of ['en/20 Upper-level math/Abstract algebra notes.md', 'zh-CN/20 高年级数学/抽象代数笔记.md']) {
      const doc = readFileSync(path.join(__dirname, '../../sandbox', file), 'utf8').replace(/\r\n/g, '\n')
      expect(marked(doc), file).toEqual(['unequal: (1\\,2\\,3)'])
    }
  })

  it('marks what the complex analysis sample says, in both languages', () => {
    for (const file of ['en/20 Upper-level math/Complex analysis notes.md', 'zh-CN/20 高年级数学/复分析笔记.md']) {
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
      for (const file of ['en/20 Upper-level math/Group theory notes.md', 'zh-CN/20 高年级数学/群论笔记.md']) {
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
