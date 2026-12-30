import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const cell = (id: string) => page.locator(`.nb-cell[data-cell="${id}"]`)
const first = () => cell('first')
const code = {
  cell_type: 'code', execution_count: 1, metadata: { keep: true }, id: 'second', source: ['print(1)'],
  outputs: [{ output_type: 'display_data', metadata: {}, data: { 'text/markdown': ['- [ ] from kernel\n', '\n', '[[Other]] [Other](Other.md)'] } }]
}

async function open(source: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'Other.md'), '# Other')
  await fs.writeFile(path.join(workspace, 'lab.ipynb'), JSON.stringify({
    cells: [
      { cell_type: 'markdown', metadata: { keep: 2 }, id: 'first', source },
      code,
      { cell_type: 'markdown', metadata: {}, id: 'third', source: '# Later\n\nAn answer' }
    ],
    nbformat: 4, nbformat_minor: 5, metadata: { tag: 42 }
  }))
  await treeItem('lab.ipynb').click()
  await expect(first().locator('.nb-markdown')).toBeVisible()
}

async function saved(): Promise<string> {
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 8000 })
  const book = JSON.parse((await readFile('lab.ipynb'))!)
  expect(book.metadata).toEqual({ tag: 42 })
  expect(book.cells[1]).toEqual(code)
  expect(book.cells[0].metadata).toEqual({ keep: 2 })
  return book.cells[0].source.join('')
}

test('enters the pressed paragraph and recovers its selection and undo after rendering', async () => {
  const source = '# Top\n\nRepeated words\n\nRepeated words'
  await open(source)
  await first().getByText('Repeated words').last().dblclick({ position: { x: 28, y: 10 } })
  await expect(first().locator('.cm-content')).toBeFocused()
  await page.keyboard.press(modifier === 'Meta' ? 'Meta+ArrowRight' : 'End')
  await page.keyboard.insertText(' changed')
  await expect(first().locator('.cm-line').last()).toHaveText('Repeated words changed')
  await page.keyboard.press(modifier === 'Meta' ? 'Meta+Shift+ArrowLeft' : 'Shift+Home')
  await page.keyboard.press('Escape')
  await expect(first().locator('.nb-markdown')).toContainText('changed')
  await page.keyboard.press('Enter')
  await expect(first().locator('.cm-content')).toBeFocused()
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('Repeated words changed')
  await page.keyboard.press(`${modifier}+z`)
  await expect(first().locator('.cm-content')).not.toContainText('changed')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(first().locator('.nb-markdown')).toBeVisible()
  expect(await saved()).toBe(source)
})

test('only authored Markdown can edit tasks or follow workspace links', async () => {
  const source = '---\ntags: work\n---\n%%a\ncomment%%\n- [ ] one\n- [ ] two\n\n[[Other|wiki]] [file](Other.md) [next](#Later)'
  await open(source)
  const output = cell('second').locator('.nb-output')
  await expect(output.getByRole('checkbox')).toBeDisabled()
  await expect(output.locator('[data-wiki-target]')).toHaveCount(0)
  await output.locator('a').click()
  await expect(page.locator('.editor-panel[data-path="Other.md"]')).toHaveCount(0)
  const box = first().getByRole('checkbox', { name: 'two' })
  await box.press('Space')
  await expect(box).toBeChecked()
  await expect(box).toBeFocused()
  expect(await saved()).toBe(source.replace('[ ] two', '[x] two'))
  await first().getByText('next').click()
  await expect(cell('third').locator('.cm-content')).toBeFocused()
  await first().getByText('wiki').click({ modifiers: [modifier] })
  await expect(page.locator('.editor-panel[data-path="Other.md"]')).toBeVisible()
  await treeItem('lab.ipynb').click()
  await first().getByText('file').click()
  await expect(page.locator('.editor-panel[data-path="Other.md"]')).toBeVisible()
})

test('inserts from the format bar and formula library only into an editing Markdown cell', async () => {
  await open('Result')
  await first().getByText('Result').dblclick()
  await page.keyboard.press(`${modifier}+a`)
  const bold = page.locator('.notebook-panel .format-bar').getByRole('button', { name: 'Bold', exact: true })
  await bold.click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' = ')
  await showPanel('formulas')
  const library = page.locator('.formula-panel')
  await library.getByRole('searchbox').fill('kinetic energy')
  const insert = library.locator('[data-formula="physics-1/kinetic-energy"] .formula-insert')
  await insert.click()
  await expect(first().locator('.cm-content')).toBeFocused()
  const text = '**Result** = $K = \\frac{1}{2} m v^{2}$'
  expect(await saved()).toBe(text)
  await page.keyboard.press('Shift+Enter')
  await expect(cell('second')).toBeFocused()
  await expect(bold).toHaveCount(0)
  await cell('second').locator('.cm-content').click()
  await insert.click()
  await expect(library.locator('.formula-notice')).toBeVisible()
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toContain('K = ')
  expect(await saved()).toBe(text)
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})

test('clicking a rendered table goes to its source cell and Shift+Enter keeps its notebook meaning', async () => {
  await open('Data\n\n| Speed | Energy |\n| --- | --- |\n| 2 | 4 |\n| 4 | 16 |')
  await first().locator('td').last().click()
  await expect(first().locator('.cm-table-cell-active .cm-content')).toBeFocused()
  // A pointer press now places a caret. Explicitly select the value to replace.
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('17')
  await page.keyboard.press('Shift+Enter')
  await expect(first().locator('td').last()).toHaveText('17')
  await expect(cell('second')).toBeFocused()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
  expect(await saved()).toContain('17')
})
