import { foldable } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { previewKind } from '../../src/shared/filePreview'
import { isOfKind } from '../../src/shared/fileSearch'
import { isTexFile } from '../../src/shared/latex'
import { outlineOf } from '../../src/shared/outline'
import { fileKind } from '../../src/renderer/src/editor/languages'
import { latexFolding, latexIndex } from '../../src/renderer/src/editor/latexLandmarks'

function source(doc: string, bib = false) {
  return EditorState.create({ doc, extensions: latexFolding(bib) })
}

function fold(state: EditorState, number: number) {
  const { from, to } = state.doc.line(number)
  return foldable(state, from, to)
}

describe('LaTeX source landmarks', () => {
  it('ends sections at a peer, parent or the document boundary and nests math environments', () => {
    const state = source([
      '\\begin{document}', '\\section*[short]{A {long} title}', 'intro', '\\subsection{Test}',
      '\\begin{equation}', '\\begin{aligned}', 'a = b', '\\end{aligned}', '\\end{equation}',
      '\\subsection{Next}', 'body', '\\section{Last}', '\\[', 'x', '\\]', '\\end{document}'
    ].join('\n'))
    expect(latexIndex(state, false).stops.map(s => [s.line, s.last, s.text])).toEqual([
      [2, 11, 'A {long} title'], [4, 9, 'Test'], [5, 9, 'equation'], [6, 8, 'aligned'],
      [10, 11, 'Next'], [12, 15, 'Last'], [13, 15, '\\[ … \\]']
    ])
    expect(fold(state, 1)).toBeNull()
    expect(fold(state, 2)).toEqual({ from: state.doc.line(2).to, to: state.doc.line(11).to })
    expect(fold(state, 5)).toEqual({ from: state.doc.line(5).to, to: state.doc.line(9).to })
  })

  it('ignores commands in comments, verbatim and inline literals, and names package definitions', () => {
    const state = source([
      '% Setup', '% \\section{Ignored}', '\\verb|\\begin{align}|', '\\begin{verbatim}',
      '\\section{Ignored}', '\\end{verbatim}', '\\newcommand{\\speed}{v}', '\\def\\mass{m}',
      '\\DeclareMathOperator*{\\argmax}{argmax}', '\\newenvironment{test}{}{}', 'text % \\chapter{Hidden}'
    ].join('\n'))
    expect(latexIndex(state, false).stops).toEqual([
      { line: 1, last: 2, text: 'Setup', comment: true },
      { line: 4, last: 6, text: 'verbatim', comment: false },
      { line: 7, last: 7, text: '\\speed', comment: false },
      { line: 8, last: 8, text: '\\mass', comment: false },
      { line: 9, last: 9, text: '\\argmax', comment: false },
      { line: 10, last: 10, text: 'test', comment: false }
    ])
    expect(fold(state, 1)).toBeNull()
  })

  it('leaves prose after the closing delimiter visible even for multiline commands', () => {
    const text = '\\begin{align}\nx\n\\end\n{align} trailing text'
    expect(fold(source(text), 1)?.to).toBe(text.indexOf(' trailing text'))
  })

  it('only folds matched delimiters and invalidates the index as the source changes', () => {
    const state = source('\\begin{align*}\nx\n\\end{aligned}\n')
    expect(fold(state, 1)).toBeNull()
    const complete = state.update({ changes: { from: state.doc.line(3).from, to: state.doc.length, insert: '\\end{align*}' } }).state
    expect(fold(complete, 1)).toEqual({ from: complete.doc.line(1).to, to: complete.doc.length })
    expect(latexIndex(complete, false)).toBe(latexIndex(complete.update({ selection: { anchor: 4 } }).state, false))
  })

  it('uses BibTeX keys, nested braces and quoted parentheses, excluding directives', () => {
    const state = source([
      '@comment{ignore}', '@string{edition="third print"}', '@book{author1990,', ' title = {{A} book}', '}',
      '@article(key,', ' title = "a ) and {B}",', ' note = {more ) text}', ')', '@misc{incomplete,', '  title = {work}'
    ].join('\n'), true)
    expect(latexIndex(state, true).stops.map(s => [s.line, s.last, s.text])).toEqual([
      [3, 5, 'author1990'], [6, 9, 'key'], [10, 10, 'incomplete']
    ])
    expect(fold(state, 6)).toEqual({ from: state.doc.line(6).to, to: state.doc.line(9).to })
    expect(fold(state, 10)).toBeNull()
    const multiline = source('@preamble{"the preamble"}\n@book{\n  key,\n  title = {Title}\n}', true)
    expect(latexIndex(multiline, true).stops).toEqual([{ line: 2, last: 5, text: 'key', comment: false }])
  })

  it.each(['@comment{An unmatched " in a comment}', '@COMMENT(an unmatched " here\n(and a nested comment))'])(
    'keeps entries after a comment containing an unmatched quote: %s', comment => {
      const text = comment + '\n@book{visible,\n  title = "Also visible"\n}'
      const state = source(text, true)
      const line = state.doc.lines - 2
      expect(latexIndex(state, true).stops).toEqual([{ line, last: line + 2, text: 'visible', comment: false }])
      expect(fold(state, line)?.to).toBe(state.doc.length)
    }
  )

  it.each(['tex', 'LTX', 'latex', 'cls', 'sty', 'bib'])('routes .%s to the editor without changing build eligibility', ext => {
    const path = 'paper.' + ext
    const document = ['tex', 'LTX', 'latex'].includes(ext)
    expect(fileKind(path)).toBe('latex')
    expect(previewKind(path)).toBe('code')
    expect(isOfKind(path, 'code')).toBe(true)
    expect(isTexFile(path)).toBe(document)
    expect(outlineOf(path, '\\section{Theory}')).toHaveLength(document ? 1 : 0)
  })
})
