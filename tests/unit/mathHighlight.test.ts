import { describe, expect, it } from 'vitest'
import { texTokens } from '../../src/renderer/src/editor/mathHighlight'

function show(source: string): string[] {
  return texTokens(source).map((token) => `${token.token}:${source.slice(token.from, token.to)}`)
}

describe('the parts of a formula', () => {
  it('tells commands, groups, scripts and numbers apart', () => {
    expect(show('\\frac{a_1}{2^{n}}')).toEqual([
      'command:\\frac',
      'brace:{',
      'script:_',
      'number:1',
      'brace:}',
      'brace:{',
      'number:2',
      'script:^',
      'brace:{',
      'brace:}',
      'brace:}'
    ])
  })

  it('marks environments, the separators of a matrix, and comments', () => {
    expect(show('\\begin{pmatrix} a & b \\\\ c \\end{pmatrix} % note')).toEqual([
      'command:\\begin',
      'brace:{',
      'environment:pmatrix',
      'brace:}',
      'separator:&',
      'separator:\\\\',
      'command:\\end',
      'brace:{',
      'environment:pmatrix',
      'brace:}',
      'comment:% note'
    ])
  })

  it('keeps escaped braces and spacing commands whole', () => {
    expect(show('\\{x\\} \\, \\left( y \\right) 3.14')).toEqual([
      'brace:\\{',
      'brace:\\}',
      'command:\\,',
      'command:\\left',
      'brace:(',
      'command:\\right',
      'brace:)',
      'number:3.14'
    ])
  })
})
