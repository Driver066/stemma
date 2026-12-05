import { describe, expect, it } from 'vitest'
import { rankFiles } from '../../src/shared/fileSearch'

const FILES = [
  'README.md',
  'code/forces.py',
  'code/util.py',
  'notes/homework-3.md',
  'notes/hw1.md',
  'notes/hw10.md',
  'notes/physics/forces.md',
  '作业/受力分析.md'
]

describe('rankFiles', () => {
  it('lists the files as they are while nothing is typed', () => {
    expect(rankFiles(FILES, '')).toEqual(FILES)
    expect(rankFiles(FILES, '   ', 3)).toEqual(FILES.slice(0, 3))
  })

  it('finds files by name, ignoring case, best match first', () => {
    expect(rankFiles(FILES, 'readme')).toEqual(['README.md'])
    // The exact name first, then names that start with what was typed.
    expect(rankFiles(FILES, 'hw1')).toEqual(['notes/hw1.md', 'notes/hw10.md'])
    expect(rankFiles(FILES, 'forces')).toEqual(['code/forces.py', 'notes/physics/forces.md'])
  })

  it('finds files by the folders in their path', () => {
    expect(rankFiles(FILES, 'physics')).toEqual(['notes/physics/forces.md'])
    expect(rankFiles(FILES, 'code/')).toEqual(['code/util.py', 'code/forces.py'])
  })

  it('needs every word to match', () => {
    expect(rankFiles(FILES, 'forces py')).toEqual(['code/forces.py'])
    expect(rankFiles(FILES, 'notes forces')).toEqual(['notes/physics/forces.md'])
    expect(rankFiles(FILES, 'forces tex')).toEqual([])
  })

  it('accepts letters that appear in order, after closer matches', () => {
    expect(rankFiles(FILES, 'hw3')).toEqual(['notes/homework-3.md'])
    expect(rankFiles(FILES, 'util')[0]).toBe('code/util.py')
  })

  it('works with names that are not in Latin letters', () => {
    expect(rankFiles(FILES, '受力')).toEqual(['作业/受力分析.md'])
    expect(rankFiles(FILES, '作业')).toEqual(['作业/受力分析.md'])
  })

  it('returns no more than the limit', () => {
    expect(rankFiles(FILES, 'm', 2)).toHaveLength(2)
  })
})
