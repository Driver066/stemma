import { terminal } from './circuit'
import type { Circuit, Part } from './circuit'

export interface Point { x: number; y: number }

// A compact grid of terminal, clearance and waypoint lines. Include the centre
// of every obstacle on both axes so no edge can jump over a blocked rectangle.
function grid(parts: Part[], width: number, height: number, pins: (Point[] | null)[]) {
  const X = new Set([4, width - 4]), Y = new Set([4, height - 4])
  const terminals = new Map<number, Point>()
  for (const p of parts) {
    const vertical = p.turn % 2 !== 0
    X.add(p.x); Y.add(p.y)
    for (const n of [2 * p.id, 2 * p.id + 1]) {
      const t = terminal(p, n)
      terminals.set(n, t)
      X.add(t.x); Y.add(t.y)
    }
    for (const sign of [-1, 1]) {
      X.add(p.x + sign * (vertical ? 35 : 65))
      Y.add(p.y + sign * (vertical ? 65 : 50))
    }
    if (vertical) X.add(p.x + (p.x > width - 190 ? -105 : 105))
  }
  for (const list of pins) for (const p of list ?? []) { X.add(p.x); Y.add(p.y) }
  const sorted = (lines: Set<number>, max: number) => [...lines].filter(v => v >= 0 && v <= max).sort((a, b) => a - b)
  const xs = sorted(X, width), ys = sorted(Y, height), cols = xs.length, count = cols * ys.length
  const index = (p: Point) => xs.indexOf(p.x) + cols * ys.indexOf(p.y)
  const point = (i: number) => ({ x: xs[i % cols], y: ys[Math.floor(i / cols)] })
  const blocked = new Int32Array(count)
  function box(x: number, y: number, w: number, h: number, value: number) {
    for (let j = 0; j < ys.length; j++) if (Math.abs(ys[j] - y) < h) {
      for (let i = 0; i < cols; i++) if (Math.abs(xs[i] - x) < w) blocked[j * cols + i] += value
    }
  }
  for (const p of parts) {
    if (p.turn % 2) {
      box(p.x, p.y, 30, 45, 1)
      box(p.x + (p.x > width - 190 ? -40 : 40), p.y, 62, 23, 1)
    } else box(p.x, p.y, 45, 48, 1)
  }
  function pad(n: number, value: number) {
    const t = terminals.get(n)!
    box(t.x, t.y, 13, 13, value)
  }
  for (const n of terminals.keys()) pad(n, 1)
  const port = (n: number) => index(terminals.get(n)!)
  return { xs, ys, cols, count, blocked, pad, port, index, point }
}

interface Visit { state: number; cost: number; estimate: number }

// A* over horizontal and vertical arrivals separately, as only a change
// of direction costs a bend. Soft obstacles allow a route even when the
// user drags parts on top of one another or traps a terminal at an edge.
export function routeWires(parts: Part[], wires: Circuit['wires'], width: number, height: number,
  vias: (Point[] | null)[] = []): Point[][] {
  if (!wires.length) return []
  const { xs, ys, cols, count, blocked, pad, port, index, point } = grid(parts, width, height, vias)
  const costs = new Float64Array(2 * count), parent = new Int32Array(2 * count)
  const occupied = new Uint8Array(count), used = new Uint8Array(2 * count)
  const bend = 24
  const byId = new Map(parts.map(p => [p.id, p]))
  const axis = (n: number) => byId.get(Math.floor(n / 2))!.turn % 2
  // Large boards trade shortest possible length for fewer search expansions
  // during drag. All weights still strongly favour unobstructed routes.
  const weight = Math.min(3, Math.max(1, count / 1800))

  function connect(start: number, end: number, initial: number | null, final: number | null, pinAxis: number): number[] {
    const startAxis = initial === null ? pinAxis : axis(initial)
    const endAxis = final === null ? pinAxis : axis(final)
    const startCost = initial === null ? 20 : 10
    const endCost = final === null ? 20 : 10
    const goal = point(end)
    const queue: Visit[] = []
    costs.fill(Infinity)
    function offer(state: number, cost: number, from: number) {
      if (costs[state] <= cost) return
      costs[state] = cost
      parent[state] = from
      const i = state >> 1
      const dx = Math.abs(xs[i % cols] - goal.x), dy = Math.abs(ys[Math.floor(i / cols)] - goal.y)
      const estimate = cost + weight * (dx + dy) + ((state % 2 ? dx : dy) ? bend : 0)
      let k = queue.length
      while (k && queue[(k - 1) >> 1].estimate > estimate) {
        queue[k] = queue[(k - 1) >> 1]
        k = (k - 1) >> 1
      }
      queue[k] = { state, cost, estimate }
    }
    offer(start * 2, startAxis === 1 ? startCost : 0, -1)
    offer(start * 2 + 1, startAxis === 0 ? startCost : 0, -1)
    for (;;) {
      const { state, cost } = queue[0], last = queue.pop()!
      if (queue.length) {
        let k = 0
        while (2 * k + 1 < queue.length) {
          let child = 2 * k + 1
          if (queue[child + 1]?.estimate < queue[child].estimate) child++
          if (queue[child].estimate >= last.estimate) break
          queue[k] = queue[child]
          k = child
        }
        queue[k] = last
      }
      if (costs[state] < cost) continue
      costs[state] = -1 // closed
      const i = state >> 1
      if (i === end) {
        const path: number[] = []
        for (let s = state; s >= 0; s = parent[s]) path.push(s >> 1)
        return path.reverse()
      }
      const x = i % cols, y = Math.floor(i / cols)
      function visit(next: number, axis: number, length: number) {
        const turn = state % 2 !== axis ? bend : 0
        const overlap = used[2 * Math.min(i, next) + axis] ? 200 + 6 * length : 0
        const crossing = occupied[next] && next !== end ? 70 : 0
        const obstacle = next === end ? (endAxis !== axis ? endCost : 0) : 1e6 * blocked[next]
        offer(2 * next + axis, cost + length + turn + overlap + crossing + obstacle, state)
      }
      if (x) visit(i - 1, 0, xs[x] - xs[x - 1])
      if (x + 1 < cols) visit(i + 1, 0, xs[x + 1] - xs[x])
      if (y) visit(i - cols, 1, ys[y] - ys[y - 1])
      if (i + cols < count) visit(i + cols, 1, ys[y + 1] - ys[y])
    }
  }

  return wires.map(([a, b], wire) => {
    const pins = (vias[wire] ?? []).map(index).filter(i => !blocked[i])
    const from = port(a), to = port(b)
    const u = point(from), v = point(to)
    const pinAxis = Math.abs(u.x - v.x) >= Math.abs(u.y - v.y) ? 0 : 1
    const vertices = [from]
    for (const target of [...pins, to]) {
      // Only open the pads belonging to this leg. Pulling a pin beyond
      // the far terminal should never take a shortcut through that terminal.
      const first = vertices.length === 1, last = target === to
      if (first) pad(a, -1)
      if (last) pad(b, -1)
      const path = connect(vertices[vertices.length - 1], target, first ? a : null, last ? b : null, pinAxis)
      if (first) pad(a, 1)
      if (last) pad(b, 1)
      for (let k = 1; k < path.length; k++) {
        const i = path[k - 1], j = path[k], step = j - i
        used[2 * Math.min(i, j) + Number(Math.abs(step) === cols)] = 1
        occupied[j] = occupied[i] = 1
        if (k > 1 && i - path[k - 2] === step) vertices.pop()
        vertices.push(j)
      }
    }
    if (vertices.length === 1) vertices.push(to)
    return vertices.map(point)
  })
}
