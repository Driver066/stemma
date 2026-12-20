import { describe, expect, it } from 'vitest'
import { symbolsIn } from '../../src/shared/formulas/expression'
import type { Expr } from '../../src/shared/formulas/expression'
import { compile } from '../../src/shared/plot/compile'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import { solidExactRequest } from '../../src/shared/plot/solidExact'

function requestFor(source: string, values: Record<string, number> = {}, note = new Map<string, number>()) {
  const spec = readPlot(source, note, { dimension: 3, local: false })
  expect(spec.problems).toEqual([])
  return solidExactRequest(spec, values, buildSolidScene(spec, { values, draft: true }))
}

describe('preparing exact intersections', () => {
  it('sends the equations even when the mesh sees no off-grid contact', () => {
    const spec = readPlot('z = (x-1/3)^2 + (y-1/5)^2\nz = 0', new Map(), { dimension: 3, local: false })
    const scene = buildSolidScene(spec, { draft: true })
    const { x0, x1, y0, y1, z0, z1 } = scene.box
    const { items, request } = solidExactRequest(spec, {}, { ...scene, triangles: new Float64Array(), triangleItem: new Uint16Array() })!
    expect(items).toEqual([0, 1])
    expect(request).toMatchObject({ op: 'plotIntersections', bounds: [x0, x1, y0, y1, z0, z1] })
    expect(request.vars?.map(v => v.name)).toEqual(['x', 'y', 'z'])
    const [a, b] = (request.exprs as Expr[]).map(e => compile(e, new Map()))
    expect(a({ x: 1 / 3, y: 1 / 5, z: 0 })).toBe(0)
    expect(b({ x: 0, y: 0, z: 1 })).toBe(1)
  })

  it('keeps fractions and radicals symbolic and uses the current slider and note values', () => {
    const source = 'a = 1\nb = a/3\nz = (x-b)^2 + (y-\\sqrt{2})^2\nz = k'
    const a = 0.123456789012345
    const { request } = requestFor(source, { a }, new Map([['k', 2.5]]))!
    const [f, g] = request.exprs as Expr[]
    expect(symbolsIn(f).sort()).toEqual(['x', 'y', 'z'])
    expect(JSON.stringify(f)).toContain('"kind":"divide"')
    expect(JSON.stringify(f)).toContain('"kind":"root"')
    expect(compile(f, new Map())({ x: a / 3, y: Math.SQRT2, z: 0 })).toBe(0)
    expect(compile(g, new Map())({ z: 2.5 })).toBe(0)
  })

  it('expands a local function and each member of a family', () => {
    const source = 'f(x) = x^2\na = 0.5\nz = f(y) + c x, c \\in \\{a, 2a\\}\nz = 0'
    const { request } = requestFor(source)!
    const [f, g] = (request.exprs as Expr[]).map(e => compile(e, new Map()))
    const at = { x: 2, y: 3, z: 10 }
    expect(f(at)).toBe(0)
    expect(g(at)).toBe(-1)
  })

  it('leaves clipped surfaces, patches, regions and unsupported equations to the mesh', () => {
    const { items } = requestFor('z = x^2, x > 0\nz = 1\n(u,v,u v)\nz = \\sin x + y\nx^2+y^2+z^2 = 4\nx^2+y^2+z^2 < 1')!
    expect(items).toEqual([1, 4])
    expect(requestFor('z = x/x\nz = 1')).toBeNull()
    expect(requestFor('z = \\sqrt{x} + y\nz = 0')).toBeNull()
    expect(requestFor('z = x/0\nz = 2')).toBeNull()
  })

  it('limits degree, size and number of distinct surfaces before starting SymPy', () => {
    expect(requestFor('z = x^3 y^2\nz = 1')).toBeNull()
    expect(requestFor('z = x^{100}\nz = 1')).toBeNull()
    expect(requestFor('z = ' + Array(75).fill('x').join('+') + '\nz = 0')).toBeNull()
    expect(requestFor('z = x\nz = x\nz = 1\nz = 2\nz = 3\nz = 4\nz = 5')?.items).toEqual([0, 2, 3, 4, 5])
  })
})
