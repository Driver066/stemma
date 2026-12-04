import { describe, expect, it } from 'vitest'
import { fileKind, isProse } from '../../src/renderer/src/editor/languages'

describe('fileKind', () => {
  it.each([
    ['notes/hw1.md', 'markdown'],
    ['Report.TEX', 'latex'],
    ['refs.bib', 'latex'],
    ['src/util.py', 'python'],
    ['main.cpp', 'cpp'],
    ['include/vec.h', 'cpp'],
    ['data.csv', 'text'],
    ['Makefile', 'text'],
    ['.gitignore', 'text'],
    ['archive.tar.gz', 'text']
  ])('%s is %s', (path, kind) => {
    expect(fileKind(path)).toBe(kind)
  })
})

describe('isProse', () => {
  it('wraps writing formats and leaves code alone', () => {
    expect(isProse('markdown')).toBe(true)
    expect(isProse('latex')).toBe(true)
    expect(isProse('python')).toBe(false)
    expect(isProse('cpp')).toBe(false)
  })
})
