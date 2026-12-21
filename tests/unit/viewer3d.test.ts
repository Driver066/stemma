import { readFileSync } from 'node:fs'
import { ConformerGenerator, Molecule } from 'openchemlib'
import { expect, it, vi } from 'vitest'
import { conformer } from '../../src/renderer/src/chemistry/viewer3d'

vi.mock('../../src/renderer/src/i18n', () => ({ t: (key: string) => key }))
vi.mock('../../src/renderer/src/chemistry/indigo', () => ({ toMolfile: (data: string) => data }))
vi.mock('openchemlib-resources', () => ({
  default: JSON.parse(readFileSync('node_modules/openchemlib/dist/resources.json', 'utf8'))
}))

it('keeps the four carbons and all four double bonds when the ring cannot be embedded', async () => {
  const shape = await conformer({ smiles: 'C1=C=C=C=1' })
  expect(shape.diagram).toBe(true)
  expect(shape.atoms).toBe(4)
  const ring = Molecule.fromMolfile(shape.molfile)
  expect(ring.getAllBonds()).toBe(4)
  const points = new Set<string>()
  for (let i = 0; i < 4; i++) {
    expect(ring.getAtomicNo(i)).toBe(6)
    expect(ring.getBondOrder(i)).toBe(2)
    expect(ring.getAtomZ(i)).toBeCloseTo(0)
    points.add(`${ring.getAtomX(i)},${ring.getAtomY(i)}`)
  }
  expect(points.size).toBe(4)
})

it('keeps hydrogens in a diagram from a structure file', async () => {
  const data = Molecule.fromSmiles('C1=C=C=C1').toMolfile()
  expect(await conformer({ data })).toMatchObject({ atoms: 6, diagram: true })
})

it('also draws a diagram if the generator returns null, without affecting later molecules', async () => {
  const generate = vi.spyOn(ConformerGenerator.prototype, 'getOneConformerAsMolecule').mockReturnValueOnce(null)
  try {
    expect(await conformer({ smiles: 'CCO' })).toMatchObject({ atoms: 9, diagram: true })
  } finally {
    generate.mockRestore()
  }
  expect(await conformer({ smiles: 'CCO' })).toMatchObject({ atoms: 9, diagram: false })
})
