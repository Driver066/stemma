import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, test } from 'vitest'
import {
  arrowShape,
  bendThrough,
  electronsExtent,
  emptyElectrons,
  freeAngles,
  frameOf,
  joinElectrons,
  lonePairCount,
  matchAtoms,
  parseElectrons,
  splitElectrons
} from '../../src/shared/chemistry/electrons'
import type { Electrons, PlacedAtom } from '../../src/shared/chemistry/electrons'
import { drawElectrons, findMarker, ketStructure, pictureMarker, placeAtoms, withMarker } from '../../src/shared/chemistry/electronPicture'

const count = (label: string, bondOrders: number, hydrogens = 0, charge = 0, unpaired = 0): number =>
  lonePairCount({ label, bondOrders, hydrogens, charge, unpaired })

describe('lone pairs', () => {
  test('are what is left of the valence electrons', () => {
    expect(count('O', 0, 2)).toBe(2) // water
    expect(count('O', 2)).toBe(2) // a carbonyl oxygen
    expect(count('O', 1, 0, -1)).toBe(3) // an alkoxide
    expect(count('N', 3)).toBe(1) // an amine
    expect(count('N', 4, 0, 1)).toBe(0) // ammonium
    expect(count('N', 3, 0, 0)).toBe(1)
    expect(count('N', 2 * 1.5)).toBe(1) // pyridine, its bonds aromatic
    expect(count('C', 4)).toBe(0)
    expect(count('C', 3, 0, -1)).toBe(1) // a carbanion
    expect(count('C', 3, 0, 1)).toBe(0) // a carbocation
    expect(count('C', 3, 0, 0, 1)).toBe(0) // a radical
    expect(count('Cl', 0, 0, -1)).toBe(4)
    expect(count('S', 6)).toBe(0) // a sulfone
    expect(count('Fe', 2)).toBe(0) // not a main-group element
    expect(count('Xx', 0)).toBe(0)
  })

  test('go into the widest gaps between the bonds', () => {
    expect(freeAngles([], 4)).toEqual([90, 270, 0, 180])
    // A carbonyl oxygen, its double bond going down.
    expect(freeAngles([270], 2).map(Math.round)).toEqual([30, 150])
    // Water drawn bent: both pairs above.
    expect(freeAngles([210, 330], 2).map(Math.round)).toEqual([50, 130])
    // A halide at the end of a bond to the left.
    expect(freeAngles([180], 3).map(Math.round)).toEqual([270, 0, 90])
    expect(freeAngles([0, 120, 240], 1).map(Math.round)).toEqual([60])
    expect(freeAngles([90], 0)).toEqual([])
  })
})

describe('in the file', () => {
  const electrons: Electrons = {
    ...emptyElectrons(),
    autoLonePairs: true,
    frame: { center: [1, 0.5], bond: 1 },
    atoms: [
      { at: [0, 1.5], label: 'O', manual: true, marks: [{ kind: 'pair', angle: 90, distance: 0.36 }] },
      { at: [0.866, 1], label: 'C', marks: [{ kind: 'partial-plus', angle: 30, distance: 0.4 }] }
    ],
    arrows: [{ from: { mark: [0, 0] }, to: { bond: [0, 1] }, electrons: 2, bend: 0.4 }]
  }

  test('a .ket file keeps them under a key of its own', () => {
    const ket = JSON.stringify({ root: { nodes: [{ $ref: 'mol0' }] }, mol0: { type: 'molecule', atoms: [], bonds: [] } })
    const text = joinElectrons('a.ket', ket, electrons)
    expect(JSON.parse(text).stemma.electrons.atoms[0].label).toBe('O')
    const back = splitElectrons('a.ket', text)
    expect(JSON.parse(back.structure).stemma).toBeUndefined()
    expect(back.electrons).toEqual(electrons)
  })

  test('a .cdxml file keeps them in a comment', () => {
    const cdxml = '<?xml version="1.0"?>\n<CDXML><page/></CDXML>\n'
    const text = joinElectrons('a.cdxml', cdxml, electrons)
    expect(text).toContain('<!-- stemma-electrons {')
    const back = splitElectrons('a.cdxml', text)
    expect(back.structure.trim()).toBe(cdxml.trim())
    expect(back.electrons).toEqual(electrons)
    // Saved again, it holds one comment, not two.
    expect(joinElectrons('a.cdxml', text, electrons).match(/stemma-electrons/g)).toHaveLength(1)
    // With nothing to keep, none.
    expect(joinElectrons('a.cdxml', text, emptyElectrons())).not.toContain('stemma')
  })

  test('other formats keep nothing', () => {
    expect(joinElectrons('a.mol', 'molfile', electrons)).toBe('molfile')
    expect(splitElectrons('a.mol', 'molfile').electrons).toBeNull()
  })

  test('what cannot be read is left out', () => {
    const read = parseElectrons({
      atoms: [
        {
          at: [0, 0],
          marks: [
            { kind: 'pair', angle: 0, distance: 0.3 },
            { kind: 'nonsense', angle: 0, distance: 1 }
          ]
        },
        { at: 'here' }
      ],
      arrows: [
        { from: { atom: 0 }, to: { atom: 5 } },
        { from: { atom: 0 }, to: { mark: [0, 0] }, electrons: 1 }
      ]
    })
    expect(read?.atoms).toHaveLength(1)
    expect(read?.atoms[0].marks).toHaveLength(1)
    expect(read?.arrows).toEqual([{ from: { atom: 0 }, to: { mark: [0, 0] }, electrons: 1, bend: 0.4 }])
  })
})

describe('matching atoms', () => {
  test('finds them in a structure moved and scaled as a whole', () => {
    const atoms: [number, number][] = [
      [0, 0],
      [1, 0],
      [1.5, 0.866]
    ]
    const frame = frameOf(atoms, [
      [0, 1],
      [1, 2]
    ])
    const kept: Electrons = { ...emptyElectrons(), frame, atoms: atoms.map((at) => ({ at, marks: [] })).reverse() }
    const moved = atoms.map(([x, y]) => ({ at: [x * 2 + 10, y * 2 - 3] as [number, number], label: 'C' }))
    const movedFrame = frameOf(
      moved.map((atom) => atom.at),
      [
        [0, 1],
        [1, 2]
      ]
    )
    expect(movedFrame.bond).toBeCloseTo(2)
    expect(matchAtoms(kept, moved, movedFrame)).toEqual([2, 1, 0])
    // An atom of another element there is not the same one.
    expect(matchAtoms({ ...kept, atoms: [{ at: [0, 0], label: 'O', marks: [] }] }, moved, movedFrame)).toEqual([-1])
  })
})

describe('curved arrows', () => {
  const atoms: PlacedAtom[] = [
    { at: [0, 0], marks: [{ kind: 'pair', angle: 90, distance: 0.36 }], labelled: true },
    { at: [2, 0], marks: [], labelled: true }
  ]

  test('bow to the left of the way they go and stop short of an atom', () => {
    const shape = arrowShape(atoms, { from: { mark: [0, 0] }, to: { atom: 1 }, electrons: 2, bend: 0.4 })!
    expect(shape.control[1]).toBeGreaterThan(0.36)
    expect(Math.hypot(shape.end[0] - 2, shape.end[1])).toBeCloseTo(0.3)
    expect(shape.head).toHaveLength(4)
    const fishhook = arrowShape(atoms, { from: { atom: 0 }, to: { atom: 1 }, electrons: 1, bend: 0.4 })!
    expect(fishhook.head).toHaveLength(3)
    expect(arrowShape(atoms, { from: { atom: 0 }, to: { atom: 7 }, electrons: 2, bend: 0 })).toBeNull()
  })

  test('are made room for in a picture, bow and all', () => {
    const far: PlacedAtom[] = [
      { at: [0, 0], marks: [], labelled: true },
      { at: [4, 4], marks: [], labelled: true }
    ]
    const extent = electronsExtent(far, [{ from: { atom: 0 }, to: { atom: 1 }, electrons: 2, bend: 2 }])!
    expect(extent.x0).toBeLessThan(-2.346)
    expect(extent.y1).toBeGreaterThan(6.346)
  })

  test('take their bend from the point dragged', () => {
    const shape = arrowShape(atoms, { from: { atom: 0 }, to: { atom: 1 }, electrons: 2, bend: 0.6 })!
    expect(bendThrough(shape.from, shape.to, shape.middle)).toBeCloseTo(0.6)
  })
})

describe('pictures', () => {
  const require = createRequire(import.meta.url)
  const load = require('indigo-ketcher') as () => Promise<{
    MapStringString: new () => { set(key: string, value: string): void }
    convert(data: string, format: string, options: unknown): string
    render(data: string, options: unknown): string
  }>

  function renderMarked(indigo: Awaited<ReturnType<typeof load>>, ket: Record<string, unknown>) {
    const structure = ketStructure(ket)
    const options = new indigo.MapStringString()
    for (const [key, value] of Object.entries({ 'render-output-format': 'svg', 'bond-length': '32', 'bond-length-unit': 'px' }))
      options.set(key, value)
    const marker = pictureMarker(structure)
    const svg = Buffer.from(indigo.render(JSON.stringify(withMarker(ket, marker)), options), 'base64').toString()
    return { structure, marker, svg }
  }

  test('draws all pairs and arrows in the sandbox ChemDraw example without leaving a rectangle on the first carbon', async () => {
    const indigo = await load()
    const cdxml = readFileSync(new URL('../../sandbox/en/C Chemistry and labs/19 Chemistry/SN2 (ChemDraw).cdxml', import.meta.url), 'utf8')
    const { structure: bare, electrons } = splitElectrons('sn2.cdxml', cdxml)
    const ket = JSON.parse(indigo.convert(bare, 'ket', new indigo.MapStringString()))
    const { structure, marker, svg } = renderMarked(indigo, ket)
    const { atoms, bond } = placeAtoms(electrons!, structure)
    const drawn = drawElectrons(svg, marker, atoms, bond, electrons!)!
    const found = findMarker(svg, marker)!
    expect(findMarker(drawn, marker)).toBeNull()
    expect(drawn.match(/<circle /g)).toHaveLength(6)
    expect(drawn.match(/<path d="M[^"]*Q/g)).toHaveLength(2)
    // Indigo draws the 0.48-unit C–O bond at 32 px, with the upper pair 12 px above O.
    const [cx, cy] = found.place(structure.atoms[0].at)
    const dots = [...drawn.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)"/g)]
    expect((Number(dots[0][1]) + Number(dots[1][1])) / 2 - cx).toBeCloseTo(32, 1)
    expect(cy - Number(dots[0][2])).toBeCloseTo(12, 1)
  })

  test.each([
    { bonds: [[0, 1], [1, 2], [2, 3]], unit: 4 / 3 },
    { bonds: [], unit: 5 / 4 }
  ])('tracks Indigo’s scale for unevenly spaced atoms with $bonds', async ({ bonds, unit }) => {
    const indigo = await load()
    const ket = {
      root: { nodes: [{ $ref: 'mol0' }] },
      mol0: {
        type: 'molecule',
        atoms: [0, 1, 2, 4].map((x) => ({ label: 'C', location: [x, 0, 0] })),
        bonds: bonds.map((atoms) => ({ type: 1, atoms }))
      }
    }
    const { svg, marker } = renderMarked(indigo, ket)
    expect(findMarker(svg, marker)?.scale).toBeCloseTo(32 / unit)
  })

  test('draws the electrons where the atoms are in Indigo’s picture', async () => {
    const indigo = await load()
    const ket = JSON.parse(indigo.convert('CC(=O)[O-]', 'ket', new indigo.MapStringString())) as Record<string, unknown>
    const { structure, marker, svg } = renderMarked(indigo, ket)
    expect(structure.atoms.map((atom) => atom.label)).toEqual(['C', 'C', 'O', 'O'])
    const oxygen = structure.atoms[3].at
    const electrons: Electrons = {
      ...emptyElectrons(),
      frame: frameOf(
        structure.atoms.map((atom) => atom.at),
        structure.bonds
      ),
      atoms: [{ at: oxygen, label: 'O', manual: true, marks: [{ kind: 'pair', angle: 0, distance: 0.36 }] }]
    }
    const { atoms, bond } = placeAtoms(electrons, structure)
    expect(atoms[0]?.labelled).toBe(true)
    const found = findMarker(svg, marker)!
    expect(found.scale).toBeCloseTo(32)
    expect(drawElectrons(found.svg, marker, atoms, bond, electrons)).toBeNull()
    const drawn = drawElectrons(svg, marker, atoms, bond, electrons)!
    const dots = [...drawn.matchAll(/<circle cx="([\d.-]+)" cy="([\d.-]+)"/g)].map((m) => [Number(m[1]), Number(m[2])])
    expect(dots).toHaveLength(2)
    // To the right of the oxygen, one above the other.
    const [ox, oy] = found.place(oxygen)
    for (const [x] of dots) expect(x - ox).toBeCloseTo(0.36 * 32, 0)
    expect(Math.abs(dots[0][1] - dots[1][1])).toBeGreaterThan(4)
    expect((dots[0][1] + dots[1][1]) / 2).toBeCloseTo(oy, 0)
  })
})

describe('orbitals', () => {
  test('are made room for whole in a picture, a p’s lower lobe as its upper', () => {
    const atom: PlacedAtom = { at: [0, 0], labelled: true, marks: [{ kind: 'orbital-p', angle: 90, distance: 0.75 }] }
    const extent = electronsExtent([atom], [])!
    expect(extent.y0).toBeLessThan(-0.74)
    expect(extent.y1).toBeGreaterThan(0.74)
  })
})
