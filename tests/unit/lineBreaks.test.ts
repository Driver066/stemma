import { describe, expect, it } from 'vitest'
import { detectLineBreak } from '../../src/renderer/src/editor/lineBreaks'

describe('detectLineBreak', () => {
  it.each([
    ['', '\n'],
    ['one line', '\n'],
    ['a\nb\nc\n', '\n'],
    ['a\r\nb\r\nc\r\n', '\r\n'],
    ['a\r\nb\r\nc\n', '\r\n'],
    ['a\nb\nc\r\n', '\n'],
    ['\na', '\n']
  ])('%j uses %j', (text, expected) => {
    expect(detectLineBreak(text)).toBe(expected)
  })
})
