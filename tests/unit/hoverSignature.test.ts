import { describe, expect, it } from 'vitest'
import { clangSignature, pythonSignature } from '../../src/renderer/src/editor/hoverSignature'

describe('hover signatures', () => {
  it('keeps inferred types and leaves initializer values out of the summary', () => {
    expect(clangSignature('variable', 'var', 'double', '// In main\ndouble var = 0')).toBe('double var')
    expect(clangSignature('variable', 'xs', 'std::vector<double>', 'auto xs = samples()')).toBe('std::vector<double> xs')
    expect(pythonSignature('(variable) xs: list[tuple[int, int]]')).toBe('xs: list[tuple[int, int]]')
  })

  it('shortens simple signatures without guessing names or types', () => {
    expect(clangSignature('function', 'sqrt', 'double', 'extern double sqrt(double)')).toBe('double sqrt(double)')
    expect(pythonSignature('(function) def f(\n    m: Unknown,\n    v: Unknown\n) -> Unknown')).toBe('def f(m, v)')
    expect(pythonSignature('(function) def f(m: float, /) -> Unknown')).toBe('def f(m: float, /) -> Unknown')
  })

  it('fits simple typed parameters on one line while leaving literal defaults alone', () => {
    expect(pythonSignature('(function) def f(\n    m: float,\n    v: float\n) -> float')).toBe('def f(m: float, v: float) -> float')
    const literal = 'def f(\n    x: str = "a, b"\n) -> str'
    expect(pythonSignature('(function) ' + literal)).toBe(literal)
  })

  it('leaves unfamiliar declarations and prose to the Markdown renderer', () => {
    expect(clangSignature('variable', 'cb', 'void (*)(int)', 'void (*cb)(int)')).toBeNull()
    expect(clangSignature('function', 'f', 'int', 'template<typename T>\nint f(T)')).toBeNull()
    expect(pythonSignature('Example (function) def f()')).toBeNull()
  })
})
