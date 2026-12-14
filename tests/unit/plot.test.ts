import { describe, expect, it } from 'vitest'
import { renderNote } from '../../src/renderer/src/print/renderNote'
import { plotSourceFromMath } from '../../src/shared/plot/fromMath'
import { isPlotFence } from '../../src/shared/plot/messages'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { plainName, sceneSvg, tickLabel, ticks } from '../../src/shared/plot/svg'

const kinds = (source: string): string[] => readPlot(source).items.map((item) => item.kind)

describe('reading a plot block', () => {
  it('knows graphs, curves, polar curves, equations, fields and points', () => {
    expect(kinds('y = x^2\nf(x) = \\sin x\nx = y^2\nv = 3t')).toEqual(['graph', 'graph', 'graph', 'graph'])
    expect(kinds('(\\cos t, \\sin 2t)\nr = 1 + \\cos\\theta')).toEqual(['curve', 'curve'])
    expect(kinds('x^2 + y^2 = 4\n\\vec F = (-y, x)\nA = (1, 2)')).toEqual(['implicit', 'field', 'point'])
    const spec = readPlot('x(t) = A\\cos(\\omega t)\nA = 1\n\\omega = 2')
    expect(spec.items[0]).toMatchObject({ kind: 'graph', variable: 't', name: 'x' })
    expect(spec.params.map((param) => param.name)).toEqual(['A', '\\omega'])
  })

  it('makes sliders of parameters, with the range written for them', () => {
    const spec = readPlot('y = a x + b\na = 2\nb = -1.5, \\quad -5 \\le b \\le 5\n0 \\le a \\le 4')
    expect(spec.params).toEqual([
      { name: 'a', value: 2, min: 0, max: 4, line: 1, valueFrom: 4, valueTo: 5 },
      { name: 'b', value: -1.5, min: -5, max: 5, line: 2, valueFrom: 4, valueTo: 8 }
    ])
    expect(spec.problems).toEqual([])
  })

  it('works out values from the parameters, and uses functions defined in the block', () => {
    const spec = readPlot('f(x) = x^2\ny = k f(x - 1)\nk = 2a\na = 1')
    expect(spec.constants.has('k')).toBe(true)
    expect(spec.items).toHaveLength(2)
    expect(spec.problems).toEqual([])
  })

  it('says which line has what problem, and draws the rest', () => {
    const spec = readPlot('y = k x\n% a comment\ny = \\sum x\n2 < 3\nx \\in [5, 1]\ny = x')
    expect(spec.problems.map(({ line, problem }) => [line, problem.kind])).toEqual([
      [0, 'unknown'],
      [2, 'unreadable'],
      [3, 'unsupported'],
      [4, 'range']
    ])
    expect(spec.problems[0].problem).toEqual({ kind: 'unknown', symbols: ['k'] })
    expect(spec.items).toHaveLength(1)
  })

  it('keeps \\vec for a field that is the same everywhere', () => {
    expect(kinds('\\vec F = (1, 0)\nG = (1, 0)\n\\vec E = (a, 0)\na = 1')).toEqual(['field', 'point', 'field'])
  })

  it('recognizes ```plot fences', () => {
    expect(isPlotFence('plot')).toBe(true)
    expect(isPlotFence(' Plot {width=3}')).toBe(true)
    expect(isPlotFence('python')).toBe(false)
  })
})

describe('working out what a plot shows', () => {
  it('shows all of a graph that stays finite, as e^{-x} from 0 to 50', () => {
    const scene = buildScene(readPlot('y = e^{-x}\nx \\in [0, 50]'))
    expect(scene.view.x0).toBe(0)
    expect(scene.view.x1).toBe(50)
    expect(scene.view.y1).toBeGreaterThan(1)
    expect(scene.view.y1).toBeLessThan(1.2)
  })

  it('leaves out where a graph shoots off, as 1/x does at 0', () => {
    const scene = buildScene(readPlot('y = \\frac{1}{x}'))
    expect(scene.view.y1).toBeGreaterThan(2)
    expect(scene.view.y1).toBeLessThan(20)
    // Two pieces: the gap at 0 is not joined.
    const path = scene.shapes[0]
    expect(path.kind === 'path' && path.d.match(/M/g)!.length).toBeGreaterThanOrEqual(2)
  })

  it('draws curves and equations with x and y to the same scale', () => {
    const scene = buildScene(readPlot('x^2 + y^2 = 4'))
    const sx = scene.width / (scene.view.x1 - scene.view.x0)
    const sy = scene.height / (scene.view.y1 - scene.view.y0)
    expect(Math.abs(sx - sy) / sx).toBeLessThan(0.01)
    expect(scene.view.x0).toBeLessThan(-2)
    expect(scene.view.x1).toBeGreaterThan(2)
    expect(scene.view.x1).toBeLessThan(4)
  })

  it('follows the values of the sliders', () => {
    const spec = readPlot('y = a\na = 1\ny \\in [-5, 5]')
    const at = (a: number): string => {
      const shape = buildScene(spec, { values: { a } }).shapes[0]
      return shape.kind === 'path' ? shape.d : ''
    }
    expect(at(1)).not.toBe(at(2))
  })

  it('draws a graph over part of the axis only', () => {
    const scene = buildScene(readPlot('y = \\sqrt{x}, \\quad 0 \\le x \\le 4'))
    expect(scene.view.x0).toBeLessThan(0)
    expect(scene.view.x1).toBeGreaterThan(4)
    expect(scene.view.x1).toBeLessThan(5)
  })

  it('names the axes after the variables', () => {
    const scene = buildScene(readPlot('v = v_0 - g t\nv_0 = 10\ng = 9.8\nt \\in [0, 2]'))
    expect([scene.horizontal, scene.vertical]).toEqual(['t', 'v'])
  })
})

describe('drawing a phase portrait', () => {
  it('reads a system of rates, or one second derivative, and starts a path at each point', () => {
    const damped = readPlot('\\dot x = v\n\\dot v = -x - \\gamma v\n\\gamma = 0.3\n(2, 0)')
    expect(damped.problems).toEqual([])
    expect(damped.items.map((item) => item.kind)).toEqual(['flow', 'orbit'])
    expect(damped.items[0]).toMatchObject({ variables: ['x', 'v'], latex: '\\dot x = v,\\quad \\dot v = -x - \\gamma v' })
    const pendulum = readPlot('\\ddot\\theta = -\\sin\\theta\nA = (1, 0)')
    expect(pendulum.items[0]).toMatchObject({ kind: 'flow', variables: ['\\theta', '\\dot { \\theta }'] })
    expect(pendulum.items[1]).toMatchObject({ kind: 'orbit', label: 'A' })
    // A symbol without a value is named on its line; three rates are not a plane.
    expect(readPlot('\\dot x = v + k\n\\dot v = -x').problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['k'] } }])
    expect(readPlot('\\dot x = y\n\\dot y = z\n\\dot z = x').problems.map((found) => found.problem.kind)).toEqual(['unsupported', 'unsupported', 'unsupported'])
  })

  it('follows a path round a closed orbit, and shows the plane it is in', () => {
    const scene = buildScene(readPlot('\\ddot x = -4 x\n(1, 0)'))
    expect([scene.horizontal, scene.vertical]).toEqual(['x', '\\dot { x }'])
    // The orbit is the ellipse x² + (ẋ/2)² = 1: the view holds it, with a little room.
    expect(scene.view.x0).toBeCloseTo(-1.2, 1)
    expect(scene.view.x1).toBeCloseTo(1.2, 1)
    expect(scene.view.y1).toBeCloseTo(2.4, 1)
    expect(scene.shapes.map((shape) => shape.kind)).toEqual(['arrows', 'path', 'arrows', 'point'])
    expect(plainName('\\dot { \\theta }')).toBe('θ\u0307')
  })

  it('keeps a fast oscillation stable when fitting the view', () => {
    const scene = buildScene(readPlot('\\ddot x = -1000000 x\n(1, 0)'))
    expect(scene.view.x0).toBeCloseTo(-1.2, 1)
    expect(scene.view.x1).toBeCloseTo(1.2, 1)
    expect(scene.view.y1).toBeCloseTo(1200, -1)
  })

  it('follows a driven system over the time written, without arrows of the flow', () => {
    const scene = buildScene(readPlot('\\ddot x = -x + \\cos(1.2 t)\n(0, 0)\nt \\in [0, 40]'))
    expect(scene.shapes.map((shape) => shape.kind)).toEqual(['path', 'arrows', 'point'])
    // Beats: the amplitude grows well past the start.
    expect(scene.view.x1).toBeGreaterThan(3)
  })
})

describe('drawing a plot', () => {
  it('puts ticks at round numbers, or at multiples of π', () => {
    expect(ticks(0, 10, 5).map((tick) => tick.label)).toEqual(['0', '2', '4', '6', '8', '10'])
    expect(ticks(-Math.PI, Math.PI, 4, true).map((tick) => tick.label)).toEqual(['−π', '−π/2', '0', 'π/2', 'π'])
    expect(tickLabel(3e16, 1e16)).toBe('3×10¹⁶')
    expect(tickLabel(0.25, 0.05)).toBe('0.25')
  })

  it('writes names as text', () => {
    expect(plainName('\\theta')).toBe('θ')
    expect(plainName('v _ { 0 }')).toBe('v₀')
    expect(plainName('x _ { max }')).toBe('x_max')
    expect(plainName('\\Delta x')).toBe('Δx')
  })

  it('gives a lone point room around it, and never counts ticks without end', () => {
    const scene = buildScene(readPlot('P = (3000000, 3000000)'))
    expect(scene.view.x1 - scene.view.x0).toBeGreaterThan(1)
    expect(sceneSvg(scene)).toContain('<circle')
    expect(ticks(1.5e16, 1.5e16 + 10, 5)).toEqual([])
  })

  it('takes odd roots of negative numbers in lowest terms', () => {
    const shape = buildScene(readPlot('y = x^{2/6}\nx \\in [-8, -1]\ny \\in [-5, 0]')).shapes[0]
    expect(shape.kind === 'path' && shape.d.length).toBeGreaterThan(20)
  })

  it('makes an SVG of the scene', () => {
    const svg = sceneSvg(buildScene(readPlot('y = x^2\nA = (1, 1)')))
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/)
    expect(svg).toContain('stroke="#2f7fe0"')
    expect(svg).toContain('<circle')
  })

  it('lets the color theme change the palette and color names, but not a hex color written out', () => {
    const svg = sceneSvg(buildScene(readPlot('\\color{red} y = x\n\\color{#2f7fe0} y = 2x\ny = 3x')))
    expect(svg).toContain('stroke="#e5484d" style="stroke: var(--plot-2, #e5484d)"')
    expect(svg).toContain('stroke="#2F7FE0"')
    expect(svg).not.toContain('stroke="#2F7FE0" style')
    const context = { notePath: 'a.md', files: [], calloutLook: () => ({ color: 'blue', icon: '' }), calloutTitle: () => '' }
    const html = renderNote('```plot\ny = x\ny = 2x\n```', context)
    expect(html).toContain('--plot-color: var(--plot-1, #2f7fe0)')
  })

  it('prints a plot block as its picture', () => {
    const context = { notePath: 'a.md', files: [], calloutLook: () => ({ color: 'blue', icon: '' }), calloutTitle: () => '' }
    const html = renderNote('Before\n\n```plot\ny = a\\sin x\na = 2\n```\n\n```python\nprint(1)\n```', context)
    expect(html).toContain('<figure class="plot"><svg')
    expect(html).toContain('class="plot-legend-param"')
    expect(html).toContain('<code class="language-python">')
  })
})

describe('plotting a formula of the note', () => {
  it('takes equations and expressions, with sliders for what has no value', () => {
    expect(plotSourceFromMath('y = a x^2 + 1')).toBe('y = a x^2 + 1\na = 1')
    expect(plotSourceFromMath('x^{10} e^{-x}')).toBe('y = x^{10} e^{-x}')
    expect(plotSourceFromMath('f(x) = (x-1)^2 = x^2 - 2x + 1')).toBe('f(x) = x^2 - 2x + 1')
    expect(plotSourceFromMath('v = v_0 - g t')).toBe('v = v_0 - g t\nv_{0} = 1\ng = 1\nt \\in [0, 10]')
    expect(plotSourceFromMath('x^2 + y^2 = r^2')).toBe(null)
    expect(plotSourceFromMath('\\int x\\,dx')).toBe(null)
  })
})

describe('an area alone in its block', () => {
  it('prints its value', () => {
    const context = { notePath: 'a.md', files: [], calloutLook: () => ({ color: 'blue', icon: '' }), calloutTitle: () => '' }
    const html = renderNote('```plot\n\\int_0^2 x^2 \\, dx\n```', context)
    expect(html).toContain('≈')
    expect(html).toContain('plot-legend')
  })
})
