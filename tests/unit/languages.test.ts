import { describe, expect, it } from 'vitest'
import { language } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { codeLanguage, fileKind, isProse, languageSupport, textFormat } from '../../src/renderer/src/editor/languages'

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

describe('notObsidian', () => {
  it('leaves times and tildes in a note as plain text', async () => {
    const { parser, GFM, Subscript, Superscript, Emoji } = await import('@lezer/markdown')
    const { notObsidian } = await import('../../src/renderer/src/editor/languages')
    const names = (doc: string): string[] => {
      const found: string[] = []
      // As in the app: on top of a parser that has them.
      parser.configure([GFM, Subscript, Superscript, Emoji]).configure(notObsidian).parse(doc).iterate({
        enter: (node) => void found.push(node.name)
      })
      return found
    }
    const doc = '10:56:06 的照片；新的出现在 11:02:39。约 1~2~3 次，x^2^ :smile:'
    expect(names(doc)).not.toContain('Emoji')
    expect(names(doc)).not.toContain('Subscript')
    expect(names(doc)).not.toContain('Superscript')
    // Strikethrough, a GFM extension that Obsidian has, stays.
    expect(names('~~gone~~')).toContain('Strikethrough')
  })
})

describe('standalone text documents', () => {
  it.each([
    ['Score.cpp.samples.JSON', 'JSON'], ['rules.jsonc', 'JSONC'], ['test.YML', 'YAML'],
    ['build.toml', 'TOML'], ['prefs.ini', 'INI'], ['page.htm', 'HTML'], ['theme.css', 'CSS'],
    ['data.xml', 'XML'], ['config.mjs', 'JavaScript'], ['app.TSX', 'TSX'], ['src/client.ts', 'TypeScript'],
    ['a.sh', 'Shell'], ['query.sql', 'SQL'], ['demo.go', 'Go'], ['demo.rs', 'Rust'], ['check.ps1', 'PowerShell']
  ])('highlights %s as %s without adding a course language', async (path, name) => {
    expect(fileKind(path)).toBe('text')
    expect(textFormat(path)).toBe(name)
    expect(isProse('text', path)).toBe(false)
    expect(EditorState.create({ extensions: await languageSupport('text', path) }).facet(language)).toBeTruthy()
  })

  it('keeps ordinary prose wrapped and uses a fixed width for data', () => {
    for (const path of ['a.txt', 'story.text', 'work/README', 'v.json/note.xyz', 'plan.constructor']) {
      expect(fileKind(path)).toBe('text')
      expect(textFormat(path)).toBeNull()
      expect(isProse('text', path)).toBe(true)
    }
    for (const path of ['data.csv', 'terms.TSV', 'run.log']) expect(isProse('text', path)).toBe(false)
  })
})
