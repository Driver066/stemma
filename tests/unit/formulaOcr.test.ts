import { describe, expect, it } from 'vitest'
import { installCommand, tidyRecognized } from '../../src/shared/formulaOcr'

describe('tidyRecognized', () => {
  it('takes away the spaces some models put between tokens', () => {
    expect(tidyRecognized('x ^ { 2 } + \\frac {a} {b}')).toBe('x^{2}+ \\frac{a}{b}')
    expect(tidyRecognized('a _ { i j }')).toBe('a_{i j}')
  })

  it('keeps the spaces that mean something', () => {
    expect(tidyRecognized('\\alpha x + \\beta y')).toBe('\\alpha x + \\beta y')
    expect(tidyRecognized('f(x) \\text{ if } x > 0')).toBe('f(x) \\text{ if } x > 0')
    expect(tidyRecognized('a \\ {b}')).toBe('a \\ {b}')
    expect(tidyRecognized('\\mathrm {d} x')).toBe('\\mathrm{d} x')
  })

  it('takes off the delimiters and \\displaystyle around the whole', () => {
    expect(tidyRecognized('$$ E = m c^2 $$')).toBe('E = m c^2')
    expect(tidyRecognized('\\[x\\]')).toBe('x')
    expect(tidyRecognized('$x$')).toBe('x')
    expect(tidyRecognized('{\\displaystyle \\sum_{n} a_n}')).toBe('\\sum_{n}a_n')
    expect(tidyRecognized('\\displaystyle \\int f')).toBe('\\int f')
  })

  it('keeps the lines of an environment', () => {
    expect(tidyRecognized('\\begin{aligned}\n a &= b \\\\\n c &= d\n\\end{aligned}\n')).toBe('\\begin{aligned}\na &= b \\\\\nc &= d\n\\end{aligned}')
  })
})

describe('installCommand', () => {
  it('installs into the Python named, quoted when it has spaces', () => {
    expect(installCommand('/usr/bin/python3', 'texteller')).toBe('/usr/bin/python3 -m pip install texteller')
    expect(installCommand('/Users/a b/venv/bin/python', 'pix2text')).toBe('"/Users/a b/venv/bin/python" -m pip install pix2text')
  })

  it('runs a quoted path with the call operator of PowerShell on Windows', () => {
    expect(installCommand('C:\\Python312\\python.exe', 'pix2tex', true)).toBe('C:\\Python312\\python.exe -m pip install pix2tex')
    expect(installCommand("C:\\Users\\O'Neil\\My venv\\Scripts\\python.exe", 'texteller', true)).toBe(
      "& 'C:\\Users\\O''Neil\\My venv\\Scripts\\python.exe' -m pip install texteller"
    )
  })
})
