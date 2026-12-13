import { describe, expect, it } from 'vitest'
import { DEFAULT_HISTORY_KINDS, historyKindOf, normalizeHistoryKinds } from '../../src/shared/historyKinds'
import { DEFAULT_SETTINGS } from '../../src/shared/settings'

describe('historyKindOf', () => {
  it('tells the kinds of file apart by their names', () => {
    expect(historyKindOf('notes/Lecture 1.md')).toBe('markdown')
    expect(historyKindOf('paper/main.tex')).toBe('latex')
    expect(historyKindOf('refs.bib')).toBe('latex')
    expect(historyKindOf('hw/solve.py')).toBe('code')
    expect(historyKindOf('src/main.CPP')).toBe('code')
    expect(historyKindOf('lab.ipynb')).toBe('notebook')
    expect(historyKindOf('board.excalidraw')).toBe('drawing')
    expect(historyKindOf('Drawing 2026.excalidraw.md')).toBe('drawing')
    expect(historyKindOf('benzene.ket')).toBe('structure')
    expect(historyKindOf('aspirin.cdxml')).toBe('structure')
    expect(historyKindOf('data.csv')).toBe('text')
    expect(historyKindOf('README')).toBe('text')
    expect(historyKindOf('.gitignore')).toBe('text')
  })
})

describe('normalizeHistoryKinds', () => {
  it('keeps known kinds once, in their order, and falls back for anything that is not a list', () => {
    expect(normalizeHistoryKinds(['code', 'markdown', 'code', 'pictures'], DEFAULT_HISTORY_KINDS)).toEqual(['markdown', 'code'])
    expect(normalizeHistoryKinds([], DEFAULT_HISTORY_KINDS)).toEqual([])
    expect(normalizeHistoryKinds('markdown', DEFAULT_HISTORY_KINDS)).toEqual(['markdown'])
  })

  it('keeps only notes and saves by hand unless the user picks otherwise', () => {
    expect(DEFAULT_SETTINGS.historyKinds).toEqual(['markdown'])
    expect(DEFAULT_SETTINGS.autoSave).toBe(false)
  })
})
