import { describe, expect, it } from 'vitest'
import katex from 'katex'
import { labelsIn, planEquations, referenceText, repeatedLabels, resolveReferences } from '../../src/shared/equations'

/** The TeX with each run of blanks made one space, and none before `\\` or `\end`. */
const tidy = (tex: string): string => tex.replace(/\s+/g, ' ').replace(/ (?=\\\\|\\end)/g, '').trim()

const typesets = (tex: string): boolean => {
  try {
    katex.renderToString(tex, { displayMode: true, throwOnError: true })
    return true
  } catch {
    return false
  }
}

describe('equation numbers', () => {
  it('numbers a formula with a label, and not one without, as LaTeX does', () => {
    const plan = planEquations(['a = b \\label{eq:a}', 'c = d', 'e = f\\label{eq:e}'], 'latex')
    expect(plan.display.map(tidy)).toEqual(['a = b \\tag{1}', 'c = d', 'e = f \\tag{2}'])
    expect(plan.labels.get('eq:a')).toBe('1')
    expect(plan.labels.get('eq:e')).toBe('2')
    for (const tex of plan.display) expect(typesets(tex)).toBe(true)
  })

  it('numbers every formula when asked, but not starred environments or diagrams', () => {
    const plan = planEquations(['a', '\\begin{align*} x &= 1 \\end{align*}', 'b \\notag', 'c'], 'all')
    expect(plan.display[0]).toBe('a \\tag{1}')
    expect(plan.display[1]).not.toContain('\\tag')
    expect(plan.display[2]).toBe('b \\notag')
    expect(plan.display[3]).toBe('c \\tag{2}')
  })

  it('numbers none when off, and keeps align from numbering its rows', () => {
    const plan = planEquations(['a \\label{x}', '\\begin{align}a &= b \\\\ c &= d\\end{align}'], 'off')
    expect(plan.display[0]).toBe('a ')
    expect(tidy(plan.display[1])).toBe('\\begin{align}a &= b \\notag\\\\ c &= d \\notag\\end{align}')
    expect(plan.labels.size).toBe(0)
    expect(typesets(plan.display[1])).toBe(true)
  })

  it('numbers each row of align, with \\notag, \\tag and an empty last row', () => {
    const plan = planEquations(
      ['\\begin{align}\na &= b \\label{r1}\\\\\nc &= d \\notag \\\\\ne &= f \\tag{$*$}\\label{star} \\\\\ng &= h \\label{r4}\\\\\n\\end{align}'],
      'latex'
    )
    const tex = tidy(plan.display[0])
    expect(tex).toContain('a &= b \\tag{1}\\\\')
    expect(tex).toContain('c &= d \\notag\\\\')
    expect(tex).toContain('g &= h \\tag{2}\\\\')
    expect(tex).toMatch(/\\notag\\end\{align\}$/)
    expect(plan.labels.get('r1')).toBe('1')
    expect(plan.labels.get('star')).toBe('$*$')
    expect(plan.labels.get('r4')).toBe('2')
    expect(typesets(tex)).toBe(true)
  })

  it('numbers equation once, whatever split inside it has', () => {
    const plan = planEquations(['\\begin{equation}\\begin{split}a &= b\\\\ &= c\\end{split}\\label{s}\\end{equation}'], 'latex')
    expect(tidy(plan.display[0])).toBe('\\begin{equation}\\begin{split}a &= b\\\\ &= c\\end{split} \\tag{1}\\end{equation}')
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('does not split rows at a \\\\ in braces or in an environment inside', () => {
    const plan = planEquations(['\\begin{gather}\\begin{pmatrix} 1 \\\\ 2 \\end{pmatrix} \\\\ {a \\\\ b}\\end{gather}'], 'latex')
    expect(plan.display[0].match(/\\tag/g)).toHaveLength(2)
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('skips the column count of alignat', () => {
    const plan = planEquations(['\\begin{alignat}{2} a &= b & c &= d \\end{alignat}'], 'latex')
    expect(tidy(plan.display[0])).toBe('\\begin{alignat}{2} a &= b & c &= d \\tag{1}\\end{alignat}')
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('reads the tag of each row of a starred environment, and numbers none', () => {
    const plan = planEquations(['\\begin{align*}a &= b \\tag{A}\\label{a}\\\\ c &= d \\tag{B}\\label{b}\\\\ e &= f\\end{align*}', 'x \\label{x}'], 'all')
    expect([...plan.labels]).toEqual([['a', 'A'], ['b', 'B'], ['x', '1']])
    expect(plan.display[0]).not.toContain('\\label')
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('reads a tag with braces in braces, and numbers past it', () => {
    const plan = planEquations(['\\begin{align}a &= b \\tag{\\text{A\\textbf{B}}}\\label{x}\\\\ c &= d \\label{y}\\end{align}'], 'latex')
    expect(plan.labels.get('x')).toBe('\\text{A\\textbf{B}}')
    expect(plan.labels.get('y')).toBe('1')
    expect(plan.display[0].match(/\\tag/g)).toHaveLength(2)
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('numbers no last row that holds only a comment', () => {
    const plan = planEquations(['\\begin{align}a &= b \\\\ % last row\n\\end{align}', 'x \\label{x}'], 'latex')
    expect(plan.display[0].match(/\\tag/g)).toHaveLength(1)
    expect(plan.labels.get('x')).toBe('2')
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('takes no label from a comment', () => {
    expect(labelsIn('x % \\label{energy}\n+ y \\label{real}')).toEqual(['real'])
    const plan = planEquations(['x % \\label{energy}', 'y \\label{energy}'], 'latex')
    expect(plan.labels.get('energy')).toBe('1')
    expect(repeatedLabels(['x % \\label{energy}', 'y \\label{energy}'])).toEqual([])
  })

  it('sees the environment past comments before and after it', () => {
    const plan = planEquations(['% energy\n\\begin{align}\na &= b \\label{a}\\\\\nc &= d \\label{b}\n\\end{align}\n% done', 'x \\label{x}'], 'latex')
    expect([...plan.labels]).toEqual([['a', '1'], ['b', '2'], ['x', '3']])
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('puts the number after a comment on a line of its own', () => {
    const plan = planEquations(['a = b \\label{c} % why'], 'latex')
    expect(plan.display[0]).toBe('a = b  % why\n\\tag{1}')
    expect(typesets(plan.display[0])).toBe(true)
  })

  it('writes references as their text, and ?? for a name no formula has', () => {
    const plan = planEquations(['x \\label{a}', 'by \\eqref{a} and \\ref{a}, not \\eqref{zz}'], 'latex')
    expect(plan.display[1]).toBe('by \\text{(1)} and \\text{1}, not \\text{(??)}')
    expect(resolveReferences('see \\eqref{a}', plan.labels)).toBe('see \\text{(1)}')
    expect(referenceText('ref', ' a ', plan.labels)).toBe('1')
    expect(referenceText('eqref', 'none', plan.labels)).toBe('(??)')
    expect(typesets(plan.display[1])).toBe(true)
  })

  it('keeps the first of two formulas with the same label, and finds repeated labels', () => {
    const formulas = ['a \\label{x}', 'b \\label{x}']
    expect(planEquations(formulas, 'latex').labels.get('x')).toBe('1')
    expect(repeatedLabels(formulas)).toEqual(['x'])
    expect(labelsIn('\\label{ p }\\label{}')).toEqual(['p'])
  })
})
