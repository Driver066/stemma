import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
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
  await expect.poll(async () => (await kept('ethanol.ket'))?.autoLonePairs, { timeout: 10_000 }).toBe(true)
  expect((await kept('ethanol.ket'))?.atoms.map((atom) => [atom.label, atom.marks.length])).toEqual([['O', 2]])

  // A partial charge on the oxygen, by clicking it with the tool.
  await toolbar.getByRole('button', { name: /Partial negative charge/ }).click()
  const oxygen = await center(label('O'))
  await page.mouse.click(oxygen.x, oxygen.y)
  await expect(marks).toHaveCount(3)
  await expect
    .poll(async () => (await kept('ethanol.ket'))?.atoms[0].marks.map((mark) => mark.kind), { timeout: 10_000 })
    .toEqual(['pair', 'pair', 'partial-minus'])

  // A curved arrow from a lone pair to the far carbon.
  await toolbar.getByRole('button', { name: /^Curved arrow/ }).click()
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
  await expect(image).toHaveAttribute('src', /^data:image\/svg\+xml/, { timeout: 30_000 })
  const svg = Buffer.from(((await image.getAttribute('src')) ?? '').replace(/^data:image\/svg\+xml;base64,/, ''), 'base64').toString()
  expect(svg).toContain('stemma-electrons')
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
