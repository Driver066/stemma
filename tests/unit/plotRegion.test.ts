import { describe, expect, it } from 'vitest'
import { compile } from '../../src/shared/plot/compile'
import { inspect } from '../../src/shared/plot/inspect'
import { readPlot } from '../../src/shared/plot/read'
import { buildScene } from '../../src/shared/plot/scene'
import { sceneSvg } from '../../src/shared/plot/svg'
import { sceneTikz } from '../../src/shared/plot/tikz'

describe('regions', () => {
  it('reads inequalities in x and y as regions, with more conditions after a comma', () => {
    const spec = readPlot('y > x^2\nx^2 + y^2 \\le 4, \\quad x \\ge 0\n0 \\le y \\le x\ny < a x\na = 2')
    expect(spec.items.map((item) => item.kind)).toEqual(['region', 'region', 'region', 'region'])
    expect(spec.items[1]).toMatchObject({ conditions: [{ relations: ['<='] }, { relations: ['>='] }] })
    expect(spec.items[2]).toMatchObject({ conditions: [{ relations: ['<=', '<='] }] })
    // `0 \le y \le x` is not the range of y.
    expect(spec.ranges.has('y')).toBe(false)
    expect(spec.problems).toEqual([])
  })

  it('says what a region lacks, and what is no region', () => {
    const spec = readPlot('y > k x\n2 < 3')
    expect(spec.problems.map(({ problem }) => problem)).toEqual([{ kind: 'unknown', symbols: ['k'] }, { kind: 'unsupported' }])
  })

  it('shades where every condition holds, and dashes the edge that is not part of it', () => {
    const scene = buildScene(readPlot('y < 1 - x^2, \\quad y \\ge 0\nx \\in [-2, 2]\ny \\in [-1, 2]'))
    const fill = scene.shapes.find((shape) => shape.kind === 'fill')
    expect(fill).toBeDefined()
    // A row through y = 0.5 runs from −√0.5 to √0.5.
    const sx = scene.width / 4
    const rowAt = Math.round((scene.height - (0.5 + 1) * (scene.height / 3)) / 2) * 2
    const row = new RegExp(`M([\\d.]+) ${rowAt}L([\\d.]+) ${rowAt}`).exec(fill!.kind === 'fill' ? fill!.d : '')
    expect(row).not.toBeNull()
    const [from, to] = [Number(row![1]) / sx - 2, Number(row![2]) / sx - 2]
    expect(Math.abs(from + Math.sqrt(0.5))).toBeLessThan(0.02)
    expect(Math.abs(to - Math.sqrt(0.5))).toBeLessThan(0.02)
    const edges = scene.shapes.filter((shape) => shape.kind === 'path')
    expect(edges.map((shape) => shape.kind === 'path' && shape.dash === 'dashed')).toEqual([true, false])
    // The parabola's edge only where y ≥ 0: from x = −1 to 1.
    const xs = [...(edges[0].kind === 'path' ? edges[0].d : '').matchAll(/[ML]([\d.]+) /g)].map((match) => Number(match[1]) / sx - 2)
    expect(Math.min(...xs)).toBeGreaterThan(-1.02)
    expect(Math.max(...xs)).toBeLessThan(1.02)
    // One line, so that its dashes are even.
    expect((edges[0].kind === 'path' ? edges[0].d : '').match(/M/g)).toHaveLength(1)
    const svg = sceneSvg(scene)
    expect(svg).toContain('fill-opacity="0.2"')
    expect(svg).toContain('stroke-dasharray')
    const tikz = sceneTikz(scene)
    expect(tikz).toContain('fill opacity=0.2')
    expect(tikz).toContain(', dashed,')
  })

  it('marks the corners of a region and where its edges meet lines, on the part that bounds it', () => {
    const spec = readPlot('x \\ge 0, \\quad y \\ge 0, \\quad x + y \\le 4, \\quad x + 3y \\le 6\ny = 3\nx \\in [-1, 5]\ny \\in [-1, 5]')
    const scene = buildScene(spec)
    const marks = inspect(spec, scene).marks()
    const corners = marks
      .filter((mark) => mark.kind === 'intersection' && mark.items.every((item) => item === 0))
      .map((mark) => [Math.round(mark.x * 1e6) / 1e6, Math.round(mark.y * 1e6) / 1e6])
      .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    // The corners of the feasible region, as in linear programming.
    expect(corners).toEqual([
      [0, 0],
      [0, 2],
      [3, 1],
      [4, 0]
    ])
    // y = 3 is above the region: it meets none of its edges there.
    expect(marks.filter((mark) => mark.items.includes(1) && mark.items.includes(0))).toEqual([])
  })

  it('finds the view from the edges of a region', () => {
    const scene = buildScene(readPlot('x^2 + y^2 \\le 4'))
    expect(scene.view.x0).toBeGreaterThan(-4)
    expect(scene.view.x1).toBeLessThan(4)
    // An equal condition repeated keeps the vertex of the parabola in view.
    const one = buildScene(readPlot('y \\le x^2')).view
    const two = buildScene(readPlot('y \\le x^2, \\quad 2y \\le 2x^2')).view
    expect(two.y0).toBeLessThanOrEqual(0)
    expect([two.y0, two.y1]).toEqual([expect.closeTo(one.y0, 1), expect.closeTo(one.y1, 1)])
  })
})

describe('functions by cases', () => {
  it('reads cases, on one line or several, with and without &', () => {
    const one = readPlot('y = \\begin{cases} x^2 & x < 0 \\\\ 2x & \\text{if } 0 \\le x < 1 \\\\ 2 & \\text{otherwise} \\end{cases}')
    expect(one.problems).toEqual([])
    expect(one.items).toHaveLength(1)
    const item = one.items[0]
    expect(item.kind).toBe('graph')
    const fn = compile(item.kind === 'graph' ? item.expr : { kind: 'number', value: 0 }, one.functions)
    expect([-2, 0.5, 1, 5].map((x) => fn({ x }))).toEqual([4, 1, 2, 2])

    const several = readPlot('f(x) = \\left\\{ \\begin{cases}\n  -x, & x < 0 \\\\\n  \\sqrt{x}, & x \\ge 0\n\\end{cases} \\right.\na = 1')
    expect(several.problems).toEqual([])
    expect(several.items.map((each) => each.kind)).toEqual(['graph'])
    expect(several.params.map((param) => [param.name, param.line])).toEqual([['a', 4]])
    const g = compile({ kind: 'apply', fn: 'f', argument: { kind: 'symbol', name: 'x' } }, several.functions)
    expect([g({ x: -3 }), g({ x: 4 })]).toEqual([3, 2])
  })

  it('uses sliders in the cases, and says what is missing', () => {
    expect(readPlot('y = \\begin{cases} a x & x < b \\\\ 0 & x \\ge b \\end{cases}\na = 1\nb = 2').problems).toEqual([])
    expect(readPlot('y = \\begin{cases} a x & x < b \\\\ 0 & x \\ge b \\end{cases}\na = 1').problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['b'] } }])
  })

  it('leaves a gap at a jump, not a line down to the next piece', () => {
    const scene = buildScene(readPlot('y = \\begin{cases} 0 & x < 0 \\\\ 1 & x \\ge 0 \\end{cases}\nx \\in [-1, 1]\ny \\in [-1, 2]'))
    const path = scene.shapes.find((shape) => shape.kind === 'path')
    expect(path?.kind === 'path' && path.d.match(/M/g)?.length).toBe(2)
  })
})

describe('what review found', () => {
  it('draws a shared edge dashed when a strict comparison leaves it out', () => {
    const scene = buildScene(readPlot('y < 0, \\quad y \\le 0\nx \\in [-1, 1]\ny \\in [-1, 1]'))
    const drawn = scene.shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))
    expect(drawn.map((shape) => shape.kind === 'path' && shape.dash === 'dashed')).toEqual([true])
  })

  it('keeps the variable of an integral bound around cases', () => {
    const cases = '\\begin{cases} t & t < 0.5 \\\\ 2t & t \\ge 0.5 \\end{cases}'
    const graph = readPlot(`y = \\int_0^x ${cases} \\, dt`)
    expect(graph.problems).toEqual([])
    expect(graph.items.map((item) => item.kind)).toEqual(['graph'])
    const value = readPlot(`a = \\int_0^1 ${cases} \\, dt\ny = a x`)
    expect(value.problems).toEqual([])
    expect(value.items.map((item) => item.kind)).toEqual(['graph'])
  })

  it('reads cases with a comment on the opening line, and the lines after them', () => {
    const spec = readPlot('y = \\begin{cases} % pieces\n  x & x < 0 \\\\\n  0 & x \\ge 0\n\\end{cases}\ny = 1')
    expect(spec.problems).toEqual([])
    expect(spec.items.map((item) => item.kind)).toEqual(['graph', 'graph'])
  })

  it('reads no cases from a comment', () => {
    expect(readPlot('y = x % \\begin{cases} x & x < \\\\ 0 \\end{cases}').problems).toEqual([])
    expect(readPlot('% y = \\begin{cases} x & x < \\end{cases}\ny = x').problems).toEqual([])
  })

  it('dashes the jump of a cases edge that the region leaves out, and keeps its pieces solid', () => {
    const cases = '\\begin{cases} -1 & x < 0 \\\\ 1 & \\text{otherwise} \\end{cases}'
    const scene = buildScene(readPlot(`y \\ge ${cases}\nx \\in [-1, 1]\ny \\in [-2, 2]`))
    const drawn = scene.shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))
    const dashed = drawn.filter((shape) => shape.kind === 'path' && shape.dash === 'dashed')
    const solid = drawn.filter((shape) => shape.kind === 'path' && shape.dash !== 'dashed')
    expect(dashed.length).toBe(1)
    expect(solid.length).toBe(1)
    const xs = (d: string): number[] => [...d.matchAll(/[ML]\s*(-?[\d.]+)[ ,]/g)].map((m) => Number(m[1]))
    const jump = xs(dashed[0].kind === 'path' ? dashed[0].d : '')
    expect(Math.max(...jump) - Math.min(...jump)).toBeLessThan(2)
    const pieces = xs(solid[0].kind === 'path' ? solid[0].d : '')
    expect(Math.max(...pieces) - Math.min(...pieces)).toBeGreaterThan(100)
  })

  it('finds the same edges when a comparison is scaled down', () => {
    const edges = (source: string): (boolean | undefined)[] =>
      buildScene(readPlot(`${source}\nx \\in [-2, 2]\ny \\in [-2, 2]`))
        .shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))
        .map((shape) => shape.kind === 'path' && shape.dash === 'dashed')
    expect(edges('y \\le 0, \\quad y < 1')).toEqual([false])
    expect(edges('y \\le 0, \\quad 10^{-12} y < 10^{-12}')).toEqual([false])
  })

  it('draws no arrows for a flow whose cases change with time', () => {
    const cases = '\\begin{cases} -x & t < 1 \\\\ x & \\text{otherwise} \\end{cases}'
    const timed = buildScene(readPlot(`\\dot x = v\n\\dot v = ${cases}\nx \\in [-2, 2]\nv \\in [-2, 2]`))
    expect(timed.shapes.filter((shape) => shape.kind === 'arrows')).toEqual([])
    const still = buildScene(readPlot(`\\dot x = v\n\\dot v = ${cases.replace('t < 1', 'x < 1')}\nx \\in [-2, 2]\nv \\in [-2, 2]`))
    expect(still.shapes.filter((shape) => shape.kind === 'arrows').length).toBe(1)
  })

  it('dashes the line a \\ne leaves out', () => {
    const scene = buildScene(readPlot('y > 0, \\quad x \\ne 0\nx \\in [-1, 1]\ny \\in [-1, 1]'))
    const drawn = scene.shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))
    expect(drawn.map((shape) => shape.kind === 'path' && shape.dash === 'dashed')).toEqual([true, true])
  })

  it('draws nothing for cases it cannot read, and says so', () => {
    const spec = readPlot('y = \\begin{cases} x & x < \\\\ 0 & \\text{otherwise} \\end{cases}\ny = 1')
    expect(spec.problems.map((each) => [each.line, each.problem.kind])).toEqual([[0, 'unreadable']])
    expect(spec.items.map((item) => item.line)).toEqual([1])
  })

  it('says cases are not drawn over the complex plane', () => {
    const spec = readPlot('w = \\begin{cases} z & \\Re z < 0 \\\\ -z & \\text{otherwise} \\end{cases}')
    expect(spec.problems.map((each) => each.problem.kind)).toEqual(['unsupported'])
    expect(spec.items).toEqual([])
  })

  it('reads cases inside cases', () => {
    const spec = readPlot('y = \\begin{cases} \\begin{cases} -1 & x < -1 \\\\ x & \\text{otherwise} \\end{cases} & x < 0 \\\\ x^2 & \\text{otherwise} \\end{cases}')
    expect(spec.problems).toEqual([])
    const item = spec.items[0]
    const fn = compile(item.kind === 'graph' ? item.expr : { kind: 'number', value: 0 }, spec.functions)
    expect([-3, -0.5, 2].map((x) => fn({ x }))).toEqual([-1, -0.5, 4])
    const broken = readPlot('y = 1\ny = \\begin{cases} \\begin{cases} x & x < \\end{cases} & x < 0 \\\\ 0 & \\text{otherwise} \\end{cases}')
    expect(broken.problems.map((each) => each.line)).toContain(1)
    expect(broken.items.map((each) => each.line)).toEqual([0])
  })

  it('keeps a curved edge that an equal condition repeats', () => {
    const scene = buildScene(readPlot('y \\le x^2, \\quad 2y \\le 2x^2\nx \\in [-2, 2]\ny \\in [-1, 4]'))
    const drawn = scene.shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))
    expect(drawn.length).toBeGreaterThan(0)
    expect(drawn.every((shape) => shape.kind === 'path' && shape.dash !== 'dashed')).toBe(true)
  })

  it('follows a curved edge that an equal condition repeats with the pointer', () => {
    const spec = readPlot('y \\le x^2, \\quad 2y \\le 2x^2\nx \\in [-2, 2]\ny \\in [-1, 4]')
    const scene = buildScene(spec)
    const { view, width, height } = scene
    const hit = inspect(spec, scene).near(((0.7 - view.x0) / (view.x1 - view.x0)) * width, ((view.y1 - 0.49) / (view.y1 - view.y0)) * height)
    expect(hit).toMatchObject({ x: expect.closeTo(0.7, 2), y: expect.closeTo(0.49, 2) })
  })

  it('draws no edge of a region that is empty', () => {
    const scene = buildScene(readPlot('y > 0, \\quad y < 0\nx \\in [-1, 1]\ny \\in [-1, 1]'))
    expect(scene.shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))).toEqual([])
  })

  it('draws the edges of a narrow region, and no line inside a region', () => {
    const drawn = (source: string): boolean[] =>
      buildScene(readPlot(source))
        .shapes.filter((shape) => shape.kind === 'path' && /M/.test(shape.d))
        .map((shape) => shape.kind === 'path' && shape.dash === 'dashed' === true)
    expect(drawn('y > 0, \\quad y < 0.0000001\nx \\in [-1, 1]\ny \\in [-0.0000001, 0.0000002]')).toEqual([true, true])
    expect(drawn('y > 0, \\quad (x - 1)^2 \\ge 0\nx \\in [-2, 2]\ny \\in [-2, 2]')).toEqual([true])
    // A region that is only a line is drawn.
    expect(drawn('y \\ge 2x, \\quad y \\le 2x\nx \\in [-2, 2]\ny \\in [-2, 2]').length).toBeGreaterThan(0)
    // A line a strict comparison leaves out of the region stays, dashed.
    expect(drawn('y > 0, \\quad (x - 1)^2 > 0\nx \\in [-2, 2]\ny \\in [-2, 2]')).toEqual([true, true])
  })

  it('draws a steep graph in one piece, and a jump in two', () => {
    const pieces = (source: string): number => {
      const path = buildScene(readPlot(source)).shapes.find((shape) => shape.kind === 'path')
      return path?.kind === 'path' ? (path.d.match(/M/g) ?? []).length : 0
    }
    expect(pieces('y = x^{1/7}\nx \\in [-1, 1]\ny \\in [-1.5, 1.5]')).toBe(1)
    expect(pieces('y = \\begin{cases} 0 & x < 0 \\\\ 1 & x \\ge 0 \\end{cases}\nx \\in [-1, 1]\ny \\in [-1, 2]')).toBe(2)
  })

  it('draws the edge a region has at the jump of a function by cases, and the pointer follows it', () => {
    const spec = readPlot('y > \\begin{cases} -1 & x < 0 \\\\ 1 & \\text{otherwise} \\end{cases}\nx \\in [-2, 2]\ny \\in [-2, 2]')
    const scene = buildScene(spec)
    const path = scene.shapes.find((shape) => shape.kind === 'path')
    const points = [...(path?.kind === 'path' ? path.d : '').matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])])
    const { view, width, height } = scene
    const px = (x: number): number => ((x - view.x0) / (view.x1 - view.x0)) * width
    const py = (y: number): number => ((view.y1 - y) / (view.y1 - view.y0)) * height
    // Up the jump at x = 0, from y = −1 to y = 1.
    const onJump = points.filter(([x]) => Math.abs(x - px(0)) < 0.2).map(([, y]) => y)
    // To within a square of the grid, where it turns the corner.
    expect(Math.abs(Math.max(...onJump) - py(-1))).toBeLessThan(4)
    expect(Math.abs(Math.min(...onJump) - py(1))).toBeLessThan(4)
    expect(inspect(spec, scene).near(px(0) + 2, py(0))).toMatchObject({ x: expect.closeTo(0, 6), y: expect.closeTo(0, 2) })
  })

  it('shows the cases as written in the legend', () => {
    const scene = buildScene(readPlot('y = \\begin{cases} x & x < 0 \\\\ 0 & x \\ge 0 \\end{cases}\ny = 1'))
    expect(scene.legend[0].latex).toContain('\\begin{cases}')
    expect(scene.legend[0].latex).not.toContain('\\Xi')
  })
})

describe('the sandbox notes on plotting', () => {
  it('draws every plot block of the samples without a problem', async () => {
    const { readFileSync } = await import('node:fs')
    for (const file of ['sandbox/en/B Math and plots/17 Plotting/Plotting sample.md', 'sandbox/zh-CN/B 数学与绘图/17 画图/画图样例.md']) {
      // Up to the part that shows what a mistake looks like.
      const text = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split(/^## (?:See what happens|看看会怎样)/m)[0]
      const blocks = [...text.matchAll(/^```plot\n([\s\S]*?)\n```$/gm)].map((match) => match[1])
      expect(blocks.length).toBeGreaterThan(5)
      for (const block of blocks) {
        // The values a block takes from the note are given here as the note gives them.
        const spec = readPlot(block, new Map([['g', 9.8], ['m', 2]]))
        expect({ block, problems: spec.problems }).toEqual({ block, problems: [] })
      }
    }
  })
})
