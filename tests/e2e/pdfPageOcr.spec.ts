import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { PDFDocument, degrees, rgb } from 'pdf-lib'
import { app, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('reads all pixels of the current page on both selectable and scanned PDFs, at any zoom', async () => {
  test.setTimeout(60_000)
  const document = await PDFDocument.create()
  const native = document.addPage([400, 600])
  native.drawText('Visible heading', { x: 10, y: 550, size: 20 })
  native.drawText('Wrong hidden layer', { x: 10, y: 300, opacity: 0 })
  // This mark is below the visible viewport at high zoom.
  native.drawRectangle({ x: 380, y: 0, width: 20, height: 20, color: rgb(0, 0, 0) })
  const image = await document.embedPng(await page.evaluate(() => {
    const canvas = window.document.createElement('canvas')
    canvas.width = 300
    canvas.height = 480
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 300, 480)
    context.fillStyle = '#000'
    context.font = '28px serif'
    context.fillText('Scanned page', 20, 60)
    return canvas.toDataURL()
  }))
  const scan = document.addPage([300, 480])
  scan.setRotation(degrees(90))
  scan.drawImage(image, { x: 0, y: 0, width: 300, height: 480 })
  const original = Buffer.from(await document.save())
  const file = path.join(workspace, 'pages.pdf')
  await fs.writeFile(file, original)
  // Only replace the model. The viewer must render the entire page into the actual input PNG.
  await app.evaluate(({ ipcMain, nativeImage }) => {
    ipcMain.removeHandler('formulas:recognize')
    ipcMain.handle('formulas:recognize', (_, bytes: Uint8Array, mode: string) => {
      const png = nativeImage.createFromBuffer(Buffer.from(bytes))
      const { width, height } = png.getSize()
      const pixel = png.crop({ x: width - 30, y: height - 30, width: 1, height: 1 }).toBitmap()
      const corner = pixel[0] < 20 ? 'ink' : 'paper'
      return { ok: true, text: [mode, width, height, corner].join(' '), engine: 'rapidocr', seconds: 0 }
    })
  })
  await treeItem('pages.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="pages.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Visible heading', { timeout: 15000 })
  const read = viewer.getByRole('button', { name: 'Read whole page' })
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  const result = dialog.getByRole('textbox', { name: /Plain text/ })
  await viewer.getByRole('button', { name: 'Zoom in' }).click()
  await viewer.getByRole('button', { name: 'Read selection' }).click()
  await expect(viewer.locator('.pdf-region-picker')).toBeVisible()
  await read.click()
  await expect(viewer.locator('.pdf-region-picker')).toBeHidden()
  // The dialog opens before the full-page PNG is decoded and padded.
  // Wait for each page's own preview before checking the model's answer.
  const preview = dialog.locator('.ocr-picture img')
  await expect(preview).toHaveJSProperty('naturalWidth', 1224, { timeout: 15_000 })
  await expect(result).toHaveValue('text 1224 1824 ink')
  await expect.poll(() => dialog.locator('.ocr-picture').evaluate(node => node.scrollHeight - node.clientHeight)).toBe(0)
  await dialog.getByRole('button', { name: 'Enlarge the image to check the text' }).click()
  await expect.poll(() => preview.evaluate(node => node.clientHeight)).toBe(1824)
  await dialog.getByRole('button', { name: 'Fit the image to the preview' }).click()
  await expect.poll(() => preview.evaluate(node => node.clientHeight)).toBeLessThanOrEqual(200)
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  const field = viewer.locator('.pdf-page-input')
  await field.fill('2')
  await field.press('Enter')
  await expect(field).toHaveValue('2')
  await read.click()
  await expect(preview).toHaveJSProperty('naturalWidth', 1464, { timeout: 15_000 })
  await expect(result).toHaveValue('text 1464 924 paper')
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(await fs.readFile(file)).toEqual(original)
})
