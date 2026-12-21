import { describe, expect, it } from 'vitest'
import { askSolid } from './solidExamples'

describe('exact intersections of surfaces', () => {
  it('finds a contact missed by the mesh, preserving offsets given by a fraction and a decimal', async () => {
    const [cut] = await askSolid('z = (x-1/3)^2 + (y-0.2)^2\nz = 0')
    expect(cut).toEqual({
      items: [0, 1],
      points: [{ at: [1 / 3, 1 / 5, 0], latex: ['\\frac{1}{3}', '\\frac{1}{5}', '0'] }],
      curves: []
    })
  }, 60_000)

  it('verifies an oblique tangent plane and an exact radical against the original equations', async () => {
    const [p] = await askSolid('z = x^2 + y^2\nz = 2x-1')
    expect(p.points.map(point => point.at)).toEqual([[1, 0, 1]])
    const [q] = await askSolid('x^2+y^2+z^2=1\nx+y+z=\\sqrt{3}')
    expect(q.curves).toEqual([])
    expect(q.points).toHaveLength(1)
    for (const c of q.points[0].at) expect(c).toBeCloseTo(1 / Math.sqrt(3), 12)
    for (const latex of q.points[0].latex) expect(latex).toContain('\\sqrt{3}')
  }, 60_000)

  it('finds the common point of two tangent spheres and distinguishes a small gap', async () => {
    const [contact] = await askSolid('x^2+y^2+z^2=1\n(x-2)^2+y^2+z^2=1')
    expect(contact.points.map(point => point.at)).toEqual([[1, 0, 0]])
    const [gap] = await askSolid('x^2+y^2+z^2=1\n(x-2.000001)^2+y^2+z^2=1')
    expect(gap).toEqual({ items: [0, 1], points: [], curves: [] })
  }, 60_000)

  it('draws a tangent line once and retains a whole circle of contact', async () => {
    const [line] = await askSolid('z=(y-2x-1/3)^2\nz=0')
    expect(line.points).toEqual([])
    expect(line.curves).toHaveLength(1)
    expect(line.curves[0].latex).toContain('\\frac{1}{3}')
    for (const [x, y, z] of line.curves[0].paths.flat()) {
      expect(y - 2 * x).toBeCloseTo(1 / 3, 12)
      expect(z).toBe(0)
    }
    const [ring] = await askSolid('z = (x^2+y^2-2)^2\nz = 0')
    expect(ring.points).toEqual([])
    expect(ring.curves).toHaveLength(1)
    expect(ring.curves[0].latex).toContain('\\sqrt{2}')
    for (const [x, y] of ring.curves[0].paths.flat()) expect(x * x + y * y).toBeCloseTo(2, 12)
  }, 60_000)

  it('keeps isolated quartic contacts without mistaking a sign-changing section for one', async () => {
    const [single] = await askSolid('z=(x-1/3)^4+(y-1/5)^2\nz=0')
    expect(single.points.map(point => point.at)).toEqual([[1 / 3, 1 / 5, 0]])
    const [both] = await askSolid('z=(x^2-1)^2+(y-x)^2\nz=0')
    expect(both.points.map(point => point.at).sort()).toEqual([[-1, -1, 0], [1, 1, 0]])
    expect(await askSolid('z=(x^2-1)^2+y^2\nz=1/4')).toEqual([])
  }, 60_000)

  it('reports a whole plane section and its isolated triple intersections separately', async () => {
    const cuts = await askSolid('x^2+y^2+z^2=2\nz=0\nx=0')
    expect(cuts.map(cut => cut.items)).toEqual([[0, 1], [0, 2], [1, 2], [0, 1, 2]])
    expect(cuts[0].curves).toHaveLength(1)
    expect(cuts[3].points.map(point => point.at[1]).sort((a, b) => a - b)).toEqual([-Math.SQRT2, Math.SQRT2])
  }, 60_000)

  it('preserves the sign of a hemisphere when cutting it at a height', async () => {
    const graph = 'z=\\sqrt{1-(x-1/3)^2-y^2}\nz='
    const [top] = await askSolid(graph + '1')
    expect(top.points.map(p => p.at)).toEqual([[1/3, 0, 1]])
    const [bottom] = await askSolid(graph + '-1')
    expect(bottom).toMatchObject({ points: [], curves: [] })
    const [rim] = await askSolid(graph + '0')
    expect(rim.curves).toHaveLength(1)
  }, 60_000)

  it('finds all tangent lines of a sine wave within the box', async () => {
    const [cut] = await askSolid('z = \\sin x\nz = 1', [-5, 5, -1, 1, -2, 2])
    const xs = cut.curves.map(c => c.paths[0][0][0]).sort((a, b) => a - b)
    expect(xs).toEqual([-3 * Math.PI / 2, Math.PI / 2])
    expect(cut.curves.every(c => c.latex.includes('\\pi'))).toBe(true)
    expect(await askSolid('z = \\cos(10000x)\nz = 1')).toEqual([])
  }, 60_000)

  it('keeps every real branch of a quartic section with a repeated root', async () => {
    const [cut] = await askSolid('z=(x-1/3)^2(x^2-1)\nz=0', [-2, 2, -1, 1, -2, 2])
    const xs = cut.curves.map(c => c.paths[0][0][0]).sort((a, b) => a - b)
    expect(xs).toEqual([-1, 1/3, 1])
  }, 60_000)

  it('does not replace an unsolved group with a false empty answer', async () => {
    const cuts = await askSolid('z=x^3+y^2\nz=0\nz=x')
    expect(cuts.map(cut => cut.items)).toEqual([[1, 2], [0, 1, 2]])
    expect(cuts[1].points.map(p => p.at)).toEqual([[0, 0, 0]])
    const [clipped] = await askSolid('z=(x-1/3)^2+y^2\nz=0', [1, 2, -1, 1, -1, 1])
    expect(clipped).toEqual({ items: [0, 1], points: [], curves: [] })
  }, 60_000)
})
