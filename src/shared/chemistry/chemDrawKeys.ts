/**
 * ChemDraw's hotkeys, as its Hotkey Cheat Sheet draws them: with the pointer
 * over an atom or a bond, a key changes it or grows something from it.
 *
 * Over an atom, a letter writes a label in its place (o OH, n NH2, b Br; O
 * OMe, y Boc as abbreviations), and a number or another letter grows from it
 * (1 a bond, 2 a carbonyl, 3 a phenyl, 6 a cyclohexane); + and - change its
 * charge. Over a bond, 1 2 3 set its order, w h y its wedge, hash or wave,
 * and a 3 to 8 or a ring's letter fuses a ring onto it. After a key the
 * pointer's place goes on to the atom drawn last, as ChemDraw's hotspot does,
 * so that keys can follow one another; the arrow keys move it along a bond.
 *
 * What is drawn is a small molecule in Ketcher's own KET form, its first atom
 * the one the key was pressed over and the rest grown to the right of it,
 * with the bond length 1 and y up, which the editor turns to where there is
 * room.
 */

export type Point = [number, number]

export interface KetAtom {
  label: string
  location: [number, number, number]
  charge?: number
}

export interface KetBond {
  type: number
  atoms: [number, number]
  stereo?: number
}

export interface KetMolecule {
  type: 'molecule'
  atoms: KetAtom[]
  bonds: KetBond[]
  sgroups?: { type: 'SUP'; atoms: number[]; name: string; attachmentPoints: { attachmentAtom: number }[] }[]
}

/** What a key over an atom draws. */
export interface AtomKey {
  molecule: KetMolecule
  /** Whether the atom keeps what it was, with the rest grown from it; otherwise it becomes the first atom drawn. */
  keep: boolean
  /** Which way the rest goes: where Ketcher would put a new bond, or straight out between the atom's bonds. */
  aim: 'bond' | 'between'
  /** The atom the hotspot goes on to, by its place in the molecule. */
  next?: number
  /** The name of the abbreviation, for the one Ketcher has of its own by that name when it has one. */
  library?: string
}

/** What a key over a bond does. */
export type BondKey = { kind: 'order'; type: number } | { kind: 'stereo'; stereo: number } | { kind: 'ring'; molecule: KetMolecule }

/** Ketcher's bond types and stereo marks. */
export const BOND = { single: 1, double: 2, triple: 3, aromatic: 4 } as const
export const STEREO = { none: 0, up: 1, either: 4, down: 6 } as const

const ROUND = 1e4

function toward(from: Point, degrees: number, length = 1): Point {
  const radians = (degrees * Math.PI) / 180
  return [from[0] + length * Math.cos(radians), from[1] + length * Math.sin(radians)]
}

/** The corners of a ring with the bond length 1: the first at `first`, the ring's middle the way `degrees` says from it. */
export function ringFrom(first: Point, degrees: number, size: number): Point[] {
  const radius = 1 / (2 * Math.sin(Math.PI / size))
  const middle = toward(first, degrees, radius)
  const start = degrees + 180
  return Array.from({ length: size }, (_, i) => toward(middle, start + (360 * i) / size, radius))
}

/** The corners of a ring on the bond from `a` to `b`, on the side to its left (y up): `a` and `b` first. */
export function ringOn(a: Point, b: Point, size: number): Point[] {
  const along = (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI
  const points: Point[] = [a, b]
  // Each corner turns left by the ring's outer angle.
  let heading = along
  let at = b
  for (let i = 2; i < size; i++) {
    heading += 360 / size
    at = toward(at, heading)
    points.push(at)
  }
  return points
}

/** A molecule drawn atom by atom. */
class Drawing {
  readonly atoms: KetAtom[] = []
  readonly bonds: KetBond[] = []
  private group?: string

  atom(label: string, at: Point, charge?: number): number {
    const location: [number, number, number] = [Math.round(at[0] * ROUND) / ROUND, Math.round(at[1] * ROUND) / ROUND, 0]
    this.atoms.push(charge ? { label, location, charge } : { label, location })
    return this.atoms.length - 1
  }

  at(index: number): Point {
    return [this.atoms[index].location[0], this.atoms[index].location[1]]
  }

  /** A new atom a bond away from `from`, the way `degrees` says. */
  grow(from: number, degrees: number, label = 'C', type: number = BOND.single, stereo?: number, charge?: number): number {
    const index = this.atom(label, toward(this.at(from), degrees), charge)
    this.bond(from, index, type, stereo)
    return index
  }

  bond(a: number, b: number, type: number = BOND.single, stereo?: number): void {
    this.bonds.push(stereo ? { type, atoms: [a, b], stereo } : { type, atoms: [a, b] })
  }

  /** A ring through `from`, its middle the way `degrees` says: aromatic when it is a benzene. Its corners, `from` first. */
  ring(from: number, degrees: number, size: number, aromatic = false): number[] {
    const corners = ringFrom(this.at(from), degrees, size)
    const ids = [from, ...corners.slice(1).map((corner) => this.atom('C', corner))]
    this.close(ids, aromatic)
    return ids
  }

  /** A ring fused on the bond from `a` to `b`, to its left. Its corners, `a` and `b` first. */
  fuse(a: number, b: number, size: number, aromatic = false): number[] {
    const corners = ringOn(this.at(a), this.at(b), size)
    const ids = [a, b, ...corners.slice(2).map((corner) => this.atom('C', corner))]
    // The fused bond is there already: a benzene's double bonds every other one from it.
    for (let i = 1; i < ids.length; i++) this.bond(ids[i], ids[(i + 1) % ids.length], aromatic && i % 2 === 1 ? BOND.double : BOND.single)
    return ids
  }

  close(ids: number[], aromatic: boolean): void {
    for (let i = 0; i < ids.length; i++) this.bond(ids[i], ids[(i + 1) % ids.length], aromatic && i % 2 === 0 ? BOND.double : BOND.single)
  }

  /** All of it, shown as `name`, held on by its first atom. */
  abbreviate(name: string): this {
    this.group = name
    return this
  }

  molecule(): KetMolecule {
    const molecule: KetMolecule = { type: 'molecule', atoms: this.atoms, bonds: this.bonds }
    if (this.group) {
      molecule.sgroups = [{ type: 'SUP', atoms: this.atoms.map((_, i) => i), name: this.group, attachmentPoints: [{ attachmentAtom: 0 }] }]
    }
    return molecule
  }
}

function start(label = 'C', charge?: number): Drawing {
  const drawing = new Drawing()
  drawing.atom(label, [0, 0], charge)
  return drawing
}

/** An ester's carbonyl carbon at the start, its oxygen down and on: the oxygen's index. */
function ester(drawing: Drawing): number {
  drawing.grow(0, 60, 'O', BOND.double)
  return drawing.grow(0, -60, 'O')
}

/** The labels a letter writes, as ChemDraw's sheet lists them: an element, or an abbreviation drawn out. */
const LABELS: Record<string, () => Drawing> = {
  o: () => start('O'),
  q: () => start('O'),
  n: () => start('N'),
  w: () => start('N'),
  s: () => start('S'),
  S: () => start('Si'),
  p: () => start('P'),
  f: () => start('F'),
  l: () => start('Cl'),
  C: () => start('Cl'),
  L: () => start('Li'),
  b: () => start('Br'),
  B: () => start('B'),
  h: () => start('H'),
  i: () => start('I'),
  c: () => start('C'),
  d: () => start('D'),
  m: () => start().abbreviate('Me'),
  O: () => {
    const drawing = start('O')
    drawing.grow(0, 0)
    return drawing.abbreviate('OMe')
  },
  N: () => {
    const drawing = start('N', 1)
    drawing.grow(0, 60, 'O', BOND.double)
    drawing.grow(0, -60, 'O', BOND.single, undefined, -1)
    return drawing.abbreviate('NO2')
  },
  P: () => {
    const drawing = start()
    drawing.ring(0, 0, 6, true)
    return drawing.abbreviate('Ph')
  },
  F: () => {
    const drawing = start()
    for (const angle of [0, 90, -90]) drawing.grow(0, angle, 'F')
    return drawing.abbreviate('CF3')
  },
  M: () => {
    const drawing = start('Mg')
    drawing.grow(0, 0, 'Br')
    return drawing.abbreviate('MgBr')
  },
  e: () => {
    const drawing = start()
    drawing.grow(0, -30)
    return drawing.abbreviate('Et')
  },
  A: () => {
    const drawing = start()
    drawing.grow(0, 60, 'O', BOND.double)
    drawing.grow(0, -60)
    return drawing.abbreviate('Ac')
  },
  E: () => {
    const drawing = start()
    drawing.grow(ester(drawing), 0)
    return drawing.abbreviate('CO2Me')
  },
  y: () => {
    const drawing = start()
    const tert = drawing.grow(ester(drawing), 0)
    for (const angle of [60, -60, 0]) drawing.grow(tert, angle)
    return drawing.abbreviate('Boc')
  },
  H: () => {
    const drawing = start()
    const methylene = drawing.grow(ester(drawing), 0)
    const ipso = drawing.grow(methylene, -60)
    drawing.ring(ipso, -60, 6, true)
    return drawing.abbreviate('Cbz')
  },
  Q: () => {
    const drawing = start()
    const methylene = drawing.grow(ester(drawing), 0)
    const nine = drawing.grow(methylene, -60)
    // Fluorene's five-membered ring, with a benzene fused on each of its sides away from the 9 carbon.
    const five = drawing.ring(nine, -60, 5)
    drawing.fuse(five[2], five[1], 6, true)
    drawing.fuse(five[4], five[3], 6, true)
    return drawing.abbreviate('Fmoc')
  }
}

/** A ring the atom becomes a corner of: a phenyl or a cycloalkyl on an end, a spiro ring inside a chain. */
const RINGS: Record<string, { size: number; aromatic?: boolean }> = {
  '3': { size: 6, aromatic: true },
  a: { size: 6, aromatic: true },
  '6': { size: 6 },
  '7': { size: 5 },
  v: { size: 3 },
  u: { size: 4 }
}

/**
 * What a key over an atom draws, or null when it is not one of ChemDraw's:
 * `bonds` is how many bonds the atom has, since a key that grows a chain
 * from an end only adds its groups to an atom inside one.
 */
export function atomKey(key: string, bonds: number): AtomKey | null {
  const label = LABELS[key]
  if (label) {
    const molecule = label().molecule()
    const name = molecule.sgroups?.[0]?.name
    // Ketcher's own, when it has one by the same name: its FMOC is not written as ChemDraw's Fmoc.
    return { molecule, keep: false, aim: 'bond', ...(name ? { library: name } : {}) }
  }
  const ring = RINGS[key]
  if (ring) {
    const drawing = start()
    const corners = drawing.ring(0, 0, ring.size, ring.aromatic)
    return { molecule: drawing.molecule(), keep: true, aim: 'between', next: corners[Math.floor(ring.size / 2)] }
  }
  const end = bonds <= 1
  const drawing = start()
  switch (key) {
    case '1':
    case '0':
      return { molecule: (drawing.grow(0, 0), drawing.molecule()), keep: true, aim: 'bond', next: 1 }
    case '8':
      return { molecule: (drawing.grow(0, 0, 'C', BOND.double), drawing.molecule()), keep: true, aim: 'bond', next: 1 }
    case 'z':
      return { molecule: (drawing.grow(0, 0, 'C', BOND.triple), drawing.molecule()), keep: true, aim: 'between', next: 1 }
    case 'Z': {
      // An azide, as ChemDraw's N3: N=N+=N−.
      const first = drawing.grow(0, 0, 'N')
      const middle = drawing.grow(first, 0, 'N', BOND.double, undefined, 1)
      drawing.grow(middle, 0, 'N', BOND.double, undefined, -1)
      return { molecule: drawing.molecule(), keep: true, aim: 'between' }
    }
    case 'k': {
      // A sulfonyl, the chain going on from its sulfur.
      const sulfur = drawing.grow(0, 0, 'S')
      drawing.grow(sulfur, 90, 'O', BOND.double)
      drawing.grow(sulfur, -90, 'O', BOND.double)
      return { molecule: drawing.molecule(), keep: true, aim: 'bond', next: sulfur }
    }
  }
  // Groups on the atom itself, with the chain going on from an end: a carbonyl, a wedged or hashed methyl, a methyl.
  const groups: Record<string, { type: number; stereo?: number; label?: string }> = {
    '2': { type: BOND.double, label: 'O' },
    '4': { type: BOND.single, stereo: STEREO.up },
    '5': { type: BOND.single, stereo: STEREO.down },
    '9': { type: BOND.single }
  }
  const group = groups[key]
  if (!group) return null
  if (end) {
    drawing.grow(0, 60, group.label ?? 'C', group.type, group.stereo)
    const next = drawing.grow(0, -60)
    return { molecule: drawing.molecule(), keep: true, aim: 'between', next }
  }
  if (key === '9') {
    // Inside a chain, a gem-dimethyl.
    drawing.grow(0, 45)
    drawing.grow(0, -45)
  } else {
    drawing.grow(0, 0, group.label ?? 'C', group.type, group.stereo)
  }
  return { molecule: drawing.molecule(), keep: true, aim: 'between' }
}

const BOND_RINGS: Record<string, { size: number; aromatic?: boolean; double?: boolean }> = {
  a: { size: 6, aromatic: true },
  z: { size: 5, double: true },
  v: { size: 3 },
  '4': { size: 4 },
  '5': { size: 5 },
  '6': { size: 6 },
  '7': { size: 7 },
  '8': { size: 8 }
}

/** What a key over a bond does, or null when it is not one of ChemDraw's. */
export function bondKey(key: string): BondKey | null {
  switch (key) {
    case '1':
      return { kind: 'order', type: BOND.single }
    case '2':
      return { kind: 'order', type: BOND.double }
    case '3':
      return { kind: 'order', type: BOND.triple }
    case 'D':
      return { kind: 'order', type: BOND.aromatic }
    case 'w':
      return { kind: 'stereo', stereo: STEREO.up }
    case 'h':
    case 'W':
    case 'H':
      return { kind: 'stereo', stereo: STEREO.down }
    case 'y':
      return { kind: 'stereo', stereo: STEREO.either }
  }
  const ring = BOND_RINGS[key]
  if (!ring) return null
  // The bond itself first, as Ketcher fuses a ring on its first bond; a benzene's and a cyclopentadiene's double bonds
  // every other one from it, the bond it goes on staying as it is.
  const drawing = new Drawing()
  const ids = ringOn([0, 0], [1, 0], ring.size).map((corner) => drawing.atom('C', corner))
  ids.forEach((id, i) => drawing.bond(id, ids[(i + 1) % ids.length], (ring.aromatic || ring.double) && i % 2 === 1 ? BOND.double : BOND.single))
  return { kind: 'ring', molecule: drawing.molecule() }
}

/** The KET document of one molecule, as Ketcher reads it. */
export function ketOf(molecule: KetMolecule): string {
  return JSON.stringify({ root: { nodes: [{ $ref: 'mol0' }] }, mol0: molecule })
}

/** The keys over an atom and over a bond, for the manual and for tests. */
export const ATOM_KEYS = [...Object.keys(LABELS), ...Object.keys(RINGS), '0', '1', '2', '4', '5', '8', '9', 'z', 'Z', 'k', '+', '-']
export const BOND_KEYS = ['1', '2', '3', 'D', 'w', 'h', 'W', 'H', 'y', ...Object.keys(BOND_RINGS)]
