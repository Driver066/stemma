import { describe, expect, it, vi } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { advanceSlider, sliderValue, writtenValue } from '../../src/renderer/src/editor/plotSliders'

vi.mock('../../src/renderer/src/i18n', async () => {
  const { createTranslator } = await import('../../src/shared/i18n')
  return { t: createTranslator('en') }
})

describe('plot slider values', () => {
  it('keeps exact values off the drag steps and writes ordinary decimals even at small or large scales', () => {
    for (const value of [0.01, 1.234567891234567, 1.25e-7, -2e-11, 1.2e25]) {
      const text = writtenValue(value)
      expect(text).not.toMatch(/e/i)
      expect(readPlot('a = ' + text).params[0].value).toBe(value)
    }
    expect(writtenValue(-0)).toBe('0')
  })

  it('rounds pointer movements to comfortable steps and preserves the exact ends', () => {
    const [param] = readPlot('a = 1, 0 \\le a \\le 10').params
    expect(sliderValue(param, 1.049)).toBe(1.05)
    expect(sliderValue(param, 1.05 + 0.05)).toBe(1.1)
    expect(sliderValue({ ...param, min: -0.7, max: 0.7 }, 0)).toBe(0)
    const offset = { ...param, min: -0.01234, max: 1.23456789 }
    expect(sliderValue(offset, offset.max)).toBe(offset.max)
    expect(sliderValue(offset, -5)).toBe(offset.min)
    expect(sliderValue(offset, 4)).toBe(offset.max)
  })
})

describe('plot slider playback', () => {
  it('stops exactly at the end when playing once', () => {
    expect(advanceSlider(0.8, false, 0.1, 'once').done).toBe(false)
    expect(advanceSlider(0.8, false, 0.2, 'once')).toEqual({ position: 1, backwards: false, done: true })
    expect(advanceSlider(0.8, false, 1.5, 'once').position).toBe(1)
  })

  it('keeps the unused part of a sweep after wrapping and reversing', () => {
    expect(advanceSlider(0.8, false, 0.5, 'loop').position).toBeCloseTo(0.3)
    const next = advanceSlider(0.8, false, 0.5, 'bounce')
    expect(next.position).toBeCloseTo(0.7)
    expect(next.backwards).toBe(true)
    const following = advanceSlider(next.position, next.backwards, 0.8, 'bounce')
    expect(following.position).toBeCloseTo(0.1)
    expect(following.backwards).toBe(false)
    expect(advanceSlider(0.2, true, 4.1, 'bounce').position).toBeCloseTo(0.1)
  })
})
