import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorSelection, EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { evaluateAtCursor } from '../../src/renderer/src/formulas/insert'

/** What Work Out Result's numbers write at `‸` of `doc`, or why they cannot. */
function workedOut(doc: string): string {
  const head = doc.indexOf('‸')
  const state = EditorState.create({
    doc: doc.replace('‸', ''),
    selection: EditorSelection.cursor(head),
    extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] })
  })
  const found = evaluateAtCursor(state, 'section')
  if (!found) return 'not in math'
  const { result } = found
  if (result.kind === 'value' || result.kind === 'solved') return result.text.trim()
  if (result.kind === 'failure' && result.reason === 'probability') return result.problem.failure
  return result.kind === 'failure' ? result.reason : result.kind
}

describe('Work Out Result with distributions', () => {
  it('works out a probability of a variable the note gives a distribution', () => {
    expect(workedOut('Let $Z \\sim N(0, 1)$. Then $P(-1.96 \\le Z \\le 1.96) = ‸$')).toBe('0.95')
    expect(workedOut('$X \\sim \\operatorname{Bin}(10, 0.3)$\n\n$\\mathbb{P}(X \\le 3) = ‸$')).toBe('0.6496')
    expect(workedOut('$X \\sim \\operatorname{Bin}(10, 0.3)$\n\n$1 - P(X \\le 3) = ‸$')).toBe('0.3504')
    expect(workedOut('$X \\sim \\operatorname{Pois}(4), \\quad P(X = 2) = ‸$')).toBe('0.1465')
    expect(workedOut('$T \\sim t_{5}$, $P(|T| > 2.571) = ‸$')).toBe('0.04997')
    expect(workedOut('$X \\sim \\operatorname{Bin}(10, 0.3)$, $P(|X| = -1) = ‸$')).toBe('0')
  })

  it('reads the parameters from values the note gives', () => {
    const note = '$\\mu = 100, \\quad \\sigma = 15$\n\n$X \\sim N(\\mu, \\sigma^2)$\n\n'
    expect(workedOut(`${note}$P(X > 130) = ‸$`)).toBe('0.02275')
    expect(workedOut(`${note}$P(|X - \\mu| < 15) = ‸$`)).toBe('0.6827')
    expect(workedOut(`${note}$\\operatorname{Var}(X) = ‸$`)).toBe('225')
    expect(workedOut(`${note}$E[X^2] = ‸$`)).toBe('10225')
    expect(workedOut('$X \\sim \\operatorname{Bin}(10, 0.3)$\n\n$E[X] = ‸$')).toBe('3')
    expect(workedOut('$X \\sim \\operatorname{Bin}(10, 0.3)$\n\n$E[X] =$，$\\operatorname{Var}(X) = ‸$')).toBe('2.1')
  })

  it('works out a conditional probability of one variable', () => {
    expect(workedOut('$X \\sim \\operatorname{Exp}(2)$, $P(X > 3 \\mid X > 1) = ‸$')).toBe(workedOut('$X \\sim \\operatorname{Exp}(2)$, $P(X > 2) = ‸$'))
  })

  it('solves for a bound', () => {
    expect(workedOut('$Z \\sim N(0, 1)$\n\n$P(Z > z) = 0.025 \\implies z = ‸$')).toBe('1.96')
    expect(workedOut('$Y \\sim \\chi^2_{4}$\n\n$P(Y \\le c) = 0.95 \\implies c = ‸$')).toBe('9.488')
    // Far from 0, where probabilities near 0 are all the same.
    expect(workedOut('$X \\sim N(100, 1)$\n\n$P(X \\le c) = 0.95 \\implies c = ‸$')).toBe('101.6')
    expect(workedOut('$Z \\sim N(0, 1)$\n\n$P(Z \\le c + 100) = 0.95 \\implies c = ‸$')).toBe('-98.36')
    // Not the jump at c = 0.
    expect(workedOut('$X \\sim N(0, 1)$\n\n$P(X < 1/c) = 0.75 \\implies c = ‸$')).toBe('1.483')
  })

  it('has the standard normal and distribution functions', () => {
    expect(workedOut('$\\Phi(1.96) = ‸$')).toBe('0.975')
    expect(workedOut('$\\Phi^{-1}(0.975) = ‸$')).toBe('1.96')
    expect(workedOut('$X \\sim \\operatorname{Exp}(1)$, $F_X(1) = ‸$')).toBe('0.6321')
  })

  it('says when the variable has no distribution, or its parameters no value', () => {
    expect(workedOut('$X \\sim N(0, 1)$, $P(X < c \\mid X < 1) = ‸$')).not.toBe('0')
    expect(workedOut('$Y \\sim N(0, 1)$, $P(X \\le 1) = ‸$')).toBe('no-distribution')
    expect(workedOut('$X \\sim N(\\mu, 1)$, $P(X \\le 1) = ‸$')).toBe('missing')
    expect(workedOut('$X \\sim N(0, -1)$, $P(X \\le 1) = ‸$')).toBe('parameters')
  })

  it('leaves alone what is no probability', () => {
    // E of what has no distribution, as an energy.
    expect(workedOut('$E = 3$, $2E = ‸$')).toBe('6')
    // P a function the note defines.
    expect(workedOut('$P(V) = \\frac{2}{V}$, $X \\sim N(0, 1)$, $P(4) = ‸$')).not.toBe('no-distribution')
    // A density the note defines itself.
    expect(workedOut('$X \\sim N(0, 1)$, $f_X(t) = t^2$\n\n$f_X(2) = ‸$')).toBe('4')
  })
})
