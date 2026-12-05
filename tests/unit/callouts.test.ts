import { describe, expect, it, vi } from 'vitest'

// The titles come from the interface's translations, which need a window.
vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { t: createTranslator('en') }
})

const { defaultTitle, parseCallout } = await import('../../src/renderer/src/editor/callouts')

describe('callouts', () => {
  it('reads the kind and the title from the first line of a quote', () => {
    expect(parseCallout('> [!tip] Draw the forces first')).toEqual({
      kind: 'tip',
      title: 'Draw the forces first',
      markFrom: 2,
      titleFrom: 9,
      fold: null
    })
    expect(parseCallout('> [!Theorem]')).toMatchObject({ kind: 'theorem', title: '' })
    expect(parseCallout('>[!note]   spaced  ')).toMatchObject({ kind: 'note', title: 'spaced' })
  })

  it('accepts the fold marks and the extra settings of Obsidian', () => {
    expect(parseCallout('> [!faq]- Folded')).toMatchObject({ kind: 'faq', title: 'Folded', fold: '-' })
    expect(parseCallout('> [!faq]+ Open')).toMatchObject({ kind: 'faq', title: 'Open', fold: '+' })
    expect(parseCallout('> [!note|wide] Wide')).toMatchObject({ kind: 'note', title: 'Wide' })
  })

  it('leaves ordinary quotes alone', () => {
    expect(parseCallout('> just a quote')).toBeNull()
    expect(parseCallout('> see [!note] later')).toBeNull()
    expect(parseCallout('> [note] no mark')).toBeNull()
    expect(parseCallout('[!note] not a quote')).toBeNull()
  })

  it('names a callout after its kind when it has no title', () => {
    expect(defaultTitle('theorem')).toBe('Theorem')
    expect(defaultTitle('tldr')).toBe('TL;DR')
    expect(defaultTitle('my-own')).toBe('My-own')
  })
})
