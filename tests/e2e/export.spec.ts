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

test('says that only notes can be exported', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await menuCommand('export-pdf')
  await expect(page.locator('.app-notice')).toContainText('Only notes can be exported')
})
