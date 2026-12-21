import { describe, expect, it } from 'vitest'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import { DEFAULT_CAMERA, solidAt, solidMarks, solidSvg, worldOf } from '../../src/shared/plot/solidDraw'
import { solidIntersections } from '../../src/shared/plot/solidIntersections'
import { plotWolfram } from '../../src/shared/plot/wolfram'
import { plotFence, plotProblemText } from '../../src/shared/plot/messages'

const t = ((key: string, values?: Record<string, string>) => `${key}${values ? ' ' + JSON.stringify(values) : ''}`) as Parameters<typeof plotProblemText>[0]

describe('reading a plot in three dimensions', () => {
  it('reads z = f(x, y) as a surface, and the block as one in three dimensions', () => {
    const spec = readPlot('z = x^2 - y^2')
    expect(spec.three).toBe(true)
    expect(spec.items).toEqual([])
    expect(spec.solids.map((solid) => solid.kind)).toEqual(['surface'])
    expect(spec.problems).toEqual([])
  })

  it('keeps a block without z flat, and z = 2 alone a slider', () => {
    expect(readPlot('y = x^2\nx^2 + y^2 = 4').three).toBe(false)
    const slider = readPlot('y = z x\nz = 2')
    expect(slider.three).toBe(false)
    expect(slider.params.map((param) => param.name)).toEqual(['z'])
  })

  it('reads equations in x, y and z as surfaces, and in a block in three dimensions also those without z', () => {
    const spec = readPlot('x^2 + y^2 + z^2 = 4\nx^2 + y^2 = 1\nz = x + y')
    expect(spec.solids.map((solid) => solid.kind)).toEqual(['level', 'level', 'surface'])
  })

  it('reads triples as points, curves, surfaces by two parameters and fields', () => {
    const spec = readPlot(
      [
        'A = (1, 2, 3)',
        '(\\cos t, \\sin t, t), 0 \\le t \\le 4\\pi',
        '(\\sin u \\cos v, \\sin u \\sin v, \\cos u), 0 \\le u \\le \\pi',
        '\\vec F = (-y, x, 0)'
      ].join('\n')
    )
    expect(spec.problems).toEqual([])
    expect(spec.solids.map((solid) => solid.kind)).toEqual(['point', 'curve', 'patch', 'field'])
    const point = spec.solids[0]
    expect(point.kind === 'point' && point.label).toBe('A')
    const patch = spec.solids[2]
    expect(patch.kind === 'patch' && patch.variables).toEqual(['u', 'v'])
    expect(patch.kind === 'patch' && Object.keys(patch.ranges)).toEqual(['u'])
  })

  it('reads z = f(r, θ) in cylindrical coordinates, over the range of r', () => {
    const spec = readPlot('z = r^2, 0 \\le r \\le 2')
    const [patch] = spec.solids
    expect(patch.kind).toBe('patch')
    expect(patch.kind === 'patch' && patch.cylindrical).toBe(true)
    expect(patch.kind === 'patch' && patch.variables).toEqual(['r', '\\theta'])
  })

  it('asks for a value a curve uses besides its parameter, rather than taking it for a second one', () => {
    const spec = readPlot('(\\cos t, \\sin t, k t)')
    expect(spec.solids).toEqual([])
    expect(spec.problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['k'] } }])
    const fixed = readPlot('(\\cos t, \\sin t, k t)\nk = 0.5')
    expect(fixed.solids.map((solid) => solid.kind)).toEqual(['curve'])
    expect(fixed.params.map((param) => param.name)).toEqual(['k'])
  })

  it('says what a block in three dimensions cannot draw', () => {
    const spec = readPlot('z = x y\ny \\ne x')
    expect(spec.problems).toEqual([{ line: 1, problem: { kind: 'unsupported', three: true } }])
    expect(plotProblemText(t, 1, spec.problems[0].problem)).toBe('plot.problem.unsupported3d {"line":"2"}')
  })

  it('reads r = f(θ) in space as upright over its curve, as a cylinder', () => {
    const spec = readPlot('z = x y\nr = 1 + \\cos\\theta')
    expect(spec.problems).toEqual([])
    expect(spec.solids.map((solid) => solid.kind)).toEqual(['surface', 'patch'])
    expect(spec.solids[1]).toMatchObject({ variables: ['\\theta', 'z'], upright: true })
    // Alone, still a curve in the plane.
    expect(readPlot('r = 1 + \\cos\\theta').three).toBe(false)
  })

  it('reads inequalities in x, y and z as a region: its sides, seen through', () => {
    const spec = readPlot('x^2 + y^2 + z^2 \\le 4, z \\ge 0')
    expect(spec.three).toBe(true)
    expect(spec.problems).toEqual([])
    expect(spec.solids.map((solid) => solid.kind)).toEqual(['level', 'level'])
    expect(spec.solids.every((solid) => solid.kind === 'level' && solid.region && solid.conditions.length === 1)).toBe(true)
    const between = readPlot('0 \\le z \\le 4 - x^2 - y^2')
    expect(between.solids).toHaveLength(2)
  })

  it('draws one surface for each value of a family, in one color', () => {
    const spec = readPlot('z = x^2 + y^2 + c, c \\in \\{0, 5\\}')
    expect(spec.solids).toHaveLength(2)
    const scene = buildSolidScene(spec)
    expect(scene.colors[0]).toBe(scene.colors[1])
    expect(scene.legend).toHaveLength(1)
  })

  it('keeps z a parameter when the block gives it a constant or the note a value', () => {
    const constant = readPlot('y = z x\nz = 1/2')
    expect(constant.three).toBe(false)
    expect(constant.items.map((item) => item.kind)).toEqual(['graph'])
    const fromNote = readPlot('y = z x', new Map([['z', 2]]))
    expect(fromNote.three).toBe(false)
    expect(fromNote.fromNote).toEqual([{ name: 'z', value: 2 }])
    // A surface still, even when the note gives z a value.
    expect(readPlot('z = x^2 + y^2', new Map([['z', 2]])).three).toBe(true)
  })

  it('asks for a value a function uses, though it draws only where the function is used', () => {
    const spec = readPlot('f(t) = a t\nz = f(x)')
    expect(spec.three).toBe(true)
    expect(spec.problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['a'] } }])
  })

  it('keeps a phase portrait in z in the plane', () => {
    const spec = readPlot('\\dot x = z - x\n\\dot z = -x')
    expect(spec.three).toBe(false)
    expect(spec.items.map((item) => item.kind)).toEqual(['flow'])
  })

  it('takes u, v and s from the note, unless a curve or surface runs over them', () => {
    const note = new Map([['v', 2]])
    expect(readPlot('z = v x', note).fromNote).toEqual([{ name: 'v', value: 2 }])
    expect(readPlot('P = (v, 0, 0)', note).solids.map((solid) => solid.kind)).toEqual(['point'])
    const torus = readPlot('((2 + \\cos v) \\cos u, (2 + \\cos v) \\sin u, \\sin v)', note)
    expect(torus.solids.map((solid) => solid.kind)).toEqual(['patch'])
    expect(torus.fromNote).toEqual([])
  })

  it('asks for a value the ends of a range of a parameter use', () => {
    const spec = readPlot('(t, 0, 0), 0 \\le t \\le a')
    expect(spec.solids).toEqual([])
    expect(spec.problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['a'] } }])
    expect(readPlot('(t, 0, 0), 0 \\le t \\le a\na = 2').solids.map((solid) => solid.kind)).toEqual(['curve'])
  })

  it('reads ```plot2d, ```plot3d and `local` from the fence', () => {
    expect(plotFence('plot')).toEqual({ dimension: null, local: false })
    expect(plotFence('plot3d local')).toEqual({ dimension: 3, local: true })
    expect(plotFence(' Plot2D ')).toEqual({ dimension: 2, local: false })
    expect(plotFence('python')).toBeNull()
    expect(plotFence('plotting')).toBeNull()
  })

  it('draws in space with ```plot3d, where z = 2 is a plane', () => {
    const spec = readPlot('z = 2', new Map(), { dimension: 3, local: false })
    expect(spec.three).toBe(true)
    expect(spec.params).toEqual([])
    expect(spec.solids.map((solid) => solid.kind)).toEqual(['surface'])
    // And what has no z, over all heights.
    expect(readPlot('y = x^2', new Map(), { dimension: 3, local: false }).solids.map((solid) => solid.kind)).toEqual(['level'])
  })

  it('draws in the plane with ```plot2d, where z is a value', () => {
    const spec = readPlot('y = z x\nz = x + 1', new Map(), { dimension: 2, local: false })
    expect(spec.three).toBe(false)
    expect(readPlot('x^2 + y^2 = z\nz = 4', new Map(), { dimension: 2, local: false }).items.map((item) => item.kind)).toEqual(['implicit'])
  })

  it('takes no values from the note with `local`', () => {
    const note = new Map([['a', 2]])
    expect(readPlot('z = a x', note).fromNote).toEqual([{ name: 'a', value: 2 }])
    const local = readPlot('z = a x', note, { dimension: null, local: true })
    expect(local.fromNote).toEqual([])
    expect(local.problems).toEqual([{ line: 0, problem: { kind: 'unknown', symbols: ['a'] } }])
  })

  it('uses values from the note', () => {
    const spec = readPlot('z = a x^2', new Map([['a', 2]]))
    expect(spec.fromNote).toEqual([{ name: 'a', value: 2 }])
    expect(spec.solids).toHaveLength(1)
  })
})

describe('the scene in three dimensions', () => {
  it.each([
    ['x = 0\ny = 0', 0, 0],
    ['0 = x\n0 = y', 0, 0],
    ['x = 0.0001\ny = -0.0001', 0.0001, -0.0001]
  ] as const)('keeps both upright planes and their intersection in the automatic box for %s', (source, x, y) => {
    const spec = readPlot(source, new Map(), { dimension: 3, local: false })
    const scene = buildSolidScene(spec)
    expect(scene.box.x0).toBeLessThan(x)
    expect(scene.box.x1).toBeGreaterThan(x)
    expect(scene.box.y0).toBeLessThan(y)
    expect(scene.box.y1).toBeGreaterThan(y)
    const { segments } = solidIntersections(scene)
    expect(segments.length).toBeGreaterThan(0)
    for (const p of segments.flat()) {
      const [a, b] = worldOf(scene, p)
      expect(a).toBeCloseTo(x, 10)
      expect(b).toBeCloseTo(y, 10)
    }
  })

  it('shows a graph over the usual square, and as high as it goes', () => {
    const scene = buildSolidScene(readPlot('z = x^2 + y^2'))
    expect([scene.box.x0, scene.box.x1, scene.box.y0, scene.box.y1]).toEqual([-5, 5, -5, 5])
    expect(scene.box.z1).toBeGreaterThan(50)
    expect(scene.box.z0).toBeLessThan(0.01)
    // A cube, whatever the heights.
    expect(scene.scale).toEqual([1, 1, 1])
    expect(scene.triangleItem.length).toBeGreaterThan(1000)
  })

  it('shows a graph only where it has values, as a hemisphere, down to its rim', () => {
    const scene = buildSolidScene(readPlot('z = \\sqrt{9 - x^2 - y^2}'))
    expect(scene.box.x1).toBeGreaterThan(3)
    expect(scene.box.x1).toBeLessThan(3.5)
    expect(scene.box.z0).toBeLessThanOrEqual(0)
    // The triangles reach the rim, where z is 0.
    let lowest = Infinity
    for (let i = 2; i < scene.triangles.length; i += 3) lowest = Math.min(lowest, scene.triangles[i])
    expect(worldOf(scene, [0, 0, lowest])[2]).toBeLessThan(0.05)
  })

  it('keeps a sphere round: the sides of its box as they are', () => {
    const scene = buildSolidScene(readPlot('x^2 + y^2 + z^2 = 4'))
    for (const [from, to] of [
      [scene.box.x0, scene.box.x1],
      [scene.box.z0, scene.box.z1]
    ])
      expect(to - from).toBeCloseTo(4.4, 0)
    expect(scene.scale).toEqual([1, 1, 1])
    // Every corner of the triangles is on the sphere.
    for (let i = 0; i < scene.triangles.length; i += 3 * 50) {
      const [x, y, z] = worldOf(scene, [scene.triangles[i], scene.triangles[i + 1], scene.triangles[i + 2]])
      expect(Math.hypot(x, y, z)).toBeCloseTo(2, 1)
    }
  })

  it('fits a helix in a tall box, with the box ranges as written', () => {
    const scene = buildSolidScene(readPlot('(\\cos t, \\sin t, t), 0 \\le t \\le 4\\pi'))
    expect(scene.scale[2]).toBe(1)
    expect(scene.scale[0]).toBeLessThan(0.3)
    const written = buildSolidScene(readPlot('(\\cos t, \\sin t, t)\nz \\in [0, 2]'))
    expect([written.box.z0, written.box.z1]).toEqual([0, 2])
  })

  it('does not draw across where an equation jumps, as 1/x does', () => {
    const scene = buildSolidScene(readPlot('z x = 1\nx \\in [-1, 1]\ny \\in [-1, 1]\nz \\in [-5, 5]'))
    for (let i = 0; i < scene.triangles.length; i += 3) {
      const [x, , z] = worldOf(scene, [scene.triangles[i], scene.triangles[i + 1], scene.triangles[i + 2]])
      expect(Math.abs(x * z - 1)).toBeLessThan(0.3)
    }
  })

  it('fits a cylindrical graph out to the radius written, past the usual square', () => {
    const scene = buildSolidScene(readPlot('z = r^2, 0 \\le r \\le 10'))
    expect(scene.box.x1).toBeGreaterThanOrEqual(10)
    expect(scene.box.y0).toBeLessThanOrEqual(-10)
    expect(scene.box.z1).toBeGreaterThanOrEqual(100)
    // Also written on a line of its own.
    const apart = buildSolidScene(readPlot('z = r^2\nr \\in [0, 10]'))
    expect(apart.box.x1).toBeGreaterThanOrEqual(10)
    expect(apart.box.z1).toBeGreaterThanOrEqual(100)
  })

  it('finds a small sphere, though it is less than a cell of the first search', () => {
    const scene = buildSolidScene(readPlot('x^2 + y^2 + z^2 = 0.01'))
    expect(scene.box.x1).toBeGreaterThanOrEqual(0.1)
    expect(scene.box.x1).toBeLessThan(0.13)
    expect(scene.triangleItem.length).toBeGreaterThan(500)
  })

  it('makes the box of a graph wide enough for a point beside it', () => {
    const scene = buildSolidScene(readPlot('z = x y\nP = (20, 0, 0)'))
    expect(scene.box.x1).toBeGreaterThanOrEqual(20)
    expect(scene.points).toHaveLength(1)
    // And keeps the usual square when what else is drawn fits in it.
    expect(buildSolidScene(readPlot('z = x y\nP = (1, 0, 0)')).box.x1).toBe(5)
  })

  it('draws a cylinder over a polar curve, as high as the box', () => {
    const scene = buildSolidScene(readPlot('r = 2\nz \\in [0, 3]', new Map(), { dimension: 3, local: false }))
    expect([scene.box.z0, scene.box.z1]).toEqual([0, 3])
    expect(scene.box.x1).toBeCloseTo(2.2, 1)
    expect(scene.triangleItem.length).toBeGreaterThan(1000)
    for (let i = 0; i < scene.triangles.length; i += 3 * 40) {
      const [x, y] = worldOf(scene, [scene.triangles[i], scene.triangles[i + 1], scene.triangles[i + 2]])
      expect(Math.hypot(x, y)).toBeCloseTo(2, 1)
    }
  })

  it('draws the sides of a region, each where the others hold, and sizes the box by them', () => {
    const scene = buildSolidScene(readPlot('0 \\le z \\le 4 - x^2 - y^2'))
    expect(scene.box.x1).toBeGreaterThan(2)
    expect(scene.box.x1).toBeLessThan(2.5)
    expect(scene.box.z1).toBeGreaterThan(3.9)
    expect(scene.box.z1).toBeLessThan(4.5)
    expect(scene.clear).toEqual([true, true])
    // Every corner on the cap or the floor, and inside the other.
    for (let i = 0; i < scene.triangles.length; i += 3 * 7) {
      const [x, y, z] = worldOf(scene, [scene.triangles[i], scene.triangles[i + 1], scene.triangles[i + 2]])
      expect(z).toBeGreaterThan(-0.05)
      expect(z).toBeLessThan(4 - x * x - y * y + 0.15)
    }
  })

  it('sees through a surface written transparent, and through all when the view says so', () => {
    const scene = buildSolidScene(readPlot('x^2 + y^2 + z^2 = 4, \\text{transparent}\nA = (0, 0, 0)'))
    expect(scene.clear).toEqual([true, false])
    const triangles = solidMarks(scene, DEFAULT_CAMERA).marks.filter((mark) => mark.kind === 'triangle')
    expect(triangles.every((mark) => mark.kind === 'triangle' && mark.alpha < 1)).toBe(true)
    const solid = buildSolidScene(readPlot('x^2 + y^2 + z^2 = 4'))
    expect(solidMarks(solid, DEFAULT_CAMERA).marks.some((mark) => mark.kind === 'triangle' && mark.alpha < 1)).toBe(false)
    expect(solidMarks(solid, { ...DEFAULT_CAMERA, clear: true }).marks.every((mark) => mark.kind !== 'triangle' || mark.alpha < 1)).toBe(true)
    expect(solidSvg(scene)).toContain('fill-opacity="0.4"')
  })

  it('keeps a narrow peak whole, and leaves out only spikes that grow without end', () => {
    const peak = buildSolidScene(readPlot('z = e^{-4(x^2 + y^2)}'))
    expect(peak.box.z1).toBeGreaterThanOrEqual(1)
    const spike = buildSolidScene(readPlot('z = \\frac{1}{x^2 + y^2}'))
    expect(spike.box.z1).toBeLessThan(20)
  })

  it('does not join a graph across a pole between points of the grid', () => {
    const scene = buildSolidScene(readPlot('z = \\frac{1}{x - 0.03}'))
    for (let i = 0; i < scene.triangles.length; i += 9) {
      const xs = [0, 3, 6].map((k) => worldOf(scene, [scene.triangles[i + k], scene.triangles[i + k + 1], scene.triangles[i + k + 2]])[0])
      expect(Math.min(...xs) < 0.03 && Math.max(...xs) > 0.03).toBe(false)
    }
    // Nor its lines.
    for (const line of scene.lines) {
      for (let i = 0; i + 5 < line.points.length; i += 3) {
        const [a, b] = [line.points[i], line.points[i + 3]]
        if (Number.isNaN(a) || Number.isNaN(b)) continue
        const [xa, xb] = [worldOf(scene, [a, 0, 0])[0], worldOf(scene, [b, 0, 0])[0]]
        expect(Math.min(xa, xb) < 0.03 && Math.max(xa, xb) > 0.03).toBe(false)
      }
    }
    // A smooth surface keeps all its triangles.
    expect(buildSolidScene(readPlot('z = \\sin x \\cos y')).triangleItem.length).toBe(2 * 48 * 48)
  })

  it('draws a family of many surfaces', () => {
    const spec = readPlot('z = x y + c, c \\in \\{' + Array.from({ length: 20 }, (_, i) => i).join(', ') + '\\}')
    const scene = buildSolidScene(spec)
    expect(() => solidMarks(scene, DEFAULT_CAMERA)).not.toThrow()
    expect(solidSvg(scene, DEFAULT_CAMERA)).toContain('<svg')
    // This case projects and serializes all twenty surfaces even on shared runners.
  }, 30_000)

  it('changes with a slider', () => {
    const spec = readPlot('A = (a, 0, 0)\na = 1\nx \\in [-5, 5]\ny \\in [-5, 5]\nz \\in [-5, 5]')
    const first = buildSolidScene(spec)
    const moved = buildSolidScene(spec, { values: { a: 3 } })
    expect(worldOf(first, first.points[0].at)[0]).toBeCloseTo(1)
    expect(worldOf(moved, moved.points[0].at)[0]).toBeCloseTo(3)
  })
})

describe('drawing in three dimensions', () => {
  it('paints what is far first, and finds what is under the pointer', () => {
    const scene = buildSolidScene(readPlot('z = 0 x\nx \\in [-1, 1]\ny \\in [-1, 1]\nz \\in [-1, 1]'))
    const { marks, view } = solidMarks(scene, DEFAULT_CAMERA)
    const depths = marks.filter((mark) => mark.kind === 'triangle').map((mark) => (mark as { depth: number }).depth)
    expect(depths).toEqual([...depths].sort((a, b) => a - b))
    const [x, y] = view.project([0.5, -0.25, 0])
    const found = solidAt(scene, marks, x, y)
    expect(found?.at[0]).toBeCloseTo(0.5, 2)
    expect(found?.at[1]).toBeCloseTo(-0.25, 2)
    expect(found?.at[2]).toBeCloseTo(0, 6)
  })

  it('hides what is behind a surface', () => {
    // A point under a plane, seen from above: the plane is painted over it.
    const scene = buildSolidScene(readPlot('z = 0 x\nP = (0, 0, -0.5)\nx \\in [-1, 1]\ny \\in [-1, 1]\nz \\in [-1, 1]'))
    const { marks, view } = solidMarks(scene, { ...DEFAULT_CAMERA, elevation: 1.2 })
    const [x, y] = view.project([0, 0, -0.5])
    expect(solidAt(scene, marks, x, y)?.item).toBe(0)
  })

  it('writes SVG with the box in the text color, and the axes named', () => {
    const svg = solidSvg(buildSolidScene(readPlot('z = x y')))
    expect(svg).toMatch(/^<svg [^>]*class="plot-svg plot-svg-3d"/)
    expect(svg).toContain('fill="currentColor" fill-opacity="0.035"')
    for (const name of ['x', 'y', 'z']) expect(svg).toContain(`>${name}</text>`)
    expect(svg).toMatch(/fill="rgb\(\d+,\d+,\d+\)"/)
  })
})

describe('Wolfram Language in three dimensions', () => {
  it('writes surfaces, curves, points and equations with the 3D functions', () => {
    const code = plotWolfram(
      readPlot(
        [
          'z = a x^2 + y^2, x^2 + y^2 \\le 4',
          '(\\cos t, \\sin t, t), 0 \\le t \\le 2\\pi',
          'x^2 + y^2 + z^2 = 9',
          'P = (1, 2, 3)',
          'a = 1',
          'x \\in [-3, 3]',
          'y \\in [-3, 3]',
          'z \\in [-3, 3]'
        ].join('\n')
      )
    )
    expect(code).toContain('Plot3D[Evaluate[a*x^2 + y^2], {x, -3, 3}, {y, -3, 3}, RegionFunction -> Function[{x, y, z}, x^2 + y^2 <= 4]')
    expect(code).toContain('ParametricPlot3D[Evaluate[{Cos[t], Sin[t], t}], {t, 0, 2*Pi}')
    expect(code).toContain('ContourPlot3D[Evaluate[x^2 + y^2 + z^2 - 9 == 0], {x, -3, 3}, {y, -3, 3}, {z, -3, 3}')
    expect(code).toContain('Point[{1, 2, 3}]')
    expect(code).toContain('PlotRange -> {{-3, 3}, {-3, 3}, {-3, 3}}, AxesLabel -> {"x", "y", "z"}, BoxRatios -> {1, 1, 1}')
    expect(code).toMatch(/^Manipulate\[/)
    expect(code).toContain('{{a, 1}, 0, 10}')
  })
})
