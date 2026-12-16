import { describe, expect, it } from 'vitest'
import { documentationHtml } from '../../src/renderer/src/editor/codeDocumentation'

describe('formulas in language-server documentation', () => {
  it('typesets inline and display math in the prose after a signature', () => {
    const html = documentationHtml({ kind: 'markdown', value: '```python\ndef f(x): ...\n```\n---\nEnergy $E_k$\n\n$$\\frac{1}{2}mv^2$$' }, 'python')
    expect(html).toContain('language-python')
    expect(html.match(/class="katex"/g)).toHaveLength(2)
    expect(html).toContain('katex-display')
    expect(html).toContain('mfrac')
  })

  it('restores subscripts and TeX commands escaped in server Markdown', () => {
    expect(documentationHtml('$E\\_k$', 'python')).toBe(documentationHtml('$E_k$', null))
    const expected = documentationHtml('$E_k = \\frac{1}{2}mv^2$', null).trim().slice(3, -4)
    expect(documentationHtml('```python\n(function) def f()\n```\n---\n$E\\_k = \\frac{1}{2}mv^2$', 'python')).toContain(expected)
    expect(documentationHtml('### function `f`\n\n$E\\_k = \\\\frac{1}{2}mv^2$', 'cpp')).toContain(expected)
  })

  it('leaves code, plain text, currency and escaped dollars alone', () => {
    const html = documentationHtml([
      '`$x$` and $5 to $10 and \\$x\\$',
      '\n```python\n"$x$"\n```',
      { kind: 'plaintext', value: '$x$ <img>' },
      { language: 'python', value: '$x$\n```\n$y$' }
    ], 'python')
    expect(html).not.toContain('katex')
    expect(html).toContain('&lt;img&gt;')
  })

  it('shows malformed TeX literally without enabling trusted commands or HTML', () => {
    const html = documentationHtml('$\\notACommand{<img>}$ and $\\href{https://example.org}{link}$', null)
    expect(html).toContain('$\\notACommand{&lt;img&gt;}$')
    expect(html).not.toContain('<a ')
    expect(html).not.toContain('<img')
  })
})
