import { describe, expect, it } from 'vitest'
import { cheatSheet, readTemplate } from '../../src/renderer/src/editor/snippets/cheatSheet'
import { DEFAULT_SNIPPETS } from '../../src/renderer/src/editor/snippets/defaults'

describe('the snippet list', () => {
  it('reads templates as they expand', () => {
    expect(readTemplate('\\frac{$0}{$1}$2')).toBe('\\frac{□}{□}')
    expect(readTemplate('^{2}')).toBe('^{2}')
    expect(readTemplate('\\int_{${0:0}}^{${1:1}} $2 \\, d${3:x} $4')).toBe('\\int_{0}^{1} □ \\, dx')
    expect(readTemplate('\\sqrt{ ${VISUAL} }')).toBe('\\sqrt{ □ }')
  })

  it('lists every snippet a person types, with examples for patterns', () => {
    const entries = cheatSheet(DEFAULT_SNIPPETS)
    const find = (trigger: string) => entries.find((entry) => entry.trigger === trigger)
    expect(find('sr')).toMatchObject({ result: '^{2}', math: true, auto: true, places: ['math'] })
    expect(find('xhat')).toMatchObject({ result: '\\hat{x}' })
    expect(find('x2')).toMatchObject({ result: 'x_{2}' })
    expect(find('iden3')?.result).toContain('1 & 0 & 0')
    expect(find('pmat')?.places).toEqual(['block', 'inline'])
    expect(find('mk')).toMatchObject({ math: false, places: ['text'] })
    expect(find('U')).toMatchObject({ visual: true, auto: false })
    expect(find('par')).toMatchObject({ auto: false })
    // Patterns that only tidy up are not listed.
    expect(entries.some((entry) => entry.trigger.includes('psi lon'))).toBe(false)
    expect(entries.length).toBeGreaterThan(120)
    expect(new Set(entries.map((entry) => `${entry.trigger}/${entry.auto}`)).size).toBe(entries.length)
  })
})
