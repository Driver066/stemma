import { expect, test } from 'vitest'
import { checkNames, numberDuplicates, splitRows } from '../../src/shared/splitNames'

test('validates portable names with a fixed extension and Unicode equivalence', () => {
  expect(checkNames([' .pdf ', 'foo.', 'NUL.txt', '../x', 'a:b', '中'.repeat(84), 'Résumé', 'Re\u0301sume\u0301.pdf', '笔记.pdf']))
    .toEqual(['empty', 'invalid', 'invalid', 'invalid', 'invalid', 'long', 'duplicate', 'duplicate', null])
  const names = numberDuplicates(['a', 'A.pdf', 'A (2)', 'a', '中'.repeat(83), '中'.repeat(83)])
  expect(names.slice(0, 4)).toEqual(['a', 'A (3)', 'A (2)', 'a (4)'])
  expect(checkNames(names).some(Boolean)).toBe(false)
})

test('distinguishes repeated groups and keeps names tied to the same ordered pages', () => {
  const pages = [{ id: 'a' }, { id: 'b' }]
  const [first, second] = splitRows([[1], [1]], pages)
  expect(first.id).not.toBe(second.id)
  expect(splitRows([[2]], [...pages].reverse())[0].id).toBe(first.id)
})
