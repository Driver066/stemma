import { describe, expect, it } from 'vitest'
import { filtered, forDarkCanvas } from '../../src/shared/chemistry/darkColors'

const lightness = (hex: string): number => {
  const value = parseInt(hex.slice(1), 16)
  const channels = [(value >> 16) & 255, (value >> 8) & 255, value & 255]
  return (Math.max(...channels) + Math.min(...channels)) / 2 / 255
}

describe('colours in a dark structure editor', () => {
  it('turns white near black and black near white, as the filter does', () => {
    expect(lightness(filtered('#ffffff'))).toBeLessThan(0.1)
    expect(lightness(filtered('#000000'))).toBeGreaterThan(0.9)
  })

  it('draws the bright element colours so that they stay light after the filter', () => {
    // Chlorine, sulfur and fluorine come out dark if drawn as they are.
    for (const color of ['#1fd01f', '#c99a19', '#78bc42']) {
      expect(lightness(filtered(color))).toBeLessThan(0.5)
      expect(lightness(filtered(forDarkCanvas(color)))).toBeGreaterThan(0.55)
    }
  })

  it('keeps the hue: chlorine stays green and oxygen red', () => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(filtered(forDarkCanvas('#1fd01f')).slice(at, at + 2), 16))
    expect(g).toBeGreaterThan(r + 40)
    expect(g).toBeGreaterThan(b + 40)
    const [r2, g2] = [1, 3].map((at) => parseInt(filtered(forDarkCanvas('#ff0d0d')).slice(at, at + 2), 16))
    expect(r2).toBeGreaterThan(g2 + 60)
  })

  it('keeps a purple purple, though its hue is a red with more blue than green', () => {
    const [r, g, b] = [1, 3, 5].map((at) => parseInt(filtered(forDarkCanvas('#940094')).slice(at, at + 2), 16))
    expect(r).toBeGreaterThan(g + 60)
    expect(b).toBeGreaterThan(g + 60)
  })

  it('leaves greys to the filter', () => {
    expect(forDarkCanvas('#333333')).toBe('#333333')
    expect(forDarkCanvas('#000000')).toBe('#000000')
  })
})
