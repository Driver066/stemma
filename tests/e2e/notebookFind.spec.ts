import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const file = 'find.ipynb'
const panel = () => editor(file)
const cell = (id: string) => panel().locator('.nb-cell[data-cell="' + id + '"]')
const content = (id: string) => cell(id).locator('.nb-editor > .cm-editor > .cm-scroller > .cm-content')
const bar = () => panel().getByRole('search')
const find = () => bar().getByRole('textbox').first()
const count = () => bar().locator('.find-count')
const button = (name: string) => bar().getByRole('button', { name, exact: true })
const outputs = () => bar().getByRole('checkbox', { name: 'Include outputs' })
const toggle = () => button('Show or hide replace')
const source = JSON.stringify({
  nbformat: 4, nbformat_minor: 5, metadata: {},
  cells: [
    { id: 'md', cell_type: 'markdown', source: ['## **speed** and speed'], metadata: {} },
    {
      id: 'code', cell_type: 'code', source: ['print(speed)'], metadata: { jupyter: { outputs_hidden: true } },
      execution_count: 2, outputs: [
        { output_type: 'stream', name: 'stdout', text: ['\x1b[32mspe\x1b[0med = 42'] },
        { output_type: 'display_data', data: { 'text/markdown': ['**speed**'] }, metadata: {} }
      ]
    },
    { id: 'raw', cell_type: 'raw', source: ['speed'], metadata: {} }
  ]
})

async function open(): Promise<void> {
  await fs.writeFile(path.join(workspace, file), source)
  await treeItem(file).click()
  await expect(content('raw')).toBeVisible()
}

async function search(id: string, text: string): Promise<void> {
  await cell(id).focus()
  await page.keyboard.press(modifier + '+f')
  await expect(find()).toBeFocused()
  await find().fill(text)
}

test('search visits source and outputs in order and restores the original folded state', async () => {
  await open()
  const stream = cell('code').locator('.nb-stream')
  await expect(stream).not.toBeVisible()
  // No mouse click in the notebook should be necessary after opening the file.
  await page.keyboard.press(modifier + '+f')
  await expect(find()).toBeFocused()
  await find().fill('speed')
  await expect(count()).toHaveText('1/2')
  await expect(bar().locator('.nb-find-place')).toHaveText('Cell 1 · Line 1')
  await expect.poll(() => page.evaluate(() => CSS.highlights.get('nb-find-current')?.size)).toBe(1)
  await button('Entire notebook').click()
  await expect(count()).toHaveText('1/4')
  await expect(toggle()).toHaveCount(0)
  await outputs().check()
  await expect(count()).toHaveText('1/6')
  await find().dispatchEvent('keydown', { key: 'Enter', isComposing: true, shiftKey: true })
  await expect(count()).toHaveText('1/6')
  await find().press('Shift+Enter')
  await expect(count()).toHaveText('6/6')
  await expect(cell('raw')).toHaveAttribute('data-selected', 'true')
  await find().press('Shift+Enter')
  await expect(cell('code').locator('.nb-text-markdown')).toBeVisible()
  await find().press('Shift+Enter')
  await expect(count()).toHaveText('4/6')
  await expect(stream).toBeVisible()
  await expect(bar().locator('.nb-find-place')).toHaveText('Cell 2 · Output 1')
  await find().press(modifier + '+f')
  await expect(find()).toHaveValue('speed')
  await expect(count()).toHaveText('4/6')
  await button('Current cell').click()
  await expect(count()).toHaveText('2/3')
  await expect(toggle()).toHaveCount(0)
  await find().press('Escape')
  await expect(cell('code')).toBeFocused()
  await expect(stream).not.toBeVisible()
  await page.keyboard.press(modifier + '+f')
  await expect(outputs()).not.toBeChecked()
  await expect(button('Current cell')).toHaveAttribute('aria-pressed', 'true')
  await expect(panel()).toHaveAttribute('data-kernel', 'off')
  expect(await readFile(file)).toBe(source)
})

test('hidden Markdown matches show source while view changes leave search active and respect read-only', async () => {
  await open()
  await search('md', '**')
  await expect(count()).toHaveText('1/2')
  await expect(bar().locator('.nb-find-snippet')).toContainText('**speed**')
  await find().press('Enter')
  await chooseFromNextMenu('Reading View')
  await page.locator('.mode-button').click()
  await expect(panel()).toHaveAttribute('data-mode', 'read')
  await expect(find()).toBeFocused()
  await expect(count()).toHaveText('2/2')
  await expect(toggle()).toHaveCount(0)
  await expect(cell('md').locator('.nb-markdown h2')).toBeVisible()
  await button('Entire notebook').click()
  await find().fill('42')
  await expect(count()).toHaveText('No results')
  await outputs().check()
  await expect(count()).toHaveText('1/1')
  await expect(cell('code').locator('.nb-stream')).toBeVisible()
  await find().press('Escape')
  await expect(cell('code')).toBeFocused()
  await expect(panel()).toHaveAttribute('data-kernel', 'off')
  expect(await readFile(file)).toBe(source)
})

test('regex replacement in displayed Markdown is undoable and never touches other cells', async () => {
  await open()
  await search('md', '(spe)(ed)')
  await button('Regular expression').click()
  await expect(count()).toHaveText('1/2')
  await toggle().click()
  await bar().getByRole('textbox', { name: 'Replace' }).fill('$1XXX')
  await button('Replace All').click()
  await expect(cell('md').locator('.nb-markdown h2')).toHaveText('speXXX and speXXX')
  await expect(content('code')).toContainText('print(speed)')
  await expect(content('raw')).toHaveText('speed')
  await find().press('Escape')
  await page.keyboard.press('Enter')
  await expect(content('md')).toBeFocused()
  await page.keyboard.press(modifier + '+z')
  await expect(content('md')).toContainText('speed')
  await expect(content('md')).not.toContainText('XXX')
})

test('a live edit is searchable before saving, and Escape restores the editor when there was no match', async () => {
  await open()
  await content('raw').focus()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' draft')
  await page.keyboard.press(modifier + '+f')
  await button('Entire notebook').click()
  await find().fill('print')
  await expect(cell('code')).toHaveAttribute('data-selected', 'true')
  await find().fill('print_no_such_text')
  await expect(count()).toHaveText('No results')
  await find().press('Escape')
  await expect(content('raw')).toBeFocused()
  await search('code', 'draft')
  await expect(count()).toHaveText('No results')
  await button('Entire notebook').click()
  await expect(count()).toHaveText('1/1')
  await expect(cell('raw')).toHaveAttribute('data-selected', 'true')
  await button('Current cell').click()
  await toggle().click()
  await bar().getByRole('textbox', { name: 'Replace' }).fill('revised')
  await button('Replace').click()
  await expect(content('raw')).toContainText('speed revised')
  await expect(panel()).toHaveAttribute('data-kernel', 'off')
})

test('a large notebook retains all sources, search targets and edit history across mount batches', async () => {
  const cells = Array.from({ length: 96 }, (_, i) => ({
    id: 'cell' + i, cell_type: 'code', metadata: {}, source: ['value_' + i + ' = 1'], execution_count: null, outputs: []
  }))
  await fs.writeFile(path.join(workspace, file), JSON.stringify({ nbformat: 4, nbformat_minor: 5, metadata: {}, cells }))
  await treeItem(file).click()
  await expect(content('cell0')).toBeVisible()
  await expect(cell('cell95').locator('.nb-editor')).toContainText('value_95')
  await search('cell0', 'value_95')
  await button('Entire notebook').click()
  await expect(count()).toHaveText('1/1')
  await expect(cell('cell95')).toHaveAttribute('data-selected', 'true')
  await expect(content('cell95')).toBeInViewport()
  await find().press('Escape')
  await content('cell95').click()
  await page.keyboard.press('End')
  await page.keyboard.type('23')
  await expect(content('cell95')).toHaveText('value_95 = 123')
  await expect(panel().locator('.nb-editor > .cm-editor')).toHaveCount(cells.length, { timeout: 15000 })
  await content('cell0').click()
  await content('cell95').click()
  await page.keyboard.press(modifier + '+z')
  await expect(content('cell95')).toHaveText('value_95 = 1')
})
