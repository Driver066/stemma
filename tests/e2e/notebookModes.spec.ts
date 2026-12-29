import { test, expect, type Locator } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const file = 'view.ipynb'
const panel = () => editor(file)
const cell = (id: string) => panel().locator(`[data-cell="${id}"]`)
const content = (id: string) => cell(id).locator('.nb-editor > .cm-editor > .cm-scroller > .cm-content')
const source = JSON.stringify({
  nbformat: 4, nbformat_minor: 5, metadata: {},
  cells: [
    { id: 'first', cell_type: 'markdown', source: ['## **Speed**\n', '\n', 'Edit this line'], metadata: {} },
    { id: 'second', cell_type: 'markdown', source: ['## Results\n', '\n', '- [ ] Done'], metadata: {} },
    { id: 'code', cell_type: 'code', source: ['print(4)'], metadata: {}, execution_count: 3,
      outputs: [{ output_type: 'stream', name: 'stdout', text: ['4\n'] }] },
    { id: 'raw', cell_type: 'raw', source: ['Raw data'], metadata: {} }
  ]
})

async function open(): Promise<void> {
  await fs.writeFile(path.join(workspace, file), source)
  await treeItem(file).click()
  await expect(content('code')).toBeVisible()
}

async function view(name: string, mode: string): Promise<void> {
  await chooseFromNextMenu(name)
  await page.locator('.mode-button').click()
  await expect(panel()).toHaveAttribute('data-mode', mode)
}

test('Live Preview edits in place and releases the previous cell when switching cells', async () => {
  await page.evaluate(() => window.stemma.settings.update({ noteWidth: 40, colorTheme: 'orchard', themeHeadings: true, formatBar: true }))
  await open()
  const paragraph = cell('first').locator('.nb-markdown p')
  const heading = cell('first').locator('.nb-markdown h2')
  const editors = panel().locator('.nb-cell[data-type="markdown"] .nb-editor')
  const left = (element: Locator) => element.evaluate((el) => {
    const range = document.createRange()
    range.selectNodeContents(el)
    return range.getBoundingClientRect().left
  })
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const x = await left(paragraph)
  const titleX = await left(heading)
  const width = () => cell('code').evaluate((el) => el.getBoundingClientRect().width)
  const before = await width()
  await paragraph.click()
  await expect(content('first')).toBeFocused()
  await expect(content('first')).not.toContainText('##')
  const lines = content('first').locator('.cm-line')
  expect(Math.abs(await left(lines.last()) - x)).toBeLessThan(1)
  expect(Math.abs(await left(lines.first()) - titleX)).toBeLessThan(1)
  expect(await width()).toBe(before)
  await page.keyboard.press('End')
  await page.keyboard.insertText('!')
  await page.keyboard.press('Shift+ArrowLeft')

  const second = cell('second').locator('.nb-markdown h2')
  await second.hover()
  await expect(panel().locator('.nb-cell-tools:visible')).toHaveCount(1)
  await second.click()
  await expect(content('second')).toBeFocused()
  await expect(content('second')).toContainText('## Results')
  await expect(editors).toHaveCount(1)
  await expect(heading).toHaveText('Speed')
  await expect(paragraph).toHaveText('Edit this line!')
  expect(await left(paragraph)).toBe(x)
  await content('code').click()
  await expect(content('code')).toBeFocused()
  await expect(second).toHaveText('Results')
  await expect(editors).toHaveCount(0)
  expect(await width()).toBe(before)

  // Returning by keyboard restores the selection, and undo still spans visits.
  await cell('first').locator('.nb-gutter').click()
  await page.keyboard.press('Enter')
  await expect(content('first')).toBeFocused()
  await page.keyboard.insertText('?')
  await expect(content('first')).toContainText('line?')
  await page.keyboard.press(`${modifier}+z`)
  await expect(content('first')).toContainText('line!')
  await page.keyboard.press(`${modifier}+z`)
  await expect(content('first')).not.toContainText('line!')
  await expect(panel()).toHaveAttribute('data-kernel', 'off')
})

test('a shrinking Markdown preview cannot move the next click off a task or heading', async () => {
  await open()
  const first = cell('first')
  await first.locator('.nb-markdown p').click()
  await expect(content('first')).toBeFocused()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('## Tight\nNo blank line\n\n%%\nHidden\nnotes\n%%')
  const task = cell('second').getByRole('checkbox')
  await task.click()
  await expect(task).toBeChecked()
  await expect(first.locator('.nb-markdown p')).toHaveCSS('margin-top', '0px')
  await expect(first.locator('.nb-markdown')).not.toContainText('Hidden')
  await first.locator('.nb-markdown p').click()
  await expect(content('first')).toContainText('Hidden')
  await cell('second').locator('.nb-markdown h2').click()
  await expect(content('second')).toBeFocused()
  await expect(content('second')).toContainText('## Results')
  await expect(panel()).toHaveAttribute('data-kernel', 'off')
})

test('single-click edits Markdown and all cells follow the view without losing history or changing the kernel', async () => {
  await open()
  await expect(panel()).toHaveAttribute('data-mode', 'live')
  await cell('first').locator('.nb-markdown p').click()
  await expect(content('first')).toBeFocused()
  await expect(content('first')).not.toContainText('**Speed**')
  await page.keyboard.press('End')
  await page.keyboard.insertText('!')
  await page.keyboard.press('Shift+ArrowLeft')
  await view('Live Preview with Markers', 'live-marks')
  await expect(content('first')).toContainText('**Speed**')
  await expect(content('second')).toBeVisible()
  await view('Source with Highlighting', 'source-highlight')
  await expect(content('first')).toContainText('## **Speed**')
  await expect(content('second')).toContainText('- [ ] Done')
  await view('Plain Source', 'source')
  await content('first').focus()
  await page.keyboard.press('Escape')
  await expect(cell('first')).toBeFocused()
  await expect(content('first')).toContainText('## **Speed**')
  await page.keyboard.press('Enter')
  await expect(content('first')).toBeFocused()
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(cell('first')).toBeFocused()
  await expect(content('first')).toContainText('line!')
  await page.keyboard.press('Enter')
  await view('Reading View', 'read')
  await expect(cell('first').locator('h2')).toHaveText('Speed')
  await expect(cell('first').locator('p')).toHaveText('Edit this line!')
  await view('Live Preview', 'live')
  await expect(content('first')).toBeFocused()
  // Typing must replace the previous selection, including after the rendered view.
  await page.keyboard.insertText('?')
  await expect(content('first')).toContainText('line?')
  await page.keyboard.press(`${modifier}+z`)
  await expect(content('first')).toContainText('line!')
  await page.keyboard.press(`${modifier}+z`)
  await expect(content('first')).not.toContainText('line!')
  await expect(panel()).toHaveAttribute('data-kernel', 'off')
  await expect(cell('code').locator('.nb-stream')).toHaveText('4')
  await expect(cell('code').locator('.nb-count')).toContainText('3')
})

test('all read-only views lock source, structure, checkboxes, outputs and kernel actions', async () => {
  await open()
  await view('Reading View', 'read')
  await expect(cell('second').getByRole('checkbox')).toBeDisabled()
  await cell('first').locator('.nb-markdown p').dblclick()
  await expect(content('first')).toHaveCount(0)
  await expect(panel().locator('.nb-cell-tools')).toHaveCount(0)
  await expect(panel().locator('.nb-toolbar button').first()).toBeDisabled()
  await expect(panel().locator('.nb-run')).toBeDisabled()
  for (const [label, mode] of [['Reading View', 'read'], ['Read-Only Source with Highlighting', 'read-source-highlight'], ['Read-Only Plain Source', 'read-source']]) {
    if (mode !== 'read') {
      await view(label, mode)
      await expect(content('first')).toContainText('## **Speed**')
    }
    await expect(panel().locator('.nb-editor [contenteditable=true]')).toHaveCount(0)
    await content('code').click()
    for (const key of ['x', 'Control+Shift+Minus', 'Shift+Enter', 'Alt+Enter', `${modifier}+Enter`, 'Escape']) await page.keyboard.press(key)
    await cell('code').focus()
    for (const key of ['d', 'd', 'a', 'b', 'm', '0', '0', 'ArrowDown']) await page.keyboard.press(key)
    await expect(cell('raw')).toBeFocused()
    await app.evaluate(({ BrowserWindow }) => {
      for (const command of ['run', 'lang:nb:clear-all', 'lang:nb:delete', 'lang:nb:restart-run-all']) {
        BrowserWindow.getAllWindows()[0].webContents.send('menu:command', command)
      }
    })
    await expect(panel().locator('.nb-cell')).toHaveCount(4)
    await expect(cell('code').locator('.nb-stream')).toHaveText('4')
    await expect(content('code')).toHaveText('print(4)')
    await expect(panel()).toHaveAttribute('data-kernel', 'off')
    await expect(panel()).toHaveAttribute('data-save-state', 'saved')
  }
  expect(await readFile(file)).toBe(source)
  await view('Plain Source', 'source')
  await expect(content('code')).toHaveAttribute('contenteditable', 'true')
  await cell('code').focus()
  await page.keyboard.press('b')
  await expect(panel().locator('.nb-cell')).toHaveCount(5)
})

test('a notebook view override expires on close and does not change the note default', async () => {
  await page.evaluate(() => window.stemma.settings.update({ notebookMode: 'read-source', editingMode: 'live-marks' }))
  await open()
  await expect(panel()).toHaveAttribute('data-mode', 'read-source')
  await view('Live Preview', 'live')
  await treeItem('README.md').click({ modifiers: [modifier] })
  await expect(editor('README.md')).toHaveAttribute('data-mode', 'live-marks')
  await page.getByRole('tab', { name: file }).click()
  await expect(panel()).toHaveAttribute('data-mode', 'live')
  await page.locator('.dv-tab', { hasText: file }).locator('.editor-tab-close').click()
  await expect(panel()).toHaveCount(0)
  await treeItem(file).click()
  await expect(panel()).toHaveAttribute('data-mode', 'read-source')
})

test('replacing a tab never transfers a notebook view to a note or vice versa', async () => {
  await open()
  await view('Reading View', 'read')
  await treeItem('README.md').click()
  await expect(editor('README.md')).toHaveAttribute('data-mode', 'live')
  await expect(panel()).toHaveCount(0)
  await chooseFromNextMenu('Plain Source')
  await page.locator('.mode-button').click()
  await expect(editor('README.md')).toHaveAttribute('data-mode', 'source')
  await treeItem(file).click()
  await expect(panel()).toHaveAttribute('data-mode', 'live')
})
