import { expect, test } from '@playwright/test'
import AdmZip from 'adm-zip'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('exports a current Markdown note with local pictures and the chosen page settings to Word', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'
  await fs.writeFile(path.join(workspace, 'graph.png'), Buffer.from(png, 'base64'))
  await fs.writeFile(path.join(workspace, 'essay.md'), '# 旧渡口\n\n![[graph.png|100x200]]\n\nA sentence^[Source].\n\n$$\\begin{pmatrix}1&0\\\\0&1\\end{pmatrix}$$\n\nLast line.')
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
  await dialog.getByRole('combobox', { name: 'Colors' }).selectOption('orchard')
  await dialog.locator('select[name=paperAppearance]').selectOption('light')
  await dialog.locator('select[name=pageSize]').selectOption('Letter')
  await dialog.locator('select[name=font]').selectOption('serif')
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Exported essay.docx.', { timeout: 15000 })
  const zip = new AdmZip(await fs.readFile(target))
  const body = zip.readAsText('word/document.xml')
  expect(zip.readAsText('word/styles.xml')).toContain('w:color w:val="415929"')
  expect(body).toContain('Unsaved.')
  expect(body).toContain('<w:background w:color="faf7ee"')
  expect(body).toContain('w:w="12240"')
  expect(body).toContain('<w:drawing>')
  expect(body.match(/<m:mr>/g)).toHaveLength(2)
  expect(body).not.toContain('pmatrix')
  expect(body).toContain('cx="952500" cy="1905000"')
  expect(zip.readAsText('word/footnotes.xml')).toContain('Source')
  expect(zip.getEntries().some((entry) => entry.entryName.endsWith('.png'))).toBe(true)
})

test('reviews substitutions on the current note and returns to their source lines', async () => {
  const note = 'proof.md'
  await fs.writeFile(path.join(workspace, note), '# Proof\n\nText\n\n![graph](absent.png)\n\n$\\invalid{x}$')
  await treeItem(note).click()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'export-word'))
  const dialog = page.locator('.word-dialog')
  await expect(dialog.locator('header')).toContainText(note)
  await expect(dialog.getByRole('button', { name: /Line 7.*LaTeX/ })).toBeVisible()
  await dialog.getByRole('button', { name: /Line 5.*Image unavailable/ }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.status-bar')).toContainText('Ln 5, Col 1')
})
