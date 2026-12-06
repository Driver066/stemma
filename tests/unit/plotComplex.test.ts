import { describe, expect, it } from 'vitest'
import { colorOf, complexFunction } from '../../src/shared/plot/domain'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { sceneSvg } from '../../src/shared/plot/svg'

describe('plots of complex functions', () => {
  it('reads w = f(z) as a complex function, and f(z) only with i or z in C', () => {
    const spec = readPlot('w = \\frac{z - 1}{z + 1}\nw = z^2, \\quad \\text{grid}')
    expect(spec.problems).toEqual([])
    expect(spec.items.map((item) => item.kind === 'complex' && item.style)).toEqual(['color', 'grid'])
    // A real function of a height z stays a graph.
    expect(readPlot('p(z) = e^{-z}').items[0].kind).toBe('graph')
    expect(readPlot('f(z) = e^{iz}').items[0].kind).toBe('complex')
    expect(readPlot('z \\in \\mathbb{C}\nf(z) = z^3 - 1').items.map((item) => item.kind)).toEqual(['complex'])
    expect(readPlot('w = \\bar z + a\na = 2').items[0].kind).toBe('complex')
  })

  it('says what is missing or cannot take complex numbers', () => {
    expect(readPlot('w = z^2 + c').problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['c'] } }])
    expect(readPlot('w = \\arcsin z').problems).toEqual([{ line: 0, problem: { kind: 'unreadable', near: '\\arcsin' } }])
  })

  it('puts what a function is applied to under its conjugate bar', () => {
    const spec = readPlot('z \\in \\mathbb{C}\nf(z) = \\overline{z}\nw = f(z + 1)')
    const item = spec.items.find((each) => each.kind === 'complex' && each.expr.kind === 'apply')
    if (item?.kind !== 'complex') throw new Error('no complex function read')
    const value = complexFunction(item.expr, item.variable, spec.functions, {})({ re: 2, im: 3 })
    expect(value.re).toBeCloseTo(3)
    expect(value.im).toBeCloseTo(-3)
  })

  it('colors by argument and size', () => {
    expect(Math.max(...colorOf({ re: 0, im: 0 })!)).toBeLessThan(40)
    const red = colorOf({ re: 1, im: 0 })!
    expect(red[0]).toBeGreaterThan(red[1])
    expect(red[0]).toBeGreaterThan(red[2])
    expect(colorOf({ re: NaN, im: 0 })).toBeNull()
    expect(colorOf({ re: Infinity, im: 0 })).toEqual([255, 255, 255])
  })

  it('draws domain coloring over the z-plane and a grid in the w-plane', () => {
    const colored = buildScene(readPlot('w = \\frac{z - 1}{z + 1}'))
    expect(colored.horizontal).toBe('Re z')
    expect(colored.view).toEqual({ x0: -2, x1: 2, y0: -2, y1: 2 })
    expect(colored.shapes[0]).toMatchObject({ kind: 'image', href: expect.stringMatching(/^data:image\/png;base64,/) })
    const grid = buildScene(readPlot('w = z^2, \\text{grid}'))
    expect(grid.horizontal).toBe('Re w')
    expect(grid.shapes.map((shape) => shape.kind)).toEqual(['path', 'path'])
    // z² takes the square [-1, 1]² onto a region reaching from -2 to 2 on the imaginary axis.
    expect(grid.view.y0).toBeLessThan(-1.5)
    expect(sceneSvg(grid)).toContain('stroke-width="1.2"')
    expect(sceneSvg(colored)).toContain('<image href="data:image/png')
    if (process.env.PLOT_SHOTS) {
      const { writeFileSync } = require('node:fs') as typeof import('node:fs')
      writeFileSync(`${process.env.PLOT_SHOTS}/colored.svg`, sceneSvg(colored))
      writeFileSync(`${process.env.PLOT_SHOTS}/grid.svg`, sceneSvg(grid))
      writeFileSync(`${process.env.PLOT_SHOTS}/exp.svg`, sceneSvg(buildScene(readPlot('w = e^{z}, \\text{grid}\nx \\in [-1, 1]\ny \\in [-\\pi, \\pi]'))))
      writeFileSync(`${process.env.PLOT_SHOTS}/poles.svg`, sceneSvg(buildScene(readPlot('f(z) = \\frac{z^3 - 1}{z^2 + 1} + i'))))
    }
  })
})
