import { describe, expect, test } from 'vitest'
import { readTlc, tlcSvg } from '../../src/shared/chemistry/tlc'

const PLATE = `solvent: 3:1 hexanes/EtOAc
front: 5.0 cm
SM: 2.1
co: 2.1, 3.4
product: 3.4 faint, 1.0 streak
stain: UV, then KMnO4`

describe('A TLC plate', () => {
  test('gives the Rf of each spot, the distance it ran over the solvent front’s', () => {
    const result = readTlc(PLATE)
    if (result.kind !== 'plate') throw new Error(result.problem)
    const { plate } = result
    expect(plate).toMatchObject({ solvent: '3:1 hexanes/EtOAc', stain: 'UV, then KMnO4', front: 5, unit: 'cm' })
    expect(plate.lanes.map((lane) => [lane.name, lane.spots.map((spot) => Math.round(spot.rf * 100) / 100)])).toEqual([
      ['SM', [0.42]],
      ['co', [0.42, 0.68]],
      ['product', [0.68, 0.2]]
    ])
    expect(plate.lanes[2].spots.map((spot) => [spot.faint, spot.streak])).toEqual([
      [true, false],
      [false, true]
    ])
  })

  test('draws spots of the same Rf in one colour, as a co-spot shows them', () => {
    const result = readTlc(PLATE)
    if (result.kind !== 'plate') throw new Error(result.problem)
    const [sm, co, product] = result.plate.lanes
    expect(co.spots[0].group).toBe(sm.spots[0].group)
    expect(co.spots[1].group).toBe(product.spots[0].group)
    expect(product.spots[1].group).not.toBe(sm.spots[0].group)
    const svg = tlcSvg(result.plate, { origin: 'origin', front: 'front' })
    expect(svg.match(/<ellipse/g)).toHaveLength(5)
    expect(svg).toContain('>product</text>')
  })

  test('takes the numbers as Rf without a front, and says what it cannot read', () => {
    const rf = readTlc('展开剂：乙酸乙酯\nA：0.35，0.8')
    if (rf.kind !== 'plate') throw new Error(rf.problem)
    expect(rf.plate.front).toBeNull()
    expect(rf.plate.lanes[0].spots.map((spot) => spot.rf)).toEqual([0.35, 0.8])
    expect(readTlc('front: 4 cm\nA: 4.5')).toMatchObject({ kind: 'problem', problem: 'past-front', line: 1 })
    expect(readTlc('front: far\nA: 1')).toMatchObject({ kind: 'problem', problem: 'bad-front' })
    expect(readTlc('A: high')).toMatchObject({ kind: 'problem', problem: 'bad-line' })
    // A spot is read whole: two numbers with no comma, or words that say nothing of the spot, are not taken.
    expect(readTlc('A: 0.3 0.7')).toMatchObject({ kind: 'problem', problem: 'bad-line' })
    expect(readTlc('A: 0.3 maybe')).toMatchObject({ kind: 'problem', problem: 'bad-line' })
    const read = readTlc('front: 5 cm\nA: 1e-1, 2.1 cm (faint), Rf = 0.5 streak, 1.0 浅 拖尾')
    if (read.kind !== 'plate') throw new Error(read.problem)
    expect(read.plate.lanes[0].spots.map((spot) => [spot.distance, spot.faint, spot.streak])).toEqual([
      [0.1, false, false],
      [2.1, true, false],
      [0.5, false, true],
      [1, true, true]
    ])
    expect(readTlc('solvent: hexanes')).toMatchObject({ kind: 'problem', problem: 'no-lanes' })
  })
})
