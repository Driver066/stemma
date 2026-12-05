import { describe, expect, it } from 'vitest'
import { codeLanguage, fileKind, isProse } from '../../src/renderer/src/editor/languages'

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

describe('codeLanguage', () => {
  it.each([
    ['python', 'python'],
    ['py', 'python'],
    ['Python title="demo.py"', 'python'],
    ['{.python .numberLines}', 'python'],
    ['c++', 'cpp'],
    ['cpp', 'cpp'],
    ['c', 'cpp'],
    ['tex', 'latex'],
    ['bash', 'shell'],
    ['js', 'javascript'],
    ['matlab', 'matlab']
  ])('a block marked %s is highlighted as %s', (info, name) => {
    expect(codeLanguage(info)?.name).toBe(name)
  })

  it('leaves blocks without a known language plain', () => {
    expect(codeLanguage('')).toBeNull()
    expect(codeLanguage('klingon')).toBeNull()
    expect(codeLanguage('   ')).toBeNull()
  })
})
