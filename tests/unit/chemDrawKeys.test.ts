import { describe, expect, test } from 'vitest'
import { atomKey, ATOM_KEYS, BOND, bondKey, BOND_KEYS, ketOf, ringFrom, ringOn, STEREO } from '../../src/shared/chemistry/chemDrawKeys'
import type { KetMolecule } from '../../src/shared/chemistry/chemDrawKeys'

const labels = (molecule: KetMolecule): string[] => molecule.atoms.map((atom) => atom.label)
const length = (molecule: KetMolecule, [a, b]: [number, number]): number =>
  Math.hypot(molecule.atoms[a].location[0] - molecule.atoms[b].location[0], molecule.atoms[a].location[1] - molecule.atoms[b].location[1])

/** The atoms each atom is bonded to, by their labels, counting bond orders. */
function valence(molecule: KetMolecule, index: number): number {
  return molecule.bonds.filter((bond) => bond.atoms.includes(index)).reduce((sum, bond) => sum + (bond.type === BOND.aromatic ? 1.5 : bond.type), 0)
}

describe('ChemDraw’s hotkeys', () => {
  test('write a label over an atom in its place, as an element or an abbreviation', () => {
    expect(atomKey('o', 1)).toMatchObject({ keep: false, molecule: { atoms: [{ label: 'O' }] } })
    expect(atomKey('l', 1)!.molecule.atoms[0].label).toBe('Cl')
    expect(atomKey('S', 1)!.molecule.atoms[0].label).toBe('Si')
    const boc = atomKey('y', 1)!
    expect(boc.library).toBe('Boc')
    expect(labels(boc.molecule).sort()).toEqual(['C', 'C', 'C', 'C', 'C', 'O', 'O'])
    expect(boc.molecule.sgroups).toEqual([{ type: 'SUP', atoms: [0, 1, 2, 3, 4, 5, 6], name: 'Boc', attachmentPoints: [{ attachmentAtom: 0 }] }])
    // Fmoc: C15H11O2, its 17 heavy atoms.
    expect(atomKey('Q', 1)!.molecule.atoms).toHaveLength(17)
    const nitro = atomKey('N', 1)!.molecule
    expect(nitro.atoms.map((atom) => atom.charge ?? 0)).toEqual([1, 0, -1])
  })

  test('grow from an atom, keeping it, and say where the hotspot goes', () => {
    const bond = atomKey('1', 1)!
    expect(bond).toMatchObject({ keep: true, next: 1 })
    expect(bond.molecule.bonds).toEqual([{ type: BOND.single, atoms: [0, 1] }])
    // From an end, a carbonyl and the chain going on; inside a chain, the carbonyl alone.
    const end = atomKey('2', 1)!
    expect(labels(end.molecule)).toEqual(['C', 'O', 'C'])
    expect(end.next).toBe(2)
    expect(labels(atomKey('2', 2)!.molecule)).toEqual(['C', 'O'])
    expect(atomKey('2', 2)!.next).toBeUndefined()
    expect(atomKey('4', 1)!.molecule.bonds[0]).toMatchObject({ stereo: STEREO.up })
    expect(atomKey('5', 1)!.molecule.bonds[0]).toMatchObject({ stereo: STEREO.down })
    // A phenyl with the atom as its corner, the hotspot across the ring.
    const phenyl = atomKey('3', 1)!
    expect(phenyl.molecule.atoms).toHaveLength(6)
    expect(phenyl.molecule.bonds.filter((b) => b.type === BOND.double)).toHaveLength(3)
    expect(phenyl.next).toBe(3)
    expect(atomKey('x', 1)).toBeNull()
  })

  test('change a bond, or fuse a ring on it', () => {
    expect(bondKey('2')).toEqual({ kind: 'order', type: BOND.double })
    expect(bondKey('w')).toEqual({ kind: 'stereo', stereo: STEREO.up })
    expect(bondKey('y')).toEqual({ kind: 'stereo', stereo: STEREO.either })
    const benzene = bondKey('a')
    if (benzene?.kind !== 'ring') throw new Error('not a ring')
    // The bond itself first, single, and the double bonds every other one from it.
    expect(benzene.molecule.bonds[0]).toEqual({ type: BOND.single, atoms: [0, 1] })
    expect(benzene.molecule.bonds.map((b) => b.type)).toEqual([1, 2, 1, 2, 1, 2])
    const diene = bondKey('z')
    if (diene?.kind !== 'ring') throw new Error('not a ring')
    expect(diene.molecule.bonds.map((b) => b.type)).toEqual([1, 2, 1, 2, 1])
    expect(bondKey('q')).toBeNull()
  })

  test('draw every bond a bond long, and no atom over its valence', () => {
    const molecules: KetMolecule[] = []
    for (const key of ATOM_KEYS)
      for (const bonds of [0, 1, 2]) {
        const found = atomKey(key, bonds)
        if (found) molecules.push(found.molecule)
      }
    for (const key of BOND_KEYS) {
      const found = bondKey(key)
      if (found?.kind === 'ring') molecules.push(found.molecule)
    }
    const most: Record<string, number> = { C: 4, N: 4, O: 3, S: 6, P: 5, Si: 4, F: 1, Cl: 1, Br: 1, I: 1, Li: 1, B: 3, H: 1, D: 1, Mg: 2 }
    for (const molecule of molecules) {
      for (const bond of molecule.bonds) expect(length(molecule, bond.atoms)).toBeCloseTo(1, 3)
      molecule.atoms.forEach((atom, i) => expect(valence(molecule, i)).toBeLessThanOrEqual(most[atom.label]))
      // Nothing drawn on top of anything else.
      for (let i = 0; i < molecule.atoms.length; i++)
        for (let j = i + 1; j < molecule.atoms.length; j++) expect(length(molecule, [i, j])).toBeGreaterThan(0.5)
      expect(JSON.parse(ketOf(molecule)).mol0.atoms).toHaveLength(molecule.atoms.length)
    }
  })

  test('lay rings out with their corners a bond apart', () => {
    const square = ringFrom([0, 0], 0, 4)
    expect(square[0][0]).toBeCloseTo(0)
    expect(Math.hypot(square[1][0] - square[0][0], square[1][1] - square[0][1])).toBeCloseTo(1)
    // On a bond, to its left.
    const hexagon = ringOn([0, 0], [1, 0], 6)
    expect(hexagon.slice(2).every((corner) => corner[1] > 0)).toBe(true)
  })
})
