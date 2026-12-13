import { describe, expect, it } from 'vitest'
import { applyReplacements, findInText, patternProblem, searchPattern } from '../../src/shared/textSearch'
import { matchLines, searchText } from '../../src/main/search'
import { RegexTooSlow } from '../../src/main/boundedRegex'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const find = (text: string, query: string, options = {}, replace?: string) => {
  const pattern = searchPattern(query, options)
  if (!pattern) throw new Error('no pattern')
  return findInText(text, pattern, { replace, regex: (options as { regex?: boolean }).regex })
}

describe('searchPattern', () => {
  it('finds plain text, ignoring case unless asked not to', () => {
    expect(find('Mass mass', 'mass').map((match) => match.from)).toEqual([0, 5])
    expect(find('Mass mass', 'mass', { caseSensitive: true }).map((match) => match.from)).toEqual([5])
  })

  it('takes LaTeX and other special characters as written', () => {
    expect(find('$\\vec{v}$ and $\\vec{F}$', '\\vec{').map((match) => match.text)).toEqual(['\\vec{', '\\vec{'])
    expect(find('a.b axb', 'a.b').map((match) => match.text)).toEqual(['a.b'])
  })

  it('matches whole words only when asked to', () => {
    expect(find('mass massive', 'mass', { wholeWord: true }).map((match) => match.from)).toEqual([0])
  })

  it('says why a regular expression is not valid', () => {
    expect(searchPattern('(', { regex: true })).toBeNull()
    expect(patternProblem('(', { regex: true })).toMatch(/./)
    expect(patternProblem('(', {})).toBeNull()
  })
})

describe('findInText', () => {
  it('finds every match with its line and column, across every kind of line break', () => {
    const found = find('x ab\r\nab ab\rno\nab', 'ab')
    expect(found.map(({ line, column }) => [line, column])).toEqual([
      [1, 2],
      [2, 0],
      [2, 3],
      [4, 0]
    ])
    expect(found[1].from).toBe(6)
  })

  it('fills in what a regular expression captured', () => {
    const found = find('$\\vec{v}$ $\\vec{F}$', '\\\\vec\\{(\\w)\\}', { regex: true }, '\\mathbf{$1}')
    expect(found.map((match) => match.replacement)).toEqual(['\\mathbf{v}', '\\mathbf{F}'])
    expect(find('ab', '(?<first>a)(b)', { regex: true }, '$2$<first>-$&-$$')[0].replacement).toBe('ba-ab-$')
    // As in String.replace: `$<name>` stays as written when the pattern names no groups.
    expect(find('foo', '(foo)', { regex: true }, '$<name>')[0].replacement).toBe('$<name>')
    expect(find('foo', '(?<x>f)?oo', { regex: true }, '[$<x>]')[0].replacement).toBe('[f]')
  })

  it('keeps a plain replacement as written, $ and all', () => {
    expect(find('cost', 'cost', {}, '$1')[0].replacement).toBe('$1')
  })

  it('steps past empty matches', () => {
    expect(find('abc', 'x*', { regex: true })).toEqual([])
  })
})

describe('applyReplacements', () => {
  it('replaces the stretches given', () => {
    const text = 'one two one'
    const found = find(text, 'one', {}, '1')
    expect(applyReplacements(text, found.map((match) => ({ ...match, replacement: match.replacement ?? '' })))).toBe('1 two 1')
  })
})

describe('matchLines for replacing', () => {
  it('gives every match of a line, with what it turns into', () => {
    const { matches } = matchLines('a.md', 'x x\nx', 'x', { every: true, replace: 'y' })
    expect(matches.map(({ line, column, replacement }) => [line, column, replacement])).toEqual([
      [1, 0, 'y'],
      [1, 2, 'y'],
      [2, 0, 'y']
    ])
  })

  it('still gives one match a line when only searching, and looks no further than it needs to', () => {
    expect(matchLines('a.md', 'x x\nx', 'x').matches).toHaveLength(2)
    const pattern = searchPattern('aa')
    if (!pattern) throw new Error('no pattern')
    expect(findInText('a'.repeat(1000), pattern, { firstPerLine: true, limit: 6 })).toHaveLength(1)
    const { matches, more } = matchLines('a.md', 'aa\n'.repeat(1000), 'aa')
    expect(matches).toHaveLength(5)
    expect(more).toBe(true)
  })

  it('cuts a long query to the same length when searching and when replacing', () => {
    const text = 'x'.repeat(201)
    const shown = matchLines('a.md', text, text, { every: true, replace: 'y' }).matches
    expect(shown).toHaveLength(1)
    expect(shown[0].length).toBe(200)
    expect(find(text, text, {}, 'y')[0].text).toBe(shown[0].text)
  })

  it('stops a regular expression that backtracks for ever', async () => {
    const text = 'a'.repeat(40) + '!'
    const started = Date.now()
    expect(() => matchLines('a.md', text, '(a+)+$', { regex: true })).toThrow(RegexTooSlow)
    expect(Date.now() - started).toBeLessThan(5000)
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-slow-'))
    try {
      await fs.writeFile(path.join(root, 'a.md'), text)
      const result = await searchText(root, '(a+)+$', () => false, { options: { regex: true } })
      expect(result.tooSlow).toBe(true)
    } finally {
      await fs.rm(root, { recursive: true, force: true })
    }
  }, 15000)
})
