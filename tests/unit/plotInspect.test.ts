import { describe, expect, it } from 'vitest'
import { inspect, scan } from '../../src/shared/plot/inspect'
import type { Mark } from '../../src/shared/plot/inspect'
import { readPlot } from '../../src/shared/plot/read'
import { compile } from '../../src/shared/plot/compile'
import { buildScene, environment } from '../../src/shared/plot/scene'
import { written } from '../../src/shared/plot/exact'

const looked = (source: string) => {
  const spec = readPlot(source)
  const scene = buildScene(spec)
  return { spec, scene, inspector: inspect(spec, scene) }
}

const of = (marks: Mark[], kind: Mark['kind']): Mark[] => marks.filter((mark) => mark.kind === kind).sort((a, b) => Math.round((a.x - b.x) * 1e6) || a.y - b.y)

describe('finding the points of a plot worth knowing', () => {
  it('finds zeros and highest and lowest points, refined', () => {
    const found = scan(Math.sin, -1, 7, 200)
    expect(found.roots.map((r) => r / Math.PI).map((r) => Math.round(r * 1e9) / 1e9)).toEqual([0, 1, 2])
    expect(found.maxima[0]).toBeCloseTo(Math.PI / 2, 7)
    expect(found.minima[0]).toBeCloseTo((3 * Math.PI) / 2, 7)
  })

  it('marks the zeros, extremes and the crossing of the y axis of a graph', () => {
    const { inspector } = looked('y = x^2 - 2\nx \\in [-3, 3]')
    const marks = inspector.marksOf(0)
    expect(of(marks, 'zero').map((mark) => mark.x)).toEqual([expect.closeTo(-Math.SQRT2, 9), expect.closeTo(Math.SQRT2, 9)])
    // The lowest point is where it crosses the y axis: one mark, the more telling.
    expect(of(marks, 'min')).toHaveLength(1)
    expect(of(marks, 'min')[0]).toMatchObject({ x: expect.closeTo(0, 6), y: expect.closeTo(-2, 9), exact: { kind: 'extremum', near: expect.closeTo(0, 6) } })
    expect(of(marks, 'zero')[0].exact).toMatchObject({ kind: 'zero', variable: 'x' })
  })

  it('does not take an asymptote for a zero', () => {
    const { inspector } = looked('y = \\tan x\nx \\in [-3, 3]\ny \\in [-5, 5]')
    const zeros = of(inspector.marksOf(0), 'zero')
    expect(zeros.map((mark) => mark.x)).toEqual([expect.closeTo(0, 9)])
    expect(of(inspector.marksOf(0), 'max')).toEqual([])
  })

  it('a graph touching the axis has a zero there', () => {
    const { inspector } = looked('y = (x - 1)^2\nx \\in [-2, 3]')
    expect(of(inspector.marksOf(0), 'zero').map((mark) => mark.x)).toEqual([expect.closeTo(1, 6)])
  })

  it('finds where graphs meet, with what to ask SymPy', () => {
    const { inspector } = looked('y = x\ny = x^2\nx \\in [-2, 2]')
    const meets = of(inspector.marks(), 'intersection')
    expect(meets.map((mark) => [mark.x, mark.y])).toEqual([
      [expect.closeTo(0, 9), expect.closeTo(0, 9)],
      [expect.closeTo(1, 9), expect.closeTo(1, 9)]
    ])
    expect(meets[1].items).toEqual([0, 1])
    expect(meets[1].exact).toMatchObject({ kind: 'intersection', near: expect.closeTo(1, 9) })
  })

  it('finds where a line meets a circle, and two circles meet', () => {
    const { inspector } = looked('x^2 + y^2 = 4\ny = x\n(x - 2)^2 + y^2 = 4')
    const meets = of(inspector.marks(), 'intersection')
    const points = meets.map((mark) => [Math.round(mark.x * 1e6) / 1e6, Math.round(mark.y * 1e6) / 1e6])
    expect(points).toContainEqual([Math.round(Math.SQRT2 * 1e6) / 1e6, Math.round(Math.SQRT2 * 1e6) / 1e6])
    expect(points).toContainEqual([-Math.round(Math.SQRT2 * 1e6) / 1e6, -Math.round(Math.SQRT2 * 1e6) / 1e6])
    expect(points).toContainEqual([1, Math.round(Math.sqrt(3) * 1e6) / 1e6])
    expect(points).toContainEqual([1, -Math.round(Math.sqrt(3) * 1e6) / 1e6])
    // The circle crosses the axes at ±2.
    const crossings = of(inspector.marksOf(0), 'intercept').map((mark) => [Math.round(mark.x * 1e6) / 1e6, Math.round(mark.y * 1e6) / 1e6])
    expect(crossings).toContainEqual([0, 2])
    expect(crossings).toContainEqual([0, -2])
  })

  it('finds the top of a thrown ball and where curves meet', () => {
    const ball = looked('(t, 4t - t^2)\nt \\in [0, 4]').inspector
    expect(of(ball.marksOf(0), 'max')[0]).toMatchObject({ x: expect.closeTo(2, 6), y: expect.closeTo(4, 9) })
    const { inspector } = looked('(1.5\\cos t, 1.5\\sin t)\n(2\\cos t, \\sin t)')
    const meets = of(inspector.marks(), 'intersection')
    const [x, y] = [Math.sqrt(5 / 3), Math.sqrt(2.25 - 5 / 3)]
    expect(meets.map((mark) => [mark.x, mark.y])).toEqual([
      [expect.closeTo(-x, 7), expect.closeTo(-y, 7)],
      [expect.closeTo(-x, 7), expect.closeTo(y, 7)],
      [expect.closeTo(x, 7), expect.closeTo(-y, 7)],
      [expect.closeTo(x, 7), expect.closeTo(y, 7)]
    ])
  })

  it('finds where a line only touches an equation', () => {
    const { inspector } = looked('(x - 0.123)^2 + y^2 = 4\ny = 2\nx \\in [-3, 3]')
    const meets = of(inspector.marks(), 'intersection')
    expect(meets.map((mark) => [mark.x, mark.y])).toEqual([[expect.closeTo(0.123, 3), expect.closeTo(2, 6)]])
  })

  it('marks no meeting of curves that only come near each other', () => {
    const { inspector } = looked('(t, t^2)\nt \\in [0, 1]\n(s, s^2 - 0.0000001)\ns \\in [0.000625, 1.000625]')
    expect(of(inspector.marks(), 'intersection')).toEqual([])
  })
})

describe('following a line with the pointer', () => {
  it('snaps to the nearest line and to a mark under the pointer', () => {
    const { scene, inspector } = looked('y = x^2\ny = 2 - x\nx \\in [-3, 3]')
    const px = (x: number): number => ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
    const py = (y: number): number => scene.height - ((y - scene.view.y0) / (scene.view.y1 - scene.view.y0)) * scene.height
    const hit = inspector.near(px(-2.5), py(6.25) + 4)
    expect(hit).toMatchObject({ item: 0 })
    expect(hit!.y).toBeCloseTo(hit!.x * hit!.x, 9)
    expect(hit!.mark).toBeUndefined()
    // Near (1, 1), where they meet.
    const meeting = inspector.near(px(1) + 3, py(1) - 2)
    expect(meeting?.mark).toMatchObject({ kind: 'intersection', x: expect.closeTo(1, 9), y: expect.closeTo(1, 9) })
    const free = inspector.near(px(1) + 3, py(1) - 2, 12, 0)
    expect(free?.mark).toBeUndefined()
    expect(free!.x).toBeGreaterThan(1)
    expect(free!.y).toBeCloseTo(free!.x ** 2, 9)
    expect(inspector.near(px(0), py(-50))).toBeNull()
  })

  it('keeps a family member identifiable when a slider supplies its value', () => {
    const { spec, scene } = looked('a = 1\ny = x^2 + c, c \\in \\{0, 2a\\}\nx \\in [-3, 3]\ny \\in [-2, 6]')
    const hit = inspect(spec, scene, { a: 1.5 }).near(scene.width / 3, scene.height / 4)!
    expect(hit.item).toEqual(1)
    const member = spec.items[hit.item].familyMember!
    expect(member.name).toBe('c')
    expect(environment(spec, { a: 1.5 })[member.symbol]).toBe(3)
  })

  it('gives the parameter of a curve and snaps to points', () => {
    const { scene, inspector } = looked('(\\cos t, \\sin t)\nA = (0.5, 0.2)')
    const px = (x: number): number => ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
    const py = (y: number): number => scene.height - ((y - scene.view.y0) / (scene.view.y1 - scene.view.y0)) * scene.height
    const hit = inspector.near(px(Math.cos(1)) + 2, py(Math.sin(1)))
    expect(hit?.param?.name).toBe('t')
    expect(hit!.param!.value).toBeCloseTo(1, 1)
    expect(Math.hypot(hit!.x, hit!.y)).toBeCloseTo(1, 9)
    expect(inspector.near(px(0.5) + 1, py(0.2))).toMatchObject({ item: 1, x: 0.5, y: 0.2 })
  })

  it('follows an equation onto its line', () => {
    const { scene, inspector } = looked('x^2 + y^2 = 4')
    const px = (x: number): number => ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
    const py = (y: number): number => scene.height - ((y - scene.view.y0) / (scene.view.y1 - scene.view.y0)) * scene.height
    const hit = inspector.near(px(1.2) + 3, py(1.6) + 2)
    expect(Math.hypot(hit!.x, hit!.y)).toBeCloseTo(2, 6)
  })

  it('marks no zero where a graph only comes near the axis', () => {
    const { inspector } = looked('y = x^2 + 0.001\ny = 0\nx \\in [-1, 1]\ny \\in [-1, 1]')
    const marks = inspector.marks()
    expect(marks.filter((mark) => mark.kind === 'zero' && mark.items.includes(0))).toEqual([])
    expect(marks.filter((mark) => mark.kind === 'intersection')).toEqual([])
    expect(marks.find((mark) => mark.kind === 'min')).toMatchObject({ y: expect.closeTo(0.001, 9) })
    // x² does touch it.
    expect(looked('y = x^2\nx \\in [-1, 1]\ny \\in [-1, 1]').inspector.marks().filter((mark) => mark.kind === 'zero')).toHaveLength(1)
  })

  it('finds no line across the pole of an equation', () => {
    const { scene, inspector } = looked('1 / (x - 0.005) + y = 0\nx \\in [-1, 1]\ny \\in [-2, 2]')
    const px = (x: number): number => ((x - scene.view.x0) / (scene.view.x1 - scene.view.x0)) * scene.width
    const py = (y: number): number => scene.height - ((y - scene.view.y0) / (scene.view.y1 - scene.view.y0)) * scene.height
    expect(inspector.near(px(0.005), py(0))).toBeNull()
  })
})

describe('writing a point into the block', () => {
  it('writes small and large numbers as powers of ten the block reads', () => {
    expect(written(1.5e-7)).toBe('1.5 \\cdot 10^{-7}')
    expect(written(-2e21)).toBe('-2 \\cdot 10^{21}')
    expect(written(0.25)).toBe('0.25')
    expect(written(Math.PI, 10)).toBe('3.141592654')
    expect(written(1.23456789e-14, 8)).toBe('1.2345679 \\cdot 10^{-14}')
    const spec = readPlot(`A = (${written(1.5e-7)}, ${written(-2e21)})`)
    expect(spec.problems).toEqual([])
    expect(spec.items[0]).toMatchObject({ kind: 'point' })
    const point = spec.items[0]
    const env = environment(spec)
    expect(point.kind === 'point' && [compile(point.x, spec.functions)(env), compile(point.y, spec.functions)(env)]).toEqual([1.5e-7, -2e21])
  })
})

describe('marks that only look right on the picture', () => {
  it('marks no zero where a graph jumps across the axis', () => {
    const { inspector } = looked('y = 0.001\\sgn(x - 0.123) + 0.0005\nx \\in [-1, 1]\ny \\in [-1, 1]')
    expect(of(inspector.marks(), 'zero')).toEqual([])
  })

  it('still finds zeros where a graph rises steeply through the axis', () => {
    const { inspector } = looked('y = \\sqrt[3]{x - 0.3}\nx \\in [-1, 1]')
    expect(of(inspector.marks(), 'zero').map((mark) => mark.x)).toEqual([expect.closeTo(0.3, 9)])
  })

  it('finds where a curve only touches a graph', () => {
    const { inspector } = looked('y = 0\n(t, (t - 0.123)^2)\nt \\in [-1, 1]')
    const meets = of(inspector.marks(), 'intersection')
    expect(meets.map((mark) => [mark.x, mark.y])).toEqual([[expect.closeTo(0.123, 6), expect.closeTo(0, 9)]])
  })

  it('follows a curve whose samples are far apart on the picture', () => {
    const { scene, inspector } = looked('(1000t, 0)\nt \\in [0, 1]\nx \\in [-1, 1]\ny \\in [-1, 1]')
    const { view, width, height } = scene
    const qx = ((0.3 - view.x0) / (view.x1 - view.x0)) * width
    const qy = ((view.y1 - 0) / (view.y1 - view.y0)) * height
    const hit = inspector.near(qx, qy + 2)
    expect(hit).toMatchObject({ x: expect.closeTo(0.3, 3), y: expect.closeTo(0, 9) })
  })
})

describe('touching by the numbers near the point', () => {
  it('marks no meeting where a curve only comes close to a graph, steeply elsewhere', () => {
    const { inspector } = looked('y = 0\n(t, 1000000(t - 0.123)^2 + 0.001)\nt \\in [-1, 1]\nx \\in [-1, 1]\ny \\in [-0.01, 0.01]')
    expect(of(inspector.marks(), 'intersection')).toEqual([])
  })
})

describe('meetings on the curves as drawn', () => {
  it('marks no meeting past where a curve ends', () => {
    const { inspector } = looked('(t, t^2)\nt \\in [0, 1]\n(s, s^2 + 0.001(s - 1.0001))\ns \\in [0.000625, 1.000625]\nx \\in [-1, 2]\ny \\in [-1, 2]')
    expect(of(inspector.marks(), 'intersection')).toEqual([])
  })
})

describe('meetings of equations by the numbers', () => {
  it('marks no meeting of two circles that only nearly touch', () => {
    const { inspector } = looked('x^2 + y^2 = 1\n(x - 2.0000001)^2 + y^2 = 1')
    expect(of(inspector.marks(), 'intersection')).toEqual([])
  })
})
