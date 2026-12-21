import { componentKinds, defaultBoard, maxBoard, minBoard, partLimit, preset, wireLimit } from './circuit'
import type { Circuit, ComponentKind } from './circuit'
import { pendulum } from './pendulum'
import type { Pendulum } from './pendulum'
import { acids, bases, indicators, titration } from './titration'
import type { Titration } from './titration'

import { labKinds } from './catalog'
import type { Kind } from './catalog'
import { transform, validTransform } from './transform'
import { collision, validCollision } from './collision'
import { incline, validIncline } from './incline'
import { rc, validRc } from './rc'
import { spring, validSpring } from './spring'
import { slits, validSlits } from './slits'
import { phasor, validPhasor } from './phasor'
import { piston, validPiston } from './piston'
import { projectile, validProjectile } from './projectile'
import { rolling, validRolling } from './rolling'
import { field, validField } from './field'
import { induction, validInduction } from './induction'
import { standing, validStanding } from './standing'
import { series, validSeries } from './series'
import { secant, validSecant } from './secant'
import { photoelectric, validPhotoelectric } from './photoelectric'

export type { Kind }
const experiments = {
  transform: flatExperiment(transform, validTransform),
  collision: flatExperiment(collision, validCollision),
  incline: flatExperiment(incline, validIncline),
  rc: flatExperiment(rc, validRc),
  spring: flatExperiment(spring, validSpring),
  slits: flatExperiment(slits, validSlits),
  phasor: flatExperiment(phasor, validPhasor),
  piston: flatExperiment(piston, validPiston),
  projectile: flatExperiment(projectile, validProjectile),
  rolling: flatExperiment(rolling, validRolling),
  field: flatExperiment(field, validField),
  induction: flatExperiment(induction, validInduction),
  standing: flatExperiment(standing, validStanding),
  series: flatExperiment(series, validSeries),
  secant: flatExperiment(secant, validSecant),
  photoelectric: flatExperiment(photoelectric, validPhotoelectric)
}
export type Setup = Pendulum | Circuit | Titration | (typeof experiments)[keyof typeof experiments]['setup']
export interface Session { setup: Setup; records: Setup[] }
export const maxRecords = 100

export function labFence(info: string): Kind | null {
  const name = /^lab\s+(\w+)$/i.exec(info.trim())?.[1].toLowerCase()
  return labKinds.find(k => k === name) ?? null
}
export function initial(kind: Kind): Setup {
  if (kind === 'pendulum') return pendulum
  if (kind === 'circuit') return preset('simple')
  if (kind === 'titration') return titration
  return experiments[kind].setup
}

function between(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && value >= min && value <= max
}
function object(value: unknown, keys: string): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const expected = keys.split(' ')
  return Object.keys(value).length === expected.length && expected.every(key => Object.hasOwn(value, key))
}

/** Check stored primitives before passing the setup to the model for
 * domain checks such as non-overlapping carts or attainable piston states. */
function flatExperiment<T extends { kind: Kind }>(setup: T, validate: (v: T) => boolean) {
  const entries = Object.entries(setup)
  const keys = Object.keys(setup).join(' ')
  function valid(s: unknown) {
    return object(s, keys) && s.kind === setup.kind &&
      entries.every(([key, value]) => typeof s[key] === typeof value &&
        (typeof value !== 'number' || Number.isFinite(s[key]))) && validate(s as T)
  }
  return { setup, valid }
}

const fields = {
  pendulum: Object.keys(pendulum).join(' '),
  titration: Object.keys(titration).join(' '),
}

function validCircuit(s: unknown) {
  if (typeof s !== 'object' || !s) return false
  const optional = ['width','height','vias'].filter(key => Object.hasOwn(s, key))
  if (!object(s, ['kind','parts','wires','probe',...optional].join(' ')) || s.kind !== 'circuit') return false
  const width = s.width === undefined ? defaultBoard.width : s.width
  const height = s.height === undefined ? defaultBoard.height : s.height
  if (!between(width, minBoard.width, maxBoard.width) || !Number.isInteger(width) ||
      !between(height, minBoard.height, maxBoard.height) || !Number.isInteger(height)) return false
  if (!Array.isArray(s.parts) || s.parts.length > partLimit || !Array.isArray(s.wires) || s.wires.length > wireLimit) return false
  if (s.vias !== undefined && (!Array.isArray(s.vias) || s.vias.length > s.wires.length ||
    !s.vias.every(v => v === null || (Array.isArray(v) && v.length === 1 && object(v[0], 'x y') &&
      between(v[0].x, 4, width - 4) && Number.isInteger(v[0].x) && between(v[0].y, 4, height - 4) && Number.isInteger(v[0].y))))) return false
  const ids = new Set<number>()
  for (const p of s.parts) {
    if (!object(p, 'id turn type value x y') || !between(p.id, 1, 9999) || !Number.isInteger(p.id) || ids.has(p.id) ||
        !between(p.x, 55, width - 55) || !between(p.y, 55, height - 55) || !between(p.turn, 0, 3) || !Number.isInteger(p.turn) ||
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
  // Older titration snapshots always dispensed NaOH into the acid.
  if (kind === 'titration' && object(s, 'kind acid molarity volume base indicator added flask burette blind')) {
    Object.assign(s, { baseType: 'NaOH', acidInBurette: false })
  }
  if (kind === 'circuit') return validCircuit(s)
  if (kind !== 'pendulum' && kind !== 'titration') return experiments[kind].valid(s)
  if (!object(s, fields[kind]) || s.kind !== kind) return false
  switch (kind) {
    case 'pendulum':
      return between(s.angleA, -85, 85) && between(s.angleB, -85, 85) &&
        between(s.lengthA, 0.1, 3) && between(s.lengthB, 0.1, 3) && between(s.gravity, 1, 30)
    case 'titration':
      return typeof s.acid === 'string' && Object.hasOwn(acids, s.acid) &&
        typeof s.baseType === 'string' && Object.hasOwn(bases, s.baseType) && typeof s.acidInBurette === 'boolean' &&
        between(s.volume, 1, 50) && between(s.molarity, 0.001, 1) && between(s.base, 0.001, 1) &&
        between(s.added, 0, 50) && typeof s.indicator === 'string' && Object.hasOwn(indicators, s.indicator) &&
        typeof s.blind === 'boolean' && between(s.flask, 62, 224) && between(s.burette, 62, 224)
  }
}

/** Empty fences are usable as-is. Never partially load or rewrite an unknown
 * format or invalid record. Leave the source editable instead. */
export function readLab(kind: Kind, source: string): Session | null {
  if (!source.trim()) return { setup: initial(kind), records: [] }
  if (source.length > 1000000) return null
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
