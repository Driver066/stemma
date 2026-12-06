import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
// The chemistry engine and the editor take a while to load the first time.
test.setTimeout(120_000)

/** Hydroxylamine, its two atoms labelled, so that both and the bond between them can be found on the screen. */
const HYDROXYLAMINE = JSON.stringify({
  root: { nodes: [{ $ref: 'mol0' }] },
  mol0: {
    type: 'molecule',
    atoms: [
      { label: 'N', location: [0, 0, 0] },
      { label: 'O', location: [1, 0, 0] }
    ],
    bonds: [{ type: 1, atoms: [0, 1] }]
  }
})

interface Saved {
  atoms: { label: string; charge?: number }[]
  bonds: { type: number; atoms: [number, number] }[]
  sgroups?: { name: string }[]
}

const saved = async (): Promise<Saved | null> => {
  try {
    const ket = JSON.parse(await fs.readFile(path.join(workspace, 'keys.ket'), 'utf8'))
    return ket.mol0 ?? null
  } catch {
    return null
  }
}

/** An atom's label as Ketcher draws it. */
function label(text: string): ReturnType<typeof page.locator> {
  return page.locator('.structure-panel svg text tspan', { hasText: new RegExp(`^${text}$`) }).first()
}

async function center(locator: ReturnType<typeof page.locator>): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox()
  if (!box) throw new Error('not shown')
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

test('draws with ChemDraw’s hotkeys over an atom or a bond, the hotspot going on to what was drawn', async () => {
  await fs.writeFile(path.join(workspace, 'keys.ket'), HYDROXYLAMINE)
  await treeItem('keys.ket').click()
  await expect(label('O')).toBeVisible({ timeout: 30_000 })
  const nitrogen = await center(label('N'))
  const oxygen = await center(label('O'))

  // Over the oxygen, 1 grows a bond, and the hotspot goes on to its end: b there makes it a bromine.
  await page.mouse.move(oxygen.x, oxygen.y, { steps: 3 })
  await page.keyboard.press('1')
  await page.keyboard.press('b')
  await expect(label('Br')).toBeVisible()
  await expect.poll(async () => (await saved())?.atoms.map((atom) => atom.label), { timeout: 10_000 }).toEqual(['N', 'O', 'Br'])

  // Over the bond between nitrogen and oxygen, 2 makes it double.
  await page.mouse.move((nitrogen.x + oxygen.x) / 2, (nitrogen.y + oxygen.y) / 2, { steps: 3 })
  await page.keyboard.press('2')
  await expect
    .poll(async () => (await saved())?.bonds.find((bond) => bond.atoms.includes(0) && bond.atoms.includes(1))?.type, { timeout: 10_000 })
    .toBe(2)

  // Over the nitrogen, + gives it a charge.
  await page.mouse.move(nitrogen.x, nitrogen.y, { steps: 3 })
  await page.keyboard.press('+')
  await expect.poll(async () => (await saved())?.atoms[0].charge, { timeout: 10_000 }).toBe(1)

  // Over the bromine, y writes a Boc in its place, as an abbreviation; ⌘Z takes it back.
  const bromine = await center(label('Br'))
  await page.mouse.move(bromine.x, bromine.y, { steps: 3 })
  await page.keyboard.press('y')
  await expect.poll(async () => (await saved())?.sgroups?.map((group) => group.name), { timeout: 10_000 }).toEqual(['Boc'])
  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(async () => (await saved())?.sgroups?.length ?? 0, { timeout: 10_000 }).toBe(0)
  await expect(label('Br')).toBeVisible()

  // Over the nitrogen again, 6 makes it a corner of a cyclohexane.
  await page.mouse.move(nitrogen.x, nitrogen.y, { steps: 3 })
  await page.keyboard.press('6')
  await expect.poll(async () => (await saved())?.atoms.length, { timeout: 10_000 }).toBe(8)

  // Over nothing, a key is Ketcher's own.
  await page.mouse.move(nitrogen.x - 200, nitrogen.y - 150, { steps: 3 })
  await page.keyboard.press('Escape')
  expect((await saved())?.atoms.length).toBe(8)
})
