import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

/** A link on a page of a test PDF: to another page, counted from 0, or to a web address. */
type PdfLink = { rect: [number, number, number, number]; page: number } | { rect: [number, number, number, number]; uri: string }

/** A PDF with one line of text on each page, in a standard font that is not embedded. */
function pdf(pages: string[], links: PdfLink[][] = []): Buffer {
  const objects: string[] = []
  const add = (body: string): number => objects.push(body)
  add('<< /Type /Catalog /Pages 2 0 R >>')
  add('') // the page list, filled in below
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const kids: number[] = []
  // Pages come after their contents, so each page's number is known ahead.
  const pageNumbers = pages.map((_, index) => 4 + index * 2 + 1)
  pages.forEach((text, index) => {
    const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    const annots = (links[index] ?? [])
      .map((link) => {
        const target = 'uri' in link ? `/A << /S /URI /URI (${link.uri}) >>` : `/Dest [${pageNumbers[link.page]} 0 R /XYZ 0 792 null]`
        return `<< /Type /Annot /Subtype /Link /Rect [${link.rect.join(' ')}] /Border [0 0 1] ${target} >>`
      })
      .join(' ')
    kids.push(
      add(
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R${annots ? ` /Annots [${annots}]` : ''} >>`
      )
    )
  })
  objects[1] = `<< /Type /Pages /Kids [${kids.map((kid) => `${kid} 0 R`).join(' ')}] /Count ${kids.length} >>`
  let out = '%PDF-1.4\n'
  const offsets: number[] = []
  objects.forEach((body, index) => {
    offsets.push(out.length)
    out += `${index + 1} 0 obj\n${body}\nendobj\n`
  })
  const xref = out.length
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
  for (const offset of offsets) out += `${String(offset).padStart(10, '0')} 00000 n \n`
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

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
  // Strokes join into one mark once drawing pauses.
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
  await expect(viewer.locator('.pdf-tool[data-tool="ink"]')).toHaveAttribute('aria-pressed', 'false')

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

  // Closed at once, before the pause that ends the stroke and the save after it.
  const windowClosed = page.waitForEvent('close')
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())
    .catch(() => undefined)
  await windowClosed
  expect(/\/Subtype\s*\/Ink/.test((await fs.readFile(file)).toString('latin1'))).toBe(true)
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
