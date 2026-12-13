import { describe, expect, it } from 'vitest'
import {
  barChoice,
  barChoices,
  barItems,
  currentLayout,
  defaultLayout,
  entryIcon,
  isDefaultLayout,
  itemId,
  movedItem,
  normalizeLayouts,
  SEPARATOR_ID,
  shortName,
  withoutItem
} from '../../src/shared/formatBarLayout'
import { formatEntry, LATEX_BAR, MARKDOWN_BAR } from '../../src/shared/formatting'

describe('the layouts of the format bar', () => {
  it('gives every button of the bars an id of its own', () => {
    for (const bar of [MARKDOWN_BAR, LATEX_BAR]) {
      const ids = bar.filter((item) => item.kind !== 'separator').map(itemId)
      expect(new Set(ids).size).toBe(ids.length)
    }
  })

  it('shows the bar as it comes without a layout of its own', () => {
    expect(barItems('markdown', null)).toBe(MARKDOWN_BAR)
    expect(currentLayout('latex', null)).toEqual(defaultLayout('latex'))
    expect(isDefaultLayout('markdown', defaultLayout('markdown'))).toBe(true)
  })

  it('offers every button of the bar and every aid of its lists, once each', () => {
    const ids = barChoices('markdown').map((choice) => choice.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids).toContain('md.bold')
    expect(ids).toContain('group.greek')
    expect(ids).toContain('math.greek.alpha')
    expect(ids).toContain('md.h2')
    expect(ids).toContain('md.color.red')
    expect(barChoice('markdown', 'math.greek.alpha')?.from?.en).toBe('Greek Letters')
    // LaTeX has its own aids, not the note's.
    expect(barChoice('latex', 'md.bold')).toBeUndefined()
    expect(barChoice('latex', 'tex.figure')).toBeDefined()
  })

  it('leaves out unknown ids, a button twice and lines at the ends or side by side', () => {
    const items = barItems('markdown', [SEPARATOR_ID, 'md.bold', 'nothing', SEPARATOR_ID, SEPARATOR_ID, 'md.bold', 'math.greek.alpha', SEPARATOR_ID])
    expect(items.map(itemId)).toEqual(['md.bold', SEPARATOR_ID, 'math.greek.alpha'])
    // The settings keep a line at an end, so that one just added shows.
    expect(currentLayout('markdown', ['md.bold', SEPARATOR_ID, SEPARATOR_ID, 'nothing'])).toEqual(['md.bold', SEPARATOR_ID])
    expect(isDefaultLayout('markdown', ['md.bold'])).toBe(false)
  })

  it('moves and takes off buttons', () => {
    expect(movedItem(['a', 'b', 'c'], 0, 2)).toEqual(['b', 'c', 'a'])
    expect(movedItem(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
    expect(movedItem(['a', 'b', 'c'], 1, 1)).toEqual(['a', 'b', 'c'])
    expect(withoutItem(['a', 'b', 'c'], 1)).toEqual(['a', 'c'])
  })

  it('reads layouts from the settings file with care', () => {
    expect(normalizeLayouts(undefined)).toEqual({ markdown: null, latex: null })
    expect(normalizeLayouts({ markdown: ['md.bold', 3, '', '|'], latex: 'no' })).toEqual({ markdown: ['md.bold', '|'], latex: null })
  })
})

describe('the buttons of aids of a list', () => {
  it('look like what they write', () => {
    expect(entryIcon('md.bold')).toEqual({ icon: 'bold' })
    expect(entryIcon('math.greek.alpha')).toEqual({ text: 'α', style: 'serif' })
    expect(entryIcon('md.h2')).toEqual({ text: 'H2', style: 'bold' })
    expect(entryIcon('md.color.red')).toEqual({ swatch: 'red' })
    expect(entryIcon('math.symbol.leq')).toEqual({ math: '\\leq' })
    expect(entryIcon('chem.arrow')).toEqual({ math: '\\ce{->}' })
    expect(entryIcon('tex.figure')).toEqual({ short: true })
  })

  it('have a picture or a name for every aid offered', () => {
    for (const kind of ['markdown', 'latex'] as const) {
      for (const choice of barChoices(kind)) {
        if (choice.item.kind === 'button') expect(formatEntry(choice.item.entry)).toBeDefined()
      }
    }
  })

  it('shorten names that have no picture', () => {
    expect(shortName('Figure')).toBe('Fig')
    expect(shortName('C++ Code Block')).toBe('C++')
    expect(shortName('定理环境')).toBe('定理')
  })
})
