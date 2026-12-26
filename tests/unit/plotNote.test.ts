import { markdown, markdownLanguage } from '@codemirror/lang-markdown'
import { EditorState } from '@codemirror/state'
import { describe, expect, it, vi } from 'vitest'
import { mathSyntax } from '../../src/renderer/src/editor/mathSyntax'
import { obsidianSyntax } from '../../src/renderer/src/editor/obsidianSyntax'
import { noteValuesAt } from '../../src/renderer/src/editor/noteMath'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import { plotSourceFromMath } from '../../src/shared/plot/fromMath'
import { readPlot } from '../../src/shared/plot/read'

vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { t: createTranslator('en') }
})
vi.mock('../../src/renderer/src/settings', async () => {
  const { DEFAULT_SETTINGS } = await import('../../src/shared/settings')
  return { getSettings: () => DEFAULT_SETTINGS }
})

const { plotBlocks } = await import('../../src/renderer/src/editor/plotPreview')
const { notePlotValues } = await import('../../src/renderer/src/print/plotValues')

function stateOf(doc: string): EditorState {
  return EditorState.create({ doc, extensions: markdown({ base: markdownLanguage, extensions: [mathSyntax, obsidianSyntax] }) })
}

describe('a plot block and the values of its note', () => {
  it('uses the values it is given for symbols it has none for', () => {
    const spec = readPlot('y = g t^2 / 2\nt \\in [0, 3]', new Map([['g', 9.8], ['m', 2]]))
    expect(spec.problems).toEqual([])
    expect(spec.params).toEqual([])
    expect(spec.fromNote).toEqual([{ name: 'g', value: 9.8 }])
  })

  it('lets a value in the block win over the note', () => {
    const spec = readPlot('y = a x + b\na = 2', new Map([['a', 7], ['b', 1]]))
    expect(spec.fromNote).toEqual([{ name: 'b', value: 1 }])
    expect(spec.params.map((param) => [param.name, param.value])).toEqual([['a', 2]])
  })

  it('leaves the variables of a phase portrait to run over the plane', () => {
    const spec = readPlot('\\dot x = v\n\\dot v = -k x', new Map([['v', 3], ['k', 2]]))
    expect(spec.fromNote).toEqual([{ name: 'k', value: 2 }])
  })

  it('makes sliders only for what the note gave no value', () => {
    expect(plotSourceFromMath('v = v_0 - g t', new Map([['g', 9.8]]))).toBe('v = v_0 - g t\nv_{0} = 1\nt \\in [0, 10]')
  })

  it('takes the values of its own section, or of the whole note', () => {
    const doc = '# A\n$g = 9.8$\n# B\n$k = 3$\n\n```plot\ny = g k x\n```\n'
    const at = doc.indexOf('```plot')
    expect([...noteValuesAt(stateOf(doc), at, 'section').keys()]).toEqual(['k'])
    expect([...noteValuesAt(stateOf(doc), at, 'file').keys()].sort()).toEqual(['g', 'k'])
  })

  it('is found in quotes and lists, without what they put before its lines', () => {
    const doc = '$a = 2$\n\n> [!note]\n> ```plot\n> y = a x\n> ```\n\n- item\n  ```plot\n  y = x^2\n  ```\n'
    const blocks = plotBlocks(stateOf(doc), 'section')
    expect(blocks.map((block) => block.source)).toEqual(['y = a x', 'y = x^2'])
    expect(blocks.map((block) => block.prefix)).toEqual(['> ', '  '])
    expect(blocks[0].known.get('a')).toBe(2)
  })

  it('exports plots and their values beyond the initial Markdown parse', async () => {
    const doc = 'An earlier paragraph.\n\n'.repeat(800) + '$g = 9.8$\n\n```plot\ny = g x^2 / 2\n```\n'
    const blocks = await notePlotValues(doc, 'section')
    expect(blocks).toEqual([{ source: 'y = g x^2 / 2', known: new Map([['g', 9.8]]) }])
  })

  it('prints the values it took from the note in its legend', () => {
    const context = {
      notePath: 'a.md',
      files: [],
      calloutLook: () => ({ color: 'blue', icon: '' }),
      calloutTitle: () => '',
      plotValues: () => new Map([['g', 9.8]])
    }
    const html = renderNote('```plot\ny = g x\n```', context)
    expect(html).toContain('class="plot-legend-param"')
    expect(html).toContain('9.8')
  })
})
