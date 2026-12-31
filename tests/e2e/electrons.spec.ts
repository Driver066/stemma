import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { readCdx } from '../../src/shared/chemistry/chemDraw'
import { editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
// The chemistry engine and the editor take a while to load the first time.
test.setTimeout(120_000)

/** Ethanol, as Ketcher writes it. */
const ETHANOL_KET = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'C', location: [0, 0, 0] },
      { label: 'C', location: [0.866, 0.5, 0] },
      { label: 'O', location: [1.732, 0, 0] }
    ],
    bonds: [
      { type: 1, atoms: [0, 1] },
      { type: 1, atoms: [1, 2] }
    ]
  }
})

const read = (name: string): Promise<string> => fs.readFile(path.join(workspace, name), 'utf8').catch(() => '')

/** What a .cdxml file keeps in its note. */
const keptInCdxml = async (name: string): Promise<{ arrows: unknown[] } | null> => {
  const found = /<!-- stemma-electrons ([\s\S]*?) -->/.exec(await read(name))
  return found ? JSON.parse(found[1]) : null
}

const kept = async (
  name: string
): Promise<{ autoLonePairs: boolean; atoms: { label: string; marks: { kind: string }[] }[]; arrows: unknown[] } | null> => {
  const text = await read(name)
  try {
    return JSON.parse(text).stemma?.electrons ?? null
  } catch {
    return null
  }
}

/** The first letter of an atom's label as Ketcher draws it, the element's own. */
function label(text: string): ReturnType<typeof page.locator> {
  return page.locator('.structure-panel svg text tspan', { hasText: new RegExp(`^${text}$`) }).first()
}

async function center(locator: ReturnType<typeof page.locator>): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('not shown')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('draws lone pairs, charges and curved arrows over a structure, keeps them in the file and in the note', async () => {
  await fs.writeFile(path.join(workspace, 'ethanol.ket'), ETHANOL_KET)
  await treeItem('ethanol.ket').click()
  const panel = page.locator('.structure-panel')
  await expect(panel.getByText('OH')).toBeVisible({ timeout: 30_000 })
  const toolbar = panel.getByRole('toolbar', { name: 'Electrons and arrows' })
  await expect(toolbar).toBeVisible({ timeout: 30_000 })
  const marks = panel.locator('.stemma-electrons [data-mark]')

  // Counted: the oxygen of an alcohol has two lone pairs, the carbons none.
  await toolbar.getByRole('button', { name: 'Lone pairs', exact: true }).click()
  await expect(marks).toHaveCount(2)
  // Switching off the final marks clears their layer. It is still
  // attached when the toolbar brings them back.
  await toolbar.getByRole('button', { name: 'Lone pairs', exact: true }).click()
  await expect(marks).toHaveCount(0)
  await expect(panel.locator('svg .stemma-electrons')).toHaveCount(1)
  await toolbar.getByRole('button', { name: 'Lone pairs', exact: true }).click()
  await expect(marks).toHaveCount(2)
  await expect.poll(async () => (await kept('ethanol.ket'))?.autoLonePairs, { timeout: 10_000 }).toBe(true)
  expect((await kept('ethanol.ket'))?.atoms.map((atom) => [atom.label, atom.marks.length])).toEqual([['O', 2]])

  // A partial charge on the oxygen, by clicking it with the tool.
  const canvas = panel.locator('[data-canvasmode="molecules-mode"]')
  const before = await canvas.boundingBox()
  const oxygen = await center(label('O'))
  await toolbar.getByRole('button', { name: /Partial negative charge/ }).click()
  await expect(panel.locator('.electron-hint')).toContainText('Partial negative charge')
  expect(await canvas.boundingBox()).toEqual(before)
  expect(await center(label('O'))).toEqual(oxygen)
  await page.mouse.click(oxygen.x, oxygen.y)
  await expect(marks).toHaveCount(3)
  await expect
    .poll(async () => (await kept('ethanol.ket'))?.atoms[0].marks.map((mark) => mark.kind), { timeout: 10_000 })
    .toEqual(['pair', 'pair', 'partial-minus'])

  // A curved arrow from a lone pair to the far carbon.
  await toolbar.getByRole('button', { name: /^Curved arrow/ }).click()
  await expect(panel.locator('.electron-hint')).toContainText('Curved arrow')
  expect(await canvas.boundingBox()).toEqual(before)
  const from = await center(marks.first())
  const to = await center(label('C'))
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 })
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
  await expect(panel.locator('.stemma-electrons [data-arrow]')).toHaveCount(1)
  await expect.poll(async () => (await kept('ethanol.ket'))?.arrows.length, { timeout: 10_000 }).toBe(1)

  // ⌘Z takes the arrow back, and the tool is put down with Escape.
  await page.keyboard.press('ControlOrMeta+z')
  await expect(panel.locator('.stemma-electrons [data-arrow]')).toHaveCount(0)
  await page.keyboard.press('ControlOrMeta+Shift+z')
  await expect(panel.locator('.stemma-electrons [data-arrow]')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(toolbar.locator('[aria-pressed="true"].electron-tool')).toHaveCount(0)

  // Dragged, a lone pair stays where it is put.
  const pair = await center(marks.nth(1))
  await page.mouse.move(pair.x, pair.y)
  await page.mouse.down()
  await page.mouse.move(pair.x + 30, pair.y + 30, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await kept('ethanol.ket'))?.atoms[0], { timeout: 10_000 }).toMatchObject({ manual: true })

  // In a note, the picture shows them too.
  await fs.writeFile(path.join(workspace, 'mechanism.md'), '# Mechanism\n\n![[ethanol.ket]]\n\nlast line\n')
  await treeItem('mechanism.md').click()
  const note = editor('mechanism.md')
  await note.getByText('last line').click()
  const image = note.locator('.cm-embed-structure img')
  // The picture may be drawn again while it is read, so it is read until it has them.
  const picture = async (): Promise<string> =>
    Buffer.from(((await image.getAttribute('src').catch(() => null)) ?? '').replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString()
  await expect.poll(picture, { timeout: 30_000 }).toContain('stemma-electrons')
  const svg = await picture()
  expect(svg.match(/<circle/g)?.length).toBe(4)
  expect(svg).toContain('δ')
})

test('says when a file cannot keep them, and saves a copy that can', async () => {
  const molfile = `
  Ketcher

  1  0  0  0  0  0            999 V2000
    0.0000    0.0000    0.0000 N   0  0  0  0  0  0  0  0  0  0  0  0
M  END
`
  await fs.writeFile(path.join(workspace, 'ammonia.mol'), molfile)
  await treeItem('ammonia.mol').click()
  const panel = page.locator('.structure-panel')
  await expect(panel.getByText(/NH3|H3N/)).toBeVisible({ timeout: 30_000 })
  const toolbar = panel.getByRole('toolbar', { name: 'Electrons and arrows' })
  await toolbar.getByRole('button', { name: 'Lone pairs', exact: true }).click()
  await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(1)
  await expect(panel.getByRole('status')).toContainText('cannot keep')
  await panel.getByRole('button', { name: 'Save a copy as .ket' }).click()
  await expect.poll(async () => (await kept('ammonia.ket'))?.autoLonePairs, { timeout: 15_000 }).toBe(true)
  expect(await read('ammonia.mol')).not.toContain('stemma')
})

test('keeps them in a ChemDraw file, and draws them from it', async () => {
  const cdxml = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE CDXML SYSTEM "http://www.cambridgesoft.com/xml/cdxml.dtd" >
<CDXML><page id="1"><fragment id="2">
<n id="3" p="100 100"/><n id="4" p="114.4 108.3"/><n id="5" p="128.8 100" Element="8"/>
<b id="6" B="3" E="4"/><b id="7" B="4" E="5"/>
</fragment></page></CDXML>
`
  await fs.writeFile(path.join(workspace, 'ethanol.cdxml'), cdxml)
  await treeItem('ethanol.cdxml').click()
  const panel = page.locator('.structure-panel')
  const toolbar = panel.getByRole('toolbar', { name: 'Electrons and arrows' })
  await expect(toolbar).toBeVisible({ timeout: 30_000 })
  await toolbar.getByRole('button', { name: 'Lone pairs', exact: true }).click()
  await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(2)
  await expect.poll(() => read('ethanol.cdxml'), { timeout: 10_000 }).toContain('<!-- stemma-electrons')
  expect(await read('ethanol.cdxml')).toContain('<CDXML')

  // Opened again, they are there.
  await fs.writeFile(path.join(workspace, 'note.md'), '![[ethanol.cdxml]]\n\nlast line\n')
  await treeItem('note.md').click()
  const note = editor('note.md')
  await note.getByText('last line').click()
  const image = note.locator('.cm-embed-structure img')
  await expect(image).toHaveAttribute('src', /^data:image\/svg\+xml/, { timeout: 30_000 })
  const svg = Buffer.from(((await image.getAttribute('src')) ?? '').replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString()
  expect(svg.match(/<circle/g)?.length).toBe(4)
})

/** Methoxide and methyl bromide as ChemDraw draws an SN2 step: the oxygen's lone pairs and charge as its symbols, and a curved arrow. */
const CHEMDRAW_SN2 = `<?xml version="1.0" encoding="UTF-8" ?>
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
<arrow id="20" BoundingBox="100 88 128 95" FillType="None" ArrowheadHead="Full" ArrowheadType="Solid" AngularSize="-120" Head3D="126 97 0" Tail3D="100 93 0" Center3D="113 102 0" MajorAxisEnd3D="129 102 0" MinorAxisEnd3D="113 118 0"/>
</page></CDXML>
`

test('shows the lone pairs, charges and curved arrows ChemDraw drew, and writes them back for ChemDraw', async () => {
  await fs.writeFile(path.join(workspace, 'sn2.cdxml'), CHEMDRAW_SN2)
  await treeItem('sn2.cdxml').click()
  const panel = page.locator('.structure-panel')
  const toolbar = panel.getByRole('toolbar', { name: 'Electrons and arrows' })
  await expect(toolbar).toBeVisible({ timeout: 30_000 })
  await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(4)
  await expect(panel.locator('.stemma-electrons [data-arrow]')).toHaveCount(1)
  await expect(panel.getByRole('alert')).toHaveCount(0)

  // A δ+ added, and saved: ChemDraw's symbols, its arrow as an arc again, and the δ+ as a caption.
  await toolbar.getByRole('button', { name: /Partial positive charge/ }).click()
  const bromine = await center(label('Br'))
  await page.mouse.click(bromine.x, bromine.y)
  await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(5)
  await expect.poll(() => read('sn2.cdxml'), { timeout: 10_000 }).toContain('<!-- stemma-electrons')
  const saved = await read('sn2.cdxml')
  expect(saved.match(/SymbolType="LonePair"/g)).toHaveLength(3)
  expect(saved).toContain('SymbolType="CircleMinus"')
  expect(saved.match(/AngularSize=/g)).toHaveLength(1)
  expect(saved).toContain('>δ+</s>')
  expect((await keptInCdxml('sn2.cdxml'))?.arrows).toHaveLength(1)
})

test('offers a copy of a .cdx file with ChemDraw’s lone pairs, which it cannot keep', async () => {
  const indigo = await (
    require('indigo-ketcher') as () => Promise<{
      MapStringString: new () => unknown
      convert(data: string, format: string, options: unknown): string
    }>
  )()
  const bytes = Buffer.from(indigo.convert(CHEMDRAW_SN2, 'cdx', new indigo.MapStringString()), 'base64')
  // Indigo leaves the symbols out: a lone pair put back above the oxygen, as ChemDraw writes it.
  const graphic = Buffer.alloc(40)
  let at = 0
  const u16 = (value: number): void => void (at = graphic.writeUInt16LE(value, at))
  const i32 = (value: number): void => void (at = graphic.writeInt32LE(Math.round(value * 65536), at))
  u16(0x8007)
  at = graphic.writeUInt32LE(999, at)
  for (const [tag, value] of [
    [0x0a00, 7],
    [0x0a07, 0]
  ]) {
    u16(tag)
    u16(2)
    u16(value)
  }
  u16(0x0204)
  u16(16)
  // The oxygen is where Indigo put it: find it as the reader does.
  const oxygen = readCdx(bytes)!.nodes[0].at
  for (const value of [oxygen[1] - 5, oxygen[0], oxygen[1] - 7, oxygen[0]]) i32(value)
  u16(0)
  const fragment = bytes.indexOf(Buffer.from([0x03, 0x80])) + 6
  await fs.writeFile(path.join(workspace, 'sn2.cdx'), Buffer.concat([bytes.subarray(0, fragment), graphic, bytes.subarray(fragment)]))

  await treeItem('sn2.cdx').click()
  const panel = page.locator('.structure-panel')
  await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(1, { timeout: 30_000 })
  const held = panel.getByRole('alert')
  await expect(held).toContainText('lone pairs')
  await held.getByRole('button', { name: 'Save a copy as .cdxml and edit that' }).click()
  await expect.poll(() => read('sn2.cdxml'), { timeout: 15_000 }).toContain('SymbolType="LonePair"')
})

test('draws s, p and sp³ orbitals on an atom, a second p across the first', async () => {
  await fs.writeFile(path.join(workspace, 'orbitals.ket'), ETHANOL_KET)
  await treeItem('orbitals.ket').click()
  const panel = page.locator('.structure-panel')
  await expect(panel.getByText('OH')).toBeVisible({ timeout: 30_000 })
  const toolbar = panel.getByRole('toolbar', { name: 'Electrons and arrows' })
  await expect(toolbar).toBeVisible({ timeout: 30_000 })
  const oxygen = await center(label('O'))
  const orbitals = async (): Promise<[string, number][] | undefined> =>
    (await kept('orbitals.ket'))?.atoms[0]?.marks.map((mark) => [mark.kind, Math.round((mark as unknown as { angle: number }).angle)])

  const addOrbital = async (count: number) => {
    expect(await center(label('O'))).toEqual(oxygen)
    await page.mouse.click(oxygen.x, oxygen.y)
    await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(count)
  }
  await toolbar.getByRole('button', { name: /^p orbital/ }).click()
  await addOrbital(1)
  await addOrbital(2)
  await toolbar.getByRole('button', { name: /^s orbital/ }).click()
  await addOrbital(3)
  await toolbar.getByRole('button', { name: /^sp³ hybrid orbital/ }).click()
  await addOrbital(4)
  await expect
    .poll(async () => (await orbitals())?.map(([kind]) => kind), { timeout: 10_000 })
    .toEqual(['orbital-p', 'orbital-p', 'orbital-s', 'orbital-sp3'])
  expect((await orbitals())?.slice(0, 2)).toEqual([
    ['orbital-p', 90],
    ['orbital-p', 0]
  ])
  // Drawn as lobes and a sphere, under the atoms.
  await expect(panel.locator('.stemma-electrons [data-mark]')).toHaveCount(4)
})
