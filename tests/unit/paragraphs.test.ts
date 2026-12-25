import { expect, it } from 'vitest'
import { firstSentence, moveTo, paragraphEdits, stepOrder } from '../../src/renderer/src/editor/paragraphs'

it('uses a complete first sentence with Unicode punctuation and English abbreviations', () => {
  expect(firstSentence('[^lin]: 林，访谈。下一句。')).toBe('[^lin]: 林，访谈。')
  expect(firstSentence('他说：“到了！” 再回头。')).toBe('他说：“到了！”')
  expect(firstSentence('Dr. Smith paid **3.25** pounds.[^1] The rest.')).toBe('Dr. Smith paid 3.25 pounds.')
  expect(firstSentence('First line\ncontinues. Last.')).toBe('First line continues.')
})

it('moves a selection as a group on drop, and one step per run with the arrows', () => {
  const ids = [0, 1, 2, 3, 4]
  const picked = new Set([1, 3])
  expect(moveTo(ids, picked, 5)).toEqual([0, 2, 4, 1, 3])
  expect(moveTo(ids, picked, 0)).toEqual([1, 3, 0, 2, 4])
  expect(stepOrder(ids, picked, -1)).toEqual([1, 0, 3, 2, 4])
  expect(stepOrder(ids, picked, 1)).toEqual([0, 2, 1, 4, 3])
  expect(stepOrder(ids, new Set([1, 2]), 1)).toEqual([0, 3, 1, 2, 4])
  expect(paragraphEdits('', [], [])).toEqual([])
})
