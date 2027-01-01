import { ensureSyntaxTree } from '@codemirror/language'
import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { mathItems, noteValuesAt, placeOf, sectionHeadings } from '../../src/renderer/src/editor/noteMath'
import { evaluateAtCursor } from '../../src/renderer/src/formulas/insert'
import { problemContext } from '../../src/shared/check/context'
import { scoped, visibleBefore } from '../../src/shared/check/scope'
import { checkMath } from '../../src/shared/check/steps'
import { checkUnits } from '../../src/shared/check/units'
import { positiveBefore } from '../../src/shared/symbolic'

function stateOf(doc: string, head = 0): EditorState {
  const state = EditorState.create({ doc, selection: { anchor: head }, extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] }) })
  // A standalone state has no editor view to finish parsing a long lesson.
  ensureSyntaxTree(state, state.doc.length, 5000)
  return state
}

const first = '> [!exercise] First %%has one%%'
const second = '> [!exercise] Second %%has two%%'
const root = '$y = \\sqrt{x^2} = x$'

describe.each(['section', 'file'] as const)('exercise math with %s scope', (scope) => {
  it('isolates nested and separate givens, equations, definitions and subheadings', () => {
    const doc = [
      '$g = 10$', '# Homework', '$t = 2$', '## Group', '> [!given]', '> $a = 3$, $b > 0$', '',
      first, '>', '> > [!given]', '> > $x > 0$', '',
      '> [!given]', '> $a = 8$', '', '$f(u) = u^2$', '$\\sqrt{x^2} = x$', root, '',
      '### Calculation', '$k = 7$', '', second, '', 'work here', '', '> [!given]', '> $x \\in \\mathbb{R}$', '', root
    ].join('\n')
    const state = stateOf(doc)
    const items = scoped(mathItems(state), scope)
    const at = doc.indexOf('work here')
    const place = placeOf(state, at, scope)
    expect(noteValuesAt(state, doc.indexOf(second) - 1, scope).get('a')).toBe(8)
    expect(noteValuesAt(state, at, scope)).toEqual(new Map([['g', 10], ['t', 2], ['a', 3]]))
    expect(positiveBefore(items, at, place)).toEqual(['b'])
    expect(problemContext(visibleBefore(items, at, place)).functions).toHaveLength(0)
    expect(checkMath(items).filter(f => f.kind === 'negative')).toMatchObject([{ from: doc.lastIndexOf('x$'), names: ['x'] }])
    expect([...sectionHeadings(state).values()]).toEqual(['Homework', 'Group', 'Calculation'])
  })

  it('keeps conditions and units shared across siblings and resumes public math after exercises', () => {
    const doc = [
      '# Sheet', '> [!given]', '> $x > 0$, $[m] = \\mathrm{kg}$', '', '## Group',
      '$q = 9$', '', first, '', '$[h] = \\mathrm{m}$', '$p = 5$', '',
      second, '', root, '$E = m + h$', '$m = 1\\,\\mathrm{s}$', '',
      '## Next', '$r = 4$', root, '$m = 1\\,\\mathrm{s}$', '', '> [!exercise] Third', '', root, '$m = 1\\,\\mathrm{s}$'
    ].join('\n')
    const state = stateOf(doc)
    const items = scoped(mathItems(state), scope)
    expect(checkMath(items).filter(f => f.kind === 'negative')).toEqual([])
    expect(checkUnits(items).map(f => f.kind)).toEqual(['units-sides', 'units-sides', 'units-sides'])
    const end = noteValuesAt(state, doc.length, scope)
    expect(end.has('p')).toBe(false)
    expect(end.get('r')).toBe(4)
    expect(end.has('q')).toBe(scope === 'file')
  })

  it('starts the next answer with shared values even before its first formula is closed', () => {
    const doc = ['$k = 4$', '', first, '', '$k = 9$', '', second, '', '$$', '2k ='].join('\n')
    const state = stateOf(doc, doc.length)
    expect(evaluateAtCursor(state, scope)?.result).toMatchObject({ kind: 'value', text: ' 8' })
  })

  it('does not expire a shared number while working on a sibling exercise', () => {
    const doc = ['$k = 4$', '', first, '', ...Array(14).fill('$a$'), '', second, '', '$u = 2k = 9$'].join('\n')
    expect(checkMath(scoped(mathItems(stateOf(doc)), scope))).toContainEqual(expect.objectContaining({ kind: 'unequal' }))
  })
})

describe.each(['en', 'zh-CN'])('independent sandbox answers in %s', (lang) => {
  const load = (file: string) => readFileSync(path.join(__dirname, '../../sandbox', lang, file), 'utf8').replace(/\r\n/g, '\n')
  const calculate = (doc: string, target: string) => {
    const pos = doc.indexOf(target)
    expect(pos).toBeGreaterThan(0)
    const state = stateOf(doc, pos + target.length)
    return evaluateAtCursor(state, 'section')?.result
  }

  it('shows the warning only in the second exercise of the manual example', () => {
    const manual = readFileSync(path.join(__dirname, '../../manual', lang, '23-exercises.md'), 'utf8').replace(/\r\n/g, '\n')
    const example = manual.split('```markdown\n').find(block => block.includes('%%has ax%%'))!.split('```')[0]
    const filled = example.replace(' =$', ' = ax$')
    const findings = checkMath(mathItems(stateOf(filled)))
    expect(findings.filter(f => f.kind === 'negative')).toMatchObject([{ from: filled.lastIndexOf('ax$'), names: ['x'] }])
  })

  it('keeps the slope problem visible where the draft result is inserted', () => {
    const doc = load(lang === 'en' ? 'F Workflow tools/21 Scratchpad/Exercises - Scratchpad.md' : 'F 效率工具/21 草稿栏/练习 - 草稿栏.md')
    const at = doc.indexOf('\n## ', doc.indexOf('%%did copy-to-draft%%'))
    const values = noteValuesAt(stateOf(doc), at - 1, 'section')
    expect(values.get('g')).toBe(9.8)
    expect(values.get('h')).toBe(5)
  })

  it('provides the constants and the potential in the exercises which need them', () => {
    const doc = load(lang === 'en' ? 'B Math and plots/07 Formula library and calculation/Exercises - Formula library and calculation.md' : 'B 数学与绘图/07 公式库与计算/练习 - 公式库与计算.md')
    expect(calculate(doc, 'E = \\frac{h c}{\\lambda} =')).toMatchObject({ kind: 'value', text: expect.stringContaining('3.97') })
    const at = doc.lastIndexOf('> [!exercise]')
    const answer = doc.slice(0, at) + '$V(1) \\overset{?}{\\le} E$\n'
    const state = stateOf(answer)
    const visible = visibleBefore(mathItems(state), answer.length, placeOf(state, answer.length))
    expect(problemContext(visible).checks).toMatchObject([{ verdict: 'holds' }])
  })

  it('shares a binomial distribution across the probability and moments exercises', () => {
    const doc = load(lang === 'en' ? 'B Math and plots/27 Probability and statistics/Exercises - Probability and statistics.md' : 'B 数学与绘图/27 概率统计/练习 - 概率统计.md')
    expect(calculate(doc, 'P(X \\le 3) =')).toMatchObject({ kind: 'value', text: expect.stringContaining('0.6496') })
    expect(calculate(doc, 'E[X] =')).toMatchObject({ kind: 'value', text: ' 3' })
    expect(calculate(doc, '\\operatorname{Var}(X) =')).toMatchObject({ kind: 'value', text: ' 2.1' })
  })

  it('shares the mass unit across both unit exercises', () => {
    const doc = load(lang === 'en' ? 'B Math and plots/15 Checking working/Exercises - Checking working.md' : 'B 数学与绘图/15 核对推导/练习 - 核对推导.md')
    const end = doc.indexOf('\n## ', doc.indexOf('%%re /F = m ?a/%%'))
    expect(end).toBeGreaterThan(0)
    const answer = doc.slice(0, end) + '\n$[F] = \\mathrm{J}$, $[a] = \\mathrm{m/s^2}$\n\n$F = m a$'
    const issues = checkUnits(mathItems(stateOf(answer)))
    expect(issues.some(f => f.kind === 'units-terms' && f.from < end)).toBe(true)
    expect(issues.some(f => f.kind === 'units-sides' && f.from > end)).toBe(true)
  })
})
