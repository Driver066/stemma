import { ankiFixture } from '../ankiFixture'
import { expect, test, type Locator } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

useWorkspace()
test.setTimeout(65000)

const panel = () => page.locator('.sidebar-view .study-panel')
const button = (name: string) => panel().getByRole('button', { name, exact: true })
const review = () => page.locator('.study-page')
const tool = (id: string) => page.locator('.tape-tool[data-tool="' + id + '"]')
const section = (id: string) => panel().locator('[data-section="' + id + '"]').click()
async function drag(node: Locator, start: number[], end: number[]) {
  const box = (await node.boundingBox())!
  await page.mouse.move(box.x + box.width * start[0], box.y + box.height * start[1])
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * end[0], box.y + box.height * end[1], { steps: 12 })
  await page.mouse.up()
}
async function type(node: Locator, text: string) {
  await node.focus()
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText(text)
}
async function start() {
  await button('Create card').click()
  await expect(panel().getByRole('status')).toContainText('Card created')
  await section('study')
  await panel().locator('[data-practice=daily]').click()
}
async function imageData() {
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 400
    canvas.height = 180
    const pen = canvas.getContext('2d')!
    pen.fillStyle = '#99ccdd'
    pen.fillRect(0, 0, 400, 180)
    pen.fillStyle = '#123456'
    pen.font = '28px sans-serif'
    pen.fillText('Left         Right', 45, 90)
    return canvas.toDataURL()
  })
  return Buffer.from(png.split(',')[1], 'base64')
}

test('single and multiple choice use exact sets, mark errors and keep both action buttons level', async () => {
  await showPanel('cards')
  await button('New deck').click()
  const heights = await panel().locator('.card-actions button').evaluateAll((nodes) => nodes.map((e) => e.clientHeight))
  expect(heights).toHaveLength(2)
  expect(heights[0]).toBe(heights[1])
  await button('Cancel').click()
  await section('create')
  await button('Choice').click()
  await type(panel().locator('[data-face=front] .cm-content'), 'Select the **even** numbers.')
  await button('Add option').click()
  const choices = panel().locator('.choice-entry')
  for (const [i, word] of ['**2**', '3', '$4$'].entries()) await type(choices.nth(i).locator('.cm-content'), word)
  await choices.nth(2).locator('input').check()
  await expect(choices.locator(':checked')).toHaveCount(1)
  await button('Multiple answers').click()
  await choices.nth(0).locator('input').check()
  await expect(choices.locator(':checked')).toHaveCount(2)
  await start()
  await review().locator('.choice-review input').first().check()
  await review().getByRole('button', { name: 'Check answers' }).click()
  await expect(review().locator('[data-result=miss]')).toBeVisible()
  await expect(review().locator('label[data-correct=true]')).toHaveCount(2)
  await review().locator('[data-grade="3"]').click()
  await expect(panel().locator('[data-practice=mistakes]')).toBeEnabled()
})

test('edits masks on one occurrence, undoes a sweep and takes an independent copy into review', async () => {
  const image = await imageData()
  const file = 'diagram.md'
  await fs.writeFile(path.join(workspace, 'parts.png'), image)
  await fs.writeFile(path.join(workspace, file), 'Heading\n\n![[parts.png|300]]\n\n![[parts.png|240]]\n\nEnd')
  await treeItem(file).click()
  const note = editor(file)
  const frames = note.locator('.cm-embed-image img')
  await expect(frames).toHaveCount(2)
  const first = frames.first()
  await expect(first).toBeVisible()
  await tool('tape').click()
  await drag(first, [.1,.27], [.38,.6])
  await drag(first, [.51,.27], [.84,.6])
  const covers = note.locator('[data-mask]')
  await expect(covers).toHaveCount(2)
  await expect(note.locator('.cm-embed-image').last().locator('[data-mask]')).toHaveCount(0)
  await tool('erase').click()
  await drag(first, [.06,.4], [.9,.4])
  await expect(covers).toHaveCount(0)
  await page.keyboard.press('Escape')
  await page.keyboard.press(modifier + '+z')
  await expect(covers).toHaveCount(2)
  await covers.first().click()
  await expect(covers.first()).toHaveAttribute('data-flipped', '')
  await tool('visibility').click()
  await expect(note.locator('[data-images-open]')).toHaveCount(1)
  await expect(covers.first()).not.toHaveAttribute('data-flipped', '')
  await tool('visibility').click()
  await chooseFromNextMenu('Image tape…')
  await first.click({ button: 'right', position: { x: 15, y: 12 } })
  const dialog = page.locator('.picture-modal')
  await expect(dialog.locator('[data-cover]')).toHaveCount(2)
  await drag(dialog.locator('.picture-canvas'), [.12,.73], [.5,.88])
  await dialog.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(covers).toHaveCount(3)
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15000 })
  const source = await readFile(file)
  expect(source?.match(/%%image-tape:/g)).toHaveLength(1)
  await chooseFromNextMenu('Reading View')
  await page.locator('.mode-button').click()
  await expect(tool('tape')).toHaveCount(0)
  await covers.first().click()
  await expect(covers.first()).toHaveAttribute('data-flipped', '')
  await covers.first().click()
  await expect(covers.first()).not.toHaveAttribute('data-flipped', '')
  expect(await readFile(file)).toBe(source)
  await chooseFromNextMenu('Create image occlusion card…')
  await first.click({ button: 'right', position: { x: 15, y: 12 } })
  await expect(panel().locator('[data-cover]')).toHaveCount(3)
  await panel().locator('.picture-bar button').nth(1).click()
  await drag(panel().locator('.picture-canvas'), [.14,.8], [.3,.8])
  await expect(panel().locator('[data-cover]')).toHaveCount(2)
  await type(panel().locator('[data-face=back] .cm-content'), '**Left and right**')
  await start()
  const hidden = review().locator('[data-cover]')
  await expect(hidden).toHaveCount(2)
  await hidden.first().click()
  await expect(hidden.first()).toHaveAttribute('data-peek', 'true')
  await review().getByRole('button', { name: 'Show answer' }).click()
  await expect(hidden).toHaveCount(0)
  await expect(review().locator('.card-solution strong')).toContainText('Left and right')
  await expect(review().locator('[data-grade]')).toHaveCount(4)
  expect(await readFile(file)).toBe(source)
  expect(await fs.readFile(path.join(workspace, 'parts.png'))).toEqual(image)
})

test('collects selectable PDF text and a high resolution region, jumps to its source and reviews after removal', async () => {
  await fs.mkdir(path.join(workspace, '.obsidian'), { recursive: true })
  await fs.writeFile(path.join(workspace, '.obsidian/app.json'), JSON.stringify({ attachmentFolderPath: 'Attachments (figs)' }))
  const file = path.join(workspace, 'book.pdf')
  await fs.writeFile(file, pdf(['Measure force __init__', 'Second page']))
  await treeItem('book.pdf').click()
  const viewer = page.locator('.pdf-panel')
  const line = viewer.locator('.textLayer span', { hasText: 'Measure force' }).first()
  await expect(line).toBeVisible({ timeout: 15000 })
  await line.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
  })
  await viewer.getByText('Add to back', { exact: true }).click()
  await expect(panel().locator('[data-face=back]')).toContainText('Measure force')
  await viewer.getByRole('button', { name: 'Select region', exact: true }).click()
  await drag(line, [-.04,-.15], [1.03,1.21])
  const crop = viewer.locator('.pdf-card-box')
  await expect(crop).toBeVisible()
  const before = (await crop.boundingBox())!
  await drag(crop, [.4,.5], [.5,.55])
  expect((await crop.boundingBox())!.x).toBeGreaterThan(before.x)
  await drag(crop.locator('[data-grip=se]'), [.5,.5], [4,2])
  expect((await crop.boundingBox())!.width).toBeGreaterThan(before.width)
  await viewer.getByText('Add to front', { exact: true }).click()
  await expect(panel().locator('.card-sources button')).toHaveCount(2)
  await button('Preview').click()
  await expect(panel().locator('[data-face=back]')).toContainText('Measure force __init__')
  const picture = panel().locator('[data-face=front] img')
  await expect(picture).toBeVisible()
  expect((await fs.readdir(path.join(workspace, 'Attachments (figs)'))).some((name) => name.endsWith('.png'))).toBe(true)
  expect(await picture.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBeGreaterThan(before.width)
  await expect(panel().locator('.card-sources button')).toHaveCount(2)
  await viewer.locator('.pdf-card-layer').focus()
  await page.keyboard.press('Escape')
  await expect(crop).toBeHidden()
  await start()
  await review().locator('.card-sources button').last().click()
  await expect(viewer.locator('.sync-mark')).toBeVisible()
  await app.close()
  await fs.unlink(file)
  const { launch } = await import('./harness')
  await launch()
  await showPanel('cards')
  await section('study')
  await panel().locator('[data-practice=daily]').click()
  await expect(review().locator('.card-content img')).toBeVisible()
})

test('previews Anki decks, keeps Markdown and local pictures, skips duplicates on reimport', async () => {
  await showPanel('cards')
  const file = { name: 'study.apkg', mimeType: 'application/octet-stream', buffer: ankiFixture(true, await imageData()) }
  const choose = async () => {
    await button('Import Anki deck…').click()
    await panel().locator('input[type=file]').setInputFiles(file)
  }
  await choose()
  await expect(panel().locator('.card-import')).toContainText('Science::Motion')
  await expect(panel().locator('.card-import')).toContainText('Geography')
  await expect(panel().locator('.card-import')).toContainText('1 images')
  await button('Import 4 cards').click()
  await expect(panel().getByRole('status')).toContainText('Imported 4 cards')
  await expect(panel().locator('.card-item')).toHaveCount(2)
  await button('Edit').first().click()
  await button('Preview').click()
  await expect(panel().locator('.card-content img')).toBeVisible()
  await expect(panel().locator('.card-content strong')).toHaveText('Force')
  await expect(panel().locator('.card-content .katex').first()).toBeVisible()
  await expect(panel().locator('.card-content .katex').first()).toContainText('<')
  await choose()
  await expect(panel().locator('.card-import')).toContainText('Duplicates 4')
  await expect(button('Import 0 cards')).toBeDisabled()
})

test('uses the existing recognizer for a region and can keep the same image as an occlusion prompt', async () => {
  await fs.writeFile(path.join(workspace, 'scan.pdf'), pdf(['Potential energy']))
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('formulas:recognize')
    ipcMain.handle('formulas:recognize', (_, bytes: Uint8Array, mode: string) => ({
      ok: true, text: mode + (bytes.length ? ' energy' : ''), engine: 'rapidocr', seconds: 0
    }))
  })
  await treeItem('scan.pdf').click()
  const viewer = page.locator('.pdf-panel')
  const line = viewer.locator('.textLayer span', { hasText: 'Potential energy' }).first()
  await expect(line).toBeVisible({ timeout: 15000 })
  await viewer.getByRole('button', { name: 'Select region', exact: true }).click()
  await drag(line, [-.04,-.25], [1.04,1.3])
  await chooseFromNextMenu('Text only')
  await viewer.getByRole('button', { name: 'Recognize as Markdown…' }).click()
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  await expect(dialog.getByRole('textbox', { name: /Plain text/ })).toHaveValue('text energy')
  await dialog.getByRole('button', { name: 'Add to back' }).click()
  await expect(panel().locator('[data-face=back]')).toContainText('text energy')
  await viewer.getByRole('button', { name: 'Create image occlusion card…' }).click()
  const board = panel().locator('.picture-canvas')
  await expect(board.locator('img')).toBeVisible()
  await drag(board, [.05,.16], [.49,.81])
  await expect(board.locator('[data-cover]')).toHaveCount(1)
  await start()
  await expect(review().locator('[data-cover]')).toHaveCount(1)
  await review().getByRole('button', { name: 'Show answer' }).click()
  await expect(review()).toContainText('text energy')
})

test('pasting an image while composing preserves later edits to the explanation', async () => {
  await showPanel('cards')
  await section('create')
  await button('Image occlusion').click()
  const resume = await page.evaluateHandle((encoded) => {
    let proceed!: () => void
    const wait = new Promise<void>((resolve) => { proceed = resolve })
    const decode = window.createImageBitmap.bind(window)
    window.createImageBitmap = (async (image: Blob) => {
      window.createImageBitmap = decode
      await wait
      return decode(image)
    }) as typeof createImageBitmap
    const data = new DataTransfer()
    const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))
    data.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
    document.querySelector('.card-type button[data-kind=occlusion]')!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
    return proceed
  }, (await imageData()).toString('base64'))
  await expect(button('Paste image')).toBeDisabled()
  const field = panel().locator('[data-face=back] .cm-content')
  await type(field, 'Preserve these words')
  await resume.evaluate((proceed) => proceed())
  await expect(panel().locator('.picture-canvas img')).toBeVisible()
  await expect(field).toHaveText('Preserve these words')
})

test('hover previews keep picture covers even before editing is enabled', async () => {
  await fs.writeFile(path.join(workspace, 'leaf.png'), await imageData())
  await fs.writeFile(path.join(workspace, 'labels.md'), 'Diagram\n\n![[leaf.png|240]]%%image-tape:500,1000,3000,4200%%')
  await treeItem('README.md').click()
  await treeItem('labels.md').hover()
  await page.keyboard.down(modifier)
  try {
    const preview = page.locator('.link-preview')
    await expect(preview.locator('.cm-image-frame [data-mask]')).toBeVisible()
    await expect(preview.locator('.cm-image-resize')).toBeHidden()
  } finally {
    await page.keyboard.up(modifier)
  }
})
