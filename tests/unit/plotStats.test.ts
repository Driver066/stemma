import { describe, expect, it } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { histogramBins, leastSquares, quartiles } from '../../src/shared/plot/stats'
import { sceneSvg } from '../../src/shared/plot/svg'
import { plotWolfram } from '../../src/shared/plot/wolfram'

const scene = (block: string) => {
  const spec = readPlot(block)
  const built = buildScene(spec)
  return { spec, scene: built, legend: built.legend.map((entry) => entry.latex) }
}

describe('distributions in a plot', () => {
  it('reads the ways a course writes them', () => {
    for (const written of [
      'X \\sim N(0, 1)',
      'X \\sim \\mathcal{N}(0, 1)',
      'T \\sim t_{5}',
      'T \\sim t(5)',
      'Y \\sim \\chi^2_{4}',
      'Y \\sim \\chi^2(4)',
      'F \\sim F_{3, 10}',
      'X \\sim \\operatorname{Bin}(10, 0.3)',
      'X \\sim \\text{Binomial}(10, 0.3)',
      'X \\sim \\operatorname{Pois}(4)',
      'X \\sim P(4)',
      'X \\sim \\operatorname{Exp}(2)',
      'X \\sim \\Gamma(2, 1)',
      'U \\sim \\operatorname{Uniform}([0, 2])',
      'D \\sim \\operatorname{Uniform}(\\{1, \\ldots, 6\\})',
      'N(0, 1)'
    ]) {
      const { spec } = scene(written)
      expect(spec.problems, written).toEqual([])
      expect(spec.items.map((item) => item.kind), written).toEqual(['distribution'])
    }
  })

  it('draws a density and gives its mean and variance', () => {
    const { scene: drawn, legend } = scene('X \\sim N(0, 1)')
    expect(drawn.problems).toEqual([])
    expect(drawn.shapes.filter((shape) => shape.kind === 'path')).toHaveLength(1)
    expect(legend[0]).toContain('\\mu = 0')
    expect(legend[0]).toContain('\\sigma^2 = 1')
    expect(drawn.view.x0).toBeLessThan(-3)
    expect(drawn.view.x1).toBeGreaterThan(3)
  })

  it('draws a discrete distribution as sticks with dots', () => {
    const { scene: drawn } = scene('X \\sim \\operatorname{Bin}(10, 0.3)')
    expect(drawn.shapes.filter((shape) => shape.kind === 'point').length).toBeGreaterThan(5)
  })

  it('shades a probability and gives its value', () => {
    const { scene: drawn, legend } = scene('Z \\sim N(0, 1)\nP(-1.96 \\le Z \\le 1.96)')
    expect(drawn.problems).toEqual([])
    expect(drawn.shapes.some((shape) => shape.kind === 'fill')).toBe(true)
    expect(legend[1]).toMatch(/\\approx 0\.95/)
    expect(scene('X \\sim \\operatorname{Bin}(10, 0.3)\nP(X \\le 3)').legend[1]).toMatch(/0\.6496/)
    expect(scene('X \\sim \\operatorname{Bin}(10, 0.3)\nP(X < 2 \\cup X > 6)').scene.problems).toEqual([])
  })

  it('draws a distribution of very many whole numbers', () => {
    const shaded = scene('X \\sim \\operatorname{Bin}(100000000, 0.5)\nP(X < 50010000)').scene
    expect(shaded.shapes.some((shape) => shape.kind === 'fill' && shape.item === 1)).toBe(true)
    // A single value's probability, found among the mass rather than at 0.
    expect(scene('X \\sim \\operatorname{Bin}(123456789012, 0.37)\nP(X = c) = 0.0000016').legend[1]).toMatch(/c = 4567\d{7}\\ /)
    const drawn = scene('X \\sim \\operatorname{Bin}(2000000, 0.5)').scene
    expect(drawn.shapes.some((shape) => shape.kind === 'path' && shape.item === 0 && shape.d.length > 50)).toBe(true)
  })

  it('solves for the bound that gives a probability', () => {
    expect(scene('T \\sim t_{5}\nP(|T| > c) = 0.05').legend[1]).toMatch(/c \\approx 2\.571/)
    expect(scene('Y \\sim \\chi^2_{4}\nP(Y > c) = 0.05').legend[1]).toMatch(/c \\approx 9\.488/)
    // Far from 0, and among many whole numbers.
    expect(scene('X \\sim \\operatorname{Bin}(100000, 0.5)\nP(X \\le c) = 0.5').legend[1]).toMatch(/c = 49999\\ /)
    // An event as narrow as a narrow distribution.
    expect(scene('X \\sim N(0, 0.000001)\nP(c < X < c + 0.001) = 0.35').legend[1]).toMatch(/c \\approx -5\.779/)
    // Very many whole numbers, quickly.
    const started = Date.now()
    expect(scene('X \\sim \\operatorname{DU}(0, 1000000000000)\nP(X \\le c) = 0.5').legend[1]).toMatch(/c = (499999999999|500000000000)\\ /)
    expect(Date.now() - started).toBeLessThan(2000)
    // In a bound shifted far from the distribution.
    expect(scene('Z \\sim N(0, 1)\nP(Z \\le c + 100) = 0.95').legend[1]).toMatch(/c \\approx -98\.36/)
    expect(scene('X \\sim \\operatorname{Pois}(4)\nP(X \\le c + 1000) = 0.5').legend[1]).toMatch(/c = -997\\ /)
  })

  it('takes parameters from sliders and families', () => {
    expect(scene('X \\sim N(\\mu, 1)\n\\mu = 2').scene.problems).toEqual([])
    const family = scene('X \\sim N(\\mu, 1), \\mu \\in \\{0, 1, 2\\}').scene
    expect(family.problems).toEqual([])
    expect(family.shapes.filter((shape) => shape.kind === 'path')).toHaveLength(3)
  })

  it('says what is wrong', () => {
    expect(scene('X \\sim N(0, -1)').scene.problems.map((problem) => problem.problem.kind)).toEqual(['parameters'])
    expect(scene('X \\sim N(\\mu, 1)').spec.problems.map((problem) => problem.problem.kind)).toEqual(['unknown'])
    expect(scene('P(X \\le 1)').scene.problems.map((problem) => problem.problem.kind)).toEqual(['unknown'])
    // X is not the Y the block gives a distribution.
    expect(scene('Y \\sim N(0, 1)\nP(X < 1)').scene.problems.map((problem) => problem.problem.kind)).toEqual(['unknown'])
    expect(scene('N(0, 1)\nP(X < 1)').scene.problems).toEqual([])
    // |X| = -1 cannot happen.
    expect(scene('X \\sim \\operatorname{Bin}(10, 0.3)\nP(|X| = -1)').legend[1]).toMatch(/\\approx 0$/)
    expect(scene('X \\sim \\operatorname{Bin}(10)').spec.problems).toHaveLength(1)
  })

  it('leaves a function P alone', () => {
    const { spec } = scene('P(x) = x^2\ny = P(x)')
    expect(spec.problems).toEqual([])
    expect(spec.items.every((item) => item.kind === 'graph')).toBe(true)
  })

  it('goes to Mathematica', () => {
    expect(plotWolfram(readPlot('X \\sim N(0, 4)'))).toContain('NormalDistribution[0, Sqrt[4]]')
    expect(plotWolfram(readPlot('X \\sim \\operatorname{Bin}(10, 0.3)'))).toContain('DiscretePlot')
  })
})

describe('data in a plot', () => {
  const data = 'D = \\{2.1, 3.4, 3.9, 4.4, 5.0, 5.2, 6.8, 7.1\\}\n'

  it('draws a histogram and a box plot of a data set', () => {
    const { scene: drawn, legend } = scene(`${data}\\operatorname{hist}(D)\n\\operatorname{box}(D)`)
    expect(drawn.problems).toEqual([])
    expect(legend[0]).toContain('n = 8')
    expect(legend[1]).toContain('Q_1')
    expect(sceneSvg(drawn)).toContain('<svg')
  })

  it('takes the bins asked for', () => {
    expect(scene(`${data}\\operatorname{hist}(D), \\text{bins} = 3`).scene.problems).toEqual([])
    expect(scene(`${data}\\operatorname{hist}(D), \\text{width} = 2`).scene.problems).toEqual([])
    expect(scene(`${data}\\operatorname{hist}(D), \\text{nonsense}`).spec.problems).toHaveLength(1)
    // A width too small for the data is refused, not drawn as millions of bins.
    expect(scene(`${data}\\operatorname{hist}(D), \\text{width} = 10^{-12}`).spec.problems).toHaveLength(1)
  })

  it('fits a line to points', () => {
    const { legend } = scene('S = \\{(1, 2), (2, 2.9), (3, 4.2), (4, 4.8)\\}\n\\operatorname{scatter}(S), \\text{fit}')
    expect(legend[0]).toMatch(/\\hat y = 1\.05 \+ 0\.97\s*x/)
  })

  it('works out the summaries as a course does', () => {
    expect(quartiles([1, 2, 3, 4, 5, 6, 7, 8])).toEqual([2.5, 4.5, 6.5])
    expect(quartiles([1, 2, 3, 4, 5, 6, 7])).toEqual([2, 4, 6])
    const fit = leastSquares([[1, 2], [2, 4], [3, 6]])
    expect([fit.intercept, fit.slope, fit.r]).toEqual([0, 2, 1])
    const bins = histogramBins([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 5)
    expect(bins.counts.reduce((a, b) => a + b, 0)).toBe(10)
  })

  it('exports the bins it draws', () => {
    // Counts beside a discrete distribution, as drawn.
    expect(plotWolfram(readPlot('X \\sim \\operatorname{Bin}(10, 0.3)\nD = \\{1, 1, 1, 2\\}\n\\operatorname{hist}(D)'))).toContain('"Count"')
    expect(plotWolfram(readPlot('X \\sim N(0, 1)\nD = \\{1, 1, 1, 2\\}\n\\operatorname{hist}(D)'))).toContain('"PDF"')
    const written = plotWolfram(readPlot(`${data}\\operatorname{hist}(D), \\text{width} = 2`))
    expect(written).toContain('{{2, 4, 6, 8}}')
    // The largest value on the last edge stays in the last bin.
    expect(plotWolfram(readPlot('D = \\{1, 2, 3\\}\n\\operatorname{hist}(D), \\text{bins} = 2'))).toMatch(/\{\{1, 2, 3\.000001\}\}/)
  })
})
