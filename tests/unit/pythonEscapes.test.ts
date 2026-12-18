import { describe, expect, it } from 'vitest'
import { highlightPython } from '../../src/renderer/src/editor/staticHighlight'

/** The escape spans inside string literals, as rendered in a notebook preview. */
function escapes(source: string): string[] {
  return Array.from(highlightPython(source).matchAll(/<span class="hl-escape">([^<]*)<\/span>/g), (match) => match[1])
}

describe('Python string highlighting', () => {
  it('includes terminal parameters and the final letter without taking the following text', () => {
    expect(escapes(String.raw`"\033[1;32m✓ 通过\033[0m\x1b[38;5;201m!\u001B[2J"`))
      .toEqual(['\\033[1;32m', '\\033[0m', '\\x1b[38;5;201m', '\\u001B[2J'])
  })

  it('leaves f-string expressions to Python', () => {
    expect(escapes(String.raw`f"\033[{code}m██\033[0m {value:03d}"`))
      .toEqual(['\\033[', 'm', '\\033[0m'])
  })

  it('keeps ordinary escapes, incomplete terminal sequences and embedded text separate', () => {
    expect(escapes(String.raw`"\1234\07\nNext\tend\x41B\u03b1\N{SPACE}\033[31"`))
      .toEqual(['\\123', '\\07', '\\n', '\\t', '\\x41', '\\u03b1', '\\N{SPACE}', '\\033'])
    expect(escapes(String.raw`r"\033[31m\n" + "\\033[31m" # \033[0m`)).toEqual(['\\\\'])
  })

  it('colors commands in math in regular and raw docstrings, including escaped backslashes', () => {
    expect(escapes(String.raw`"""$A = w \cdot h$ and $a \\times b$\nNext"""`))
      .toEqual(['\\cdot', '\\\\times', '\\n'])
    expect(escapes(String.raw`r"""$$\frac{\alpha}{2}$$ and C:\temp"""`))
      .toEqual(['\\frac', '\\alpha'])
  })

  it('keeps HTML escaped in and around the highlighted spans', () => {
    const html = highlightPython(String.raw`"<b>\033[31m&\<"`)
    expect(html).toContain('&lt;b&gt;<span class="hl-escape">\\033[31m</span>&amp;')
    expect(html).toContain('\\&lt;')
  })
})
