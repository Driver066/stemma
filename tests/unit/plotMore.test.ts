import { describe, expect, it } from 'vitest'
import { compile } from '../../src/shared/plot/compile'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene, environment, PLOT_COLORS } from '../../src/shared/plot/scene'
import { sceneSvg } from '../../src/shared/plot/svg'
import { sceneTikz } from '../../src/shared/plot/tikz'

describe('families of curves', () => {
  it('draws one curve for each value, in one color, with one entry in the legend', () => {
    const spec = readPlot('y = x^2 + c, \\quad c \\in \\{0, 1, 2\\}\ny = -x')
    expect(spec.problems).toEqual([])
    expect(spec.items.map((item) => item.kind)).toEqual(['graph', 'graph', 'graph', 'graph'])
    const env = environment(spec)
    const at = spec.items.slice(0, 3).map((item) => (item.kind === 'graph' ? compile(item.expr, spec.functions)({ ...env, x: 1 }) : NaN))
    expect(at).toEqual([1, 2, 3])
    const scene = buildScene(spec)
    const paths = scene.shapes.filter((shape) => shape.kind === 'path')
    expect(paths.map((shape) => shape.kind === 'path' && shape.color)).toEqual([PLOT_COLORS[0], PLOT_COLORS[0], PLOT_COLORS[0], PLOT_COLORS[1]])
    expect(scene.legend.map((entry) => entry.line)).toEqual([0, 1])
  })

  it('takes sliders among the values', () => {
    const spec = readPlot('y = c x, \\quad c \\in \\{1, a, -1\\}\na = 3')
    expect(spec.problems).toEqual([])
    expect(spec.items).toHaveLength(3)
  })
})

describe('derivatives of a function of the block', () => {
  it('reads f′ and f″, as in a tangent line', () => {
    const spec = readPlot("f(x) = x^3\ny = f(x)\ny = f'(a)(x - a) + f(a)\ny = f''(x)\na = 1")
    expect(spec.problems).toEqual([])
    const env = environment(spec)
    const [tangent, second] = spec.items.slice(-2)
    const value = (item: (typeof spec.items)[number], x: number): number => (item.kind === 'graph' ? compile(item.expr, spec.functions)({ ...env, x }) : NaN)
    // f'(1) = 3: y = 3(x − 1) + 1.
    expect(value(tangent, 3)).toBeCloseTo(7, 5)
    expect(value(second, 2)).toBeCloseTo(12, 3)
  })
})

describe('areas under a graph', () => {
  it('shades the area and gives its value', () => {
    const scene = buildScene(readPlot('y = x^2\n\\int_0^2 x^2 \\, dx\nx \\in [-1, 3]\ny \\in [-1, 5]'))
    expect(scene.problems).toEqual([])
    const fills = scene.shapes.filter((shape) => shape.kind === 'fill')
    expect(fills).toHaveLength(1)
    expect(fills[0].kind === 'fill' && fills[0].d).toMatch(/^M[\d.]+ [\d.]+L.*Z$/)
    expect(scene.legend[1].latex).toContain('\\approx 2.6667')
    expect(sceneSvg(scene)).toContain('fill-opacity="0.2"')
  })

  it('takes sliders in its bounds', () => {
    const scene = buildScene(readPlot('\\int_0^b \\sin x \\, dx\nb = \\pi'))
    expect(scene.problems).toEqual([])
    expect(scene.legend[0].latex).toContain('\\approx 2')
  })
})

describe('how a line is drawn', () => {
  it('takes a color, a dash and a width', () => {
    const spec = readPlot('\\color{red} y = x, \\quad \\text{dashed}\ny = -x, \\quad \\text{dotted}, \\text{thick}\n{\\color{green} y = 2}')
    expect(spec.problems).toEqual([])
    const paths = buildScene(spec).shapes.filter((shape) => shape.kind === 'path')
    expect(paths.map((shape) => shape.kind === 'path' && [shape.color, shape.dash, shape.width])).toEqual([
      ['#e5484d', 'dashed', undefined],
      [PLOT_COLORS[1], 'dotted', 'thick'],
      ['#2f9e5b', undefined, undefined]
    ])
    // The legend says what is drawn, not how.
    expect(buildScene(spec).legend.map((entry) => entry.latex)).toEqual(['y = x', 'y = -x', 'y = 2'])
    const svg = sceneSvg(buildScene(spec))
    expect(svg).toContain('stroke-dasharray="7 5"')
    expect(svg).toContain('stroke-width="3.4"')
    const tikz = sceneTikz(buildScene(spec))
    expect(tikz).toContain(', dashed,')
    expect(tikz).toContain(', dotted, line width=1.8pt')
  })

  it('reads the options in Chinese too', () => {
    const spec = readPlot('y = x, \\quad \\text{虚线}, \\text{粗}')
    expect(spec.problems).toEqual([])
    expect(spec.items[0].look).toMatchObject({ dash: 'dashed', width: 'thick' })
  })

  it('writes a point’s coordinates beside it', () => {
    const scene = buildScene(readPlot('A = (1, 2), \\quad \\text{coordinates}\nx \\in [0, 4]\ny \\in [0, 4]'))
    expect(scene.shapes.find((shape) => shape.kind === 'point')).toMatchObject({ label: 'A', note: '(1, 2)' })
    expect(sceneSvg(scene)).toContain('(1, 2)')
  })
})

describe('points to drag', () => {
  it('knows which sliders a point’s coordinates are', () => {
    const spec = readPlot('A = (a, b)\nB = (a, 2)\nC = (1, 2)\na = 1\nb = 2')
    expect(spec.problems).toEqual([])
    expect(spec.items.map((item) => item.kind === 'point' && item.drag)).toEqual([{ x: 'a', y: 'b' }, { x: 'a' }, undefined])
  })
})

describe('what review found', () => {
  const graphAt = (source: string, x: number): number[] => {
    const spec = readPlot(source)
    expect(spec.problems).toEqual([])
    const env = environment(spec)
    return spec.items.map((item) => (item.kind === 'graph' ? compile(item.expr, spec.functions)({ ...env, x }) : NaN))
  }

  it('keeps a slider that shares its name with the variable of an area', () => {
    const point = (source: string): number[] =>
      buildScene(readPlot(source))
        .shapes.filter((shape) => shape.kind === 'point')
        .map((shape) => (shape.kind === 'point' ? [shape.x, shape.y] : []))
        .flat()
    const block = 'a = 2\nA = (a, a)\nx \\in [-3, 3]\ny \\in [-3, 3]'
    expect(point(`${block}\n\\int_0^1 a \\, da`)).toEqual(point(block))
  })

  it('puts the value of a family into its cases', () => {
    expect(graphAt('y = \\begin{cases} c x & x < 0 \\\\ c & x \\ge 0 \\end{cases}, \\quad c \\in \\{1, 2\\}', -1)).toEqual([-1, -2])
    expect(graphAt('y = \\begin{cases} x & x < c \\\\ 0 & \\text{otherwise} \\end{cases}, \\quad c \\in \\{1, 2\\}', 1.5)).toEqual([0, 1.5])
  })

  it('puts the value of a family into where its lines stop', () => {
    const spec = readPlot('y = c x, \\quad x \\in [0, c], \\quad c \\in \\{1, 2\\}\nx \\in [-3, 3]\ny \\in [-5, 5]')
    expect(spec.problems).toEqual([])
    const scene = buildScene(spec)
    const ends = scene.shapes
      .filter((shape) => shape.kind === 'path')
      .map((shape) => Math.max(...[...(shape.kind === 'path' ? shape.d : '').matchAll(/[ML](-?[\d.]+)[ ,]/g)].map((m) => Number(m[1]))))
    const px = (x: number): number => ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
    expect(ends[0]).toBeCloseTo(px(1), 0)
    expect(ends[1]).toBeCloseTo(px(2), 0)
  })

  it('leaves the variable of an integral alone in a family of the same name', () => {
    const [one, two] = graphAt('y = c + \\int_0^x c \\, dc, \\quad c \\in \\{1, 2\\}', 3)
    expect(one).toBeCloseTo(5.5)
    expect(two).toBeCloseTo(6.5)
  })

  it('puts the value of a family into the functions of the block it calls', () => {
    expect(graphAt('f(x) = a x\na = 1\ny = f(x), \\quad a \\in \\{1, 2\\}', 3).slice(-2)).toEqual([3, 6])
    expect(graphAt('g(x) = a x\nf(x) = g(x) + 1\na = 1\ny = f(x), \\quad a \\in \\{1, 2\\}', 3).slice(-2)).toEqual([4, 7])
    // Its own variable stays its own.
    expect(graphAt('f(a) = a^2\na = 1\ny = f(x) + a, \\quad a \\in \\{1, 2\\}', 3).slice(-2)).toEqual([10, 11])
  })

  it('takes a derivative by the name of a family at each value', () => {
    const [one, two] = graphAt('a = 1\ny = \\frac{d}{da} a^2, \\quad a \\in \\{1, 2\\}', 0)
    expect(one).toBeCloseTo(2)
    expect(two).toBeCloseTo(4)
  })

  it('shades an area much wider than the picture along the graph', () => {
    const scene = buildScene(readPlot('\\int_0^{10000} x^2 \\, dx\nx \\in [0, 1]\ny \\in [0, 1]'))
    const fill = scene.shapes.find((shape) => shape.kind === 'fill')
    const points = [...(fill?.kind === 'fill' ? fill.d : '').matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])])
    // Up to y = 1 at the right edge, the top of the picture; and the corners it draws to are in the picture.
    const right = points.filter(([x, y]) => x > scene.width - 2 && x < scene.width + 1 && y < scene.height - 1).map(([, y]) => y)
    expect(Math.min(...right)).toBeLessThan(scene.height * 0.05)
  })

  it('keeps where a slider’s value is in a line indented in a color group', () => {
    const source = '  {\\color{red} a = 1}\ny = a x'
    const spec = readPlot(source)
    expect(spec.problems).toEqual([])
    const [param] = spec.params
    expect(source.split('\n')[param.line].slice(param.valueFrom, param.valueTo)).toBe('1')
  })

  it('puts the value of a family into the constants of the block that use it', () => {
    expect(graphAt('a = 1\nb = 2a\ny = b x, \\quad a \\in \\{1, 2\\}', 3)).toEqual([6, 12])
    expect(graphAt('a = 1\nb = 2a\nk = b + 1\ny = k x, \\quad a \\in \\{1, 2\\}', 1)).toEqual([3, 5])
  })

  it('fits the height to the part of an area that shows', () => {
    const scene = buildScene(readPlot('\\int_0^{10000} x^2 \\, dx\nx \\in [0, 1]'))
    expect(scene.view.y1).toBeGreaterThan(0.9)
    expect(scene.view.y1).toBeLessThan(10)
    // Alone, around its interval and its graph.
    const alone = buildScene(readPlot('\\int_0^2 x^2 \\, dx')).view
    expect([alone.x0 < 0 && alone.x0 > -1, alone.x1 > 2 && alone.x1 < 3, alone.y0 <= 0, alone.y1 >= 4 && alone.y1 < 5]).toEqual([true, true, true, true])
  })

  it('says which values of a family the block does not know', () => {
    const spec = readPlot('y = c x, \\quad c \\in \\{1, q\\}')
    expect(spec.problems.map((each) => each.problem)).toEqual([{ kind: 'unknown', symbols: ['q'] }])
  })

  it('takes a derivative by a family’s name through a function it also calls plainly', () => {
    const [one, two] = graphAt('a = 1\nf(x) = a x\ny = f(x) + \\frac{d}{da} f(x), \\quad a \\in \\{1, 2\\}', 3).slice(-2)
    expect(one).toBeCloseTo(6)
    expect(two).toBeCloseTo(9)
  })

  it('writes an area’s value in powers of ten', () => {
    const scene = buildScene(readPlot('\\int_0^1 10^{-8} \\, dx'))
    expect(scene.legend[0].latex).toContain('\\approx 10^{-8}')
  })

  it('takes a color group with a comment after it', () => {
    const spec = readPlot('{\\color{red} y = x} % a line')
    expect(spec.problems).toEqual([])
    expect(spec.items.map((item) => item.kind)).toEqual(['graph'])
    expect(buildScene(spec).legend[0].color).not.toBe(PLOT_COLORS[0])
  })

  it('takes a derivative by a family’s name of one by the same name', () => {
    const [one, two] = graphAt('a = 1\ny = \\frac{d}{da} \\left( \\frac{d}{da} a^3 \\right), \\quad a \\in \\{1, 2\\}', 0)
    expect(one).toBeCloseTo(6, 3)
    expect(two).toBeCloseTo(12, 3)
  })

  it('lets a family’s symbol stand only on its own line, not in the equations of a flow', () => {
    const spec = readPlot('\\dot x = a x\n\\dot v = -v\ny = x + a, \\quad a \\in \\{1, 2\\}')
    expect(spec.problems.map((each) => each.problem)).toEqual([{ kind: 'unknown', symbols: ['a'] }])
  })

  it('leaves an area’s own variable alone in a family of the same name', () => {
    const spec = readPlot('\\int_0^c c \\, dc, \\quad c \\in \\{1, 2\\}')
    expect(spec.items.map((item) => item.kind === 'area' && item.integrand)).toEqual([
      { kind: 'symbol', name: 'c' },
      { kind: 'symbol', name: 'c' }
    ])
    // The legend gives the first member's.
    expect(buildScene(spec).legend[0].latex).toContain('\\approx 0.5')
  })

  it('keeps a finite picture for an area whose bound has no value', () => {
    const { view } = buildScene(readPlot('a = -1\n\\int_0^{\\sqrt a} x^2 \\, dx'))
    expect([view.x0, view.x1, view.y0, view.y1].every(Number.isFinite)).toBe(true)
  })

  it('keeps a family’s value from being taken by a function’s own variable', () => {
    expect(graphAt('b = 2\na = 1\nf(b) = a b\ny = f(x), \\quad a \\in \\{b, 3\\}', 3).slice(-2)).toEqual([6, 9])
    const [two, three] = graphAt('b = 2\ny = \\int_0^1 c \\, db, \\quad c \\in \\{b, 3\\}', 0)
    expect(two).toBeCloseTo(2)
    expect(three).toBeCloseTo(3)
  })

  it('puts the value of a family into what a function uses beside its own variable of the same name', () => {
    expect(graphAt('a = 1\nb = 2a\nf(a) = b a\ny = f(x), \\quad a \\in \\{1, 2\\}', 3).slice(-2)).toEqual([6, 12])
  })

  it('keeps an odd root of a negative number real in a family of exponents', () => {
    const [third, twoThirds] = graphAt('y = x^c, \\quad c \\in \\{\\frac{1}{3}, \\frac{2}{3}\\}', -8)
    expect(third).toBeCloseTo(-2)
    expect(twoThirds).toBeCloseTo(4)
    // A derivative by its name still varies with it.
    expect(graphAt('y = \\frac{d}{dc} c^2, \\quad c \\in \\{1, 2\\}', 0).map((v) => Math.round(v * 1000) / 1000)).toEqual([2, 4])
  })

  it('gives a small area its value, and a cancelling one 0', () => {
    expect(buildScene(readPlot('\\int_0^1 10^{-13} \\, dx')).legend[0].latex).toContain('\\approx 10^{-13}')
    expect(buildScene(readPlot('\\int_0^1 -10^{-13} \\, dx')).legend[0].latex).toContain('\\approx -10^{-13}')
    expect(buildScene(readPlot('\\int_{-1}^1 x \\, dx')).legend[0].latex).toContain('\\approx 0')
  })

  it('puts the value of a family into what an integral by its name uses, but not into that variable', () => {
    const [one, two] = graphAt('a = 1\nb = 2a\ny = \\int_0^x b a \\, da, \\quad a \\in \\{1, 2\\}', 3)
    expect(one).toBeCloseTo(9)
    expect(two).toBeCloseTo(18)
  })

  it('keeps a function’s own variable of a family’s name in its cases', () => {
    const block = 'a = 1\nf(a) = \\begin{cases} a^2 & a < 0 \\\\ a & \\text{otherwise} \\end{cases}\ny = f(x), \\quad a \\in \\{1, 2\\}'
    expect(graphAt(block, -3).slice(-2)).toEqual([9, 9])
  })

  it('keeps an integral’s variable of a family’s name in cases inside it', () => {
    const cases = '\\begin{cases} a & a \\ge 0 \\\\ 0 & \\text{otherwise} \\end{cases}'
    const [one, two] = graphAt(`y = \\int_0^x ${cases} \\, da, \\quad a \\in \\{1, 2\\}`, 3)
    expect(one).toBeCloseTo(4.5)
    expect(two).toBeCloseTo(4.5)
    const area = readPlot(`\\int_0^1 ${cases} \\, da, \\quad a \\in \\{1, 2\\}`)
    expect(buildScene(area).legend[0].latex).toContain('\\approx 0.5')
  })
})

