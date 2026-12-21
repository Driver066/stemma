import { describe, expect, it } from 'vitest'
import { plotSourceFromMath } from '../../src/shared/plot/fromMath'
import { inspect } from '../../src/shared/plot/inspect'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { sceneSvg } from '../../src/shared/plot/svg'
import { sceneTikz } from '../../src/shared/plot/tikz'
import { plotWolfram } from '../../src/shared/plot/wolfram'

function drawn(source: string) {
  const spec = readPlot(source)
  const scene = buildScene(spec)
  const inspector = inspect(spec, scene)
  const { view, width, height } = scene
  const px = (x: number) => width * (x - view.x0) / (view.x1 - view.x0)
  const py = (y: number) => height * (view.y1 - y) / (view.y1 - view.y0)
  const points = scene.shapes.filter((shape) => shape.kind === 'point')
  return { spec, scene, inspector, px, py, points }
}

describe('inequalities from a formula', () => {
  it.each([
    ['y > x^2', ['>']],
    ['y ≤ x', ['<=']],
    ['x >= 2', ['>=']],
    ['x^2 < y < 4', ['<', '<']],
    ['x^2 < y \\le 4', ['<', '<=']],
    ['4 \\geq y > x^2', ['>=', '>']],
    ['0 < x < 2', ['<', '<']],
    ['x \\in [0,2)', ['<=', '<']]
  ] as const)('keeps the comparison signs of %s', (source, expected) => {
    for (const input of [source, plotSourceFromMath(source)!]) {
      const spec = readPlot(input)
      expect(spec.problems).toEqual([])
      expect(spec.items).toMatchObject([{ kind: 'region', conditions: [{ relations: expected }] }])
    }
  })

  it('keeps a mixed boundary dashed on only the excluded side', () => {
    const { scene } = drawn(plotSourceFromMath('x^2 < y \\le 4')!)
    expect(scene.shapes.filter((s) => s.kind === 'path').map((s) => s.dash)).toEqual(['dashed', undefined])
  })

  it('keeps a single interval as a region after a bound gets a slider', () => {
    const source = plotSourceFromMath('0 < x < a')
    expect(source).toBe('0 < x < a\na = 1')
    expect(readPlot(source!).items).toMatchObject([{ kind: 'region', conditions: [{ relations: ['<', '<'] }] }])
  })

  it('keeps conditions together and separate axis ranges as viewports', () => {
    const intersection = plotSourceFromMath('x+y \\le 2, \\quad x > 0, y > 0')
    expect(readPlot(intersection!).items).toMatchObject([{ kind: 'region', conditions: [
      { relations: ['<='] }, { relations: ['>'] }, { relations: ['>'] }
    ] }])
    const { spec, scene, points } = drawn('y=x\n0<x<2')
    expect(spec.items.map((item) => item.kind)).toEqual(['graph'])
    expect(scene.view).toMatchObject({ x0: 0, x1: 2 })
    expect(points).toHaveLength(0)
  })
})

describe('restricted plots', () => {
  it.each(['y=x, 0<x<1', 'y=x, x \\in (0,1)'])('excludes the endpoints of %s in the picture and inspector', (source) => {
    for (const input of [source, plotSourceFromMath(source)!]) {
      const { scene, inspector, points, px, py } = drawn(input)
      expect(points.map((point) => point.open)).toEqual([true, true])
      expect(inspector.marks()).toEqual([])
      expect(inspector.near(px(0), py(0))).toBeNull()
      expect(inspector.near(px(0.5), py(0.5))?.x).toBeCloseTo(0.5)
      expect(sceneSvg(scene)).toContain('stroke-width="2"')
      expect(sceneTikz(scene)).toContain('fill=white')
    }
  })

  it('distinguishes closed ends from excluded ones in the graph and the exported expression', () => {
    const { spec, inspector, points, px, py } = drawn('y=x, x \\in [0,1)')
    expect(points.find((point) => point.x === px(0))?.open).toBe(false)
    expect(points.find((point) => point.x === px(1))?.open).toBe(true)
    expect(inspector.near(px(0), py(0))?.mark?.kind).toBe('zero')
    expect(inspector.near(px(1), py(1))).toBeNull()
    expect(plotWolfram(spec)).toContain('ConditionalExpression[x, 0 <= x < 1]')
  })

  it('does not create ghost intersections or intercepts on an excluded end', () => {
    expect(drawn('y=x, 0<x<1\ny=0').inspector.marksOf(0)).toEqual([])
    expect(drawn('x=y, 0<y<1').inspector.marks()).toEqual([])
    expect(drawn('(t,t^2), 0<t<1').inspector.marks()).toEqual([])
    expect(drawn('y=x, 0<x<1\ny=1').inspector.marksOf(0)).toEqual([])
    expect(drawn('y=x, 0<x\\le 1\ny=1').inspector.marksOf(0)).toMatchObject([{ kind: 'intersection', x: 1, y: 1 }])
  })

  it('does not invent endpoint markers at viewport edges or poles', () => {
    expect(drawn('y=x, 0<x<10\nx \\in [2,4]').points).toEqual([])
    expect(drawn('y=1/x, 0<x<1').points).toHaveLength(1)
  })

  it('never falls back to an unrestricted line for an invalid domain', () => {
    for (const source of ['y=x, 2<x<1', 'y=x, 0<y<2', 'y=x, 0<x<a']) {
      const { scene, inspector } = drawn(source)
      expect(scene.problems).not.toHaveLength(0)
      expect(scene.shapes).toEqual([])
      expect(inspector.marks()).toEqual([])
    }
  })

  it('keeps the included and excluded values of a jump distinct', () => {
    const { points, inspector, px, py } = drawn('y=\\begin{cases}x & x<0 \\\\ x+2 & x\\ge 0\\end{cases}')
    expect(points).toMatchObject([{ x: px(0), y: py(0), open: true }, { x: px(0), y: py(2), open: false }])
    expect(inspector.near(px(0), py(0))).toBeNull()
    expect(inspector.near(px(0), py(2))?.mark).toMatchObject({ kind: 'intercept', y: 2 })
    expect(drawn('y=\\begin{cases}-x & x<0 \\\\ x & x\\ge 0\\end{cases}').points).toEqual([])
  })

  it('keeps a hole when both pieces omit the same point', () => {
    const { points, inspector } = drawn('y=\\begin{cases}x & x<0 \\\\ x & x>0\\end{cases}')
    expect(points).toMatchObject([{ open: true }])
    expect(inspector.marks()).toEqual([])
  })

  it('only counts a shared endpoint when both branches include it', () => {
    const first = 'y=x, 0<x\\le 1\n'
    expect(drawn(first + 'y=2-x, 1\\le x<2').inspector.marksOf(0)).toMatchObject([{ kind: 'intersection', x: 1, y: 1 }])
    expect(drawn(first + 'y=2-x, 1<x<2').inspector.marksOf(0)).toEqual([])
  })

  it('handles a descending restriction and preserves a missing bound as a slider', () => {
    const source = plotSourceFromMath('y=x, a > x \\ge 0')
    expect(source).toBe('y = x, a > x \\ge 0\na = 1')
    const { points, px } = drawn(source!)
    expect(points.find((point) => point.x === px(0))?.open).toBe(false)
    expect(points.find((point) => point.x === px(1))?.open).toBe(true)
  })

  it('does not put a hole on a full turn that includes the first point', () => {
    expect(drawn('(\\cos t, \\sin t), 0 \\le t < 2\\pi').points).toEqual([])
    expect(drawn('(\\cos t, \\sin t), 0 < t < 2\\pi').points).toMatchObject([{ open: true }])
  })

  it('uses each slider value for the bounds', () => {
    const spec = readPlot('a=1\ny=x, 0<x<a')
    const options = { values: { a: -1 } }
    expect(buildScene(spec).shapes).toHaveLength(3)
    expect(buildScene(spec, options).shapes).toEqual([])
  })
})

describe('coordinate scale', () => {
  it('keeps the scale fixed for a slope comparison only when requested', () => {
    const { spec, scene } = drawn('y=m x\nm=1')
    const values = { m: 3 }
    const fixed = buildScene(spec, { values, view: scene.view, height: scene.height })
    expect(fixed.shapes).not.toEqual(scene.shapes)
    expect(fixed.view).toEqual(scene.view)
    expect(buildScene(spec, { values }).view.y1).toBeGreaterThan(scene.view.y1)
  })

  it('keeps a geometric curve round when adding a graph, respecting explicit windows', () => {
    for (const source of ['x^2+y^2=4', '(2\\cos t, 2\\sin t)']) {
      const { px, py } = drawn(source + '\ny=x')
      expect((px(1) - px(0)) / (py(0) - py(1))).toBeCloseTo(1, 2)
      expect(drawn(source + '\ny=x\nx \\in [-3,3]\ny \\in [-5,5]').scene.view).toEqual({ x0: -3, x1: 3, y0: -5, y1: 5 })
    }
  })
})
