import { describe, expect, it } from 'vitest'
import { diffCounts, lineDiff, restoreChange } from '../../src/shared/lineDiff'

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

describe('restoreChange', () => {
  it.each([
    ['a\nb\nc', 'A\nb\nC', 0, 'A\nb\nc'],
    ['a\nb\nc', 'A\nb\nC', 3, 'a\nb\nC'],
    ['a\nb', 'a', 1, 'a'],
    ['a', 'a\nb', 1, 'a\nb'],
    ['a\n', 'a', 1, 'a'],
    ['a', 'a\n', 1, 'a\n'],
    ['', 'x', 0, 'x'],
    ['x', '', 0, ''],
    ['甲\n乙\n丙', '甲\n丙', 1, '甲\n丙'],
    ['甲\n丙', '甲\n乙\n丙', 1, '甲\n乙\n丙']
  ] as const)('edits one group in %j towards %j', (before, after, index, expected) => {
    const { from, to, insert } = restoreChange(lineDiff(before, after), index)
    expect(before.slice(0, from) + insert + before.slice(to)).toBe(expected)
  })
})
