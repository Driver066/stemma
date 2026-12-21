import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
// The chemistry engine and the editor take a while to load the first time.
test.setTimeout(90_000)

const ETHANOL = `
  Ketcher

  3  2  0  0  0  0            999 V2000
    0.0000    0.0000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    0.8660    0.5000    0.0000 C   0  0  0  0  0  0  0  0  0  0  0  0
    1.7321    0.0000    0.0000 O   0  0  0  0  0  0  0  0  0  0  0  0
  1  2  1  0
  2  3  1  0
M  END
`

/** Ethanol as ChemDraw writes it, cut down to what matters. */
const ETHANOL_CDXML = `<?xml version="1.0" encoding="UTF-8" ?>
<!DOCTYPE CDXML SYSTEM "http://www.cambridgesoft.com/xml/cdxml.dtd" >
<CDXML><page id="1"><fragment id="2">
<n id="3" p="100 100"/><n id="4" p="114.4 108.3"/><n id="5" p="128.8 100" Element="8"/>
<b id="6" B="3" E="4"/><b id="7" B="4" E="5"/>
</fragment></page></CDXML>
`

async function write(name: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), text)
}

const read = (name: string): Promise<string> => fs.readFile(path.join(workspace, name), 'utf8').catch(() => '')

test('opens a structure file in the editor, saves changes to it and shows it in 3D', async () => {
  await write('ethanol.mol', ETHANOL)
  await treeItem('ethanol.mol').click()
  const panel = page.locator('.structure-panel')
  await expect(panel.getByText('OH')).toBeVisible({ timeout: 30_000 })

  // An atom added is saved to the file, as a molfile still. The editor can take a while to
  // take clicks after it shows the structure, on a slow machine, so the click is tried again.
  await expect(async () => {
    await panel.getByTestId('right-toolbar').getByText('N', { exact: true }).click()
    const canvas = await panel.locator('[data-canvasmode="molecules-mode"]').boundingBox()
    if (!canvas) throw new Error('no canvas')
    await page.mouse.click(canvas.x + canvas.width * 0.25, canvas.y + canvas.height * 0.7)
    await expect.poll(() => read('ethanol.mol'), { timeout: 5_000 }).toMatch(/ N {3}0/)
  }).toPass({ timeout: 40_000 })
  expect(await read('ethanol.mol')).toContain('V2000')

  // The 3D view works out the shape: ethanol has 9 atoms with its hydrogens, and the new N its own.
  await page.getByTitle('View in 3D').click()
  const dialog = page.locator('.viewer3d')
  await expect(dialog).toHaveAttribute('data-atoms', /^\d+$/, { timeout: 30_000 })
  expect(Number(await dialog.getAttribute('data-atoms'))).toBeGreaterThanOrEqual(9)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('opens a ring with consecutive double bonds from a SMILES block', async () => {
  await write('ring.md', '# Ring\n\n```smiles\nC1=C=C=C=1\n```\n\nlast line\n')
  await treeItem('ring.md').click()
  const note = editor('ring.md')
  await note.getByText('last line').click()
  // With no side margin the block handle sits inside the text column.
  await note.evaluate((el) => el.style.setProperty('--note-width', '100%'))
  const figure = note.locator('.cm-smiles-figure')
  await expect(figure.locator('img')).toHaveAttribute('src', /^data:image\/svg\+xml/, { timeout: 30_000 })
  await figure.hover()
  await figure.getByRole('button', { name: '3D' }).click()
  const dialog = page.locator('.viewer3d')
  await expect(dialog).toHaveAttribute('data-atoms', '4', { timeout: 30_000 })
  // Headless runners can lack WebGL even when the molecule was laid out correctly.
  if (await page.evaluate(() => !!document.createElement('canvas').getContext('webgl2'))) {
    await expect(dialog.getByRole('status')).toContainText('flat diagram')
    await expect(dialog.locator('canvas').first()).toBeVisible()
    await dialog.getByRole('radio', { name: 'Sticks', exact: true }).click()
    await expect(dialog.getByRole('status')).toContainText('flat diagram')
  } else {
    await expect(dialog.getByRole('alert')).toContainText('WebGL')
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('draws embedded structure files and SMILES blocks in a note', async () => {
  await write('ethanol.cdxml', ETHANOL_CDXML)
  await write(
    'chem.md',
    '# Alcohols\n\n![[ethanol.cdxml]]\n\n```smiles\nCCO ethanol\nCC(C)O isopropanol\n```\n\nlast line\n'
  )
  await treeItem('chem.md').click()
  const note = editor('chem.md')
  await note.getByText('last line').click()
  await expect(note.locator('.cm-embed-structure img')).toHaveAttribute('src', /^data:image\/svg\+xml/, { timeout: 30_000 })
  const figures = note.locator('.cm-smiles-figure')
  await expect(figures).toHaveCount(2)
  await expect(figures.nth(1)).toContainText('isopropanol')
  await expect(figures.locator('img').first()).toHaveAttribute('src', /^data:image\/svg\+xml/, { timeout: 30_000 })

  // Edit opens the file beside the note.
  await note.locator('.cm-embed-structure').hover()
  await note.locator('.cm-embed-structure').getByRole('button', { name: 'Edit' }).click()
  await expect(page.locator('.structure-panel[data-path="ethanol.cdxml"]')).toBeVisible()

  // A SMILES that cannot be read says so. Ketcher takes the focus once it has loaded, which on a slow machine can come
  // after the click back into the note: so wait for the drawing, and for the note to have the focus, before typing.
  await expect(page.locator('.structure-panel[data-path="ethanol.cdxml"]').getByText('OH')).toBeVisible({ timeout: 30_000 })
  await expect(async () => {
    await note.getByText('last line').click()
    await expect(note.locator('.cm-content')).toBeFocused({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })
  await page.keyboard.press('End')
  await page.keyboard.type('\n\n```smiles\nC1CC\n```')
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+Home`)
  await expect(note.getByText('Not a SMILES that can be read: C1CC')).toBeVisible({ timeout: 30_000 })
})

test('draws an embedded structure again when its file changes', async () => {
  await write('ethanol.mol', ETHANOL)
  await write('chem.md', '![[ethanol.mol]]\n\nlast line\n')
  await treeItem('chem.md').click()
  const note = editor('chem.md')
  await note.getByText('last line').click()
  const picture = note.locator('.cm-embed-structure img')
  await expect(picture).toHaveAttribute('src', /^data:image\/svg\+xml/, { timeout: 30_000 })
  const before = await picture.getAttribute('src')
  // The oxygen becomes a nitrogen.
  await write('ethanol.mol', ETHANOL.replace(' O   0', ' N   0'))
  await expect.poll(() => note.locator('.cm-embed-structure img').getAttribute('src'), { timeout: 15_000 }).not.toBe(before)
})

test('starts a new structure from the format bar', async () => {
  await write('chem.md', 'Product:\n\nlast line\n')
  await treeItem('chem.md').click()
  const note = editor('chem.md')
  await note.getByText('Product:').click()
  await page.keyboard.press('End')
  await chooseFromNextMenu('Draw a Structure…    ⌬')
  await note.locator('.format-bar').getByRole('button', { name: 'Chemistry' }).click()
  await expect.poll(() => read('chem.md')).toMatch(/^Product:!\[\[Structure \d{14}\.ket\]\]\n/)
  const name = /Structure \d{14}\.ket/.exec(await read('chem.md'))![0]
  await expect(page.locator(`.structure-panel[data-path="${name}"]`)).toBeVisible()
  await expect(note.locator('.structure-note')).toContainText('An empty structure')
})

test('pastes a ChemDraw drawing as a CDX file', async () => {
  await write('chem.md', 'From ChemDraw:\n\nlast line\n')
  await treeItem('chem.md').click()
  const note = editor('chem.md')
  await note.getByText('From ChemDraw:').click()
  await page.keyboard.press('End')
  // What ChemDraw copies: its drawing, and a picture of it.
  await app.evaluate(async ({ clipboard, ClipboardItem, nativeImage }, platform) => {
    const format = platform === 'darwin' ? 'com.perkinelmer.chemdraw.cdx-clipboard' : 'ChemDraw Interchange Format'
    const cdx = new Uint8Array([...'VjCD0100'].map((char) => char.charCodeAt(0)).concat([4, 3, 2, 1, 0, 0, 0, 0]))
    const picture = nativeImage.createFromDataURL(
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
    )
    await clipboard.write([
      new ClipboardItem({
        [`electron application/osclipboard;format="${format}"`]: new Blob([cdx]),
        'image/png': new Blob([new Uint8Array(picture.toPNG())], { type: 'image/png' })
      })
    ])
  }, process.platform)
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+V`)
  // Wait for the paste first, then let autosave replace the file before reading it on Windows.
  await expect(note.locator('.cm-content')).toContainText(/Structure \d{14}\.cdx/, { timeout: 30_000 })
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  const text = await read('chem.md')
  expect(text).toMatch(/^From ChemDraw:!\[\[Structure \d{14}\.cdx\]\]\n/)
  const name = /Structure \d{14}\.cdx/.exec(text)![0]
  const saved = await fs.readFile(path.join(workspace, name))
  expect(saved.subarray(0, 8).toString('latin1')).toBe('VjCD0100')
})

test('a structure editor is dark in the dark look, and its own button switches it', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await write('chloro.mol', ETHANOL.replace(' O   0', ' Cl  0'))
  await treeItem('chloro.mol').click()
  const panel = page.locator('.structure-panel')
  const chlorine = panel.locator('svg text', { hasText: 'Cl' }).first()
  await expect(chlorine).toBeVisible({ timeout: 30_000 })
  await expect(panel).toHaveAttribute('data-look', 'dark')
  // Ketcher's parts are inverted one by one, and chlorine's green is drawn so that it comes out light.
  expect(await panel.locator('.Ketcher-root > *').first().evaluate((element) => getComputedStyle(element).filter)).toContain('invert')
  expect(await chlorine.evaluate((element) => getComputedStyle(element).fill)).toBe('rgb(0, 104, 0)')

  // The button in Ketcher's toolbar switches this editor to light, and back.
  await panel.getByTitle('Light or dark canvas').click()
  await expect(panel).toHaveAttribute('data-look', 'light')
  expect(await panel.locator('.Ketcher-root > *').first().evaluate((element) => getComputedStyle(element).filter)).toBe('none')
  await panel.getByTitle('Light or dark canvas').click()
  await expect(panel).toHaveAttribute('data-look', 'dark')

  // The setting keeps editors light in the dark look; the light look has them light anyway.
  await page.evaluate(() => window.stemma.settings.update({ structureLightInDark: true }))
  await expect(panel).toHaveAttribute('data-look', 'light')
  await page.evaluate(() => window.stemma.settings.update({ structureLightInDark: false, theme: 'light' }))
  await expect(panel).toHaveAttribute('data-look', 'light')
  await panel.getByTitle('Light or dark canvas').click()
  await expect(panel).toHaveAttribute('data-look', 'dark')
})
