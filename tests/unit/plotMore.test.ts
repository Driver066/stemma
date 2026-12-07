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
