import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function write(name: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), text)
}

const jump = () => page.keyboard.press(`${modifier}+Shift+Backspace`)
const marker = () => page.locator('.cm-edit-destination:visible')

test('skips reading and scratch work, returning to saved edits across files in one press each', async () => {
  test.slow()
  await write('Work.md', 'Before\n\nAfter\n')
  await write('Notes.md', 'Text\n')
  await write('Read.md', 'Reference\n')
  await treeItem('Work.md').click()
  await editor('Work.md').getByText('Before', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.type('123')
  await editor('Work.md').getByText('After', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.type('456')
  await treeItem('Notes.md').click()
  await editor('Notes.md').getByText('Text', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.type('789')
  await treeItem('Read.md').click()
  await editor('Read.md').getByText('Reference', { exact: true }).click()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'show-draft-markdown'))
  const draft = page.locator('.draft-markdown .cm-content')
  await draft.click()
  await page.keyboard.type('scratch')
  await jump()
  await expect(marker()).toHaveText('Text789')
  await expect(draft).toContainText('scratch')
  await jump()
  await expect(marker()).toHaveText('After456')
  await jump()
  await expect(marker()).toHaveText('Before123')
  await expect(marker()).toHaveCount(0)
  await page.keyboard.type('!')
  await expect.poll(() => readFile('Work.md')).toBe('Before123!\n\nAfter456\n')
  expect(await readFile('Notes.md')).toBe('Text789\n')
  expect(await readFile('Read.md')).toBe('Reference\n')
})

test('right-click works even with no Back history and recovers a line after scrolling', async () => {
  const text = Array.from({ length: 120 }, (_, i) => 'Record ' + i).join('\n\n')
  await write('Long.md', text)
  await treeItem('Long.md').click()
  const scroller = editor('Long.md').locator('.cm-scroller')
  await scroller.evaluate((el) => { el.scrollTop = el.scrollHeight })
  await editor('Long.md').getByText('Record 118', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.type('x')
  await expect(editor('Long.md').getByText('Record 118x')).toBeInViewport()
  await scroller.evaluate((el) => { el.scrollTop = 0 })
  await expect(editor('Long.md').getByText('Record 1', { exact: true })).toBeInViewport()
  const back = page.locator('.nav-back')
  await expect(back).toBeDisabled()
  await chooseFromNextMenu('Go to Last Edit')
  await back.click({ button: 'right', force: true })
  await expect(marker()).toHaveText('Record 118x')
  await expect(marker()).toBeInViewport()
})

test('the command palette accepts both Chinese names for the same command', async () => {
  await app.close()
  await launch('zh-CN')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'command-palette'))
  const palette = page.getByRole('dialog', { name: /命令面板/ })
  for (const query of ['上次编辑', '回到落笔处']) {
    await palette.getByRole('combobox').fill(query)
    await expect(palette.getByRole('option').first()).toContainText('回到上次编辑处')
  }
})

test('reopens a renamed notebook at the edited cell and skips a deleted file', async () => {
  const cells = ['one', 'two'].map((id) => ({
    cell_type: 'code', id, metadata: {}, source: [id], outputs: [], execution_count: null
  }))
  await write('Cells.ipynb', JSON.stringify({ cells, metadata: {}, nbformat: 4, nbformat_minor: 5 }))
  await write('Temp.txt', 'discard')
  await treeItem('Cells.ipynb').click()
  const cell = page.locator('.nb-cell[data-cell="two"]')
  await cell.locator('.cm-line').click()
  await page.keyboard.press('End')
  await page.keyboard.type('2')
  await chooseFromNextMenu('Rename')
  await treeItem('Cells.ipynb').click({ button: 'right' })
  const name = page.getByRole('textbox', { name: 'Name' })
  await name.fill('Changed.ipynb')
  await name.press('Enter')
  await expect(treeItem('Changed.ipynb')).toBeVisible()
  await treeItem('Temp.txt').click()
  await editor('Temp.txt').locator('.cm-line').first().click()
  await page.keyboard.type('x')
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await fs.unlink(path.join(workspace, 'Temp.txt'))
  await jump()
  await expect(marker()).toHaveText('two2')
  await expect(cell.locator('.cm-content')).toBeFocused()
  await expect(page.locator('.dv-tab')).toHaveText('Changed.ipynb')
})
