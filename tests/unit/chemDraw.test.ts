import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { describe, expect, test } from 'vitest'
import { onPage, readCdx, readCdxml } from '../../src/shared/chemistry/chemDraw'
import { emptyElectrons, frameOf, joinElectrons, matchAtoms, splitCdx, splitElectrons } from '../../src/shared/chemistry/electrons'
import { ketStructure } from '../../src/shared/chemistry/electronPicture'

const require = createRequire(import.meta.url)
const load = require('indigo-ketcher') as () => Promise<{
  MapStringString: new () => unknown
  convert(data: string, format: string, options: unknown): string
}>

/** Methoxide's oxygen and a methyl bromide, as ChemDraw draws an SN2 step: the oxygen's lone pairs, its charge, and an arrow. */
const SN2 = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE CDXML SYSTEM "http://www.cambridgesoft.com/xml/cdxml.dtd" >
<CDXML BondLength="14.4"><page id="1">
<fragment id="2"><n id="3" p="100 100" Element="8"/></fragment>
<fragment id="4">
<n id="5" p="130 100"/><n id="6" p="144.4 100" Element="35"/>
<b id="7" B="5" E="6"/>
</fragment>
<graphic id="10" BoundingBox="98.8 95 101.2 95" GraphicType="Symbol" SymbolType="LonePair"/>
<graphic id="11" BoundingBox="95 98.8 95 101.2" GraphicType="Symbol" SymbolType="LonePair"/>
<graphic id="12" BoundingBox="98.8 105 101.2 105" GraphicType="Symbol" SymbolType="LonePair"/>
<graphic id="13" BoundingBox="103 93 107 97" GraphicType="Symbol" SymbolType="CircleMinus"/>
<graphic id="14" BoundingBox="137.2 104 137.2 106" GraphicType="Symbol" SymbolType="Dagger"/>
<arrow id="20" BoundingBox="100 88 128 95" FillType="None" ArrowheadHead="Full" ArrowheadType="Solid" AngularSize="-120" Head3D="126 97 0" Tail3D="100 93 0" Center3D="113 102 0" MajorAxisEnd3D="129 102 0" MinorAxisEnd3D="113 118 0"/>
<arrow id="21" BoundingBox="137 100 150 108" ArrowheadHead="HalfLeft" ArrowheadType="Solid" AngularSize="180" Head3D="146 103 0" Tail3D="137.2 102 0" Center3D="141.6 102.5 0" MajorAxisEnd3D="146 102.5 0" MinorAxisEnd3D="141.6 107 0"/>
<arrow id="22" BoundingBox="160 100 200 100" ArrowheadHead="Full" ArrowheadType="Solid" Head3D="200 100 0" Tail3D="160 100 0"/>
</page></CDXML>
`

describe('ChemDraw’s own lone pairs, charges and arrows', () => {
  test('are read from a .cdxml file as marks of the atoms they are beside', () => {
    const drawing = readCdxml(SN2)
    expect(drawing.nodes.map((node) => node.element)).toEqual([8, 6, 35])
    expect(drawing.bonds).toEqual([[1, 2]])
    expect(drawing.symbols.map((symbol) => symbol.type)).toEqual([0, 0, 0, 5, 6])
    expect(drawing.arcs).toHaveLength(2)

    const split = splitElectrons('sn2.cdxml', SN2)
    expect(split.chemDraw).toEqual({ marks: 4, arrows: 2 })
    const oxygen = split.electrons!.atoms[0]
    expect(oxygen).toMatchObject({ label: 'O', manual: true })
    expect(oxygen.marks.map((mark) => [mark.kind, Math.round(mark.angle)])).toEqual([
      ['pair', 90],
      ['pair', 180],
      ['pair', 270],
      ['minus', 45]
    ])
    expect(oxygen.marks[0].distance).toBeCloseTo(5 / 14.4, 2)
    // Ketcher is not given the curved arrows, which it would draw straight; the straight one stays.
    expect(split.structure).not.toContain('AngularSize')
    expect(split.structure).toContain('id="22"')
  })

  test('take their arrows from what they start and end at', () => {
    const { electrons } = splitElectrons('sn2.cdxml', SN2)
    const [attack, leaving] = electrons!.arrows
    // From the oxygen's upper lone pair to the carbon, bowing up: to the left of the way it goes.
    expect(attack.from).toEqual({ mark: [0, 0] })
    expect(electrons!.atoms[(attack.to as { atom: number }).atom].label).toBe('C')
    expect(attack.electrons).toBe(2)
    expect(attack.bend).toBeGreaterThan(0.2)
    // A fishhook from the C–Br bond to the bromine, bowing down as its box does.
    expect('bond' in leaving.from).toBe(true)
    expect(electrons!.atoms[(leaving.to as { atom: number }).atom].label).toBe('Br')
    expect(leaving.electrons).toBe(1)
    expect(leaving.bend).toBeLessThan(0)
  })

  test('leave a charge to Ketcher when it is set on the atom too', () => {
    const charged = SN2.replace('<n id="3" p="100 100" Element="8"/>', '<n id="3" p="100 100" Element="8" Charge="-1"/>')
    const { electrons } = splitElectrons('sn2.cdxml', charged)
    expect(electrons!.atoms[0].marks.map((mark) => mark.kind)).toEqual(['pair', 'pair', 'pair'])
  })

  test('are kept in a file Stemma saved, from its own note', () => {
    const { electrons } = splitElectrons('sn2.cdxml', SN2)
    const saved = joinElectrons('sn2.cdxml', SN2, electrons)
    const again = splitElectrons('sn2.cdxml', saved)
    expect(again.chemDraw).toBeUndefined()
    expect(again.electrons?.atoms.map((atom) => atom.marks)).toEqual(electrons!.atoms.map((atom) => atom.marks))
    expect(again.electrons?.arrows).toEqual(electrons!.arrows)
  })

  test('find the atoms where Ketcher puts them', async () => {
    const indigo = await load()
    const { structure, electrons } = splitElectrons('sn2.cdxml', SN2)
    const ket = ketStructure(JSON.parse(indigo.convert(structure, 'ket', new indigo.MapStringString())) as Record<string, unknown>)
    const frame = frameOf(
      ket.atoms.map((atom) => atom.at),
      ket.bonds
    )
    expect(matchAtoms(electrons!, ket.atoms, frame).map((index) => ket.atoms[index]?.label)).toEqual(electrons!.atoms.map((atom) => atom.label))
  })

  test('are written back as ChemDraw’s symbols beside the atoms as Ketcher writes them', async () => {
    const indigo = await load()
    const { structure, electrons } = splitElectrons('sn2.cdxml', SN2)
    // As Ketcher would save it: moved and scaled.
    const written = indigo.convert(indigo.convert(structure, 'ket', new indigo.MapStringString()), 'cdxml', new indigo.MapStringString())
    const text = joinElectrons('sn2.cdxml', written, electrons)
    const drawing = readCdxml(text)
    expect(drawing.symbols.map((symbol) => symbol.type)).toEqual([0, 0, 0, 5])
    const oxygen = drawing.nodes.find((node) => node.element === 8)!
    const bond = Math.hypot(drawing.nodes[1].at[0] - drawing.nodes[2].at[0], drawing.nodes[1].at[1] - drawing.nodes[2].at[1])
    // The first pair above the oxygen, y going down in ChemDraw.
    expect(drawing.symbols[0].at[0]).toBeCloseTo(oxygen.at[0], 1)
    expect(oxygen.at[1] - drawing.symbols[0].at[1]).toBeCloseTo((5 / 14.4) * bond, 1)
    // Tied to the oxygen, so that ChemDraw moves them with it.
    expect(drawing.symbols[0].node).toBe(oxygen.id)
    // Saved again, one of each, not two.
    const again = readCdxml(joinElectrons('sn2.cdxml', text, electrons))
    expect(again.symbols).toHaveLength(4)
    expect(again.arcs).toHaveLength(2)
  })

  test('go to ChemDraw and back the same, curved arrows and partial charges too', async () => {
    const indigo = await load()
    const { structure, electrons } = splitElectrons('sn2.cdxml', SN2)
    electrons!.atoms[1].marks.push({ kind: 'partial-plus', angle: 270, distance: 0.6 })
    const written = indigo.convert(indigo.convert(structure, 'ket', new indigo.MapStringString()), 'cdxml', new indigo.MapStringString())
    const text = joinElectrons('sn2.cdxml', written, electrons)
    // As ChemDraw sees it, without Stemma's note.
    const drawing = readCdxml(text.replace(/<!-- stemma-electrons[\s\S]*?-->/, ''))
    expect(drawing.texts.map((caption) => caption.text)).toEqual(['δ+'])
    expect(drawing.arcs.map((arc) => [arc.angle, arc.electrons])).toEqual([
      [120, 2],
      [180, 1]
    ])
    const back = splitElectrons('sn2.cdxml', text.replace(/<!-- stemma-electrons[\s\S]*?-->/, ''))
    expect(back.chemDraw).toEqual({ marks: 5, arrows: 2 })
    const marks = (atoms: NonNullable<typeof electrons>['atoms']): string[][] =>
      atoms.map((atom) => atom.marks.map((mark) => `${atom.label} ${mark.kind} ${Math.round(mark.angle / 5) * 5}`)).filter((list) => list.length > 0)
    expect(marks(back.electrons!.atoms)).toEqual(marks(electrons!.atoms))
    const ends = (all: NonNullable<typeof electrons>): string[] =>
      all.arrows.map(
        (arrow) =>
          `${JSON.stringify(arrow.from).replace(/\d+/g, '#')} ${'atom' in arrow.to ? all.atoms[arrow.to.atom].label : '?'} ${arrow.electrons} ${Math.sign(arrow.bend)}`
      )
    expect(ends(back.electrons!)).toEqual(ends(electrons!))
    // ChemDraw draws arcs of a few sizes only: this one a third of a turn, as it was.
    expect(back.electrons!.arrows[0].bend).toBeCloseTo(Math.tan(Math.PI / 6), 1)
  })

  test('take orbitals to ChemDraw and back: an s round the atom, a p and an sp³ lobe the way they point', async () => {
    const indigo = await load()
    const { structure, electrons } = splitElectrons('sn2.cdxml', SN2)
    electrons!.atoms[1].marks.push(
      { kind: 'orbital-s', angle: 0, distance: 0.4 },
      { kind: 'orbital-p', angle: 90, distance: 0.75 },
      { kind: 'orbital-sp3', angle: 200, distance: 0.8 }
    )
    const written = indigo.convert(indigo.convert(structure, 'ket', new indigo.MapStringString()), 'cdxml', new indigo.MapStringString())
    const text = joinElectrons('sn2.cdxml', written, electrons).replace(/<!-- stemma-electrons[\s\S]*?-->/, '')
    const drawing = readCdxml(text)
    expect(drawing.orbitals.map((orbital) => orbital.type)).toEqual(['sShaded', 'pShaded', 'hybridPlus'])
    // As ChemDraw keeps them: the end of the lobe first, then the middle, here the carbon.
    const box = /BoundingBox="([^"]+)" GraphicType="Orbital" OrbitalType="pShaded"/.exec(text)![1].split(' ').map(Number)
    expect(box[3] - box[1]).toBeGreaterThan(5)
    // Each from the carbon's middle.
    const carbon = drawing.nodes.find((node) => node.element === 6)!
    for (const orbital of drawing.orbitals) expect(orbital.from).toEqual(carbon.at.map((v) => Math.round(v * 100) / 100))
    const back = splitElectrons('sn2.cdxml', text).electrons!
    const methyl = back.atoms.find((atom) => atom.label === 'C')!
    expect(
      methyl.marks
        .filter((mark) => mark.kind.startsWith('orbital'))
        .map((mark) => [mark.kind, Math.round(mark.angle), Math.round(mark.distance * 100) / 100])
    ).toEqual([
      ['orbital-s', 0, 0.4],
      ['orbital-p', 90, 0.75],
      ['orbital-sp3', 200, 0.8]
    ])
    // Ketcher is not given them, and saving again writes one of each.
    expect(splitElectrons('sn2.cdxml', text).structure).not.toContain('Orbital')
    expect(readCdxml(joinElectrons('sn2.cdxml', text, back)).orbitals).toHaveLength(3)
  })

  test('are read again from ChemDraw once it has changed them, not from Stemma’s note', () => {
    const { electrons } = splitElectrons('sn2.cdxml', SN2)
    const saved = joinElectrons('sn2.cdxml', SN2, electrons)
    // In ChemDraw, the ⊖ taken away.
    const changed = saved.replace(/\n\s*<graphic [^\n]*SymbolType="CircleMinus"[^\n]*/, '')
    expect(changed).not.toBe(saved)
    const split = splitElectrons('sn2.cdxml', changed)
    expect(split.chemDraw).toBeDefined()
    expect(split.electrons!.atoms[0].marks.map((mark) => mark.kind)).toEqual(['pair', 'pair', 'pair'])
  })

  test('read an arrow drawn with its head at the tail end, and a lone pair tied to its atom', () => {
    const reversed = SN2.replace(
      'ArrowheadHead="Full" ArrowheadType="Solid" AngularSize="-120" Head3D="126 97 0" Tail3D="100 93 0" Center3D="113 102 0" MajorAxisEnd3D="129 102 0" MinorAxisEnd3D="113 118 0"',
      'ArrowheadHead="None" ArrowheadTail="Full" ArrowheadType="Solid" AngularSize="120" Head3D="100 93 0" Tail3D="126 97 0" Center3D="113 102 0" MajorAxisEnd3D="129 102 0" MinorAxisEnd3D="113 118 0"'
    )
    const arrow = splitElectrons('sn2.cdxml', reversed).electrons!.arrows[0]
    expect(arrow.from).toEqual({ mark: [0, 0] })
    expect(arrow.bend).toBeGreaterThan(0.2)
    // A pair far from the oxygen but tied to it.
    const tied = SN2.replace(
      '<graphic id="10" BoundingBox="98.8 95 101.2 95" GraphicType="Symbol" SymbolType="LonePair"/>',
      '<graphic id="10" BoundingBox="100 80 100 78" GraphicType="Symbol" SymbolType="LonePair"><represent object="3" attribute="Radical"/></graphic>'
    )
    expect(splitElectrons('sn2.cdxml', tied).electrons!.atoms[0].marks).toHaveLength(4)
  })

  test('are read from a .cdx file', async () => {
    const indigo = await load()
    const base64 = indigo.convert(SN2, 'cdx', new indigo.MapStringString())
    const bytes = Buffer.from(base64, 'base64')
    const drawing = readCdx(bytes)!
    expect(drawing.nodes.map((node) => node.element)).toEqual([8, 6, 35])
    // Indigo leaves the symbols out: one put back in the page, as ChemDraw writes it.
    const oxygen = drawing.nodes[0].at
    const graphic = Buffer.alloc(2 + 4 + 6 + 6 + 20 + 2)
    let at = 0
    const u16 = (value: number): void => void (at = graphic.writeUInt16LE(value, at))
    const i32 = (value: number): void => void (at = graphic.writeInt32LE(Math.round(value * 65536), at))
    u16(0x8007)
    at = graphic.writeUInt32LE(999, at)
    u16(0x0a00)
    u16(2)
    u16(7)
    u16(0x0a07)
    u16(2)
    u16(0)
    u16(0x0204)
    u16(16)
    i32(oxygen[1] - 5)
    i32(oxygen[0])
    i32(oxygen[1] - 7)
    i32(oxygen[0])
    u16(0)
    // In the fragment, after its tag and id.
    const fragment = bytes.indexOf(Buffer.from([0x03, 0x80])) + 6
    const withSymbol = Buffer.concat([bytes.subarray(0, fragment), graphic, bytes.subarray(fragment)])
    const split = splitCdx(withSymbol.toString('base64'))
    expect(split.chemDraw).toEqual({ marks: 1, arrows: 0 })
    expect(split.electrons!.atoms[0].marks.map((mark) => [mark.kind, Math.round(mark.angle)])).toEqual([['pair', 90]])
    expect(splitCdx(base64).electrons).toBeNull()
  })

  test('read an arc as ChemDraw draws it: to its head, from as far back as it turns, anticlockwise when positive', () => {
    // An arc Stemma once wrote the wrong way round, as ChemDraw showed it: bowing down to the right of its center.
    const arc = readCdxml(
      '<CDXML><page><arrow ArrowheadHead="Full" AngularSize="120" Head3D="49.07 -1.46 0" Tail3D="15.17 -6.05 0" Center3D="30.8 6.03 0"/></page></CDXML>'
    ).arcs[0]
    expect(arc.middle![0]).toBeGreaterThan(40)
    expect(arc.middle![1]).toBeGreaterThan(6.03)
  })

  test('read an arc of an ellipse on the ellipse, not on a circle through its head', () => {
    const arc = readCdxml(
      '<CDXML><page><arrow ArrowheadHead="Full" AngularSize="90" Head3D="20 0 0" Tail3D="0 -10 0" Center3D="0 0 0" MajorAxisEnd3D="20 0 0" MinorAxisEnd3D="0 -10 0"/></page></CDXML>'
    ).arcs[0]
    expect(arc.middle![0]).toBeCloseTo(20 * Math.SQRT1_2)
    expect(arc.middle![1]).toBeCloseTo(10 * Math.SQRT1_2)
  })

  test('come back the same from a file ChemDraw saved, without the older arcs it keeps beside its arrows', async () => {
    // Stemma's own test file, opened in ChemDraw 26 and saved again: its note gone, its symbols moved into the fragment.
    const saved = readFileSync(new URL('../fixtures/chemdraw-saved.cdxml', import.meta.url), 'utf8')
    const split = splitElectrons('saved.cdxml', saved)
    expect(split.chemDraw).toEqual({ marks: 5, arrows: 2 })
    const [oxygen, carbon, bromine] = split.electrons!.atoms
    expect(oxygen.marks.map((mark) => [mark.kind, Math.round(mark.angle)])).toEqual([
      ['pair', 90],
      ['pair', 270],
      ['pair', 0]
    ])
    expect(carbon.marks.map((mark) => mark.kind)).toEqual(['partial-plus'])
    expect(bromine.marks.map((mark) => mark.kind)).toEqual(['partial-minus'])
    expect(split.electrons!.arrows.map((arrow) => [arrow.from, arrow.to, arrow.electrons, Math.round(arrow.bend * 100) / 100])).toEqual([
      [{ mark: [0, 0] }, { atom: 1 }, 2, 0.58],
      [{ bond: [1, 2] }, { atom: 2 }, 1, -1]
    ])
    // Ketcher is given none of it: not the captions, which it would show as well, nor ChemDraw's older arcs.
    for (const gone of ['AngularSize', 'δ+', 'LonePair']) expect(split.structure).not.toContain(gone)
    // Saved again, once each.
    const indigo = await load()
    const written = indigo.convert(indigo.convert(split.structure, 'ket', new indigo.MapStringString()), 'cdxml', new indigo.MapStringString())
    const again = joinElectrons('saved.cdxml', written, split.electrons)
    expect(again.match(/SymbolType="LonePair"/g)).toHaveLength(3)
    expect(again.match(/AngularSize/g)).toHaveLength(2)
    expect(again).not.toContain('GraphicType="Arc"')
    expect(again.match(/>δ[+−]<\/s>/g)).toHaveLength(2)
  })

  test('are written onto the page, not about the origin where Indigo puts what Ketcher draws', async () => {
    const indigo = await load()
    // As Ketcher hands it over: about the origin, y going up.
    const ket = JSON.stringify({
      root: { nodes: [{ $ref: 'mol0' }] },
      mol0: {
        type: 'molecule',
        atoms: [
          { label: 'C', location: [0, 0, 0] },
          { label: 'O', location: [1, 0, 0] }
        ],
        bonds: [{ type: 1, atoms: [0, 1] }]
      }
    })
    const written = indigo.convert(ket, 'cdxml', new indigo.MapStringString())
    expect(Math.min(...readCdxml(written).nodes.map((node) => node.at[0]))).toBeLessThan(1)
    const electrons = {
      ...emptyElectrons(),
      frame: { center: [0.5, 0] as [number, number], bond: 1 },
      atoms: [{ at: [1, 0] as [number, number], label: 'O', marks: [{ kind: 'pair' as const, angle: 90, distance: 0.36 }] }]
    }
    const text = joinElectrons('a.cdxml', written, electrons)
    const drawing = readCdxml(text)
    const points = [...drawing.nodes, ...drawing.symbols].map((item) => item.at)
    expect(Math.min(...points.map((at) => at[0]))).toBeGreaterThanOrEqual(36)
    expect(Math.min(...points.map((at) => at[1]))).toBeGreaterThanOrEqual(36)
    // The pair still above the oxygen.
    const oxygen = drawing.nodes.find((node) => node.element === 8)!
    expect(drawing.symbols[0].at[1]).toBeLessThan(oxygen.at[1])
    // Saved again, it stays where it is; without marks, it is moved all the same.
    expect(onPage(text)).toBe(text)
    expect(Math.min(...readCdxml(joinElectrons('a.cdxml', written, null)).nodes.map((node) => node.at[0]))).toBe(36)
  })
})
