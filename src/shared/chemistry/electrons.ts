import { elementBySymbol, valenceElectrons } from './element'

/**
 * What Ketcher and Indigo do not draw, drawn over a structure: lone pairs,
 * single electrons, circled charges, partial charges, and the curved arrows
 * of a mechanism, which push electrons from a lone pair or a bond to an
 * atom or a bond.
 *
 * Kept in the structure file itself, beside the structure: in a .ket file
 * under a key of its own, `"stemma": { "electrons": … }`, which other
 * programs pass over; in a .cdxml file in a comment. Each atom is named by
 * where it is, so that the marks find it again in the file as another
 * program writes it: `frame` gives the middle of the atoms and their usual
 * bond length, from which a structure moved or scaled as a whole is
 * matched.
 *
 * Positions are in the file's own units, one bond long, with y up; angles
 * in degrees, counted from the right, anticlockwise.
 */

export type MarkKind = 'pair' | 'electron' | 'plus' | 'minus' | 'partial-plus' | 'partial-minus'

export const MARK_KINDS: readonly MarkKind[] = ['pair', 'electron', 'plus', 'minus', 'partial-plus', 'partial-minus']

export interface Mark {
  kind: MarkKind
  /** Degrees, from the right, anticlockwise. */
  angle: number
  /** From the atom's middle, in bond lengths. */
  distance: number
  /** A lone pair counted and placed by itself, rather than by hand. */
  auto?: boolean
}

export interface ElectronAtom {
  at: [number, number]
  /** The element, to make sure of the atom found where `at` is. */
  label?: string
  /** Whether its lone pairs were placed by hand: then they are not counted. */
  manual?: boolean
  marks: Mark[]
}

/** Where an arrow starts or ends: an atom, the bond between two atoms, or a mark of an atom. Atoms by their place in `atoms`. */
export type Anchor = { atom: number } | { bond: [number, number] } | { mark: [number, number] }

export interface MechanismArrow {
  from: Anchor
  to: Anchor
  /** 2 for a full arrowhead, 1 for a fishhook. */
  electrons: 1 | 2
  /** How far the curve bows out, as a part of its length; to the left of the way it goes when positive. */
  bend: number
}

export interface Electrons {
  version: 1
  /** Whether each atom shows the lone pairs it has, counted. */
  autoLonePairs: boolean
  /** A lone pair as two dots, or as a bar. */
  style: 'dots' | 'bar'
  /** The middle of all the atoms and their median bond length, when saved. */
  frame: { center: [number, number]; bond: number }
  atoms: ElectronAtom[]
  arrows: MechanismArrow[]
}

export function emptyElectrons(): Electrons {
  return { version: 1, autoLonePairs: false, style: 'dots', frame: { center: [0, 0], bond: 1 }, atoms: [], arrows: [] }
}

/** Whether there is anything to keep. */
export function hasElectrons(electrons: Electrons | null): electrons is Electrons {
  return electrons !== null && (electrons.autoLonePairs || electrons.arrows.length > 0 || electrons.atoms.some((atom) => atom.marks.length > 0))
}

// ---------------------------------------------------------------------------
// In the file
// ---------------------------------------------------------------------------

const COMMENT = /\s*<!--\s*stemma-electrons\s+([\s\S]*?)\s*-->/

/** The file formats that can keep them. */
export function keepsElectrons(path: string): boolean {
  return /\.(ket|cdxml)$/i.test(path)
}

function isFormat(path: string, extension: string): boolean {
  return path.toLowerCase().endsWith(`.${extension}`)
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

function point(value: unknown): [number, number] | null {
  return Array.isArray(value) && value.length >= 2 && finite(value[0]) && finite(value[1]) ? [value[0], value[1]] : null
}

function anchor(value: unknown, atoms: number): Anchor | null {
  if (typeof value !== 'object' || value === null) return null
  const item = value as Record<string, unknown>
  const index = (n: unknown): boolean => Number.isInteger(n) && (n as number) >= 0 && (n as number) < atoms
  if (index(item.atom)) return { atom: item.atom as number }
  if (Array.isArray(item.bond) && item.bond.length === 2 && item.bond.every(index)) return { bond: [item.bond[0], item.bond[1]] }
  if (Array.isArray(item.mark) && item.mark.length === 2 && index(item.mark[0]) && Number.isInteger(item.mark[1]) && item.mark[1] >= 0)
    return { mark: [item.mark[0], item.mark[1]] }
  return null
}

/** Reads what was kept, leaving out whatever cannot be read. */
export function parseElectrons(value: unknown): Electrons | null {
  if (typeof value !== 'object' || value === null) return null
  const data = value as Record<string, unknown>
  const electrons = emptyElectrons()
  electrons.autoLonePairs = data.autoLonePairs === true
  electrons.style = data.style === 'bar' ? 'bar' : 'dots'
  const frame = data.frame as Record<string, unknown> | undefined
  const center = point(frame?.center)
  if (center && finite(frame?.bond) && (frame.bond as number) > 0) electrons.frame = { center, bond: frame.bond as number }
  for (const raw of Array.isArray(data.atoms) ? data.atoms : []) {
    const item = raw as Record<string, unknown>
    const at = point(item?.at)
    if (!at) continue
    const marks: Mark[] = []
    for (const rawMark of Array.isArray(item.marks) ? item.marks : []) {
      const mark = rawMark as Record<string, unknown>
      if (!MARK_KINDS.includes(mark?.kind as MarkKind) || !finite(mark.angle) || !finite(mark.distance)) continue
      marks.push({ kind: mark.kind as MarkKind, angle: mark.angle, distance: mark.distance, ...(mark.auto === true ? { auto: true } : {}) })
    }
    electrons.atoms.push({
      at,
      ...(typeof item.label === 'string' ? { label: item.label } : {}),
      ...(item.manual === true ? { manual: true } : {}),
      marks
    })
  }
  for (const raw of Array.isArray(data.arrows) ? data.arrows : []) {
    const item = raw as Record<string, unknown>
    const from = anchor(item?.from, electrons.atoms.length)
    const to = anchor(item?.to, electrons.atoms.length)
    if (!from || !to) continue
    electrons.arrows.push({ from, to, electrons: item.electrons === 1 ? 1 : 2, bend: finite(item.bend) ? item.bend : DEFAULT_BEND })
  }
  return electrons
}

/**
 * A structure file's text without its electrons, as Ketcher and Indigo
 * take it, and the electrons; null when it keeps none.
 */
export function splitElectrons(path: string, text: string): { structure: string; electrons: Electrons | null } {
  if (isFormat(path, 'ket')) {
    if (!text.includes('"stemma"')) return { structure: text, electrons: null }
    try {
      const data = JSON.parse(text) as Record<string, unknown>
      const kept = data.stemma as Record<string, unknown> | undefined
      delete data.stemma
      return { structure: JSON.stringify(data), electrons: parseElectrons(kept?.electrons) }
    } catch {
      return { structure: text, electrons: null }
    }
  }
  if (isFormat(path, 'cdxml')) {
    const found = COMMENT.exec(text)
    if (!found) return { structure: text, electrons: null }
    let electrons: Electrons | null = null
    try {
      electrons = parseElectrons(JSON.parse(found[1]))
    } catch {
      electrons = null
    }
    return { structure: text.replace(COMMENT, ''), electrons }
  }
  return { structure: text, electrons: null }
}

/** A structure file's text with these electrons kept in it, or without any when there are none. */
export function joinElectrons(path: string, structure: string, electrons: Electrons | null): string {
  const keep = hasElectrons(electrons)
  if (isFormat(path, 'ket')) {
    if (!keep) return structure
    try {
      const data = JSON.parse(structure) as Record<string, unknown>
      data.stemma = { ...((data.stemma as object | undefined) ?? {}), electrons: rounded(electrons) }
      return JSON.stringify(data, null, 2)
    } catch {
      return structure
    }
  }
  if (isFormat(path, 'cdxml')) {
    const bare = structure.replace(COMMENT, '')
    if (!keep) return bare
    // A comment may not hold `--`, which JSON never writes.
    return `${bare.replace(/\s*$/, '')}\n<!-- stemma-electrons ${JSON.stringify(rounded(electrons))} -->\n`
  }
  return structure
}

/** With as many decimals as a drawing needs. */
function rounded(electrons: Electrons): Electrons {
  const round = (value: number, places = 4): number => Math.round(value * 10 ** places) / 10 ** places
  const at = (p: [number, number]): [number, number] => [round(p[0]), round(p[1])]
  return {
    ...electrons,
    frame: { center: at(electrons.frame.center), bond: round(electrons.frame.bond) },
    atoms: electrons.atoms.map((atom) => ({
      ...atom,
      at: at(atom.at),
      marks: atom.marks.map((mark) => ({ ...mark, angle: round(mark.angle, 1), distance: round(mark.distance, 3) }))
    })),
    arrows: electrons.arrows.map((arrow) => ({ ...arrow, bend: round(arrow.bend, 3) }))
  }
}

// ---------------------------------------------------------------------------
// Matching the atoms of a structure
// ---------------------------------------------------------------------------

export interface StructureAtom {
  at: [number, number]
  label: string
}

/** The middle of the atoms and their median bond length, 1 when there are no bonds. */
export function frameOf(atoms: readonly [number, number][], bonds: readonly [number, number][]): Electrons['frame'] {
  if (atoms.length === 0) return { center: [0, 0], bond: 1 }
  const center: [number, number] = [atoms.reduce((sum, p) => sum + p[0], 0) / atoms.length, atoms.reduce((sum, p) => sum + p[1], 0) / atoms.length]
  const lengths = bonds
    .map(([a, b]) => Math.hypot(atoms[a][0] - atoms[b][0], atoms[a][1] - atoms[b][1]))
    .filter((length) => length > 1e-6)
    .sort((x, y) => x - y)
  if (lengths.length === 0) return { center, bond: 1 }
  const middle = Math.floor(lengths.length / 2)
  const bond = lengths.length % 2 ? lengths[middle] : (lengths[middle - 1] + lengths[middle]) / 2
  return { center, bond }
}

/** How far an atom may be from where it was kept, in bond lengths, and still be it. */
const MATCH = 0.2

/**
 * For each atom kept, the index of the atom of the structure it is now,
 * or -1: the structure as a whole may have been moved and scaled since,
 * as a file written by another program is.
 */
export function matchAtoms(electrons: Electrons, atoms: readonly StructureAtom[], frame: Electrons['frame']): number[] {
  const scale = frame.bond / electrons.frame.bond
  const taken = new Set<number>()
  return electrons.atoms.map((kept) => {
    const x = (kept.at[0] - electrons.frame.center[0]) * scale + frame.center[0]
    const y = (kept.at[1] - electrons.frame.center[1]) * scale + frame.center[1]
    let best = -1
    let distance = MATCH * frame.bond
    atoms.forEach((atom, index) => {
      if (taken.has(index) || (kept.label !== undefined && kept.label !== atom.label)) return
      const d = Math.hypot(atom.at[0] - x, atom.at[1] - y)
      if (d < distance) {
        distance = d
        best = index
      }
    })
    if (best >= 0) taken.add(best)
    return best
  })
}

// ---------------------------------------------------------------------------
// Counting and placing
// ---------------------------------------------------------------------------

/**
 * How many lone pairs an atom has: what is left of its valence electrons,
 * less its charge, once its bonds, its hydrogens and its unpaired electrons
 * have taken theirs. None for an element outside the main groups.
 */
export function lonePairCount(atom: { label: string; charge: number; bondOrders: number; hydrogens: number; unpaired: number }): number {
  const element = elementBySymbol(atom.label)
  if (!element) return 0
  const valence = valenceElectrons(element)
  if (valence === null) return 0
  const left = valence - atom.charge - atom.bondOrders - atom.hydrogens - atom.unpaired
  return Math.max(0, Math.min(4, Math.floor(left / 2 + 1e-9)))
}

function normal(angle: number): number {
  return ((angle % 360) + 360) % 360
}

/**
 * Where `count` more marks go around an atom, in degrees, given the
 * directions already taken by its bonds and other marks: into the widest
 * gaps, shared out among them, each spread evenly through its own.
 */
export function freeAngles(taken: readonly number[], count: number): number[] {
  if (count <= 0) return []
  const sorted = [...new Set(taken.map((angle) => Math.round(normal(angle) * 1000) / 1000))].sort((a, b) => a - b)
  if (sorted.length === 0) {
    // As a Lewis symbol: above, below, then to the sides.
    const order = [90, 270, 0, 180, 45, 225, 135, 315]
    return count <= order.length ? order.slice(0, count) : Array.from({ length: count }, (_, i) => normal(90 + (360 / count) * i))
  }
  const gaps = sorted.map((start, i) => ({ start, size: i + 1 < sorted.length ? sorted[i + 1] - start : sorted[0] + 360 - start, count: 0 }))
  for (let i = 0; i < count; i++) {
    let best = gaps[0]
    for (const gap of gaps) {
      const share = gap.size / (gap.count + 1)
      const bestShare = best.size / (best.count + 1)
      // On a tie, the wider gap: two lone pairs both above a bent pair of bonds.
      if (share > bestShare + 1e-9 || (share > bestShare - 1e-9 && gap.size > best.size)) best = gap
    }
    best.count++
  }
  const angles: number[] = []
  for (const gap of gaps) for (let i = 1; i <= gap.count; i++) angles.push(normal(gap.start + (gap.size * i) / (gap.count + 1)))
  return angles
}

/** How far a mark sits from the atom's middle, for an atom with a label shown or a bare corner of the skeleton. */
export function defaultDistance(kind: MarkKind, labelled: boolean): number {
  if (kind === 'partial-plus' || kind === 'partial-minus') return labelled ? 0.55 : 0.4
  if (kind === 'plus' || kind === 'minus') return labelled ? 0.48 : 0.3
  return labelled ? 0.36 : 0.2
}

export const DEFAULT_BEND = 0.4

// ---------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------

/** An atom ready to draw: where it is now and every mark it shows, counted ones too. */
export interface PlacedAtom {
  at: [number, number]
  marks: Mark[]
  /** Whether its label is shown, which an arrow stops short of. */
  labelled: boolean
}

/** Sizes, in bond lengths. */
const DOT = 0.042
const PAIR_SPREAD = 0.085
const BAR = 0.11
const LINE = 0.034
const CIRCLE = 0.13
const SIGN = 0.075
const TEXT = 0.36
const HEAD = 0.2
const HEAD_WIDTH = 0.075

type Point = [number, number]

function add(a: Point, b: Point, k = 1): Point {
  return [a[0] + b[0] * k, a[1] + b[1] * k]
}

function length(v: Point): number {
  return Math.hypot(v[0], v[1])
}

function unit(v: Point): Point {
  const l = length(v) || 1
  return [v[0] / l, v[1] / l]
}

function direction(angle: number): Point {
  const radians = (angle * Math.PI) / 180
  return [Math.cos(radians), Math.sin(radians)]
}

/** Where a mark is drawn. */
export function markPoint(atom: PlacedAtom, mark: Mark): Point {
  return add(atom.at, direction(mark.angle), mark.distance)
}

/** Where an anchor is, and how far short of it an arrow ends. */
function anchorPoint(atoms: readonly (PlacedAtom | null)[], at: Anchor): { point: Point; gap: number } | null {
  if ('atom' in at) {
    const atom = atoms[at.atom]
    if (!atom) return null
    // Short of its label, and of the electrons around it.
    const around = atom.marks.filter((mark) => mark.kind === 'pair' || mark.kind === 'electron').map((mark) => mark.distance + 0.1)
    return { point: atom.at, gap: Math.max(atom.labelled ? 0.3 : 0.12, ...around) }
  }
  if ('bond' in at) {
    const a = atoms[at.bond[0]]
    const b = atoms[at.bond[1]]
    return a && b ? { point: [(a.at[0] + b.at[0]) / 2, (a.at[1] + b.at[1]) / 2], gap: 0.08 } : null
  }
  const atom = atoms[at.mark[0]]
  const mark = atom?.marks[at.mark[1]]
  return atom && mark ? { point: markPoint(atom, mark), gap: 0.07 } : null
}

export interface ArrowShape {
  start: Point
  control: Point
  end: Point
  /** The point halfway along, where its bow is dragged. */
  middle: Point
  head: Point[]
  /** The anchors' own points. */
  from: Point
  to: Point
}

/** The curve of an arrow and its head, or null when an end is gone. */
export function arrowShape(atoms: readonly (PlacedAtom | null)[], arrow: MechanismArrow): ArrowShape | null {
  const from = anchorPoint(atoms, arrow.from)
  const to = anchorPoint(atoms, arrow.to)
  if (!from || !to) return null
  const chord: Point = [to.point[0] - from.point[0], to.point[1] - from.point[1]]
  const span = length(chord)
  if (span < 1e-6) return null
  const left: Point = [-chord[1] / span, chord[0] / span]
  const middle: Point = [(from.point[0] + to.point[0]) / 2, (from.point[1] + to.point[1]) / 2]
  const control = add(middle, left, arrow.bend * span)
  const start = add(from.point, unit([control[0] - from.point[0], control[1] - from.point[1]]), from.gap)
  const end = add(to.point, unit([control[0] - to.point[0], control[1] - to.point[1]]), to.gap)
  const along = unit([end[0] - control[0], end[1] - control[1]])
  const side: Point = [-along[1], along[0]]
  const base = add(end, along, -HEAD)
  // A fishhook has its one barb on the outside of the bend.
  const outside = arrow.bend >= 0 ? -1 : 1
  const head =
    arrow.electrons === 2
      ? [end, add(base, side, HEAD_WIDTH), add(base, along, HEAD * 0.25), add(base, side, -HEAD_WIDTH)]
      : [end, add(base, side, HEAD_WIDTH * 1.3 * outside), add(base, along, HEAD * 0.2)]
  // Halfway along the curve between the anchors themselves, as `bendThrough` takes it.
  const halfway: Point = [0.25 * from.point[0] + 0.5 * control[0] + 0.25 * to.point[0], 0.25 * from.point[1] + 0.5 * control[1] + 0.25 * to.point[1]]
  return { start, control, end, middle: halfway, head, from: from.point, to: to.point }
}

/** The bend that puts the middle of an arrow from `from` to `to` at `point`. */
export function bendThrough(from: Point, to: Point, point: Point): number {
  const chord: Point = [to[0] - from[0], to[1] - from[1]]
  const span = length(chord)
  if (span < 1e-6) return DEFAULT_BEND
  const left: Point = [-chord[1] / span, chord[0] / span]
  const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
  const bend = (2 * ((point[0] - middle[0]) * left[0] + (point[1] - middle[1]) * left[1])) / span
  return Math.max(-2, Math.min(2, bend))
}

export interface DrawOptions {
  /** Where a point of the structure is on the page. */
  place(point: Point): Point
  /** How long a bond is on the page. */
  scale: number
  color: string
  style: 'dots' | 'bar'
  /** Gives each mark and arrow what the editor picks it up by. */
  interactive?: boolean
  /** The marks and arrows to show picked out, as `atom:mark` and `arrow:n`. */
  picked?: ReadonlySet<string>
  pickColor?: string
}

function fixed(value: number): string {
  return String(Math.round(value * 100) / 100)
}

/** The marks and arrows as SVG elements, drawn on the page by `options.place`. */
export function electronsSvg(atoms: readonly (PlacedAtom | null)[], arrows: readonly MechanismArrow[], options: DrawOptions): string {
  const { place, scale } = options
  const parts: string[] = []
  const xy = (p: Point): string => {
    const [x, y] = place(p)
    return `${fixed(x)} ${fixed(y)}`
  }
  const at = (p: Point): [string, string] => {
    const [x, y] = place(p)
    return [fixed(x), fixed(y)]
  }
  const colorOf = (key: string): string => (options.picked?.has(key) ? (options.pickColor ?? options.color) : options.color)
  atoms.forEach((atom, a) => {
    if (!atom) return
    atom.marks.forEach((mark, m) => {
      const key = `${a}:${m}`
      const color = colorOf(key)
      const center = markPoint(atom, mark)
      const across: Point = direction(mark.angle + 90)
      const pick = options.interactive ? ` data-mark="${key}"` : ''
      const shapes: string[] = []
      if (mark.kind === 'pair' && options.style === 'bar') {
        shapes.push(
          `<path d="M${xy(add(center, across, -BAR))}L${xy(add(center, across, BAR))}" stroke="${color}" stroke-width="${fixed(LINE * 1.3 * scale)}" stroke-linecap="round" fill="none"/>`
        )
      } else if (mark.kind === 'pair' || mark.kind === 'electron') {
        const dots = mark.kind === 'pair' ? [add(center, across, -PAIR_SPREAD), add(center, across, PAIR_SPREAD)] : [center]
        for (const dot of dots) {
          const [cx, cy] = at(dot)
          shapes.push(`<circle cx="${cx}" cy="${cy}" r="${fixed(DOT * scale)}" fill="${color}"/>`)
        }
      } else if (mark.kind === 'plus' || mark.kind === 'minus') {
        const [cx, cy] = at(center)
        const r = CIRCLE * scale
        const s = SIGN * scale
        const stroke = fixed(LINE * scale)
        shapes.push(`<circle cx="${cx}" cy="${cy}" r="${fixed(r)}" fill="none" stroke="${color}" stroke-width="${stroke}"/>`)
        const x = Number(cx)
        const y = Number(cy)
        let d = `M${fixed(x - s)} ${cy}H${fixed(x + s)}`
        if (mark.kind === 'plus') d += `M${cx} ${fixed(y - s)}V${fixed(y + s)}`
        shapes.push(`<path d="${d}" stroke="${color}" stroke-width="${stroke}" fill="none"/>`)
      } else {
        const [cx, cy] = at(center)
        const size = TEXT * scale
        const sign = mark.kind === 'partial-plus' ? '+' : '−'
        shapes.push(
          `<text x="${cx}" y="${fixed(Number(cy) + size * 0.35)}" font-size="${fixed(size)}" font-family="Arial, Helvetica, sans-serif" text-anchor="middle" fill="${color}"><tspan font-style="italic">δ</tspan>${sign}</text>`
        )
      }
      if (options.interactive) {
        const [cx, cy] = at(center)
        // Something to take hold of, bigger than the dots.
        shapes.push(`<circle cx="${cx}" cy="${cy}" r="${fixed(0.16 * scale)}" fill="transparent" class="stemma-electron-handle"/>`)
      }
      parts.push(`<g${pick}>${shapes.join('')}</g>`)
    })
  })
  arrows.forEach((arrow, n) => {
    const shape = arrowShape(atoms, arrow)
    if (!shape) return
    const key = `arrow:${n}`
    const color = colorOf(key)
    const d = `M${xy(shape.start)}Q${xy(shape.control)} ${xy(shape.end)}`
    const head = `M${shape.head.map(xy).join('L')}Z`
    const pick = options.interactive ? ` data-arrow="${n}"` : ''
    let inner = `<path d="${d}" fill="none" stroke="${color}" stroke-width="${fixed(LINE * scale)}"/><path d="${head}" fill="${color}" stroke="${color}" stroke-width="${fixed(LINE * scale * 0.5)}" stroke-linejoin="round"/>`
    if (options.interactive) {
      inner += `<path d="${d}" fill="none" stroke="transparent" stroke-width="${fixed(0.22 * scale)}" class="stemma-electron-handle"/>`
      if (options.picked?.has(key)) {
        const [cx, cy] = at(shape.middle)
        inner += `<circle cx="${cx}" cy="${cy}" r="${fixed(0.09 * scale)}" fill="#fff" stroke="${color}" stroke-width="${fixed(LINE * scale)}" data-bend="${n}" class="stemma-electron-bend"/>`
      }
    }
    parts.push(`<g${pick}>${inner}</g>`)
  })
  return parts.join('')
}

/** The extent of what `electronsSvg` draws, in the structure's units, to make room for it. */
export function electronsExtent(
  atoms: readonly (PlacedAtom | null)[],
  arrows: readonly MechanismArrow[]
): { x0: number; y0: number; x1: number; y1: number } | null {
  const points: Point[] = []
  const reach = (p: Point, r: number): void => {
    points.push([p[0] - r, p[1] - r], [p[0] + r, p[1] + r])
  }
  for (const atom of atoms)
    if (atom) for (const mark of atom.marks) reach(markPoint(atom, mark), mark.kind.startsWith('partial') ? TEXT * 0.8 : CIRCLE + LINE)
  for (const arrow of arrows) {
    const shape = arrowShape(atoms, arrow)
    if (!shape) continue
    // The curve stays within the triangle of its ends and control point.
    for (const p of [shape.start, shape.control, shape.end, ...shape.head]) reach(p, LINE + 0.02)
  }
  if (points.length === 0) return null
  return {
    x0: Math.min(...points.map((p) => p[0])),
    y0: Math.min(...points.map((p) => p[1])),
    x1: Math.max(...points.map((p) => p[0])),
    y1: Math.max(...points.map((p) => p[1]))
  }
}
