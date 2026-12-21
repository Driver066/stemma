import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { compressToBase64 } from 'lz-string'
import { app, chooseFromNextMenu, editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
// Excalidraw takes a moment to load the first time.
test.setTimeout(90_000)

/** A rectangle with a word in it, as Excalidraw saves it. */
function rectangle(id: string, x: number): Record<string, unknown> {
  return {
    id,
    type: 'rectangle',
    x,
    y: 40,
    width: 160,
    height: 90,
    angle: 0,
    strokeColor: '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 2,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    groupIds: [],
    frameId: null,
    roundness: null,
    seed: 1,
    version: 1,
    versionNonce: 1,
    isDeleted: false,
    boundElements: null,
    updated: 1,
    link: null,
    locked: false
  }
}

function label(id: string, text: string): Record<string, unknown> {
  return {
    ...rectangle(id, 60),
    type: 'text',
    width: 80,
    height: 25,
    text,
    originalText: text,
    fontSize: 20,
    fontFamily: 5,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    autoResize: true,
    lineHeight: 1.25
  }
}

const drawing = (...elements: Record<string, unknown>[]): string =>
  JSON.stringify({ type: 'excalidraw', version: 2, source: 'test', elements, appState: { viewBackgroundColor: '#ffffff' }, files: {} })

const read = (name: string): Promise<string> => fs.readFile(path.join(workspace, name), 'utf8').catch(() => '')

/** The elements of a saved drawing that are still on the board. */
async function elementsOf(name: string): Promise<Record<string, unknown>[]> {
  const parsed = JSON.parse((await read(name)) || '{}') as { elements?: Record<string, unknown>[] }
  return parsed.elements ?? []
}

/** Draws a rectangle on the board by its key and a drag, `offset` from the middle of the board. */
async function drawRectangle(board: ReturnType<typeof page.locator>, offset = { x: 0, y: 0 }): Promise<void> {
  const canvas = board.locator('canvas.interactive')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  const box = await canvas.boundingBox()
  if (!box) throw new Error('no canvas')
  const x = box.x + box.width / 2 + offset.x
  const y = box.y + box.height / 2 + offset.y
  // A click on the empty board gives it the keyboard.
  await page.mouse.click(x - 40, y - 40)
  await page.keyboard.press('r')
  await page.mouse.move(x - 50, y - 30)
  await page.mouse.down()
  await page.mouse.move(x, y, { steps: 4 })
  await page.mouse.move(x + 50, y + 30, { steps: 4 })
  await page.mouse.up()
}

test('opens a drawing in a tab and saves what is drawn to it', async () => {
  await fs.writeFile(path.join(workspace, 'sketch.excalidraw'), drawing(rectangle('box', 40)))
  await treeItem('sketch.excalidraw').click()
  const panel = page.locator('.drawing-panel[data-path="sketch.excalidraw"]')
  await expect(panel.locator('.excalidraw')).toBeVisible({ timeout: 30_000 })

  await drawRectangle(panel, { x: 0, y: 60 })
  await expect.poll(async () => (await elementsOf('sketch.excalidraw')).length, { timeout: 10_000 }).toBe(2)
  const saved = JSON.parse(await read('sketch.excalidraw')) as { type: string; source: string }
  expect(saved.type).toBe('excalidraw')
})

test('leaves a drawing as it is when it is only opened, or changed elsewhere', async () => {
  // Written by hand, as Obsidian or excalidraw.com would, not as the app writes it.
  const text = drawing(rectangle('box', 40), label('word', 'mass'))
  await fs.writeFile(path.join(workspace, 'kept.excalidraw'), text)
  await treeItem('kept.excalidraw').click()
  await expect(page.locator('.drawing-panel[data-path="kept.excalidraw"] .excalidraw')).toBeVisible({ timeout: 30_000 })
  await page.waitForTimeout(1500)
  expect(await read('kept.excalidraw')).toBe(text)

  // A change made elsewhere shows, and is not written again.
  const changed = drawing(rectangle('box', 200), label('word', 'mass'))
  await fs.writeFile(path.join(workspace, 'kept.excalidraw'), changed)
  await page.waitForTimeout(2500)
  expect(await read('kept.excalidraw')).toBe(changed)
})

test('shows a drawing embedded in a note, and the drawing as it is changed', async () => {
  await fs.writeFile(path.join(workspace, 'box.excalidraw'), drawing(rectangle('box', 40), label('word', 'force')))
  await fs.writeFile(path.join(workspace, 'notes', 'free body.md'), '# Free body\n\n![[box.excalidraw]]\n\nSee [[box.excalidraw]].\n\nlast line\n')
  await treeItem('notes').click()
  await treeItem('free body.md').click()
  const note = editor('notes/free body.md')
  await note.getByText('last line').click()
  const picture = note.locator('.cm-embed-drawing img')
  await expect(picture).toHaveAttribute('src', /^blob:/, { timeout: 30_000 })
  await expect.poll(() => picture.evaluate((image: HTMLImageElement) => image.naturalWidth), { timeout: 10_000 }).toBeGreaterThan(100)

  // A link to it previews the picture.
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await note.locator('.cm-wikilink').filter({ hasText: 'box.excalidraw' }).hover()
  await expect(page.locator('.link-preview img.drawing-picture')).toHaveAttribute('src', /^blob:/, { timeout: 15_000 })
  await page.mouse.move(5, 5)
  await expect(page.locator('.link-preview')).toHaveCount(0, { timeout: 10_000 })

  // Edit opens the drawing beside the note.
  await note.locator('.cm-embed-drawing').hover()
  await note.locator('.cm-embed-drawing').getByRole('button', { name: 'Edit' }).click()
  const board = page.locator('.drawing-panel[data-path="box.excalidraw"]')
  await expect(board.locator('.excalidraw')).toBeVisible({ timeout: 30_000 })

  // What is drawn there shows in the note once it is saved.
  const before = await picture.getAttribute('src')
  await drawRectangle(board, { x: 0, y: 60 })
  await expect.poll(async () => (await elementsOf('box.excalidraw')).length, { timeout: 10_000 }).toBe(3)
  await expect(note.locator('.cm-embed-drawing img')).not.toHaveAttribute('src', before!, { timeout: 10_000 })
})

test('reads and writes drawings kept as Obsidian keeps them', async () => {
  await fs.writeFile(path.join(workspace, 'dot.png'), Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'))
  const scene = JSON.parse(drawing(rectangle('box', 40), label('word', 'torque'))) as Record<string, unknown>
  const text = [
    '---',
    '',
    'excalidraw-plugin: parsed',
    'tags: [excalidraw]',
    '',
    '---',
    '==⚠  Switch to EXCALIDRAW VIEW in the MORE OPTIONS menu of this document. ⚠==',
    '',
    '',
    '# Excalidraw Data',
    '',
    '## Text Elements',
    'torque ^word',
    '',
    '## Embedded Files',
    'f00d: [[dot.png]]',
    '',
    '%%',
    '## Drawing',
    '```compressed-json',
    compressToBase64(JSON.stringify(scene)),
    '```',
    '%%',
    ''
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'Lever.excalidraw.md'), text)
  await fs.writeFile(path.join(workspace, 'mechanics.md'), 'See ![[Lever.excalidraw]]\n\nthe last line\n')

  // A note embeds it by the name Obsidian gives it, without .md.
  await treeItem('mechanics.md').click()
  const note = editor('mechanics.md')
  await note.getByText('the last line').click()
  await expect(note.locator('.cm-embed-drawing img')).toHaveAttribute('src', /^blob:/, { timeout: 30_000 })

  // It opens as a drawing, not as a note, and is saved in its own format.
  await treeItem('Lever.excalidraw.md').click()
  const panel = page.locator('.drawing-panel[data-path="Lever.excalidraw.md"]')
  await expect(panel.locator('.excalidraw')).toBeVisible({ timeout: 30_000 })
  await drawRectangle(panel, { x: 0, y: 60 })
  await expect.poll(() => read('Lever.excalidraw.md'), { timeout: 10_000 }).not.toBe(text)
  const saved = await read('Lever.excalidraw.md')
  expect(saved).toMatch(/^---\n\nexcalidraw-plugin: parsed\n/)
  expect(saved).toContain('==⚠  Switch to EXCALIDRAW VIEW')
  expect(saved).toContain('## Text Elements\ntorque ^word\n')
  expect(saved).toContain('## Embedded Files\nf00d: [[dot.png]]\n')
  expect(saved).toContain('```compressed-json\n')
})

test('draws in the scratchpad and puts the drawing into the note in front', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const note = editor('notes/hw1.md')
  await note.locator('.cm-content').click()
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+End`)

  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  const bar = page.locator('.drafts')
  await bar.getByRole('button', { name: 'More sidebar tabs' }).click()
  await bar.getByRole('menuitemradio', { name: 'Drawing Board' }).click()
  await drawRectangle(bar.locator('.draft-drawing-board'), { x: 0, y: 60 })
  await expect(bar.locator('.draft-clear')).toHaveAttribute('data-filled', 'true', { timeout: 10_000 })

  await bar.getByRole('button', { name: 'Insert into note' }).click()
  await expect.poll(() => read('notes/hw1.md'), { timeout: 10_000 }).toMatch(/!\[\[Drawing \d{14}\.excalidraw\]\]/)
  const name = /!\[\[(Drawing \d{14}\.excalidraw)\]\]/.exec(await read('notes/hw1.md'))![1]
  const files = await fs.readdir(workspace, { recursive: true })
  const file = files.find((entry) => entry.endsWith(name))
  expect(file).toBeTruthy()
  expect((await elementsOf(file!)).length).toBe(1)
})

test('makes a new drawing from the file tree', async () => {
  await chooseFromNextMenu('New Drawing')
  await treeItem('README.md').click({ button: 'right' })
  const name = page.getByRole('textbox', { name: 'Name' })
  await name.fill('forces')
  await name.press('Enter')
  await expect(page.locator('.drawing-panel[data-path="forces.excalidraw"] .excalidraw')).toBeVisible({ timeout: 30_000 })
  await drawRectangle(page.locator('.drawing-panel[data-path="forces.excalidraw"]'), { x: 0, y: 60 })
  await expect.poll(async () => (await elementsOf('forces.excalidraw')).length, { timeout: 10_000 }).toBe(1)
})

/** Exports `note` to `pdf` in the workspace and counts the pixels of its first page that `match`. */
async function exportAndCount(note: string, pdf: string, match: (red: number, green: number, blue: number) => boolean): Promise<() => Promise<number>> {
  await editor(note).locator('.cm-content').click()
  const target = path.join(workspace, pdf)
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async () => {
      dialog.showSaveDialog = original
      return { canceled: false, filePath: chosen }
    }) as typeof dialog.showSaveDialog
  }, target)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'export-pdf'))
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('1 page', { timeout: 30_000 })
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText(`Exported ${pdf}.`, { timeout: 30_000 })

  await treeItem(pdf).click()
  const panel = page.locator(`.pdf-panel[data-path="${pdf}"]`)
  await expect(panel.locator('.textLayer').first()).toContainText('Problem 1', { timeout: 15_000 })
  const canvas = panel.locator('.canvasWrapper canvas').first()
  return () =>
    canvas.evaluate((element: HTMLCanvasElement, test: string) => {
      const matches = new Function('r', 'g', 'b', `return (${test})(r, g, b)`) as (r: number, g: number, b: number) => boolean
      const data = element.getContext('2d')!.getImageData(0, 0, element.width, element.height).data
      let count = 0
      for (let at = 0; at < data.length; at += 4) if (matches(data[at], data[at + 1], data[at + 2])) count++
      return count
    }, match.toString())
}

test('puts the drawings of a note into its PDF', async () => {
  const blue = { ...rectangle('box', 40), strokeColor: '#1971c2', strokeWidth: 4 }
  await fs.writeFile(path.join(workspace, 'box.excalidraw'), drawing(blue))
  await fs.writeFile(path.join(workspace, 'notes', 'hw1.md'), '# Problem 1\n\n![[box.excalidraw]]\n')
  await treeItem('notes').click()
  await treeItem('hw1.md').click()

  // The page has the drawing's blue on it, in its light colours.
  const count = await exportAndCount('notes/hw1.md', 'hw1.pdf', (r, g, b) => b > 150 && r < 80 && g < 150)
  await expect.poll(count, { timeout: 10_000 }).toBeGreaterThan(200)
})

test('puts the vault pictures of an Obsidian drawing into the PDF', async () => {
  await fs.writeFile(path.join(workspace, 'red.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="#e03131"/></svg>')
  const image = { ...rectangle('pic', 40), type: 'image', width: 100, height: 100, fileId: 'f00d', status: 'saved', scale: [1, 1] }
  const scene = JSON.parse(drawing(image)) as Record<string, unknown>
  const text = ['# Excalidraw Data', '', '## Text Elements', '## Embedded Files', 'f00d: [[red.svg]]', '', '%%', '## Drawing', '```json', JSON.stringify(scene), '```', '%%', ''].join('\n')
  await fs.writeFile(path.join(workspace, 'Picture.excalidraw.md'), text)
  await fs.writeFile(path.join(workspace, 'hw2.md'), '# Problem 1\n\n![[Picture.excalidraw]]\n')
  await treeItem('hw2.md').click()

  const count = await exportAndCount('hw2.md', 'hw2.pdf', (r, g, b) => r > 180 && g < 90 && b < 90)
  await expect.poll(count, { timeout: 10_000 }).toBeGreaterThan(500)
})

test('draws an Obsidian drawing again when a vault picture in it changes', async () => {
  const square = (colour: string): string => `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><rect width="100" height="100" fill="${colour}"/></svg>`
  await fs.writeFile(path.join(workspace, 'tile.svg'), square('#e03131'))
  const image = { ...rectangle('pic', 40), type: 'image', width: 100, height: 100, fileId: 'f00d', status: 'saved', scale: [1, 1] }
  const text = ['# Excalidraw Data', '', '## Text Elements', '## Embedded Files', 'f00d: [[tile.svg]]', '', '%%', '## Drawing', '```json', drawing(image), '```', '%%', ''].join('\n')
  await fs.writeFile(path.join(workspace, 'Tile.excalidraw.md'), text)
  await fs.writeFile(path.join(workspace, 'tiles.md'), '![[Tile.excalidraw]]\n\nthe last line\n')
  await treeItem('tiles.md').click()
  const note = editor('tiles.md')
  await note.getByText('the last line').click()
  const picture = note.locator('.cm-embed-drawing img')
  await expect(picture).toHaveAttribute('src', /^blob:/, { timeout: 30_000 })
  const before = await picture.getAttribute('src')

  await fs.writeFile(path.join(workspace, 'tile.svg'), square('#1971c2'))
  await expect.poll(() => picture.getAttribute('src'), { timeout: 15_000 }).not.toBe(before)
})

test('switches a board between light and dark by itself, and keeps boards light in the dark look if asked', async () => {
  await fs.writeFile(path.join(workspace, 'look.excalidraw'), drawing(rectangle('box', 40)))
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await treeItem('look.excalidraw').click()
  const panel = page.locator('.drawing-panel[data-path="look.excalidraw"]')
  const board = panel.locator('.excalidraw')
  await expect(board).toBeVisible({ timeout: 30_000 })
  await expect(board).toHaveClass(/theme--dark/)

  // The button makes this board light while the app stays dark, and dark again.
  const look = panel.getByRole('button', { name: 'Dark board' })
  await expect(look).toHaveAttribute('aria-pressed', 'true')
  await look.click()
  await expect(board).not.toHaveClass(/theme--dark/)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await look.click()
  await expect(board).toHaveClass(/theme--dark/)

  // The setting has every board open light in the dark look; nothing is saved for switching.
  const before = await read('look.excalidraw')
  await page.evaluate(() => window.stemma.settings.update({ drawingLightInDark: true }))
  await expect(board).not.toHaveClass(/theme--dark/)
  await expect(look).toHaveAttribute('aria-pressed', 'false')
  await page.waitForTimeout(1000)
  expect(await read('look.excalidraw')).toBe(before)

  // A board switched by hand goes back to the default when the app's look changes, though boards open light in both.
  await look.click()
  await expect(board).toHaveClass(/theme--dark/)
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await expect(board).not.toHaveClass(/theme--dark/)
})

test('shows the formulas of an Obsidian drawing where the note embeds it', async () => {
  const image = { ...rectangle('formula', 40), type: 'image', width: 200, height: 60, fileId: 'f0rm', status: 'saved', scale: [1, 1] }
  const text = ['# Excalidraw Data', '', '## Text Elements', '## Embedded Files', 'f0rm: $$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$', '', '%%', '## Drawing', '```json', drawing(image), '```', '%%', ''].join('\n')
  await fs.writeFile(path.join(workspace, 'Formula.excalidraw.md'), text)
  await fs.writeFile(path.join(workspace, 'hw3.md'), '![[Formula.excalidraw]]\n\nthe last line\n')
  await treeItem('hw3.md').click()
  const note = editor('hw3.md')
  await note.getByText('the last line').click()
  const picture = note.locator('.cm-embed-drawing img')
  await expect(picture).toHaveAttribute('src', /^blob:/, { timeout: 30_000 })

  // Dark strokes of the formula, where the board had an empty space.
  const dark = (): Promise<number> =>
    picture.evaluate(async (element: HTMLImageElement) => {
      await element.decode()
      const canvas = document.createElement('canvas')
      canvas.width = element.naturalWidth
      canvas.height = element.naturalHeight
      const context = canvas.getContext('2d')!
      context.drawImage(element, 0, 0)
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
      let count = 0
      for (let at = 0; at < data.length; at += 4) if (data[at + 3] > 128 && data[at] < 80 && data[at + 1] < 80 && data[at + 2] < 80) count++
      return count
    })
  await expect.poll(dark, { timeout: 15_000 }).toBeGreaterThan(200)
})

test('puts a formula on a board, and changes it', async () => {
  await fs.writeFile(path.join(workspace, 'math.excalidraw'), drawing(rectangle('box', 40)))
  await fs.writeFile(path.join(workspace, 'Obsidian math.excalidraw.md'), ['# Excalidraw Data', '', '## Text Elements', '%%', '## Drawing', '```json', drawing(), '```', '%%', ''].join('\n'))
  await treeItem('math.excalidraw').click()
  const panel = page.locator('.drawing-panel[data-path="math.excalidraw"]')
  await expect(panel.locator('canvas.interactive')).toBeVisible({ timeout: 30_000 })

  await panel.getByRole('button', { name: 'Add a formula' }).click()
  const dialog = panel.getByRole('dialog', { name: 'Add a formula' })
  await dialog.locator('textarea').fill('E = mc^2')
  await expect(dialog.locator('.katex')).toBeVisible()
  await dialog.locator('textarea').press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter')
  await expect(dialog).toHaveCount(0)
  const formulaOf = async (): Promise<string | null> => {
    const saved = JSON.parse((await read('math.excalidraw')) || '{}') as { elements?: { type: string; customData?: { latex?: string } }[]; files?: Record<string, { mimeType: string }> }
    const element = saved.elements?.find((each) => each.type === 'image')
    if (!element || !Object.values(saved.files ?? {}).some((file) => file.mimeType === 'image/svg+xml')) return null
    return element.customData?.latex ?? null
  }
  await expect.poll(formulaOf, { timeout: 15_000 }).toBe('E = mc^2')

  // The new formula is selected: the button changes it.
  await panel.getByRole('button', { name: 'Add a formula' }).click()
  const change = panel.getByRole('dialog', { name: 'Change the formula' })
  await expect(change.locator('textarea')).toHaveValue('E = mc^2')
  await change.locator('textarea').fill('E^2 = (pc)^2 + (mc^2)^2')
  await change.getByRole('button', { name: 'Change' }).click()
  await expect.poll(formulaOf, { timeout: 15_000 }).toBe('E^2 = (pc)^2 + (mc^2)^2')

  // On an Obsidian drawing, the formula is named as the plugin names formulas.
  await treeItem('Obsidian math.excalidraw.md').click()
  const obsidian = page.locator('.drawing-panel[data-path="Obsidian math.excalidraw.md"]')
  await expect(obsidian.locator('canvas.interactive')).toBeVisible({ timeout: 30_000 })
  await obsidian.getByRole('button', { name: 'Add a formula' }).click()
  await obsidian.getByRole('dialog', { name: 'Add a formula' }).locator('textarea').fill('\\sqrt{2}')
  await obsidian.getByRole('button', { name: 'Add', exact: true }).click()
  await expect.poll(() => read('Obsidian math.excalidraw.md'), { timeout: 15_000 }).toMatch(/## Embedded Files\n[0-9a-f]+: \$\$\\sqrt\{2\}\$\$/)
})
