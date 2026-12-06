import { describe, expect, it } from 'vitest'
import { diagramHtml, isDiagramFence, readDiagram } from '../../src/shared/diagram'
import { DEFAULT_TEX_PROFILES } from '../../src/shared/texProfiles'
import { noteToTex } from '../../src/shared/texExport'

describe('commutative diagrams', () => {
  it('reads cells, arrows and labels as tikz-cd writes them', () => {
    const diagram = readDiagram('A \\arrow[r, "f"] \\arrow[d, "g"\'] & B \\arrow[d, "h"] \\\\\nC \\arrow[r, "k"\', hook] & D')
    expect(diagram.rows).toEqual([
      ['A', 'B'],
      ['C', 'D']
    ])
    expect(diagram.problems).toEqual([])
    expect(diagram.arrows.map((arrow) => [arrow.from, arrow.to, arrow.labels.map((label) => [label.latex, label.swap])])).toEqual([
      [[0, 0], [0, 1], [['f', false]]],
      [[0, 0], [1, 0], [['g', true]]],
      [[0, 1], [1, 1], [['h', false]]],
      [[1, 0], [1, 1], [['k', true]]]
    ])
    expect(diagram.arrows[3].tail).toBe('hook')
    // An empty row between others stays, and an arrow may cross it.
    const across = readDiagram('A \\arrow[dd, "f"] \\\\ \\\\ B')
    expect(across.rows).toEqual([['A'], [''], ['B']])
    expect(across.arrows.map((arrow) => arrow.to)).toEqual([[2, 0]])
  })

  it('reads the styles diagrams use', () => {
    const [onto, dashed, equal, bent, plain] = readDiagram(
      'A \\arrow[r, two heads] \\arrow[r, dashed, "\\exists!" description] \\arrow[d, equal] \\arrow[r, bend left=40] \\ar[r] & B \\\\ C & '
    ).arrows
    expect(onto.head).toBe('two heads')
    expect(dashed.line).toBe('dashed')
    expect(dashed.labels[0]).toMatchObject({ latex: '\\exists!', description: true })
    expect(equal).toMatchObject({ line: 'double', head: 'none', to: [1, 0] })
    expect(bent.bend).toBe(40)
    expect(plain.to).toEqual([0, 1])
  })

  it('takes the environment, settings and labels with commas', () => {
    const diagram = readDiagram('\\begin{tikzcd}[column sep=large]\nG \\arrow[r, "{(a, b)}"] & H\n\\end{tikzcd}')
    expect(diagram.columnSep).toBeGreaterThan(3)
    expect(diagram.arrows[0].labels[0].latex).toBe('{(a, b)}')
  })

  it('says what it cannot draw', () => {
    expect(readDiagram('A \\arrow[r, "f", loop] & B').problems).toEqual(['loop'])
    expect(readDiagram('A \\arrow[rr] & B').problems).toHaveLength(1)
    expect(readDiagram('A \\arrow["f"] & B').problems).toHaveLength(1)
  })

  it('makes a grid of typeset cells for the arrows to be drawn on', () => {
    const html = diagramHtml(readDiagram('A \\arrow[r, "f"] & B'), (latex) => `<i>${latex}</i>`)
    expect(html).toContain('data-cell="0,1"><span class="diagram-node"><i>B</i>')
    expect(html).toContain('data-label="0,0"><i>f</i>')
    expect(isDiagramFence('tikzcd')).toBe(true)
  })

  it('goes to LaTeX as it is written, with tikz-cd', () => {
    const tex = noteToTex('```tikzcd\nA \\arrow[r] & B\n```', DEFAULT_TEX_PROFILES[0], { notePath: 'note.md', files: [], calloutTitle: (kind: string) => kind })
    expect(tex).toContain('\\[\n\\begin{tikzcd}\nA \\arrow[r] & B\n\\end{tikzcd}\n\\]')
    expect(tex).toContain('\\usepackage{tikz-cd}')
  })
})
