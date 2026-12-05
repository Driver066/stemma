import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

/** A PDF with one line of text on each page, in a standard font that is not embedded. */
function pdf(pages: string[]): Buffer {
  const objects: string[] = []
  const add = (body: string): number => objects.push(body)
  add('<< /Type /Catalog /Pages 2 0 R >>')
  add('') // the page list, filled in below
  add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
  const kids: number[] = []
  for (const text of pages) {
    const stream = `BT /F1 24 Tf 72 700 Td (${text}) Tj ET`
    const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`)
    kids.push(
      add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R >> >> /Contents ${content} 0 R >>`)
    )
  }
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
  await treeItem('notes').click()
  await treeItem('mechanics.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="notes/mechanics.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(3)
  await expect(viewer.locator('.pdf-page')).toHaveText('Page 1 of 3')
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
  await treeItem('hw1.md').click()
  const tab = page.locator('.dv-tab', { hasText: 'hw1.md' })
  const group = page.locator('.dv-groupview').first()
  const box = (await group.boundingBox())!
  await tab.dragTo(group, { targetPosition: { x: box.width - 20, y: box.height / 2 } })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(viewer).toBeVisible()
  await expect(editor('notes/hw1.md')).toBeVisible()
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
