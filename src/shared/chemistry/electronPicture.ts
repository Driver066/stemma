import { electronsExtent, electronsSvg, frameOf, matchAtoms } from './electrons'
import type { Electrons, PlacedAtom, StructureAtom } from './electrons'

/**
 * Electrons drawn onto Indigo's picture of a structure. Indigo is given the
 * structure as KET with one more thing in it, a rectangle too small to see
 * at a known place; where that comes out in the SVG says how the
 * structure's units map onto the picture, and it is taken out again.
 */

type Point = [number, number]

interface KetAtom {
  label?: string
  location?: number[]
  charge?: number
}

interface KetMolecule {
  type?: string
  atoms?: KetAtom[]
  bonds?: { atoms?: number[] }[]
}

export interface KetStructure {
  atoms: (StructureAtom & { labelled: boolean })[]
  bonds: [number, number][]
}

/** The atoms and bonds of every molecule of a KET document, in its own units, y up. */
export function ketStructure(ket: Record<string, unknown>): KetStructure {
  const atoms: KetStructure['atoms'] = []
  const bonds: [number, number][] = []
  const nodes = ((ket.root as { nodes?: { $ref?: string }[] } | undefined)?.nodes ?? []).map((node) => node.$ref)
  for (const ref of nodes) {
    if (!ref) continue
    const molecule = ket[ref] as KetMolecule | undefined
    if (molecule?.type !== 'molecule') continue
    const offset = atoms.length
    const degree = new Array<number>(molecule.atoms?.length ?? 0).fill(0)
    for (const bond of molecule.bonds ?? []) {
      const [a, b] = bond.atoms ?? []
      if (a === undefined || b === undefined) continue
      bonds.push([offset + a, offset + b])
      degree[a]++
      degree[b]++
    }
    molecule.atoms?.forEach((atom, index) => {
      const label = atom.label ?? 'C'
      atoms.push({
        at: [atom.location?.[0] ?? 0, atom.location?.[1] ?? 0],
        label,
        // As Indigo draws them: every element but carbon, and carbon at an end or charged.
        labelled: label !== 'C' || degree[index] <= 1 || (atom.charge ?? 0) !== 0
      })
    })
  }
  return { atoms, bonds }
}

/** The marker's size, unlike any bond's. */
const MARK_W = 0.0123
const MARK_H = 0.0317

interface Marker {
  at: Point
  unit: number
}

/**
 * Indigo divides all coordinates, including the rectangle's, by the mean
 * bond length (or mean nearest-neighbour distance for unbonded atoms).
 * This differs from the median used to match and space the electrons.
 */
export function pictureMarker({ atoms, bonds }: KetStructure): Marker {
  const distance = (a: number, b: number): number =>
    Math.hypot(atoms[a].at[0] - atoms[b].at[0], atoms[a].at[1] - atoms[b].at[1])
  let unit = 1
  if (bonds.length) {
    unit = bonds.reduce((sum, [a, b]) => sum + distance(a, b), 0) / bonds.length
  } else if (atoms.length > 1) {
    let sum = 0
    for (let a = 0; a < atoms.length; a++) {
      let nearest = Infinity
      for (let b = 0; b < atoms.length; b++) if (a !== b) nearest = Math.min(nearest, distance(a, b))
      sum += nearest
    }
    unit = sum / atoms.length
  }
  return { at: atoms[0].at, unit: unit > 1e-6 ? unit : 1 }
}

/** Size the rectangle so its dimensions in Indigo's SVG stay constant. */
export function withMarker(ket: Record<string, unknown>, { at, unit }: Marker): Record<string, unknown> {
  const root = (ket.root as { nodes?: unknown[] } | undefined) ?? { nodes: [] }
  return {
    ...ket,
    root: {
      ...root,
      nodes: [
        ...(root.nodes ?? []),
        {
          type: 'simpleObject',
          data: {
            mode: 'rectangle',
            pos: [
              { x: at[0], y: at[1], z: 0 },
              { x: at[0] + MARK_W * unit, y: at[1] + MARK_H * unit, z: 0 }
            ]
          }
        }
      ]
    }
  }
}

/** Where on the picture a point of the structure is, from the marker; and the picture without it. */
export function findMarker(svg: string, { at, unit }: Marker): { svg: string; place(point: Point): Point; scale: number } | null {
  for (const found of svg.matchAll(/<path\b[^>]*>/g)) {
    const element = found[0]
    const d = /\sd="([^"]*)"/.exec(element)?.[1]
    const matrix = /transform="matrix\(([^)]*)\)"/.exec(element)?.[1]
    if (!d || !matrix) continue
    const numbers = (d.match(/-?\d*\.?\d+(?:e[+-]?\d+)?/gi) ?? []).map(Number)
    if (numbers.length !== 10) continue
    const xs = numbers.filter((_, i) => i % 2 === 0)
    const ys = numbers.filter((_, i) => i % 2 === 1)
    const width = Math.max(...xs) - Math.min(...xs)
    const height = Math.max(...ys) - Math.min(...ys)
    if (Math.abs(width - MARK_W) > 0.002 || Math.abs(height - MARK_H) > 0.002) continue
    const [a, , , dScale, e, f] = matrix.split(/[\s,]+/).map(Number)
    if (![a, dScale, e, f].every(Number.isFinite) || a <= 0) continue
    // The marker starts at its lower left, with y turned down in the SVG.
    const left = Math.min(...xs)
    const bottom = Math.max(...ys)
    return {
      svg: svg.slice(0, found.index) + svg.slice((found.index ?? 0) + element.length),
      place: ([x, y]) => [a * (left + (x - at[0]) / unit) + e, dScale * (bottom - (y - at[1]) / unit) + f],
      scale: a / unit
    }
  }
  return null
}

/**
 * The atoms kept with the electrons, where they are in this structure,
 * in units of its bond length; null for those no longer in it.
 */
export function placeAtoms(electrons: Electrons, structure: KetStructure): { atoms: (PlacedAtom | null)[]; bond: number } {
  const frame = frameOf(
    structure.atoms.map((atom) => atom.at),
    structure.bonds
  )
  const matches = matchAtoms(electrons, structure.atoms, frame)
  const atoms = electrons.atoms.map((kept, index): PlacedAtom | null => {
    const match = matches[index]
    if (match < 0) return null
    const atom = structure.atoms[match]
    return { at: [atom.at[0] / frame.bond, atom.at[1] / frame.bond], marks: kept.marks, labelled: atom.labelled }
  })
  return { atoms, bond: frame.bond }
}

/** Indigo's SVG with the electrons drawn on it, made bigger where they reach past its edges. */
export function drawElectrons(svg: string, marker: Marker, atoms: (PlacedAtom | null)[], bond: number, electrons: Electrons): string | null {
  const found = findMarker(svg, marker)
  if (!found) return null
  const place = (p: Point): Point => found.place([p[0] * bond, p[1] * bond])
  const scale = found.scale * bond
  const drawn = electronsSvg(atoms, electrons.arrows, { place, scale, color: '#000', style: electrons.style })
  let result = found.svg
  const extent = electronsExtent(atoms, electrons.arrows)
  const size = /<svg\b[^>]*\swidth="([\d.]+)"[^>]*\sheight="([\d.]+)"/.exec(result)
  if (extent && size) {
    const width = Number(size[1])
    const height = Number(size[2])
    const corners = [place([extent.x0, extent.y0]), place([extent.x1, extent.y1])]
    const pad = 2
    const x0 = Math.min(0, ...corners.map((c) => c[0] - pad))
    const y0 = Math.min(0, ...corners.map((c) => c[1] - pad))
    const x1 = Math.max(width, ...corners.map((c) => c[0] + pad))
    const y1 = Math.max(height, ...corners.map((c) => c[1] + pad))
    const w = Math.ceil(x1 - x0)
    const h = Math.ceil(y1 - y0)
    const x = Math.floor(x0)
    const y = Math.floor(y0)
    result = result.replace(/<svg\b[^>]*>/, (tag) =>
      tag
        .replace(/\swidth="[^"]*"/, ` width="${w}"`)
        .replace(/\sheight="[^"]*"/, ` height="${h}"`)
        .replace(/\sviewBox="[^"]*"/, ` viewBox="${x} ${y} ${w} ${h}"`)
    )
  }
  return result.replace(/<\/svg>\s*$/, `<g class="stemma-electrons">${drawn}</g></svg>`)
}
