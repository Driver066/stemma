import { describe, expect, it, vi } from 'vitest'

// The messages are translated by the renderer, which learns its language from the preload.
vi.stubGlobal('window', { stemma: { locale: 'en', onLocaleChange: () => undefined } })
const { diagnosticOf } = await import('../../src/renderer/src/editor/stepCheck')

describe('step check messages', () => {
  it('names symbols as they read, not as their source', () => {
    const unequal = diagnosticOf({
      kind: 'unequal',
      from: 0,
      to: 1,
      approx: false,
      sample: { values: [['v _ { 0 }', 0.839], ['\\theta', 0.33]], left: 0.149, right: 0.079 }
    })
    expect(unequal.message).toBe('The two sides of this step are not equal. At v₀ = 0.839, θ = 0.33, the left side is 0.149 and the right side 0.079.')
    const negative = diagnosticOf({ kind: 'negative', from: 0, to: 1, names: ['v _ { 0 }'], section: 0 })
    expect(negative.message).toBe('This step only holds when v₀ is positive.')
  })
})
