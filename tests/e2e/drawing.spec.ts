import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { compressToBase64 } from 'lz-string'
import { parseDrawing } from '../../src/shared/drawing'
import { app, chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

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

test('keeps an edit started while reading an identical copy from disk', async () => {
  const name = 'sync.excalidraw'
  const file = path.join(workspace, name)
  const content = drawing()
  await fs.writeFile(file, content)
  await treeItem(name).click()
  const panel = page.locator('.drawing-panel')
  await expect(panel.locator('canvas.interactive')).toBeVisible({ timeout: 30_000 })

  // Hold the watcher's read until after the user has started drawing.
  await app.evaluate(({ ipcMain }) => {
    const state = globalThis as { reading?: boolean; release?: (file: unknown) => void }
    const pending = new Promise((resolve) => { state.release = resolve })
    ipcMain.removeHandler('fs:read')
    ipcMain.handle('fs:read', () => {
      state.reading = true
      return pending
    })
  })
  await fs.writeFile(file, content)
  await expect.poll(() => app.evaluate(() => (globalThis as { reading?: boolean }).reading)).toBe(true)
  const mtimeMs = await page.evaluate((name) => window.stemma.fs.mtime(name), name)
  await drawRectangle(panel)
  await app.evaluate((_, copy) => (globalThis as { release?: (file: unknown) => void }).release?.(copy), { content, mtimeMs })
  await expect.poll(async () => (await elementsOf(name)).length, { timeout: 10_000 }).toBe(1)
})

test('trash asks about a conflicted drawing alone and discards it alongside a note only when requested', async () => {
  const file = 'notes/sketch.excalidraw'
  const external = drawing(rectangle('other', 40))
  await fs.writeFile(path.join(workspace, file), drawing())
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await treeItem('notes').click()
  await treeItem('sketch.excalidraw').click()
  const board = page.locator('.drawing-panel')
  await drawRectangle(board)
  await fs.writeFile(path.join(workspace, file), external)
  await expect(page.getByText(/sketch.excalidraw was changed by another program/).first()).toBeVisible()
  await app.evaluate(({ dialog, shell }) => {
    const state = globalThis as { prompts?: string[]; moved?: string }
    state.prompts = []
    const answers = [0, 1, 2]
    dialog.showMessageBox = (async (_owner: unknown, options: { detail: string }) => {
      state.prompts?.push(options.detail)
      return { response: answers.shift() ?? 2, checkboxChecked: false }
    }) as never
    shell.trashItem = async (target) => { state.moved = target }
  })
  const prompts = () => app.evaluate(() => (globalThis as { prompts?: string[] }).prompts)
  await treeItem('sketch.excalidraw').press('Delete')
  await expect.poll(prompts).toEqual([expect.stringContaining(file)])
  await expect(board).toBeVisible()
  await treeItem('sketch.excalidraw').press('Delete')
  await expect(page.getByText(/Nothing moved/).first()).toBeVisible()
  expect(await app.evaluate(() => (globalThis as { moved?: string }).moved)).toBeUndefined()

  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-line').first().click()
  await page.keyboard.type('unsaved note')
  await expect(editor('notes/hw1.md')).toHaveAttribute('data-save-state', 'dirty')
  await chooseFromNextMenu('Move to Trash')
  await treeItem('notes').click({ button: 'right' })
  await expect(page.locator('.dv-tab')).toHaveCount(0)
  const details = await prompts()
  expect(details?.[2]).toContain('notes/hw1.md')
  expect(details?.[2]).toContain(file)
  expect(await app.evaluate(() => (globalThis as { moved?: string }).moved)).toBe(path.join(await fs.realpath(workspace), 'notes'))
  expect(await read(file)).toBe(external)
  expect(await read('notes/hw1.md')).not.toContain('unsaved note')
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

test('opens the falling body exercise with its formulas in view beside the note', async () => {
  const file = 'Falling body (Obsidian).excalidraw.md'
  const text = await fs.readFile(path.join('sandbox/en/E Reading and writing/22 Drawing', file), 'utf8')
  await fs.writeFile(path.join(workspace, file), text)
  await fs.writeFile(path.join(workspace, 'fall.md'), '![[Falling body (Obsidian).excalidraw]]\n\nlast line\n')
  await treeItem('fall.md').click()
  const note = editor('fall.md')
  await note.getByText('last line').click()
  const embed = note.locator('.cm-embed-drawing')
  await expect(embed.locator('img')).toHaveAttribute('src', /^blob:/, { timeout: 30_000 })
  await page.addStyleTag({ content: '.drawing-panel { width: 480px !important }' })
  await embed.hover()
  await embed.getByRole('button', { name: 'Edit' }).click()
  const panel = page.locator('.drawing-panel')
  const canvas = panel.locator('canvas.interactive')
  await expect(canvas).toBeVisible({ timeout: 30_000 })
  // The first formula is just above the centre of the picture. Centring
  // only the ball leaves it off to the right and this spot blank.
  const box = await canvas.boundingBox()
  if (!box) throw new Error('no canvas')
  await canvas.click({ position: { x: box.width / 2 + 30, y: box.height / 2 - 35 } })
  await panel.getByRole('button', { name: 'Change the formula' }).click()
  await expect(panel.locator('textarea')).toHaveValue(/\+ v_0 t/)
  expect(await read(file)).toBe(text)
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
  const preview = dialog.locator('.drawing-formula-preview img')
  await expect(preview).toBeVisible({ timeout: 15_000 })
  const svg = await preview.getAttribute('src')
  await dialog.locator('textarea').press(process.platform === 'darwin' ? 'Meta+Enter' : 'Control+Enter')
  await expect(dialog).toHaveCount(0)
  const formulaOf = async (): Promise<string | null> => {
    const saved = JSON.parse((await read('math.excalidraw')) || '{}') as { elements?: { type: string; customData?: { latex?: string } }[]; files?: Record<string, { mimeType: string }> }
    const element = saved.elements?.find((each) => each.type === 'image')
    if (!element || !Object.values(saved.files ?? {}).some((file) => file.mimeType === 'image/svg+xml')) return null
    return element.customData?.latex ?? null
  }
  await expect.poll(formulaOf, { timeout: 15_000 }).toBe('E = mc^2')

  // Excalidraw reserializes SVG attributes on import. Compare the trees.
  const saved = parseDrawing('math.excalidraw', await read('math.excalidraw'))
  const samePicture = await page.evaluate(([preview, stored]) => {
    const parse = (url: string) => new DOMParser().parseFromString(atob(url.split(',')[1]), 'image/svg+xml').documentElement
    return parse(preview).isEqualNode(parse(stored))
  }, [svg!, Object.values(saved.scene.files)[0].dataURL])
  expect(samePicture).toBe(true)
  // The new formula is selected: the button changes it.
  await panel.getByRole('button', { name: 'Change the formula' }).click()
  const change = panel.getByRole('dialog', { name: 'Change the formula' })
  await expect(change.locator('textarea')).toHaveValue('E = mc^2')
  await change.locator('textarea').fill('\\dfrac{1}{')
  await change.locator('textarea').press(`${modifier}+Enter`)
  await expect(change.getByRole('alert')).toBeVisible()
  await expect(change.getByRole('button', { name: 'Change' })).toBeDisabled()
  await expect(change.locator('textarea')).toBeFocused()
  expect(await formulaOf()).toBe('E = mc^2')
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

test('keeps the tool keys and board actions visible in split panes', async () => {
  await page.evaluate(() => window.stemma.settings.update({ language: 'zh-CN' }))
  await fs.writeFile(path.join(workspace, 'keys.excalidraw'), drawing())
  await treeItem('keys.excalidraw').click()
  const panel = page.locator('.drawing-panel[data-path="keys.excalidraw"]')
  const board = panel.locator('.excalidraw')
  await expect(board).toBeVisible({ timeout: 30_000 })
  await board.focus()
  await page.keyboard.press('a')
  await expect(panel.getByTestId('toolbar-arrow')).toBeChecked()
  for (const width of [760, 650, 300]) {
    await panel.evaluate((element, w) => { element.style.width = w + 'px' }, width)
    await expect.poll(() => board.evaluate((el) => el.clientWidth)).toBe(width)
    const badges = board.locator('.Shape .ToolIcon__keybinding:visible')
    await expect.poll(() => badges.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-key')).join(''))).toBe('VRDOALPT9E')
    await expect.poll(() => board.locator('.HintViewer').evaluate((el) => getComputedStyle(el, '::after').content)).toContain('箭头')
    await expect.poll(() => board.evaluate((el) => {
      const bounds = el.getBoundingClientRect()
      const buttons = el.querySelectorAll('.App-toolbar .Shape, .drawing-look, .default-sidebar-trigger')
      return [...buttons].every((button) => {
        const box = button.getBoundingClientRect()
        return box.left >= bounds.left && box.right <= bounds.right && box.width > 0
      })
    })).toBe(true)
  }
  await panel.getByRole('button', { name: '添加公式' }).click()
  await panel.locator('textarea').press('Escape')
  await expect(board).toBeFocused()
})

test('restores a distorted Obsidian formula and keeps only live revisions through undo', async () => {
  const image = { ...rectangle('formula', 40), type: 'image', width: 90, height: 60, fileId: 'old', status: 'saved', scale: [1, 1] }
  const name = 'ratio.excalidraw.md'
  const text = ['# Excalidraw Data', '', '## Text Elements', '## Embedded Files', 'old: $$y = x + 1$$', '', '%%', '## Drawing', '```json', drawing(image), '```', '%%', ''].join('\n')
  await fs.writeFile(path.join(workspace, name), text)
  await treeItem(name).click()
  const board = page.locator('.drawing-panel[data-path="ratio.excalidraw.md"]')
  await expect(board.locator('.excalidraw')).toBeVisible({ timeout: 30_000 })
  await board.locator('.excalidraw').focus()
  await page.keyboard.press(`${modifier}+a`)
  const edit = board.getByRole('button', { name: 'Change the formula' })
  await edit.click()
  const dialog = board.getByRole('dialog', { name: 'Change the formula' })
  const restore = dialog.getByRole('button', { name: 'Restore proportions' })
  await expect(restore).toBeVisible()
  const ratio = await dialog.locator('img').evaluate(async (img: HTMLImageElement) => {
    await img.decode()
    return img.naturalWidth / img.naturalHeight
  })
  expect(await read(name)).toBe(text)
  await restore.click()
  const saved = async () => parseDrawing(name, await read(name))
  await expect.poll(async () => (await saved()).scene.elements[0].width).toBeCloseTo(60 * ratio, 2)
  expect((await saved()).scene.elements[0]).toMatchObject({ height: 60, fileId: 'old' })
  const formulas = async () => (await saved()).obsidian?.embedded.map((entry) => entry.written)
  for (const source of ['y = 2', 'y = 3']) {
    await edit.click()
    await dialog.locator('textarea').fill(source)
    await dialog.locator('textarea').press(`${modifier}+Enter`)
    await expect.poll(formulas, { timeout: 10_000 }).toEqual(['$$' + source + '$$'])
  }
  await page.keyboard.press(`${modifier}+z`)
  await expect.poll(formulas).toEqual(['$$y = 2$$'])
  await page.keyboard.press(`${modifier}+Shift+z`)
  await expect.poll(formulas).toEqual(['$$y = 3$$'])
})
