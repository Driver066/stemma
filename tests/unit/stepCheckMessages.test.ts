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
    expect(negative.message).toBe('This step can fail when v₀ is negative.')
  })
})

it('compares exact numbers without a blank substitution or identical rounded values', () => {
  const mark = diagnosticOf({kind:'unequal',from:0,to:1,approx:false,sample:null,arithmetic:['0.3','0.4']})
  expect(mark.message).toContain('The left side is 0.3 and the right side is 0.4.')
  expect(mark.example).toMatchObject({left:'0.3',right:'0.4'})
  const close = diagnosticOf({kind:'unequal',from:0,to:1,approx:false,sample:{values:[],left:1.2345,right:1.2346}})
  expect(close.message).toContain('1.2345 and the right side is 1.2346')
})
