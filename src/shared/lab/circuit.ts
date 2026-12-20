export const componentKinds = ['battery', 'resistor', 'lamp', 'switch', 'ammeter', 'voltmeter'] as const
export type ComponentKind = typeof componentKinds[number]
export const symbols = { battery: 'E', resistor: 'R', lamp: 'L', switch: 'S', ammeter: 'A', voltmeter: 'V' }
export interface Part {
  id: number
  type: ComponentKind
  x: number
  y: number
  turn: number
  /** V, Ω, or 0/1 for an open/closed switch. */
  value: number
}
export interface Circuit {
  kind: 'circuit'
  width?: number
  height?: number
  /** Optional pin per wire, in board coordinates. Absent in older notes. */
  vias?: ({ x: number; y: number }[] | null)[]
  parts: Part[]
  /** Terminal numbers 2*id and 2*id+1 are positive and negative respectively. */
  wires: [number, number][]
  probe: number | null
}

export const partLimit = 24
export const defaultBoard = { width: 660, height: 330 }
export const maxBoard = { width: 1800, height: 1200 }
export const minBoard = { width: 400, height: 240 }
export const wireLimit = 64
export function part(id: number, type: ComponentKind, x: number, y: number, turn = 0): Part {
  return { id, type, x, y, turn, value: { battery: 6, resistor: 100, lamp: 60, switch: 1, ammeter: 0, voltmeter: 0 }[type] }
}

export function preset(layout: 'simple' | 'series' | 'parallel' | 'empty'): Circuit {
  if (layout === 'empty') return { kind: 'circuit', parts: [], wires: [], probe: null }
  const s: Circuit = {
    kind: 'circuit', probe: 1,
    parts: [part(1, 'battery', 330, 270), part(2, 'switch', 100, 164, 3), part(3, 'ammeter', 560, 164, 1)],
    wires: [[2, 4], [5, 8], [7, 3]]
  }
  if (layout === 'series') {
    s.parts.push(part(4, 'resistor', 224, 58), part(5, 'resistor', 436, 58))
    s.wires.push([9, 10], [11, 6])
  } else {
    s.parts.push(part(4, 'resistor', 330, 58), part(5, layout === 'parallel' ? 'resistor' : 'voltmeter', 330, 164))
    s.wires.push([9, 6], [8, 10], [9, 11])
  }
  return s
}

export function terminal(p: Part, end: number) {
  const sign = (end % 2 ? 1 : -1) * (p.turn < 2 ? 1 : -1)
  return { x: p.x + (p.turn % 2 ? 0 : sign * 50), y: p.y + (p.turn % 2 ? sign * 50 : 0) }
}

export interface Reading { voltage: number | null; current: number; power: number }
type Solution = { issue: 'short' | 'ambiguous' | null; readings: Map<number, Reading> }

function connections() {
  const parent = new Map<number, number>()
  const find = (n: number): number => parent.has(n) ? find(parent.get(n)!) : n
  return { find, join(a: number, b: number) {
    if (find(a) !== find(b)) parent.set(find(a), find(b))
  } }
}

function conducting(p: Part) {
  return p.type !== 'voltmeter' && (p.type !== 'switch' || p.value === 1)
}
function ideal(p: Part) {
  return conducting(p) && p.type !== 'lamp' && p.type !== 'resistor'
}

/** Modified nodal analysis. Merge wires, give each conducting island its
 * own reference node, and solve for ideal branch currents as unknowns.
 * Voltage between floating islands is undefined, never a fabricated zero. */
export function solve(s: Circuit): Solution {
  const nets = connections(), islands = connections(), readings = new Map<number, Reading>()
  for (const [a, b] of s.wires) nets.join(a, b)
  const nodes = (p: Part) => [nets.find(2 * p.id), nets.find(2 * p.id + 1)] as const
  for (const p of s.parts) if (conducting(p)) islands.join(...nodes(p))
  const unknowns = new Map<number, number>()
  for (const p of s.parts) for (const n of nodes(p)) {
    if (islands.find(n) !== n && !unknowns.has(n)) unknowns.set(n, unknowns.size)
  }
  const branches = new Map<number, number>()
  for (const p of s.parts) if (ideal(p)) branches.set(p.id, unknowns.size + branches.size)
  const count = unknowns.size + branches.size
  const m = Array.from({ length: count }, () => new Float64Array(count + 1))
  for (const p of s.parts) {
    if (!conducting(p)) continue
    const [a, b] = nodes(p).map(n => unknowns.get(n))
    const k = branches.get(p.id)
    if (k !== undefined) {
      if (a !== undefined) { m[a][k]++; m[k][a]++ }
      if (b !== undefined) { m[b][k]--; m[k][b]-- }
      m[k][count] = p.type === 'battery' ? p.value : 0
    } else {
      const g = 1 / p.value
      if (a !== undefined) m[a][a] += g
      if (b !== undefined) m[b][b] += g
      if (a !== undefined && b !== undefined) { m[a][b] -= g; m[b][a] -= g }
    }
  }

  // Keep going after a missing pivot to distinguish incompatible voltage
  // sources from undetermined currents in a loop of ideal conductors.
  let rank = 0
  for (let col = 0; col < count; col++) {
    let pivot = rank
    for (let i = rank + 1; i < count; i++) if (Math.abs(m[i][col]) > Math.abs(m[pivot][col])) pivot = i
    if (Math.abs(m[pivot][col]) < 1e-12) continue
    const row = m[pivot], scale = row[col]
    m[pivot] = m[rank]
    m[rank] = row
    for (let j = col; j <= count; j++) row[j] /= scale
    for (let i = 0; i < count; i++) {
      if (i === rank) continue
      const factor = m[i][col]
      for (let j = col; j <= count; j++) m[i][j] -= factor * row[j]
    }
    rank++
  }
  if (rank < count) {
    const conflict = m.slice(rank).some(row => Math.abs(row[count]) > 1e-9)
    return { issue: conflict ? 'short' : 'ambiguous', readings }
  }
  const voltageAt = (n: number) => unknowns.has(n) ? m[unknowns.get(n)!][count] : 0
  const clean = (n: number) => Math.abs(n) < 1e-12 ? 0 : n
  for (const p of s.parts) {
    const [a, b] = nodes(p)
    const voltage = islands.find(a) === islands.find(b) ? clean(voltageAt(a) - voltageAt(b)) : null
    const branch = branches.get(p.id)
    const current = clean(branch !== undefined ? m[branch][count] : conducting(p) ? voltage! / p.value : 0)
    readings.set(p.id, { voltage, current, power: (voltage ?? 0) * current })
  }
  return { issue: null, readings }
}
