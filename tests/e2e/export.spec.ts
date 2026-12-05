import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

/** Makes the next save dialog answer with `file`, since native dialogs cannot be clicked from a test. */
async function saveNextAs(file: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async () => {
      dialog.showSaveDialog = original
      return { canceled: false, filePath: chosen }
    }) as typeof dialog.showSaveDialog
  }, file)
}

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

test('exports the open note to a PDF as it reads', async () => {
  await fs.writeFile(path.join(workspace, 'graph.png'), Buffer.from(PNG, 'base64'))
  await fs.writeFile(
    path.join(workspace, 'notes', 'hw1.md'),
    '# Problem 1\n\nNewton: $F = ma$\n\n> [!theorem] Work and energy\n> $$W = \\Delta K$$\n\n![[graph.png]]\n'
  )
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' unsaved')

  const target = path.join(workspace, 'hw1.pdf')
  await saveNextAs(target)
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('1 page', { timeout: 30000 })
  await expect(dialog.locator('.pdf-export-pages canvas')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.app-toast')).toHaveText('Exported hw1.pdf.', { timeout: 30000 })
  const data = await fs.readFile(target)
  expect(data.subarray(0, 5).toString()).toBe('%PDF-')

  // Opened in Stemma, the PDF has the note's text, including the edit not yet saved.
  await treeItem('hw1.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="hw1.pdf"]')
  const text = viewer.locator('.textLayer').first()
  await expect(text).toContainText('Problem 1', { timeout: 15000 })
  await expect(text).toContainText('Work and energy')
  await expect(text).toContainText('unsaved')
  // The pages carry numbers.
  await expect(text).toContainText('1 / 1')
})

/** The size of each page of a PDF, in points, from its page boxes. */
function pageSizes(data: Buffer): [number, number][] {
  return [...data.toString('latin1').matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((match) => [
    Math.round(Number(match[1])),
    Math.round(Number(match[2]))
  ])
}

test('lays the PDF out with the choices of the dialog and remembers them', async () => {
  await fs.writeFile(
    path.join(workspace, 'notes', 'long.md'),
    '---\ncourse: Mechanics\n---\n# Part A\n\nfirst\n\n# Part B\n\nsecond\n\n\\newpage\n\nthird\n'
  )
  await treeItem('notes').click()
  await treeItem('long.md').click()
  await editor('notes/long.md').locator('.cm-content').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  const status = dialog.locator('.pdf-export-preview-status')
  // The title, then both parts and the text after \newpage: two pages.
  await expect(status).toHaveText('2 pages', { timeout: 30000 })

  await dialog.locator('select[name="pageSize"]').selectOption('Letter')
  await dialog.getByText('Landscape', { exact: true }).click()
  await dialog.locator('select[name="pageBreak"]').selectOption('h1')
  await dialog.getByLabel('Properties (front matter) under the title').check()
  await dialog.locator('input[name="footer"]').fill('{title}||{page}')
  // Part A, Part B and the page after \newpage.
  await expect(status).toHaveText('3 pages', { timeout: 30000 })

  const target = path.join(workspace, 'long.pdf')
  await saveNextAs(target)
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Exported long.pdf.', { timeout: 30000 })
  const data = await fs.readFile(target)
  expect(pageSizes(data)).toEqual([
    [792, 612],
    [792, 612],
    [792, 612]
  ])
  // Bookmarks from the headings.
  expect(data.toString('latin1')).toContain('/Outlines')

  await treeItem('long.pdf').click()
  const text = page.locator('.pdf-panel[data-path="long.pdf"] .textLayer').first()
  await expect(text).toContainText('Mechanics', { timeout: 15000 })
  await expect(text).toContainText('long')

  // The dialog opens with the choices used last.
  await treeItem('long.md').click()
  await editor('notes/long.md').locator('.cm-content').click()
  await menuCommand('export-pdf')
  await expect(dialog.locator('select[name="pageSize"]')).toHaveValue('Letter')
  await expect(dialog.locator('input[name="footer"]')).toHaveValue('{title}||{page}')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('says that only notes can be exported', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await menuCommand('export-pdf')
  await expect(page.locator('.app-notice')).toContainText('Only notes can be exported')
})
