import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'


test('opens a picture in a tab of its own', async () => {
  await fs.writeFile(path.join(workspace, 'graph.png'), Buffer.from(PNG, 'base64'))
  await treeItem('graph.png').click()
  const image = page.locator('.image-panel[data-path="graph.png"] img')
  await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBe(40)
  await expect(page.locator('.dv-tab')).toContainText('graph.png')
})

test('opens a PDF, finds text in it, and sits beside a note', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'mechanics.pdf'), pdf(['Newton first law', 'Newton second law F = ma', 'Energy']))
  await treeItem('notes').click({ modifiers: [modifier] })
  await treeItem('mechanics.pdf').click({ modifiers: [modifier] })
  const viewer = page.locator('.pdf-panel[data-path="notes/mechanics.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(3)
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('1')
  await expect(viewer.locator('.pdf-page')).toContainText('of 3')
  await expect(viewer.locator('.textLayer').first()).toContainText('Newton first law', { timeout: 10000 })

  // pdf.js's own styles stay inside the PDF: its `.sidebar` card must not dress the app's sidebar.
  const sidebar = await page.locator('.sidebar').evaluate((element) => {
    const style = getComputedStyle(element)
    return { background: style.backgroundColor, radius: style.borderRadius, border: style.borderTopWidth }
  })
  const chrome = await page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  expect(sidebar).toEqual({ background: chrome, radius: '0px', border: '0px' })

  // Opened from the tree, the PDF has the keyboard: no click needed.
  await page.keyboard.press(`${modifier}+f`)
  await expect(viewer.locator('.pdf-find')).toBeFocused()
  await page.keyboard.type('newton')
  await expect(viewer.locator('.find-count')).toHaveText('1/2')
  await page.keyboard.press('Enter')
  await expect(viewer.locator('.find-count')).toHaveText('2/2')
  await expect(viewer.locator('.textLayer .highlight.selected')).toContainText('Newton')
  await page.keyboard.type('xyz')
  await expect(viewer.locator('.find-count')).toHaveText('No results')

  // A note opened next to it, in a split of its own.
  await treeItem('hw1.md').click({ modifiers: [modifier] })
  const tab = page.locator('.dv-tab', { hasText: 'hw1.md' })
  const group = page.locator('.dv-groupview').first()
  const box = (await group.boundingBox())!
  await tab.dragTo(group, { targetPosition: { x: box.width - 20, y: box.height / 2 } })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(viewer).toBeVisible()
  await expect(editor('notes/hw1.md')).toBeVisible()
})

test('stays on its page when another tab comes in front and goes again', async () => {
  const pages = Array.from({ length: 10 }, (_, index) => `Page ${index + 1}`)
  await fs.writeFile(path.join(workspace, 'notes', 'long.pdf'), pdf(pages))
  await treeItem('notes').click({ modifiers: [modifier] })
  await treeItem('long.pdf').click({ modifiers: [modifier] })
  const viewer = page.locator('.pdf-panel[data-path="notes/long.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(10)
  await viewer.locator('.pdf-page-input').fill('9')
  await viewer.locator('.pdf-page-input').press('Enter')
  await expect(viewer.locator('.page[data-page-number="9"]')).toBeInViewport()

  // Another file in front of it, in the same group, then the PDF again.
  await treeItem('hw1.md').click({ modifiers: [modifier] })
  await expect(editor('notes/hw1.md')).toBeVisible()
  await page.locator('.dv-tab', { hasText: 'long.pdf' }).click()
  await expect(viewer.locator('.page[data-page-number="9"]')).toBeInViewport()
  await expect(viewer.locator('.page[data-page-number="1"]')).not.toBeInViewport()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('9')

  // And again, after a scroll of its own.
  await viewer.locator('.pdf-page-input').fill('4')
  await viewer.locator('.pdf-page-input').press('Enter')
  await expect(viewer.locator('.page[data-page-number="4"]')).toBeInViewport()
  await page.locator('.dv-tab', { hasText: 'hw1.md' }).click()
  await page.locator('.dv-tab', { hasText: 'long.pdf' }).click()
  await expect(viewer.locator('.page[data-page-number="4"]')).toBeInViewport()
  await expect(viewer.locator('.page[data-page-number="9"]')).not.toBeInViewport()
})

test('serves only workspace files and pdf.js data to the page', async () => {
  const status = (url: string) =>
    page.evaluate(async (address) => (await fetch(address).catch(() => null))?.status ?? 0, url)
  expect(await status('stemma-file://workspace/README.md')).toBe(200)
  expect(await status('stemma-file://pdfjs/cmaps/LICENSE')).toBe(200)
  expect(await status('stemma-file://workspace/..%2Foutside.txt')).not.toBe(200)
  expect(await status('stemma-file://pdfjs/cmaps/..%2Fpackage.json')).not.toBe(200)
  expect(await status('stemma-file://other/README.md')).not.toBe(200)
})

test('follows a rename of an open PDF', async () => {
  await fs.writeFile(path.join(workspace, 'old.pdf'), pdf(['Renamed']))
  await treeItem('old.pdf').click()
  await expect(page.locator('.pdf-panel .page')).toHaveCount(1)
  await chooseFromNextMenu('Rename')
  await treeItem('old.pdf').click({ button: 'right' })
  await page.locator('.file-tree input').fill('new.pdf')
  await page.locator('.file-tree input').press('Enter')
  await expect(page.locator('.dv-tab')).toHaveText(/new\.pdf/)
  await expect(page.locator('.pdf-panel[data-path="new.pdf"]')).toBeVisible()
  await page.waitForTimeout(800)
  await expect(page.locator('.dv-tab')).toHaveCount(1)
})

test('follows links in a PDF, opens web links in the browser, and goes to a typed page', async () => {
  await fs.writeFile(
    path.join(workspace, 'linked.pdf'),
    pdf(['Contents', 'Middle', 'Chapter SLE'], [[{ rect: [72, 690, 300, 730], page: 2 }, { rect: [72, 600, 300, 640], uri: 'https://example.com/book' }]])
  )
  await app.evaluate(({ shell }) => {
    const opened: string[] = []
    ;(globalThis as { opened?: string[] }).opened = opened
    shell.openExternal = async (url: string) => void opened.push(url)
  })
  await treeItem('linked.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="linked.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(3)
  const links = viewer.locator('.page[data-page-number="1"] .annotationLayer a')
  await expect(links).toHaveCount(2)

  // The picture of the page and the layers over it, links and text, are the
  // same size, so a link's box sits on its words.
  const first = viewer.locator('.page[data-page-number="1"]')
  await expect(first.locator('.textLayer')).toBeAttached()
  const box = (selector: string) =>
    first.locator(selector).evaluate((element) => {
      const { x, y, width, height } = element.getBoundingClientRect()
      return [x, y, width, height].map(Math.round)
    })
  const canvas = await box('.canvasWrapper canvas')
  expect(await box('.annotationLayer')).toEqual(canvas)
  expect(await box('.textLayer')).toEqual(canvas)

  // A link inside the PDF goes to its page.
  await links.first().click()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('3')

  // A web link opens in the browser and leaves the app where it was.
  await expect(viewer.locator('.page[data-page-number="3"]')).toBeInViewport()
  await viewer.locator('.pdf-page-input').click()
  await viewer.locator('.pdf-page-input').fill('1')
  await viewer.locator('.pdf-page-input').press('Enter')
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('1')
  // In a tab of the built-in browser, as the settings say by default…
  await links.nth(1).click()
  await expect(page.getByRole('textbox', { name: 'Address' })).toHaveValue(/example\.com\/book/)
  await page.locator('.dv-tab', { hasText: 'linked.pdf' }).click()
  // …or in the system's browser.
  await page.evaluate(() => window.stemma.settings.update({ browserOpenLinks: false }))
  await links.nth(1).click()
  await expect.poll(() => app.evaluate(() => (globalThis as { opened?: string[] }).opened)).toEqual(['https://example.com/book'])
  await expect(page.locator('.file-tree')).toBeVisible()

  // A page number typed in the toolbar.
  await viewer.locator('.pdf-page-input').fill('2')
  await viewer.locator('.pdf-page-input').press('Enter')
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('2')
  await expect(viewer.locator('.page[data-page-number="2"]')).toBeInViewport()
})

test('draws with the pen and highlights text, and saves the marks in the PDF', async () => {
  const file = path.join(workspace, 'marked.pdf')
  await fs.writeFile(file, pdf(['Newton first law', 'Energy']))
  const before = (await fs.readFile(file)).length
  await treeItem('marked.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="marked.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Newton first law', { timeout: 10000 })

  // The pen draws a stroke on the first page.
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  await expect(viewer.locator('.pdf-tool[data-tool="ink"]')).toHaveAttribute('aria-pressed', 'true')
  await viewer.locator('.pdf-color').nth(1).click()
  const box = (await viewer.locator('.page[data-page-number="1"]').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 300)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(box.x + 100 + step * 15, box.y + 300 + step * 5)
  await page.mouse.up()
  // Lifting the pen commits one mark.
  await expect(viewer.locator('.page[data-page-number="1"] .inkEditor')).toHaveCount(1)

  // The highlighter marks selected text.
  await viewer.locator('.pdf-tool[data-tool="highlight"]').click()
  const text = viewer.locator('.page[data-page-number="1"] .textLayer span').first()
  const textBox = (await text.boundingBox())!
  await page.mouse.move(textBox.x + 2, textBox.y + textBox.height / 2)
  await page.mouse.down()
  await page.mouse.move(textBox.x + textBox.width - 2, textBox.y + textBox.height / 2, { steps: 8 })
  await page.mouse.up()
  await expect(viewer.locator('.page[data-page-number="1"] .highlightEditor')).toHaveCount(1)

  // Both are saved into the file, which stays open where it was.
  await expect
    .poll(async () => {
      const saved = (await fs.readFile(file)).toString('latin1')
      return saved.length > before && /\/Subtype\s*\/Ink/.test(saved) && /\/Subtype\s*\/Highlight/.test(saved)
    }, { timeout: 10000 })
    .toBe(true)
  await page.waitForTimeout(800)
  await expect(viewer.locator('.page[data-page-number="1"] .inkEditor')).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(viewer.locator('.pdf-tool[data-tool="highlight"]')).toHaveAttribute('aria-pressed', 'false')

  // Opened again, the PDF has the marks.
  await page.locator('.dv-tab', { hasText: 'marked.pdf' }).hover()
  await page.locator('.dv-tab', { hasText: 'marked.pdf' }).locator('.editor-tab-close').click()
  await expect(viewer).toHaveCount(0)
  await treeItem('marked.pdf').click()
  await expect(viewer.locator('.page[data-page-number="1"] .annotationLayer .inkAnnotation')).toHaveCount(1)
  await expect(viewer.locator('.page[data-page-number="1"] .annotationLayer .highlightAnnotation')).toHaveCount(1)
})

test('saves a pen stroke still being drawn when the window closes', async () => {
  const file = path.join(workspace, 'closing.pdf')
  await fs.writeFile(file, pdf(['Momentum']))
  await treeItem('closing.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="closing.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  const box = (await viewer.locator('.page[data-page-number="1"]').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 300)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(box.x + 100 + step * 15, box.y + 300 + step * 5)
  await page.mouse.up()

  // Closed at once, before the scheduled save.
  const windowClosed = page.waitForEvent('close')
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())
    .catch(() => undefined)
  await windowClosed
  expect(/\/Subtype\s*\/Ink/.test((await fs.readFile(file)).toString('latin1'))).toBe(true)
})

/** How many pen marks the PDF file holds. */
async function inkMarks(file: string): Promise<number> {
  return ((await fs.readFile(file)).toString('latin1').match(/\/Subtype\s*\/Ink\b/g) ?? []).length
}

/** Whether one of `marks` is still where `box` was. */
async function keptAt(marks: ReturnType<typeof page.locator>, box: { x: number; y: number }): Promise<boolean> {
  const boxes = await marks.evaluateAll((all) => all.map((mark) => mark.getBoundingClientRect()))
  return boxes.some((at) => Math.abs(at.x - box.x) < 1 && Math.abs(at.y - box.y) < 1)
}

/** A pen stroke on the first page of `viewer`, from (x, y) on the page, down and right. */
async function penStroke(viewer: ReturnType<typeof page.locator>, x: number, y: number): Promise<void> {
  const box = (await viewer.locator('.page[data-page-number="1"]').boundingBox())!
  await page.mouse.move(box.x + x, box.y + y)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(box.x + x + step * 15, box.y + y + step * 5)
  await page.mouse.up()
}

test('draws a stroke begun on a mark that was in the PDF when it opened again', async () => {
  const file = path.join(workspace, 'again.pdf')
  await fs.writeFile(file, pdf(['Newton first law', 'Energy']))
  await treeItem('again.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="again.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Newton first law', { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  await penStroke(viewer, 100, 300)
  await expect.poll(() => inkMarks(file), { timeout: 10000 }).toBe(1)
  await page.keyboard.press('Escape')
  await expect(viewer.locator('.pdf-tool[data-tool="ink"]')).toHaveAttribute('aria-pressed', 'false')
  await page.locator('.dv-tab', { hasText: 'again.pdf' }).hover()
  await page.locator('.dv-tab', { hasText: 'again.pdf' }).locator('.editor-tab-close').click()
  await expect(viewer).toHaveCount(0)

  // Opened again, a stroke begun where the first one is draws, and is saved.
  await treeItem('again.pdf').click()
  await expect(viewer.locator('.page[data-page-number="1"] .annotationLayer .inkAnnotation')).toHaveCount(1, { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  await expect(viewer.locator('.page[data-page-number="1"] .inkEditor')).toHaveCount(1)
  const first = (await viewer.locator('.page[data-page-number="1"] .inkEditor').boundingBox())!
  await penStroke(viewer, 100, 300)
  await expect(viewer.locator('.page[data-page-number="1"] .inkEditor')).toHaveCount(2)
  await expect.poll(() => inkMarks(file), { timeout: 10000 }).toBe(2)
  // The mark that was there stays where it was.
  expect(await keptAt(viewer.locator('.page[data-page-number="1"] .inkEditor'), first)).toBe(true)
})

test('draws over a pen mark without a stray line and moves it only with Select', async () => {
  const file = path.join(workspace, 'over.pdf')
  await fs.writeFile(file, pdf(['Momentum']))
  await treeItem('over.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="over.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  const marks = viewer.locator('.page[data-page-number="1"] .inkEditor')
  await penStroke(viewer, 100, 300)
  await expect(marks).toHaveCount(1)
  await expect(marks).not.toHaveClass(/selectedEditor/)
  const first = (await marks.boundingBox())!
  await penStroke(viewer, 145, 315)
  await expect(marks).toHaveCount(2)
  await expect.poll(() => inkMarks(file), { timeout: 10000 }).toBe(2)
  expect(await keptAt(marks, first)).toBe(true)
  // An offset relative to the old mark would send the new stroke towards the top left.
  const strokes = viewer.locator('svg.draw')
  await expect(strokes).toHaveCount(2)
  const second = (await strokes.last().boundingBox())!
  expect(second.x - first.x).toBeCloseTo(45, 0)
  expect(second.y - first.y).toBeCloseTo(15, 0)
  expect(Math.abs(second.width - first.width)).toBeLessThan(3)
  expect(Math.abs(second.height - first.height)).toBeLessThan(3)

  await expect(viewer.locator('.selectedEditor')).toHaveCount(0)
  await viewer.locator('.pdf-tool[data-tool="select"]').click()
  await expect(viewer.locator('.pdf-colors')).toBeHidden()
  const beforeMove = await fs.readFile(file)
  // Use the part of the first stroke clear of the overlapping mark.
  const x = first.x + 20
  const y = first.y + 10
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 60, y + 80, { steps: 8 })
  await page.mouse.up()
  await expect(marks).toHaveCount(2)
  const moved = (await viewer.locator('.inkEditor.selectedEditor').boundingBox())!
  expect(Math.abs(moved.x - first.x - 60)).toBeLessThan(2)
  expect(Math.abs(moved.y - first.y - 80)).toBeLessThan(2)
  expect(moved.width).toBeCloseTo(first.width, 0)
  expect(moved.height).toBeCloseTo(first.height, 0)
  expect(await keptAt(strokes, moved)).toBe(true)
  await expect.poll(async () => (await fs.readFile(file)).equals(beforeMove), { timeout: 10000 }).toBe(false)
  // A drag on blank paper clears the selection and draws nothing.
  await penStroke(viewer, 110, 170)
  await expect(viewer.locator('.selectedEditor')).toHaveCount(0)
  await expect(strokes).toHaveCount(2)

  await page.locator('.dv-tab', { hasText: 'over.pdf' }).hover()
  await page.locator('.dv-tab', { hasText: 'over.pdf' }).locator('.editor-tab-close').click()
  await expect(viewer).toHaveCount(0)
  await treeItem('over.pdf').click()
  await expect(viewer.locator('.inkAnnotation')).toHaveCount(2, { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="eraser"]').click()
  await expect(marks).toHaveCount(2)
  expect(await keptAt(marks, moved)).toBe(true)
  await page.mouse.click(moved.x + 80, moved.y + 30)
  await expect(marks).toHaveCount(1)
  expect(await keptAt(marks, second)).toBe(true)
})

test('lassos pen strokes, moves them together and deletes the group after reopening', async () => {
  const file = path.join(workspace, 'lasso.pdf')
  await fs.writeFile(file, pdf(['Momentum']))
  const viewer = page.locator('.pdf-panel[data-path="lasso.pdf"]')
  const sheet = viewer.locator('.page')
  const marks = sheet.locator('.inkEditor')
  const selected = sheet.locator('.inkEditor.selectedEditor')
  const group = sheet.locator('.pdf-ink-group')
  const select = viewer.locator('.pdf-tool[data-tool="select"]')
  const open = async (): Promise<void> => {
    await treeItem('lasso.pdf').click()
    await expect(viewer.locator('.textLayer')).toContainText('Momentum', { timeout: 10000 })
  }
  const close = async (): Promise<void> => {
    const tab = page.locator('.dv-tab', { hasText: 'lasso.pdf' })
    await tab.hover()
    await tab.locator('.editor-tab-close').click()
    await expect(viewer).toHaveCount(0)
  }
  await open()
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  await penStroke(viewer, 120, 210)
  await penStroke(viewer, 120, 290)
  await penStroke(viewer, 325, 285)
  await expect(marks).toHaveCount(3)
  await expect.poll(() => inkMarks(file), { timeout: 10000 }).toBe(3)
  const saved = await fs.readFile(file)
  await select.click()
  const box = (await sheet.boundingBox())!
  const loop = async (dx: number, dy: number): Promise<void> => {
    const x = box.x + dx
    const y = box.y + dy
    await page.mouse.move(x + 90, y + 180)
    await page.mouse.down()
    // An L shape. The third stroke is inside the bounding rectangle but outside the loop.
    for (const [a, b] of [[490, 180], [490, 270], [290, 270], [290, 365], [90, 365]]) {
      await page.mouse.move(x + a, y + b, { steps: 4 })
    }
    await expect(sheet.locator('.pdf-ink-lasso')).toBeVisible()
    await page.mouse.up()
    await expect(sheet.locator('.pdf-ink-lasso')).toHaveCount(0)
    await expect(selected).toHaveCount(2)
    await expect(group).toBeVisible()
  }
  await loop(0, 0)
  const remove = group.getByRole('button', { name: 'Delete selected strokes' })
  expect(await remove.evaluate((node) => getComputedStyle(node, '::before').maskImage)).not.toBe('none')
  const before = await selected.evaluateAll((els) => els.map((el) => el.getBoundingClientRect()))
  const outside = (await sheet.locator('.inkEditor:not(.selectedEditor)').boundingBox())!
  // Drag from the gap between the two strokes.
  await page.mouse.move(box.x + 190, box.y + 275)
  await page.mouse.down()
  await page.mouse.move(box.x + 220, box.y + 310, { steps: 6 })
  await page.mouse.up()
  await expect(selected).toHaveCount(2)
  for (const stroke of before) {
    expect(await keptAt(selected, { x: stroke.x + 30, y: stroke.y + 35 })).toBe(true)
  }
  expect(await keptAt(marks, outside)).toBe(true)
  await expect.poll(async () => (await fs.readFile(file)).equals(saved), { timeout: 10000 }).toBe(false)
  await close()

  await open()
  await select.click()
  await expect(marks).toHaveCount(3)
  for (const stroke of before) {
    expect(await keptAt(marks, { x: stroke.x + 30, y: stroke.y + 35 })).toBe(true)
  }
  const moved = await fs.readFile(file)
  await loop(30, 35)
  await remove.click()
  await expect(marks).toHaveCount(1)
  await expect(group).toHaveCount(0)
  expect(await keptAt(marks, outside)).toBe(true)
  await expect.poll(async () => (await fs.readFile(file)).equals(moved), { timeout: 10000 }).toBe(false)
  await close()
  await open()
  await expect(sheet.locator('.inkAnnotation')).toHaveCount(1)
})

test('clears a lasso, keeps dots with the group at a page edge and deletes with the keyboard', async () => {
  const file = path.join(workspace, 'dots.pdf')
  await fs.writeFile(file, pdf(['Momentum']))
  await treeItem('dots.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="dots.pdf"]')
  const sheet = viewer.locator('.page')
  await expect(sheet.locator('.textLayer')).toContainText('Momentum', { timeout: 10000 })
  const originalWidth = (await sheet.boundingBox())!.width
  await viewer.getByRole('button', { name: 'Zoom out' }).click()
  await expect.poll(async () => (await sheet.boundingBox())!.width).toBeLessThan(originalWidth)
  const box = (await sheet.boundingBox())!
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  await penStroke(viewer, 100, 210)
  await page.mouse.click(box.x + 220, box.y + 330)
  const marks = sheet.locator('.inkEditor')
  await expect(marks).toHaveCount(2)
  await viewer.locator('.pdf-tool[data-tool="highlight"]').click()
  await penStroke(viewer, 100, 285)
  await expect(sheet.locator('.highlightEditor')).toHaveCount(1)
  const select = viewer.locator('.pdf-tool[data-tool="select"]')
  await select.click()
  const group = sheet.locator('.pdf-ink-group')
  // Cancelling an unfinished loop must leave no drawing or frame behind.
  await page.mouse.move(box.x + 115, box.y + 250)
  await page.mouse.down()
  await page.mouse.move(box.x + 125, box.y + 270)
  await expect(sheet.locator('.pdf-ink-lasso')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(sheet.locator('.pdf-ink-lasso')).toHaveCount(0)
  await expect(select).toHaveAttribute('aria-pressed', 'false')
  await select.click()
  await expect(marks).toHaveCount(2)
  const circle = async (): Promise<void> => {
    await page.mouse.move(box.x + 70, box.y + 270)
    await page.mouse.down()
    for (let i = 1; i <= 24; i++) {
      const angle = i * Math.PI / 12
      await page.mouse.move(box.x + 185 - Math.cos(angle) * 115, box.y + 270 + Math.sin(angle) * 110)
    }
    await page.mouse.up()
    await expect(group).toBeVisible()
    await expect(sheet.locator('.inkEditor.selectedEditor')).toHaveCount(2)
    await expect(sheet.locator('.highlightEditor.selectedEditor')).toHaveCount(0)
  }
  await circle()
  await group.getByRole('button', { name: 'Deselect mark' }).click()
  await expect(group).toHaveCount(0)
  await expect(sheet.locator('.selectedEditor')).toHaveCount(0)
  await expect(select).toHaveAttribute('aria-pressed', 'true')
  await circle()
  const before = (await group.boundingBox())!
  await page.mouse.move(box.x + 120, box.y + 217)
  await page.mouse.down()
  await page.mouse.move(box.x - 30, box.y + 217, { steps: 6 })
  await page.mouse.up()
  const after = (await group.boundingBox())!
  expect(after.x).toBeLessThan(before.x - 50)
  expect(after.x).toBeGreaterThanOrEqual(box.x)
  expect(Math.abs(after.width - before.width)).toBeLessThan(1)
  await page.keyboard.press('Delete')
  await expect(group).toHaveCount(0)
  await expect(marks).toHaveCount(0)
  await expect(sheet.locator('.highlightEditor')).toHaveCount(1)
})

test('keeps drawing in colour and offers mark controls only with Select', async () => {
  await fs.writeFile(path.join(workspace, 'dismiss.pdf'), pdf(['Momentum']))
  await treeItem('dismiss.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="dismiss.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 10000 })

  for (const tool of ['ink', 'highlight']) {
    const button = viewer.locator(`.pdf-tool[data-tool="${tool}"]`)
    const marks = viewer.locator(`.${tool}Editor`)
    await button.click()
    const color = viewer.locator('.pdf-color').nth(1)
    await color.click()
    const y = tool === 'ink' ? 220 : 390
    await penStroke(viewer, 150, y)
    await expect(marks).toHaveCount(1)
    await expect(marks).not.toHaveClass(/selectedEditor/)
    await penStroke(viewer, 195, y + 15)
    await expect(marks).toHaveCount(2)
    await expect(viewer.locator('.selectedEditor')).toHaveCount(0)
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    await expect(color).toHaveAttribute('aria-pressed', 'true')

    await viewer.locator('.pdf-tool[data-tool="select"]').click()
    const box = (await viewer.locator('.page').boundingBox())!
    await page.mouse.click(box.x + 180, box.y + y + 10)
    const close = marks.getByRole('button', { name: 'Deselect mark' })
    await expect(close).toBeVisible()
    expect(await close.evaluate((node) => getComputedStyle(node, '::before').maskImage)).not.toBe('none')
    await close.click()
    await expect(viewer.locator('.selectedEditor')).toHaveCount(0)
    await expect(viewer.locator('.pdf-tool[data-tool="select"]')).toHaveAttribute('aria-pressed', 'true')
  }
})

test('erases only marks touched by a click or sweep and saves the result', async () => {
  const file = path.join(workspace, 'erase.pdf')
  await fs.writeFile(file, pdf(['Momentum']))
  await treeItem('erase.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="erase.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 10000 })
  const ink = viewer.locator('.inkEditor')
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  await penStroke(viewer, 100, 200)
  await penStroke(viewer, 100, 300)
  await expect(ink).toHaveCount(2)
  await viewer.locator('.pdf-tool[data-tool="highlight"]').click()
  await penStroke(viewer, 100, 400)
  await expect(viewer.locator('.highlightEditor')).toHaveCount(1)

  await viewer.locator('.pdf-tool[data-tool="eraser"]').click()
  const box = (await viewer.locator('.page').boundingBox())!
  // Inside the first mark's box but clear of its diagonal line.
  await page.mouse.click(box.x + 120, box.y + 240)
  await expect(ink).toHaveCount(2)
  await page.mouse.move(box.x + 175, box.y + 280)
  await page.mouse.down()
  await page.mouse.move(box.x + 175, box.y + 460)
  await page.mouse.up()
  await expect(ink).toHaveCount(1)
  await expect(viewer.locator('.highlightEditor')).toHaveCount(0)
  await expect(viewer.locator('.selectedEditor')).toHaveCount(0)
  await expect.poll(() => inkMarks(file), { timeout: 10000 }).toBe(1)
  await page.mouse.click(box.x + 175, box.y + 225)
  await expect(ink).toHaveCount(0)
  await expect.poll(() => inkMarks(file), { timeout: 10000 }).toBe(0)
})

test('shows the delete icon in the toolbar of a selected mark', async () => {
  await fs.writeFile(path.join(workspace, 'icons.pdf'), pdf(['Momentum']))
  await treeItem('icons.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="icons.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  const box = (await viewer.locator('.page[data-page-number="1"]').boundingBox())!
  await page.mouse.move(box.x + 100, box.y + 300)
  await page.mouse.down()
  for (let step = 1; step <= 10; step++) await page.mouse.move(box.x + 100 + step * 15, box.y + 300 + step * 5)
  await page.mouse.up()
  await expect(viewer.locator('.inkEditor')).toHaveCount(1)
  await viewer.locator('.pdf-tool[data-tool="select"]').click()
  await viewer.locator('.inkEditor').click()
  const remove = viewer.locator('.editToolbar .deleteButton')
  await expect(remove).toBeVisible()
  // The icon is drawn inside its button: hiding it changes the button's picture.
  const shown = await remove.screenshot()
  const hiding = await page.addStyleTag({ content: '.editToolbar .deleteButton::before { visibility: hidden !important; }' })
  const hidden = await remove.screenshot()
  expect(shown.equals(hidden)).toBe(false)
  await hiding.evaluate((style) => (style as HTMLStyleElement).remove())
  // And it takes the mark away.
  await remove.click()
  await expect(viewer.locator('.inkEditor')).toHaveCount(0)
})

test('frames a dot made with the pen around the dot', async () => {
  await fs.writeFile(path.join(workspace, 'dot.pdf'), pdf(['Momentum']))
  await treeItem('dot.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="dot.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Momentum', { timeout: 10000 })
  await viewer.locator('.pdf-tool[data-tool="ink"]').click()
  // The page's canvas is the size of the layer over it that takes the pen.
  const sheet = viewer.locator('.page[data-page-number="1"]')
  await expect(sheet.locator('.annotationEditorLayer')).toBeVisible()
  const canvas = (await sheet.locator('.canvasWrapper').boundingBox())!
  const layer = (await sheet.locator('.annotationEditorLayer').boundingBox())!
  expect(Math.abs(canvas.width - layer.width)).toBeLessThan(1)
  expect(Math.abs(canvas.height - layer.height)).toBeLessThan(1)

  // A single click far down and right on the page, where any drift is largest.
  const box = (await sheet.boundingBox())!
  const at = { x: box.x + box.width * 0.8, y: box.y + Math.min(box.height * 0.8, 500) }
  await page.mouse.click(at.x, at.y)
  const mark = viewer.locator('.inkEditor')
  await expect(mark).toHaveCount(1)
  await viewer.locator('.pdf-tool[data-tool="select"]').click()
  await mark.click()
  await expect(mark).toHaveClass(/selectedEditor/)

  // The frame is centred on the click, and so is the dot drawn there.
  const frame = (await mark.boundingBox())!
  const dot = (await sheet.locator('svg.draw').last().boundingBox())!
  for (const [x, y] of [
    [frame.x + frame.width / 2, frame.y + frame.height / 2],
    [dot.x + dot.width / 2, dot.y + dot.height / 2]
  ]) {
    expect(Math.abs(x - at.x)).toBeLessThan(2)
    expect(Math.abs(y - at.y)).toBeLessThan(2)
  }
  await viewer.locator('.pdf-tool[data-tool="eraser"]').click()
  await page.mouse.click(at.x, at.y)
  await expect(mark).toHaveCount(0)
})

test('inverts the pages of a PDF from its toolbar, and by itself in the dark look', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'paper.pdf'), pdf(['Inverted']))
  await treeItem('notes').click()
  await treeItem('paper.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="notes/paper.pdf"]')
  await expect(viewer.locator('.canvasWrapper')).toHaveCount(1, { timeout: 10000 })
  const filter = () => viewer.locator('.canvasWrapper').evaluate((element) => getComputedStyle(element).filter)
  expect(await filter()).toBe('none')

  const invert = viewer.getByRole('button', { name: 'Invert colors' })
  await invert.click()
  await expect(invert).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(filter).toContain('invert(0.88)')
  // Only the picture of the page: the text layer and marks stay as they are.
  expect(await viewer.locator('.textLayer').evaluate((element) => getComputedStyle(element).filter)).toBe('none')
  await invert.click()
  await expect.poll(filter).toBe('none')

  // In the dark look with the setting on, it opens inverted; the button still switches it.
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', pdfInvertDark: true }))
  await expect(invert).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(filter).toContain('invert(0.88)')
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await expect(invert).toHaveAttribute('aria-pressed', 'false')
})
