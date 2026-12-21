import { GFM, parser as baseParser } from '@lezer/markdown'
import { describe, expect, it } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { mathTables } from '../../src/renderer/src/editor/mathTables'
import { wikiLinkSyntax } from '../../src/renderer/src/editor/wikiLinkSyntax'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import { findWikiLinks } from '../../src/shared/links'
import { cellBars, keptBars } from '../../src/shared/tableRows'

const editorParser = baseParser.configure(GFM).configure([mathSyntax, wikiLinkSyntax, mathTables])

/** The cells of each row of the tables in `doc`, as the editor reads them. */
function editorCells(doc: string): string[][] {
  const rows: string[][] = []
  editorParser.parse(doc).iterate({
    enter(node) {
      if (node.name === 'TableHeader' || node.name === 'TableRow') rows.push([])
      if (node.name === 'TableCell') rows[rows.length - 1].push(doc.slice(node.from, node.to))
    }
  })
  return rows
}

const render = (text: string): string =>
  renderNote(text, {
    notePath: 'note.md',
    files: ['note.md', 'other.md'],
    calloutLook: () => ({ color: '#000', icon: '' }),
    calloutTitle: (kind: string) => kind
  } as never)

const table = [
  '| 名称 | 公式 |',
  '| --- | --- |',
  '| 绝对值 | $|x|$ |',
  '| 范数 | $\\|v\\| = \\sqrt{v \\cdot v}$ |',
  '| 集合 | $\\{x \\mid |x| < 1\\}$ |',
  '| 行内 $$|a|$$ | [[other|别名]] |',
  '| 价格 | $5 | $10 |'
].join('\n')

describe('cellBars', () => {
  it('keeps bars inside math and wiki links in their cell', () => {
    expect(cellBars('| a | $|x|$ |')).toEqual([0, 4, 12])
    expect(keptBars('| a | $|x|$ |')).toEqual([7, 9])
    expect(cellBars('| [[note|alias]] | b |')).toEqual([0, 17, 21])
  })

  it('divides at bars in code and in text, as GitHub does, but not escaped ones', () => {
    expect(cellBars('| `a|b` | c |')).toEqual([0, 4, 8, 12])
    expect(cellBars('| a \\| b | c |')).toEqual([0, 9, 13])
    // Dollars that open no math leave the bars alone.
    expect(cellBars('| $5 | $10 |')).toEqual([0, 5, 11])
    expect(cellBars('| $5 | $|x|$ |')).toEqual([0, 5, 13])
    expect(cellBars('| $ | $ |')).toEqual([0, 4, 8])
  })
})

describe('math in tables', () => {
  it('reads the cells in the editor', () => {
    expect(editorCells(table)).toEqual([
      ['名称', '公式'],
      ['绝对值', '$|x|$'],
      ['范数', '$\\|v\\| = \\sqrt{v \\cdot v}$'],
      ['集合', '$\\{x \\mid |x| < 1\\}$'],
      ['行内 $$|a|$$', '[[other|别名]]'],
      ['价格', '$5', '$10']
    ])
    const names: string[] = []
    editorParser.parse(table).iterate({ enter: (node) => void names.push(node.name) })
    expect(names.filter((name) => name === 'InlineMath')).toHaveLength(4)
    expect(names).toContain('WikiLinkAlias')
  })

  it('renders the formulas whole, with the bars and backslashes they have', () => {
    const html = render(table)
    const rows = html.match(/<tr>[\s\S]*?<\/tr>/g) ?? []
    expect(rows).toHaveLength(6)
    for (const row of rows.slice(0, 5)) expect(row.match(/<t[dh]/g)).toHaveLength(2)
    expect(html).not.toContain('katex-error')
    // `\|` stays a double bar.
    expect(html).toContain('∥')
    expect(html.match(/∥/g)).toHaveLength(2)
    expect(html).toContain('别名')
    expect(html).not.toContain('')
  })

  it('reads a header with math as a table', () => {
    expect(render('| $|x|$ | b |\n| --- | --- |\n| 1 | 2 |')).toContain('<table>')
    expect(editorCells('| $|x|$ | b |\n| --- | --- |\n| 1 | 2 |')).toHaveLength(2)
  })

  it('leaves math outside tables as it was', () => {
    expect(render('$|x|$ and `a|b`')).toContain('<code>a|b</code>')
    expect(render('```\n$a|b$\n```')).toContain('$a|b$')
  })
})

describe('wiki links with an escaped bar', () => {
  it('reads the target and alias', () => {
    const [link] = findWikiLinks('| [[other\\|别名]] |')
    expect(link.target).toBe('other')
    expect(link.alias).toBe('别名')
  })
})

describe('math in tables, exported to LaTeX', () => {
  it('keeps each formula in its cell', async () => {
    const { noteToTex } = await import('../../src/shared/texExport')
    const { DEFAULT_TEX_PROFILES } = await import('../../src/shared/texProfiles')
    const tex = noteToTex(
      '| a | b |\n| --- | --- |\n| $|x|$ | $\\|v\\|$ |',
      { ...DEFAULT_TEX_PROFILES[0], standalone: false },
      { notePath: 'note.md', files: ['note.md'], calloutTitle: (kind: string) => kind }
    )
    expect(tex).toContain('$|x|$ & $\\|v\\|$')
  })
})
