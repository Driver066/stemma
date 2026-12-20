import { describe, expect, it } from 'vitest'
import { part, preset, terminal } from '../../src/shared/lab/circuit'
import type { Circuit, Part } from '../../src/shared/lab/circuit'
import { routeWires } from '../../src/shared/lab/routing'
import type { Point } from '../../src/shared/lab/routing'

// Check whole segments, including spans where no bend is present.
function clear(parts: Part[], wires: Circuit['wires'], routes: Point[][]) {
  const get = (n: number) => parts.find(p => p.id === Math.floor(n / 2))!
  for (const [k, path] of routes.entries()) {
    const [a, b] = wires[k]
    expect(path[0]).toEqual(terminal(get(a), a))
    expect(path.at(-1)).toEqual(terminal(get(b), b))
    path.slice(1).forEach((q, i) => {
      const p = path[i]
      expect(p.x === q.x || p.y === q.y).toBe(true)
      const distance = ({ x, y }: Point) => Math.hypot(
        Math.max(0, Math.min(p.x, q.x) - x, x - Math.max(p.x, q.x)),
        Math.max(0, Math.min(p.y, q.y) - y, y - Math.max(p.y, q.y)))
      for (const part of parts) {
        expect(distance(part)).toBeGreaterThanOrEqual(28)
        for (const n of [part.id * 2, part.id * 2 + 1]) {
          if (n !== a && n !== b) expect(distance(terminal(part, n))).toBeGreaterThan(12)
        }
      }
    })
  }
}

describe('DC wire routes', () => {
  it('does not run along the battery or switch to reach their outer terminals', () => {
    const parts = [part(1, 'battery', 125, 80), part(3, 'switch', 365, 105)]
    for (const pair of [[2, 7], [7, 2], [2, 6], [3, 7]] as const) {
      const wires: Circuit['wires'] = [[...pair]]
      clear(parts, wires, routeWires(parts, wires, 660, 330))
    }
  })
  it('keeps the two leads on opposite sides of the switch separate', () => {
    const parts = [part(1, 'battery', 265, 75), part(2, 'resistor', 450, 275), part(3, 'switch', 150, 195)]
    const wires: Circuit['wires'] = [[2, 6], [7, 5]]
    clear(parts, wires, routeWires(parts, wires, 660, 330))
  })
  it('separates parallel wires around an intervening part', () => {
    const parts = [part(1, 'battery', 125, 165), part(2, 'resistor', 525, 165), part(3, 'switch', 330, 165)]
    const wires: Circuit['wires'] = [[3, 4], [2, 5]]
    const routes = routeWires(parts, wires, 660, 330)
    clear(parts, wires, routes)
    const offsets = routes.map(path => path.find(p => p.y !== 165)!.y - 165)
    expect(offsets[0] * offsets[1]).toBeLessThan(0)
  })
  it('respects waypoints, ignoring ones obscured by a part or terminal', () => {
    const parts = [part(1, 'battery', 125, 165), part(2, 'resistor', 525, 165)]
    const wires: Circuit['wires'] = [[3, 4]]
    for (const pin of [{ x: 310, y: 275 }, { x: 475, y: 55 }]) {
      const routes = routeWires(parts, wires, 660, 330, [[pin]])
      clear(parts, wires, routes)
      expect(routes[0]).toContainEqual(pin)
      expect(routes[0].slice(0, -1)).not.toContainEqual(terminal(parts[1], 4))
    }
    for (const x of [125, 75]) expect(routeWires(parts, wires, 660, 330, [[{ x, y: 165 }]])[0]).toHaveLength(2)
  })
  it('fits a rotated part, edge terminals and same-part short on a resized board', () => {
    const parts = [part(1, 'battery', 55, 55, 1), part(2, 'lamp', 945, 545, 3)]
    const wires: Circuit['wires'] = [[2, 3], [3, 5], [2, 4]]
    const routes = routeWires(parts, wires, 1000, 600)
    clear(parts, wires, routes)
    for (const { x, y } of routes.flat()) expect(x >= 0 && x <= 1000 && y >= 0 && y <= 600).toBe(true)
  })
  it.each(['series', 'parallel', 'simple'] as const)('keeps the %s preset compact', name => {
    const { parts, wires } = preset(name)
    const routes = routeWires(parts, wires, 660, 330)
    clear(parts, wires, routes)
    for (const path of routes) expect(path.length).toBeLessThanOrEqual(3)
  })
})
