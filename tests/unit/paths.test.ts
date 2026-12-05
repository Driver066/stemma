import { describe, expect, it } from 'vitest'
import {
  baseName,
  isSameOrInside,
  isValidName,
  joinPath,
  parentDir,
  pathAfterMove,
  splitExtension
} from '../../src/shared/paths'

describe('path helpers', () => {
  it('splits paths into folder and name', () => {
    expect(baseName('notes/week 1/hw1.md')).toBe('hw1.md')
    expect(baseName('hw1.md')).toBe('hw1.md')
    expect(parentDir('notes/week 1/hw1.md')).toBe('notes/week 1')
    expect(parentDir('hw1.md')).toBe('')
    expect(joinPath('', 'hw1.md')).toBe('hw1.md')
    expect(joinPath('notes', 'hw1.md')).toBe('notes/hw1.md')
  })

  it('splits a name at its last dot', () => {
    expect(splitExtension('hw1.md')).toEqual({ stem: 'hw1', extension: '.md' })
    expect(splitExtension('archive.tar.gz')).toEqual({ stem: 'archive.tar', extension: '.gz' })
    expect(splitExtension('Makefile')).toEqual({ stem: 'Makefile', extension: '' })
    expect(splitExtension('.gitignore')).toEqual({ stem: '.gitignore', extension: '' })
  })

  it('tells whether a path is inside a folder', () => {
    expect(isSameOrInside('notes/hw1.md', 'notes')).toBe(true)
    expect(isSameOrInside('notes', 'notes')).toBe(true)
    expect(isSameOrInside('notes-old/hw1.md', 'notes')).toBe(false)
    expect(isSameOrInside('hw1.md', 'notes')).toBe(false)
  })

  it('follows a renamed file or folder', () => {
    expect(pathAfterMove('notes/hw1.md', 'notes/hw1.md', 'notes/hw2.md')).toBe('notes/hw2.md')
    expect(pathAfterMove('notes/a/hw1.md', 'notes', 'archive/notes')).toBe('archive/notes/a/hw1.md')
    expect(pathAfterMove('notes-old/hw1.md', 'notes', 'archive')).toBeNull()
  })
})

describe('isValidName', () => {
  it('accepts ordinary names, including Chinese and spaces', () => {
    for (const name of ['hw1.md', '作业三（振动）.md', 'Week 1 problems.md', 'a']) {
      expect(isValidName(name)).toBe(true)
    }
  })

  it('refuses names that are empty, hidden, padded, or contain separators', () => {
    for (const name of ['', '.', '..', '.env', ' a.md', 'a.md ', 'a/b.md', 'a\\b.md', 'a:b', 'a\nb']) {
      expect(isValidName(name)).toBe(false)
    }
    expect(isValidName('x'.repeat(256))).toBe(false)
  })
})
