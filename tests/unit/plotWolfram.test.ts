import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { isExportedNotebook, noteToNotebook, wolframString } from '../../src/shared/notebookExport'
import { compile } from '../../src/shared/plot/compile'
import { readPlot } from '../../src/shared/plot/read'
import { plotWolfram, wolframName } from '../../src/shared/plot/wolfram'

/** Brackets that close as they open, outside strings and comments: what Mathematica needs to read the code at all. */
function balanced(code: string): boolean {
  const stack: string[] = []
  const pairs: Record<string, string> = { ']': '[', '}': '{', ')': '(' }
  for (let i = 0; i < code.length; i++) {
    const c = code[i]
    if (c === '"') {
      for (i++; i < code.length && code[i] !== '"'; i++) if (code[i] === '\\') i++
    } else if (c === '(' && code[i + 1] === '*') {
      i = code.indexOf('*)', i) + 1
    } else if (c === '\\' && code[i + 1] === '[') {
      i = code.indexOf(']', i)
    } else if ('[{('.includes(c)) stack.push(c)
    else if (']})'.includes(c) && stack.pop() !== pairs[c]) return false
  }
  return stack.length === 0
}

const wl = (source: string, known = new Map<string, number>()): string => plotWolfram(readPlot(source, known))

describe('plots as Wolfram Language', () => {
  it('names symbols as Mathematica takes them', () => {
    expect(['x', '\\omega _ { 0 }', '\\dot { \\theta }', 'E', 'v _ { max }', '\\Gamma'].map(wolframName)).toEqual([
      'x',
      '\\[Omega]0',
      '\\[Theta]dot',
      'EE',
      'vmax',
      '\\[CapitalGamma]'
    ])
  })

  it('draws graphs with Plot over the ranges of the block, and sliders with Manipulate', () => {
    const code = wl('y = \\sin x\ny = a \\cos x\na = 1, \\quad 0 \\le a \\le 3\nx \\in [-2\\pi, 2\\pi]')
    expect(code).toContain('Plot[Evaluate[Sin[x]], {x, -2*Pi, 2*Pi}')
    expect(code).toContain('Plot[Evaluate[a*Cos[x]]')
    expect(code).toMatch(/^Manipulate\[\n {2}Show\[\{/)
    expect(code).toContain('{{a, 1}, 0, 3}')
    expect(balanced(code)).toBe(true)
  })

  it('defines the functions of the block, so that f′ reads as in Mathematica', () => {
    const code = wl("f(x) = x^3\ny = f'(a)(x - a) + f(a), \\quad \\text{dashed}\na = 1")
    expect(code).toContain('f[x_] := x^3;')
    expect(code).toContain("f'[a]*(x - a) + f[a]")
    expect(code).toContain('Directive[RGBColor[0.898, 0.282, 0.302], Dashed]')
  })

  it('writes out a function that uses a slider where it is used', () => {
    const code = wl('g(x) = a x^2\ny = g(x + 1)\na = 2')
    expect(code).not.toContain(':=')
    expect(code).toContain('(a*x$arg^2 /. x$arg -> x + 1)')
  })

  it('draws regions, equations, curves, fields and points by their own functions', () => {
    const code = wl('y < 1 - x^2, \\quad y \\ge 0\nx^2 + y^2 = 4\nr = 1 + \\cos\\theta\n(\\cos 3t, \\sin 2t)\n\\vec F = (-y, x)\nP = (1, 2)')
    expect(code).toContain('RegionPlot[y < 1 - x^2 && y >= 0,')
    expect(code).toContain('ContourPlot[Evaluate[x^2 + y^2 - 4 == 0]')
    expect(code).toContain('PolarPlot[Evaluate[1 + Cos[\\[Theta]]], {\\[Theta], 0, 2*Pi}')
    expect(code).toContain('ParametricPlot[Evaluate[{Cos[3*t], Sin[2*t]}], {t, 0, 2*Pi}')
    expect(code).toContain('VectorPlot[Evaluate[{-y, x}]')
    expect(code).toContain('Point[{1, 2}], Text[Style["P", Italic], {1, 2}')
    expect(balanced(code)).toBe(true)
  })

  it('writes cases with Piecewise, odd roots as real, and areas filled', () => {
    expect(wl('y = \\begin{cases} x^2 & x < 0 \\\\ 2 & \\text{otherwise} \\end{cases}')).toContain('Piecewise[{{x^2, x < 0}}, 2]')
    expect(wl('y = \\begin{cases} x^2 & 0 \\le x < 1 \\end{cases}')).toContain('Piecewise[{{x^2, 0 <= x < 1}}, Indeterminate]')
    expect(wl('y = x^{1/3}')).toContain('Surd[x, 3]')
    expect(wl('\\int_0^2 x^2 \\, dx')).toContain('Plot[Evaluate[x^2], {x, 0, 2}, Filling -> Axis')
  })

  it('follows the paths of a phase portrait with NDSolve, and keeps values from the note by name', () => {
    const code = wl('\\ddot\\theta = -\\frac{g}{l}\\sin\\theta\nA = (1, 0)\nl = 1', new Map([['g', 9.8]]))
    expect(code).toMatch(/^With\[\{g = 9\.8\},\n/)
    expect(code).toContain('StreamPlot[Evaluate[{\\[Theta]dot, -g/l*Sin[\\[Theta]]}]')
    expect(code).toContain("NDSolve[{\\[Theta]'[t] == \\[Theta]dot[t], \\[Theta]dot'[t] == -g/l*Sin[\\[Theta][t]], \\[Theta][0] == 1, \\[Theta]dot[0] == 0}")
    expect(balanced(code)).toBe(true)
  })

  it('colors the plane of a complex function with ComplexPlot', () => {
    expect(wl('w = \\frac{z - 1}{z + i}')).toContain('ComplexPlot[Evaluate[(z - 1)/(z + I)], {z, -2 - 2*I, 2 + 2*I}]')
  })

  it('writes every plot of the sandbox samples as code that reads', () => {
    for (const file of ['sandbox/en/B Math and plots/17 Plotting/Plotting sample.md', 'sandbox/zh-CN/B 数学与绘图/17 画图/画图样例.md']) {
      const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n')
      for (const [, block] of text.matchAll(/^```plot\n([\s\S]*?)\n```$/gm)) {
        const code = wl(block, new Map([['g', 9.8], ['m', 2]]))
        expect({ block, balanced: balanced(code) }).toEqual({ block, balanced: true })
      }
    }
    // Every sample plot, 3D ones included: about a second on Linux, but over the
    // default 5 s on a busy macOS runner.
  }, 30_000)
})

describe('what review found', () => {
  it('writes out worked-out values whatever their order in the block', () => {
    const code = wl('k = 2b\nb = 3a\na = 1\ny = k x')
    expect(code).toContain('(2*(3*a))*x')
    expect(code).not.toMatch(/\bb\b/)
    expect(code).toContain('{{a, 1}')
    expect(balanced(code)).toBe(true)
  })

  it('takes odd roots in lowest terms and with their sign as real', () => {
    expect(wl('y = x^{2/6}')).toContain('Surd[x, 3]]')
    expect(wl('y = x^{4/6}')).toContain('Surd[x, 3]^2')
    expect(wl('y = x^{-1/3}')).toContain('Surd[x, 3]^(-1)')
    expect(wl('y = x^{3/6}')).toContain('x^(3/6)')
    // And the block draws them so: x^{-1/3} at x = -8 is -1/2.
    const graph = readPlot('y = x^{-1/3}', new Map()).items[0]
    if (graph.kind !== 'graph') throw new Error(graph.kind)
    expect(compile(graph.expr, new Map())({ x: -8 })).toBeCloseTo(-0.5)
  })

  it('keeps the own variable of a function apart from a slider of the same name', () => {
    const code = wl('f(t) = a t^2\ny = f(x)\nt = 2\na = 1')
    expect(code).toContain('(a*t$arg^2 /. t$arg -> x)')
    expect(wl("g(t) = t^3\nf(t) = a g'(t)\ny = f(x)\na = 1\nt = 1")).not.toMatch(/\/\. t -> /)
    expect(balanced(code)).toBe(true)
  })

  it('differentiates by the renamed variable, and renames it in cases too', () => {
    expect(wl("f(t) = a t^2\ny = f'(x)\na = 1")).toContain('(D[a*t$arg^2, t$arg] /. t$arg -> x)')
    const cases = wl('f(t) = \\begin{cases} a t^2 & t < 0 \\\\ a t & \\text{otherwise} \\end{cases}\ny = f(x)\na = 1')
    expect(cases).toContain('(Piecewise[{{a*t$arg^2, t$arg < 0}}, a*t$arg] /. t$arg -> x)')
    // A function it calls sees its variable, as the block works calls out: t in g is f's t, not the slider.
    expect(wl('g(s) = s + t\nf(t) = a g(t)\ny = f(x)\na = 1\nt = 2')).toContain('(a*(s$arg + t$arg /. s$arg -> t$arg) /. t$arg -> x)')
    expect(wl('g(u) = a t u\nf(t) = g(t)\ny = f(x)\na = 1\nt = 2')).toContain('((a*t$arg*u$arg /. u$arg -> t$arg) /. t$arg -> x)')
    // A function that uses the variable of the call it is made in is not defined at the top, where nothing binds it.
    const free = wl('g(u) = t u\nf(t) = g(t)\ny = f(x)')
    expect(free).not.toContain('g[u_]')
  })

  it('takes |x| as real outside complex plots, so that it has a derivative', () => {
    expect(wl("f(t) = a \\abs t\ny = f'(x)\na = 1")).toContain('D[a*RealAbs[t$arg], t$arg]')
    expect(wl('w = \\abs z')).toContain('Abs[z]')
  })

  it('writes out a function that uses a value from the note a call may bind', () => {
    const code = wl('g(u) = a u\nf(a) = g(a)\ny = f(x)', new Map([['a', 2]]))
    expect(code).not.toContain('g[u_]')
    expect(code).toContain('f[a_] := (a*u$arg /. u$arg -> a);')
    // Nor one that an integral may bind.
    const integral = wl('g(u) = b u\ny = \\int_0^x g(b) \\, db', new Map([['b', 2]]))
    expect(integral).not.toContain('g[u_]')
    expect(integral).toContain('Integrate[(b$int*u$arg /. u$arg -> b$int), {b$int, 0, x}]')
    expect(wl('g(u) = u^2\ny = g(x)')).toContain('g[u_] := u^2;')
  })

  it('keeps the bounds of a narrow view apart, and names apart from built-in ones', () => {
    expect(wl('y = 1000000 + \\sin x')).toMatch(/PlotRange -> \{\{-10, 10\}, \{999998\.\d+, 1000001\.\d+\}\}/)
    const code = wl('P_i = 2\ny = P_i x + \\pi')
    expect(code).toContain('Pi$2*x + Pi')
    expect(code).toContain('{{Pi$2, 2}')
  })

  it('takes Re, Im and arg as real outside complex plots', () => {
    expect(wl("f(t) = a \\Re t\ny = f'(x)\na = 1")).toContain('D[a*t$arg, t$arg]')
    expect(wl('y = \\Im x + \\arg x')).toContain('0 + Piecewise[{{0, x > 0}, {Pi, x < 0}}, Indeterminate]')
    expect(wl('w = \\Re z')).toContain('Re[z]')
  })

  it('differentiates by a slider with a symbol of its own, and puts the value in after', () => {
    expect(wl('y = \\frac{d}{dt}(t^2)\nt = 2')).toContain('(D[t$d^2, t$d] /. t$d -> t)')
  })

  it('puts arguments in where a function is written in a complex plot', () => {
    expect(wl('g(u) = a t u\nf(t) = g(t)\nw = f(z)\na = 1\nt = 2')).toContain('((a*t*u$arg /. u$arg -> t$arg) /. t$arg -> z)')
  })

  it('keeps complex powers complex', () => {
    expect(wl('w = \\log z')).toContain('ComplexPlot[Evaluate[Log[z]]')
    expect(wl('y = \\log x')).toContain('Log10[x]')
    expect(wl('w = z^{1/3}')).toContain('z^(1/3)')
    expect(wl('w = \\sqrt[3]{z}')).not.toContain('Surd')
  })

  it('never writes two minus signs together', () => {
    expect(wl('y = -(-x)')).toContain('-(-x)')
    expect(wl('y = -(-a x)\na = 1')).not.toContain('--')
  })

  it('gives distinct symbols distinct names', () => {
    const code = wl('a_{-1} = 1\na_1 = 2\ny = a_{-1} x + a_1')
    expect(code).toContain('a1*x + a1$2')
    expect(code).toContain('{{a1, 1}')
    expect(code).toContain('{{a1$2, 2}')
    expect(wl('E = 1\nE_E = 2\ny = E x + E_E')).toContain('EE*x + EE$2')
  })

  it('takes i as the imaginary unit in functions, unless it has a value', () => {
    expect(wl('f(z) = z + i\nw = f(z)')).toContain('(z$arg + I /. z$arg -> z)')
    const valued = wl('i = 2\nw = i z')
    expect(valued).toContain('ComplexPlot[Evaluate[i*z]')
    expect(valued).toContain('{{i, 2}')
    // Reading both complex plots can exceed 5 s on a busy macOS runner.
  }, 30_000)

  it('takes a root by a slider as a real odd root when the slider is odd', () => {
    expect(wl('y = \\sqrt[n]{x}\nn = 3')).toContain('If[Mod[Rationalize[n], 2] == 1 && n > 0, Surd[x, Rationalize[n]], x^(1/(n))]')
    // The variable of a function written out: the test waits for the argument.
    expect(wl('f(n) = a \\sqrt[n]{-8}\ny = f(3)\na = 1')).toContain('(a*If[Mod[Rationalize[n$arg], 2] == 1 && n$arg > 0, Surd[-8, Rationalize[n$arg]], (-8)^(1/(n$arg))] /. n$arg -> 3)')
  })

  it('gives the variable of an integral a name of its own when the block gives it a value', () => {
    const code = wl('y = \\int_0^x t \\, dt\nt = 2a\na = 1')
    expect(code).toContain('Integrate[t$int, {t$int, 0, x}]')
    expect(wl('y = \\int_0^x s^2 \\, ds')).toContain('Integrate[s^2, {s, 0, x}]')
  })

  it('draws over a variable of its own when the block gives the name a value', () => {
    const code = wl('f(t) = t^2\nt = 2a\na = 1')
    expect(code).toMatch(/Plot\[Evaluate\[t\$v\^2\], \{t\$v, /)
    expect(wl('y = x^2')).toMatch(/Plot\[Evaluate\[x\^2\], \{x, /)
  })

  it('keeps real roots in real graphs of a block with complex plots', () => {
    const mixed = wl('y = x^{1/3}\nw = z^2')
    expect(mixed).toContain('Plot[Evaluate[Surd[x, 3]]')
    expect(mixed).toContain('ComplexPlot[Evaluate[z^2]')
  })

  it('keeps a function parameter named i distinct from the imaginary unit', () => {
    const own = wl('f(i) = i^2\nw = f(z)')
    expect(own).not.toContain(':=')
    expect(own).toContain('(i$arg^2 /. i$arg -> z)')
  })

  it('preserves complex powers and the imaginary unit when inlining a function', () => {
    expect(wl('f(z) = z^{1/3} + i\nw = f(z)')).toContain('(z$arg^(1/3) + I /. z$arg -> z)')
  })

  it('gives the time of an orbit a name of its own when t is a slider', () => {
    const code = wl('\\dot x = v\n\\dot v = -x\nt = 2\nA = (1, 0)')
    expect(code).toContain("NDSolve[{x'[t$v] == v[t$v], v'[t$v] == -x[t$v]")
    expect(code).toContain('{t$v, -20, 20}')
    expect(wl('\\dot x = v\n\\dot v = -x\nA = (1, 0)')).toContain("x'[t] == v[t]")
  })

  it('writes a conjugate in a complex function as Conjugate', () => {
    const code = wl('w = \\overline{z}')
    expect(code).toContain('ComplexPlot[Evaluate[Conjugate[z]]')
    expect(wl('w = \\bar{z} + z^2')).toContain('Conjugate[z]')
    expect(code).not.toContain('overline')
  })
})

describe('notes as Mathematica notebooks', () => {
  it('gives the functions of each plot block their own names', () => {
    const notebook = noteToNotebook('```plot\nf(x) = x^2\ny = f(x) + a\na = 1\n```\n\n```plot\nf(x) = x^3\ny = f(x) + a\na = 1\n```\n', {
      name: 'n',
      plotValues: () => new Map()
    })
    expect(notebook).toContain('f[x_] := x^2;')
    expect(notebook).toContain('f$2[x_] := x^3;')
    expect(notebook).toContain('f$2[x] + a')
  })

  it('keeps a comment closed whatever the name of the note', () => {
    const notebook = noteToNotebook('text\n', { name: 'Notes (* draft', plotValues: () => new Map() })
    expect(notebook).toContain('Notes ( * draft *)')
  })

  it('escapes strings as a notebook keeps them', () => {
    expect(wolframString('a "b" \\c 作')).toBe('"a \\"b\\" \\\\c \\:4f5c"')
    expect(wolframString('Sin[\\[Theta]]', true)).toBe('"Sin[\\[Theta]]"')
  })

  it('makes sections, text, items and input cells', () => {
    const notebook = noteToNotebook('# 作业\n\nSome **bold** text with $x^2$.\n\n- one\n\n```plot\ny = a x\na = 1\n```\n\n```mathematica\nPlot[Sin[x], {x, 0, 1}]\n```\n\n```python\nprint("hi")\n```\n', { name: 'HW 1' })
    expect(isExportedNotebook(notebook)).toBe(true)
    expect(notebook).toContain('Cell["HW 1", "Title"]')
    expect(notebook).toContain('Cell["\\:4f5c\\:4e1a", "Section"]')
    expect(notebook).toContain('Cell[TextData[{"Some ", StyleBox["bold", FontWeight->"Bold"], " text with $x^2$."}], "Text"]')
    expect(notebook).toContain('Cell["one", "Item"]')
    expect(notebook).toMatch(/Cell\["Manipulate\[\\n {2}Show\[.*Plot\[Evaluate\[a\*x\]/)
    expect(notebook).toContain('Cell["Plot[Sin[x], {x, 0, 1}]", "Input"]')
    expect(notebook).toContain('Cell["print(\\"hi\\")", "Program"]')
    expect(balanced(notebook.slice(notebook.indexOf('Notebook[')))).toBe(true)
  })

  it('uses the values the note gave before a plot', () => {
    const notebook = noteToNotebook('$g = 9.8$\n\n```plot\ny = g x\n```\n', { name: 'n', plotValues: () => new Map([['g', 9.8]]) })
    expect(notebook).toContain('With[{g = 9.8},\\nShow[')
  })
})
