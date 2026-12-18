import { highlightCode, tagHighlighter } from '@lezer/highlight'
import { describe, expect, it } from 'vitest'
import { latexLanguage, latexStyles } from '../../src/renderer/src/editor/latexSyntax'

function colors(source: string) {
  const classes: string[] = []
  highlightCode(source, latexLanguage.parser.parse(source), tagHighlighter(latexStyles),
    (text, style) => classes.push(...Array(text.length).fill(style)),
    () => classes.push(''))
  return (part: string) => {
    const start = source.indexOf(part)
    expect(start, part).toBeGreaterThanOrEqual(0)
    return [...new Set(classes.slice(start, start + part.length))].join(',')
  }
}

describe('LaTeX source highlighting', () => {
  it('distinguishes headings, commands, reference keys and optional arguments', () => {
    const color = colors('\\section*[Short]{Title $x$}\n\\label{eq:h} \\eqref{eq:h} \\cite[see][p. 3]{key} \\textit{word}')
    expect(color('\\section*')).toBe('latex-structure')
    expect(color('Title')).toBe('latex-title')
    expect(color('Short')).toBe('latex-title')
    expect(color('x')).toBe('latex-math')
    expect(color('\\eqref')).toBe('latex-command')
    expect(color('eq:h')).toBe('latex-reference')
    expect(color('key')).toBe('latex-reference')
    expect(color('see')).toBe('')
    expect(color('word')).toBe('')
  })

  it.each([
    ['$', '$'], ['$$', '$$'], ['\\(', '\\)'], ['\\[', '\\]'],
    ['\\begin{equation}', '\\end{equation}'], ['\\begin\n{align*}', '\\end{align*}']
  ])('tracks math and text across lines in %s', (open, close) => {
    const color = colors(open + 'v_0^2 &= \\frac{a}{2g} \\\\\n\\text{when {cold} $y$} + \\theta \\label{eq:q}' + close + ' done')
    expect(color('v_0^2')).toBe('latex-math')
    expect(color('2g')).toBe('latex-math')
    expect(color('\\theta')).toBe('latex-math-command')
    expect(color('\\frac')).toBe('latex-math-command')
    expect(color('&')).toBe('latex-delimiter')
    expect(color('\\\\')).toBe('latex-delimiter')
    expect(color('cold')).toBe('')
    expect(color('y')).toBe('latex-math')
    expect(color('eq:q')).toBe('latex-reference')
    expect(color('done')).toBe('')
  })

  it('restores the outer formula after a nested environment and skips escaped and literal syntax', () => {
    const color = colors('\\$ \\% \\verb|$| \\begin{verbatim}\n$ \\frac\n\\end{verbatim}\nplain\n\\[\\begin{pmatrix}1 & 2\\end{pmatrix}z\\] % $')
    expect(color('plain')).toBe('')
    expect(color('pmatrix')).toBe('latex-environment')
    expect(color('z')).toBe('latex-math')
    expect(color('\\frac')).toBe('')
    expect(color('% $')).toBe('latex-comment')
  })

  it.each([
    ['$', '$'], ['$$', '$$'], ['\\(', '\\)'], ['\\[', '\\]'], ['\\begin{align}', '\\end{align}']
  ])('recovers at the end of %s while a brace is missing', (open, close) => {
    const color = colors(open + '\\frac{x}{y' + close + ' normal')
    expect(color('y')).toBe('latex-math')
    expect(color('normal')).toBe('')
  })

  it('recovers after an unfinished inline formula and recognizes adjacent formulas', () => {
    const color = colors('$unfinished\n\nprose $a$$b$ after')
    expect(color('prose')).toBe('')
    expect(color('b')).toBe('latex-math')
    expect(color('after')).toBe('')
  })
})
