import { describe, expect, it } from 'vitest'
import {
  calloutKinds,
  endsWithQed,
  calloutsFromCalloutManager,
  colorFromRgb,
  iconForLucide,
  normalizeCustomCallouts
} from '../../src/shared/calloutTypes'

describe('kinds of callout', () => {
  it("reads Callout Manager's custom kinds and changes", () => {
    const data = {
      callouts: {
        custom: ['theorem', 'lemma', 'bad name'],
        settings: {
          theorem: [{ changes: { icon: 'lucide-book-marked', color: '125, 103, 233' } }],
          lemma: [{ changes: { icon: 'lucide-book', color: '106, 251, 157' } }],
          note: [{ changes: { color: '255, 0, 0' } }]
        }
      }
    }
    expect(calloutsFromCalloutManager(data)).toEqual([
      { id: 'theorem', color: '#7d67e9', icon: 'bookMarked' },
      { id: 'lemma', color: '#6afb9d', icon: 'book' },
      { id: 'note', color: '#ff0000', icon: 'pencil' }
    ])
    expect(calloutsFromCalloutManager(null)).toEqual([])
    expect(calloutsFromCalloutManager({ callouts: 'x' })).toEqual([])
  })

  it('maps Lucide icons and colors', () => {
    expect(iconForLucide('lucide-lightbulb')).toBe('lightbulb')
    expect(iconForLucide('lucide-alert-triangle')).toBe('warning')
    expect(iconForLucide('lucide-something-else')).toBe('pencil')
    expect(colorFromRgb('1, 2, 300')).toBeNull()
  })

  it('keeps valid kinds of the user, one per name, the later winning in layers', () => {
    expect(
      normalizeCustomCallouts([
        { id: 'Claim', color: '#ABCDEF', icon: 'star' },
        { id: 'claim', color: 'red' },
        { id: 'x]y' },
        { id: 'law', color: 'pink', icon: 'nope' }
      ])
    ).toEqual([
      { id: 'claim', color: '#abcdef', icon: 'star' },
      { id: 'law', color: 'blue', icon: 'pencil' }
    ])
    const kinds = calloutKinds([{ id: 'theorem', color: '#111111', icon: 'book' }], [{ id: 'theorem', color: 'red', icon: 'star' }])
    expect(kinds.get('theorem')).toEqual({ color: 'red', icon: 'star' })
    expect(kinds.get('note')).toEqual({ color: 'blue', icon: 'pencil' })
  })

  it('sees a proof that already ends with its own mark', () => {
    expect(endsWithQed('> So $x = 1$. $\\blacksquare$')).toBe(true)
    expect(endsWithQed('> which proves it. ∎\n> ')).toBe(true)
    expect(endsWithQed('> $$\n> x = 1 \\qquad \\square\n> $$')).toBe(true)
    expect(endsWithQed('> \\qed')).toBe(true)
    expect(endsWithQed('> So $x = 1$.')).toBe(false)
    expect(endsWithQed('> $\\square$ is a square, and so on.')).toBe(false)
  })
})
