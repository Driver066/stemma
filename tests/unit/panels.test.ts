import { describe, expect, it } from 'vitest'
import { tabsThatFit } from '../../src/renderer/src/panels/tabLayout'
import {
  ALL_PANELS,
  DEFAULT_PANEL_LAYOUT,
  movePanel,
  normalizePanelLayout,
  panelKind,
  sameLayout,
  setPanelHidden,
  shownPanels,
  sideOf
} from '../../src/shared/panels'
import { DEFAULT_SETTINGS, normalizeSettings } from '../../src/shared/settings'

describe('the default arrangement of the side bars', () => {
  it('keeps the panels that find the way on the left and the rest on the right', () => {
    expect(DEFAULT_PANEL_LAYOUT.left).toEqual(['files', 'outline', 'links'])
    expect(DEFAULT_PANEL_LAYOUT.right).toEqual([
      'formulas',
      'constants',
      'chemistry',
      'functions',
      'variables',
      'problems',
      'timer',
      'tasks',
      'web',
      'samples',
      'cards',
      'tablet',
      'draft-plot',
      'draft-calculator',
      'draft-chemistry',
      'draft-code',
      'draft-markdown',
      'draft-drawing'
    ])
    expect(DEFAULT_PANEL_LAYOUT.hidden).toEqual([])
    expect([...DEFAULT_PANEL_LAYOUT.left, ...DEFAULT_PANEL_LAYOUT.right].sort()).toEqual([...ALL_PANELS].sort())
  })

  it('tells the kinds apart', () => {
    expect(panelKind('outline')).toBe('navigation')
    expect(panelKind('constants')).toBe('resource')
    expect(panelKind('tablet')).toBe('resource')
    expect(panelKind('draft-chemistry')).toBe('draft')
  })

  it('is what settings without an arrangement get', () => {
    expect(normalizeSettings({}).panelLayout).toEqual(DEFAULT_PANEL_LAYOUT)
    expect(DEFAULT_SETTINGS.panelLayout).toEqual(DEFAULT_PANEL_LAYOUT)
  })
})

describe('fitting sidebar tabs on one line', () => {
  it('reserves the last slot for the list only when the whole row cannot fit', () => {
    const panels = ['files', 'outline', 'links'] as const
    expect(tabsThatFit([], 100)).toBe(0)
    expect(tabsThatFit(panels, 19)).toBe(0)
    expect(tabsThatFit(panels, 38)).toBe(1)
    expect(tabsThatFit(panels, 56.9)).toBe(1)
    expect(tabsThatFit(panels, 57)).toBe(3)
  })

  it('counts dividers between visible kinds, including repeated changes of kind', () => {
    const panels = ['files', 'constants', 'outline', 'draft-code'] as const
    expect(tabsThatFit(panels, 63)).toBe(1)
    expect(tabsThatFit(panels, 64)).toBe(2)
    expect(tabsThatFit(panels, 90)).toBe(3)
    expect(tabsThatFit(panels, 97)).toBe(4)
  })
})

describe('reading an arrangement', () => {
  it('drops unknown and repeated panels, and puts missing ones on their usual side', () => {
    const layout = normalizePanelLayout({
      left: ['files', 'formulas', 'nonsense', 'files'],
      right: ['draft-code', 'formulas', 'links'],
      hidden: ['links', 'what']
    })
    // A missing panel goes after the last of its kind on its side, or at the end.
    expect(layout.left).toEqual(['files', 'outline', 'formulas'])
    expect(layout.right).toEqual([
      'draft-code',
      'draft-plot',
      'draft-calculator',
      'draft-chemistry',
      'draft-markdown',
      'draft-drawing',
      'links',
      'constants',
      'chemistry',
      'functions',
      'variables',
      'problems',
      'timer',
      'tasks',
      'web',
      'samples',
      'cards',
      'tablet'
    ])
    expect(layout.hidden).toEqual(['links'])
  })

  it('puts a new resource after the other resources, not among the drafts', () => {
    // As saved before the variables and problems panels were there.
    const layout = normalizePanelLayout({
      left: ['files', 'outline', 'links'],
      right: ['formulas', 'constants', 'chemistry', 'functions', 'draft-plot', 'draft-calculator', 'draft-chemistry', 'draft-code', 'draft-markdown', 'draft-drawing'],
      hidden: []
    })
    expect(layout).toEqual(DEFAULT_PANEL_LAYOUT)
  })

  it('falls back to the default for anything that is not an arrangement', () => {
    expect(normalizePanelLayout(null)).toEqual(DEFAULT_PANEL_LAYOUT)
    expect(normalizePanelLayout('left')).toEqual(DEFAULT_PANEL_LAYOUT)
    expect(normalizeSettings({ panelLayout: 7 }).panelLayout).toEqual(DEFAULT_PANEL_LAYOUT)
  })

  it('keeps an arrangement that is already valid', () => {
    const layout = movePanel(DEFAULT_PANEL_LAYOUT, 'functions', 'left', 0)
    expect(normalizePanelLayout(JSON.parse(JSON.stringify(layout)))).toEqual(layout)
  })
})

describe('changing an arrangement', () => {
  it('moves a panel to the other bar, before another or at the end', () => {
    const moved = movePanel(DEFAULT_PANEL_LAYOUT, 'formulas', 'left', 1)
    expect(moved.left).toEqual(['files', 'formulas', 'outline', 'links'])
    expect(moved.right[0]).toBe('constants')
    expect(sideOf(moved, 'formulas')).toBe('left')
    const atEnd = movePanel(DEFAULT_PANEL_LAYOUT, 'draft-code', 'left')
    expect(atEnd.left).toEqual(['files', 'outline', 'links', 'draft-code'])
    expect(atEnd.right).not.toContain('draft-code')
  })

  it('reorders a panel within its bar', () => {
    const later = movePanel(DEFAULT_PANEL_LAYOUT, 'files', 'left', 2)
    expect(later.left).toEqual(['outline', 'files', 'links'])
    const earlier = movePanel(DEFAULT_PANEL_LAYOUT, 'links', 'left', 0)
    expect(earlier.left).toEqual(['links', 'files', 'outline'])
    expect(movePanel(DEFAULT_PANEL_LAYOUT, 'outline', 'left', 1)).toEqual(DEFAULT_PANEL_LAYOUT)
  })

  it('hides a panel where it is, and shows it there again', () => {
    const hidden = setPanelHidden(DEFAULT_PANEL_LAYOUT, 'constants', true)
    expect(shownPanels(hidden, 'right')).not.toContain('constants')
    expect(hidden.right).toContain('constants')
    expect(sameLayout(setPanelHidden(hidden, 'constants', false), DEFAULT_PANEL_LAYOUT)).toBe(true)
    // Moving a hidden panel shows it.
    expect(movePanel(hidden, 'constants', 'left').hidden).toEqual([])
  })

  it('leaves the arrangement it was given as it was', () => {
    const before = JSON.stringify(DEFAULT_PANEL_LAYOUT)
    movePanel(DEFAULT_PANEL_LAYOUT, 'files', 'right', 0)
    setPanelHidden(DEFAULT_PANEL_LAYOUT, 'files', true)
    expect(JSON.stringify(DEFAULT_PANEL_LAYOUT)).toBe(before)
  })
})
