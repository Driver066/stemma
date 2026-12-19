import { expect, test } from 'vitest'
import { checkNames, defaultRule, numberDuplicates, pastedNames, ruleName, RULES, splitRows } from '../../src/shared/splitNames'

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

test('offers all naming patterns with configurable numbering and separator', () => {
  const settings = { text: 'HW', separator: '_', start: 7, digits: 3 }
  expect(RULES.map(kind => ruleName({ ...settings, kind }, 'notes', '4-6', 2)))
    .toEqual(['notes_4-6', 'HW_4-6', 'HW_009', '009_HW', '009', '4-6'])
  expect(ruleName(defaultRule, 'hw', '3', 0)).toBe('hw 3')
  expect(ruleName(defaultRule, 'hw', '4-6', 0)).toBe('hw 4-6')
  expect(pastedNames('A.PDF\r\n\r\n B \r\n')).toEqual(['A', '', 'B'])
})
