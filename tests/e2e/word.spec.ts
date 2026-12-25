import { expect, test } from '@playwright/test'
import AdmZip from 'adm-zip'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('exports a current Markdown note with local pictures and the chosen page settings to Word', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'
  await fs.writeFile(path.join(workspace, 'graph.png'), Buffer.from(png, 'base64'))
  await fs.writeFile(path.join(workspace, 'essay.md'), '# 旧渡口\n\n![[graph.png|100x200]]\n\nA sentence^[Source].\n\nLast line.')
  await treeItem('essay.md').click()
  await editor('essay.md').getByText('Last line.').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Unsaved.')
  const target = path.join(workspace, 'essay.docx')
  await app.evaluate(({ dialog, BrowserWindow }, target) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async () => {
      dialog.showSaveDialog = original
      return { filePath: target, canceled: false }
    }) as typeof dialog.showSaveDialog
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'export-word')
  }, target)
  const dialog = page.getByRole('dialog', { name: 'Export Word document' })
  await dialog.locator('select[name=pageSize]').selectOption('Letter')
  await dialog.locator('select[name=font]').selectOption('serif')
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Exported essay.docx.', { timeout: 15000 })
  const zip = new AdmZip(await fs.readFile(target))
  const body = zip.readAsText('word/document.xml')
  expect(body).toContain('Unsaved.')
  expect(body).toContain('w:w="12240"')
  expect(body).toContain('<w:drawing>')
  expect(body).toContain('cx="952500" cy="1905000"')
  expect(zip.readAsText('word/footnotes.xml')).toContain('Source')
  expect(zip.getEntries().some((entry) => entry.entryName.endsWith('.png'))).toBe(true)
})
