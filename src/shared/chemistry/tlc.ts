/**
 * A thin-layer chromatography plate, drawn from a ```tlc block: the lanes
 * spotted on it, how far each spot ran, and the Rf of each.
 *
 *     solvent: 3:1 hexanes/EtOAc
 *     front: 5.0 cm
 *     SM: 2.1
 *     co: 2.1, 3.4
 *     product: 3.4 faint, 1.0 streak
 *     stain: UV, then KMnO4
 *
 * `front` is how far the solvent ran from the line the lanes were spotted
 * on, and each lane how far its spots ran, in the same unit. Without a
 * front, the numbers are Rf themselves, from 0 to 1. A spot can be `faint`,
 * or a `streak`. Spots of the same Rf in different lanes, as a co-spot
 * shows, are drawn in the same colour.
 */

export interface TlcSpot {
  /** How far it ran, as written, or its Rf when no front is given. */
  distance: number
  rf: number
  faint: boolean
  streak: boolean
  /** Which spots of the plate share its Rf: those drawn in one colour. */
  group: number
}

export interface TlcLane {
  name: string
  spots: TlcSpot[]
}

export interface TlcPlate {
  solvent: string
  /** What the spots were seen with: UV, a stain. */
  stain: string
  front: number | null
  unit: string
  lanes: TlcLane[]
}

export type TlcResult =
  | { kind: 'plate'; plate: TlcPlate }
  | { kind: 'problem'; problem: 'no-lanes' | 'bad-line' | 'past-front' | 'bad-front'; line: number; text?: string }

const SOLVENT = /^\s*(?:solvent|eluent|mobile phase|展开剂|溶剂|洗脱剂)\s*[:：]\s*(.*)$/i
const STAIN = /^\s*(?:stain|visuali[sz]ed?|visuali[sz]ation|显色|显色剂)\s*[:：]\s*(.*)$/i
const FRONT = /^\s*(?:front|solvent front|前沿|溶剂前沿)\s*[:：]\s*(.*)$/i
const LANE = /^\s*([^:：]+?)\s*[:：]\s*(.*)$/
const FAINT = /\b(?:faint|weak|light)\b|浅|弱/i
const STREAK = /\b(?:streak|streaking|smear|tail|tailing)\b|拖尾/i
/** A number, as `front` takes it too. */
const NUMBER = '([0-9]*\\.?[0-9]+(?:e[-+]?\\d+)?)'
/** A spot: its distance or Rf, and nothing after it but what it looks like, as `faint` or `(streak)`. */
const SPOT = new RegExp(
  `^\\s*(?:rf\\s*=?\\s*)?${NUMBER}\\s*(?:[a-zµμ]{0,2}\\b)?((?:[\\s()（）]*(?:faint|weak|light|streak|streaking|smear|tail|tailing|浅|弱|拖尾))*)[\\s()（）]*$`,
  'i'
)
/** Within this of each other, two spots are taken to be the same compound. */
const SAME = 0.03

/** A number and the unit after it, as `5.0 cm`. */
function amount(text: string): { value: number; unit: string } | null {
  const found = /^\s*([0-9]*\.?[0-9]+(?:e[-+]?\d+)?)\s*([a-zµμ]*)\s*$/i.exec(text)
  return found ? { value: Number(found[1]), unit: found[2] } : null
}

export function readTlc(source: string): TlcResult {
  const plate: TlcPlate = { solvent: '', stain: '', front: null, unit: '', lanes: [] }
  const lanes: { name: string; spots: { distance: number; faint: boolean; streak: boolean }[]; line: number }[] = []
  const lines = source.split('\n')
  for (let line = 0; line < lines.length; line++) {
    const text = lines[line]
    if (text.trim() === '' || text.trim().startsWith('#')) continue
    let found = SOLVENT.exec(text)
    if (found) {
      plate.solvent = found[1].trim()
      continue
    }
    found = STAIN.exec(text)
    if (found) {
      plate.stain = found[1].trim()
      continue
    }
    found = FRONT.exec(text)
    if (found) {
      const front = amount(found[1])
      if (!front || front.value <= 0) return { kind: 'problem', problem: 'bad-front', line, text: text.trim() }
      plate.front = front.value
      plate.unit = front.unit
      continue
    }
    found = LANE.exec(text)
    if (!found) return { kind: 'problem', problem: 'bad-line', line, text: text.trim() }
    const spots: { distance: number; faint: boolean; streak: boolean }[] = []
    for (const part of found[2].split(/[,，;；]/)) {
      if (part.trim() === '') continue
      const spot = SPOT.exec(part)
      if (!spot) return { kind: 'problem', problem: 'bad-line', line, text: text.trim() }
      spots.push({ distance: Number(spot[1]), faint: FAINT.test(spot[2]), streak: STREAK.test(spot[2]) })
    }
    lanes.push({ name: found[1].trim(), spots, line })
  }
  if (lanes.length === 0) return { kind: 'problem', problem: 'no-lanes', line: 0 }
  const front = plate.front ?? 1
  for (const lane of lanes) {
    for (const spot of lane.spots)
      if (spot.distance > front + 1e-9) return { kind: 'problem', problem: 'past-front', line: lane.line, text: lines[lane.line].trim() }
  }
  // Spots of about the same Rf, in any lane, share a group, from the top of the plate down.
  const all = lanes.flatMap((lane) => lane.spots.map((spot) => spot.distance / front)).sort((a, b) => b - a)
  const groups: number[] = []
  for (const rf of all) if (!groups.some((g) => Math.abs(g - rf) <= SAME)) groups.push(rf)
  plate.lanes = lanes.map((lane) => ({
    name: lane.name,
    spots: lane.spots.map((spot) => {
      const rf = spot.distance / front
      let group = 0
      groups.forEach((g, i) => {
        if (Math.abs(g - rf) < Math.abs(groups[group] - rf)) group = i
      })
      return { ...spot, rf, group }
    })
  }))
  return { kind: 'plate', plate }
}

/** Colours for the groups of spots, as a stain or UV might show them, dark enough to read on white. */
export const TLC_COLORS = ['#5b3fa0', '#1a7f8e', '#b4532a', '#3d7a2a', '#a0306e', '#2f5aa8', '#8a6d1a']

const escape = (text: string): string =>
  text.replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char] as string)

/** The plate as SVG: the origin line, the solvent front, and each lane's spots, named under the plate. */
export function tlcSvg(plate: TlcPlate, labels: { origin: string; front: string }): string {
  const lane = 46
  const width = Math.max(140, plate.lanes.length * lane + 30)
  const top = 14
  const height = 230
  const origin = top + height - 34
  const front = top + 22
  const span = origin - front
  const left = (width - plate.lanes.length * lane) / 2
  const parts: string[] = []
  parts.push(`<rect x="1" y="${top}" width="${width - 2}" height="${height}" rx="4" fill="#f7f5ee" stroke="#8a8778" stroke-width="1.2"/>`)
  // The solvent front, and the pencil line the lanes were spotted on.
  parts.push(`<line x1="6" y1="${front}" x2="${width - 6}" y2="${front}" stroke="#6b8fb5" stroke-width="1" stroke-dasharray="4 3"/>`)
  parts.push(`<line x1="6" y1="${origin}" x2="${width - 6}" y2="${origin}" stroke="#777" stroke-width="0.8"/>`)
  parts.push(`<text x="${width - 6}" y="${front - 4}" font-size="9" text-anchor="end" fill="#4d6f94">${escape(labels.front)}</text>`)
  parts.push(`<text x="${width - 6}" y="${origin + 11}" font-size="9" text-anchor="end" fill="#666">${escape(labels.origin)}</text>`)
  plate.lanes.forEach((item, i) => {
    const x = left + lane * (i + 0.5)
    parts.push(`<line x1="${x}" y1="${origin - 3}" x2="${x}" y2="${origin + 3}" stroke="#777" stroke-width="0.8"/>`)
    for (const spot of item.spots) {
      const y = origin - spot.rf * span
      const color = TLC_COLORS[spot.group % TLC_COLORS.length]
      const opacity = spot.faint ? 0.35 : 0.85
      if (spot.streak) {
        // A streak runs down from the spot towards the origin.
        const tail = Math.min(origin - 2, y + Math.max(18, spot.rf * span * 0.45))
        parts.push(`<rect x="${x - 7}" y="${y - 5}" width="14" height="${tail - y + 5}" rx="6" fill="${color}" fill-opacity="${opacity * 0.55}"/>`)
      }
      parts.push(`<ellipse cx="${x}" cy="${y}" rx="9" ry="5.5" fill="${color}" fill-opacity="${opacity}"/>`)
    }
    parts.push(`<text x="${x}" y="${top + height + 14}" font-size="11" text-anchor="middle" fill="currentColor">${escape(item.name)}</text>`)
  })
  return `<svg xmlns="http://www.w3.org/2000/svg" class="tlc-plate" width="${width}" height="${top + height + 22}" viewBox="0 0 ${width} ${top + height + 22}" font-family="system-ui, sans-serif">${parts.join('')}</svg>`
}
