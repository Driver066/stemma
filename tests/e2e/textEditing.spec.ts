import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('numbers ordinary text and previews, and updates the layout when the suffix changes', async () => {
  await fs.writeFile(path.join(workspace, 'plain.txt'), '{\n  "value": 42\n}')
  await treeItem('plain.txt').click()
  const plain = editor('plain.txt')
  await expect(plain.locator('.cm-lineNumbers')).toBeVisible()
  await expect(plain.locator('.cm-lineWrapping')).toBeVisible()
  await plain.locator('.cm-content').click()
  await page.keyboard.press(modifier + '+End')
  await page.keyboard.insertText(' ')

  await treeItem('plain.txt').focus()
  await page.keyboard.press('F2')
  const name = page.getByRole('textbox', { name: 'Name' })
  await name.fill('plain.json')
  await name.press('Enter')
  const json = editor('plain.json')
  await expect(json.locator('.cm-json-key')).toHaveText('"value"')
  await expect(json.locator('.cm-lineWrapping')).toHaveCount(0)
  await expect(page.locator('.status-bar')).toContainText('JSON')
  await json.locator('.cm-content').press(modifier + '+z')
  await expect(json.locator('.cm-line').last()).toHaveText('}')
  await treeItem('README.md').click()
  await expect(editor('README.md').locator('.cm-lineNumbers')).toHaveCount(0)
  await treeItem('plain.json').hover()
  await page.keyboard.down(modifier)
  const preview = page.locator('.link-preview')
  await expect(preview.locator('.cm-lineNumbers')).toBeVisible()
  await expect(preview.locator('.cm-json-key')).toHaveText('"value"')
  await expect(preview.locator('.text-format-json')).toHaveCount(0)
  await page.keyboard.up(modifier)
})

test('a source location from the status bar reveals that line from table view', async () => {
  await fs.writeFile(path.join(workspace, 'scores.csv'), 'name,score\nMia,42\n')
  await treeItem('scores.csv').click()
  const csv = editor('scores.csv')
  await expect(csv.locator('.delimited-table')).toBeVisible()
  await page.locator('.status-position').click()
  await page.locator('.command-prompt').waitFor()
  await page.keyboard.type('2:5')
  await page.keyboard.press('Enter')
  await expect(csv.locator('.cm-content')).toBeVisible()
  await expect(page.locator('.status-position')).toHaveText('Ln 2, Col 5')
  await expect(csv.locator('.cm-activeLineGutter').first()).toHaveText('2')
})
