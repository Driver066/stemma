import { describe, expect, it } from 'vitest'
import { diffCounts, lineDiff } from '../../src/shared/lineDiff'

describe('lineDiff', () => {
  it('marks the lines added and removed', () => {
    const lines = lineDiff('a\nb\nc\nd', 'a\nc\nx\nd')
    expect(lines).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'removed', text: 'b' },
      { kind: 'same', text: 'c' },
      { kind: 'added', text: 'x' },
      { kind: 'same', text: 'd' }
    ])
    expect(diffCounts(lines)).toEqual({ added: 1, removed: 1 })
  })

  it('gives the same text as all kept', () => {
    expect(diffCounts(lineDiff('一\n二', '一\n二'))).toEqual({ added: 0, removed: 0 })
  })

  it('handles text added at the end and an empty side', () => {
    expect(lineDiff('', 'x').map((line) => line.kind)).toEqual(['removed', 'added'])
    expect(lineDiff('a', 'a\nb').map((line) => line.kind)).toEqual(['same', 'added'])
  })
})
