import { componentKinds, partLimit, preset, wireLimit } from './circuit'
import type { Circuit, ComponentKind } from './circuit'
import { pendulum } from './pendulum'
import type { Pendulum } from './pendulum'
import { indicators, titration } from './titration'
import type { Titration } from './titration'

export type Setup = Pendulum | Circuit | Titration
export type Kind = Setup['kind']
export interface Session { setup: Setup; records: Setup[] }
export const maxRecords = 100

export function labFence(info: string): Kind | null {
  const match = /^lab\s+(pendulum|circuit|titration)$/i.exec(info.trim())
  return match ? match[1].toLowerCase() as Kind : null
}
export function initial(kind: Kind): Setup {
  return kind === 'pendulum' ? pendulum : kind === 'circuit' ? preset('simple') : titration
}

function between(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}
function object(value: unknown, keys: string): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const expected = keys.split(' ')
  return Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key))
}

const fields = {
  pendulum: Object.keys(pendulum).join(' '),
  titration: Object.keys(titration).join(' '),
  circuit: Object.keys(preset('empty')).join(' ')
}

function validCircuit(s: Record<string, unknown>) {
  if (!Array.isArray(s.parts) || s.parts.length > partLimit || !Array.isArray(s.wires) || s.wires.length > wireLimit) return false
  const ids = new Set<number>()
  for (const p of s.parts) {
    if (!object(p, 'id turn type value x y') || !between(p.id, 1, 9999) || !Number.isInteger(p.id) || ids.has(p.id) ||
        !between(p.x, 55, 605) || !between(p.y, 55, 275) || !between(p.turn, 0, 3) || !Number.isInteger(p.turn) ||
        !componentKinds.includes(p.type as ComponentKind)) return false
    if (p.type === 'battery' ? !between(p.value, 0.1, 100)
      : p.type === 'resistor' || p.type === 'lamp' ? !between(p.value, 0.1, 1e6)
      : p.type === 'switch' ? p.value !== 0 && p.value !== 1 : p.value !== 0) return false
    ids.add(p.id)
  }
  return (s.probe === null || (typeof s.probe === 'number' && ids.has(s.probe))) &&
    s.wires.every(w => Array.isArray(w) && w.length === 2 && w[0] !== w[1] &&
      w.every(n => Number.isInteger(n) && ids.has(Math.floor(n / 2))))
}

function valid(s: unknown, kind: Kind): s is Setup {
  if (!object(s, fields[kind]) || s.kind !== kind) return false
  switch (kind) {
    case 'pendulum':
      return between(s.angleA, -85, 85) && between(s.angleB, -85, 85) &&
        between(s.lengthA, 0.1, 3) && between(s.lengthB, 0.1, 3) && between(s.gravity, 1, 30)
    case 'circuit': return validCircuit(s)
    case 'titration':
      return (s.acid === 'HCl' || s.acid === 'CH3COOH') &&
        between(s.volume, 1, 50) && between(s.molarity, 0.001, 1) && between(s.base, 0.001, 1) &&
        between(s.added, 0, 50) && typeof s.indicator === 'string' && Object.hasOwn(indicators, s.indicator) &&
        typeof s.blind === 'boolean' && between(s.flask, 62, 224) && between(s.burette, 62, 224)
  }
}

/** Empty fences are usable as-is. Never partially load or rewrite an unknown
 * format or invalid record. Leave the source editable instead. */
export function readLab(kind: Kind, source: string): Session | null {
  if (!source.trim()) return { setup: initial(kind), records: [] }
  if (source.length > 600000) return null
  try {
    const data: unknown = JSON.parse(source)
    if (!object(data, 'records setup version') || data.version !== 1 || !valid(data.setup, kind) ||
        !Array.isArray(data.records) || data.records.length > maxRecords || !data.records.every(row => valid(row, kind))) return null
    return { setup: data.setup, records: data.records }
  } catch {
    return null
  }
}

export function writeLab({ setup, records }: Session): string {
  const rows = records.map(r => JSON.stringify(r)).join(',\n')
  return `{"version":1,\n"setup":${JSON.stringify(setup)},\n"records":[${rows}]}`
}
