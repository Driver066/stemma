import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const file = 'lab.ipynb'
const cell = (id = 'lesson') => page.locator(`.nb-cell[data-cell="${id}"]`)
const content = () => cell().locator('.nb-editor > .cm-editor > .cm-scroller > .cm-content')
const saved = async (): Promise<string> => JSON.parse((await readFile(file))!).cells[0].source.join('')

async function open(source: string): Promise<void> {
  const cells = [
    { cell_type: 'markdown', id: 'lesson', metadata: {}, source: [source] },
    { cell_type: 'markdown', id: 'next', metadata: {}, source: ['## Measurements\n', 'distance'] },
    { cell_type: 'code', id: 'code', metadata: {}, source: ['print(7)'], execution_count: null, outputs: [] }
  ]
  await fs.writeFile(path.join(workspace, file), JSON.stringify({ cells, metadata: {}, nbformat: 4, nbformat_minor: 5 }))
  await treeItem(file).click()
  await expect(cell().locator('.nb-markdown')).toBeVisible()
}

async function editLast(): Promise<void> {
  await cell().locator('.nb-markdown p').last().dblclick()
  await expect(content()).toBeFocused()
  // Focus is synchronous. The note language, line wrapping and completion
  // sources are installed together by the subsequent Markdown configuration.
  await expect(content()).toHaveClass(/\bcm-lineWrapping\b/)
  await page.keyboard.press('End')
}

test('Markdown uses the note style while editing and offers formatting and a temporary source view', async () => {
  await page.evaluate(() => window.stemma.settings.update({ editingMode: 'read' }))
  await open('**Result**\n\n> [!tip] Check\n> Check the units.\n\ndistance')
  await editLast()
  await expect(content().locator('.cm-callout-title')).toBeVisible()
  await expect(content()).not.toContainText('**Result**')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press(`${modifier}+b`)
  await expect.poll(saved).toContain('**distance**')
  await page.keyboard.press(`${modifier}+b`)
  await page.keyboard.press(`${modifier}+i`)
  await expect.poll(saved).toContain('\n*distance*')
  const line = content().locator('.cm-line').last()
  await chooseFromNextMenu('Editing Mode for This Cell', 'Plain Source')
  await line.click({ button: 'right' })
  await expect(content()).toContainText('**Result**')
  await expect(content()).toContainText('> [!tip]')
  await chooseFromNextMenu('Paragraph', 'Heading 2')
  await line.click({ button: 'right' })
  await expect.poll(saved).toContain('## *distance*')
  await page.keyboard.press('Escape')
  await expect(cell().locator('.nb-markdown h2')).toHaveText('distance')
  await page.keyboard.press('Enter')
  await expect(content().locator('.cm-callout-title')).toBeVisible()
  await expect(content()).not.toContainText('**Result**')
})

test('find stays in the current Markdown cell and ignores keys that confirm IME candidates', async () => {
  await open('distance and distance')
  await editLast()
  await content().dispatchEvent('keydown', { key: 'Enter', code: 'Enter', shiftKey: true, isComposing: true })
  await expect(content()).toBeFocused()
  await page.keyboard.press(`${modifier}+f`)
  const search = page.getByRole('textbox', { name: 'Find in this cell' })
  await expect(search).toBeFocused()
  await search.fill('distance')
  await expect(page.locator('.nb-find .find-count')).toHaveText('1/2')
  await search.press('Enter')
  await expect(page.locator('.nb-find .find-count')).toHaveText('2/2')
  await search.press('Escape')
  await expect(content()).toBeFocused()
  await expect(cell('next').locator('.nb-markdown')).toBeVisible()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowDown')
  await expect(cell('next').locator('.cm-content')).toBeFocused()
  await expect(cell().locator('.nb-markdown')).toHaveText('distance and distance')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(cell('next')).toBeFocused()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})

test('full-width brackets complete files and notebook headings, and Escape dismisses a suggestion first', async () => {
  // File links remain available with automatic code suggestions off.
  await page.evaluate(() => window.stemma.settings.update({ codeCompletion: false }))
  await open('Links ')
  await editLast()
  await page.keyboard.insertText('【【')
  await page.keyboard.type('hw')
  const options = cell().locator('.cm-tooltip-autocomplete').getByRole('option')
  await expect(options.first()).toContainText('hw1')
  await page.keyboard.press('ArrowDown')
  await expect(content()).toBeFocused()
  await expect(options.first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(options).toHaveCount(0)
  await expect(content()).toBeFocused()
  await page.keyboard.type('1')
  await expect(options.first()).toContainText('hw1')
  await options.first().click()
  await page.keyboard.type(' and [[#meas')
  await expect(options.first()).toContainText('Measurements')
  await options.first().click()
  await expect.poll(saved).toBe('Links [[hw1]] and [[#Measurements]]')
  await page.keyboard.press('Home')
  await cell().locator('.cm-wikilink').first().click()
  await expect(editor('notes/hw1.md')).toBeVisible()
})

test('Shift+Enter renders Markdown and moves on even with a completion menu open', async () => {
  await open('Links ')
  await editLast()
  await page.keyboard.type('[[hw')
  // Exercise the run key with an explicitly opened list. The preceding
  // scenario covers automatic suggestions as the user types.
  await page.keyboard.press('Control+Space')
  await expect(cell().locator('.cm-tooltip-autocomplete').getByRole('option').first()).toContainText('hw1')
  await page.keyboard.press('Shift+Enter')
  await expect(cell('next')).toBeFocused()
  await expect(cell().locator('.nb-markdown')).toBeVisible()
  await expect.poll(saved).toContain('[[hw')
  expect(await saved()).not.toContain('hw1')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})

test('editing a notebook follows local anchors without creating files for missing wiki links', async () => {
  await open('See [[Absent]] and [later](#Measurements)\n\nEnd')
  await editLast()
  await content().locator('.cm-wikilink-missing').click()
  await expect(page.locator('.app-notice')).toContainText('Cannot find Absent')
  expect(await readFile('Absent.md')).toBeNull()
  await content().locator('.cm-filelink').click()
  await expect(cell('next').locator('.cm-content')).toBeFocused()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})

test('tasks and table cells are interactive and table run keys still act on the Markdown cell', async () => {
  await open('- [ ] Review\n\n| Trial | Value |\n| --- | --- |\n| A | 5 |\n\nEnd')
  await editLast()
  const task = content().getByRole('checkbox', { name: 'Review' })
  await task.press('Space')
  await expect(task).toBeChecked()
  await expect(task).toBeFocused()
  await task.click()
  await expect(task).not.toBeChecked()
  await task.press('Enter')
  await expect(task).toBeChecked()
  await content().locator('.cm-table-preview td').first().click()
  const active = cell().locator('.cm-table-cell-active .cm-content')
  await expect(active).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(active).toHaveText('5')
  await page.keyboard.type('12')
  await page.keyboard.press('Shift+Enter')
  await expect(cell('next')).toBeFocused()
  await expect(cell().locator('.nb-markdown td').last()).toHaveText('12')
  await expect.poll(saved).toContain('- [x] Review')
  await cell().locator('.nb-markdown td').last().click()
  await expect(active).toBeFocused()
  await expect(active).toHaveText('12')
  await page.keyboard.press('Escape')
  await expect(active).toHaveCount(0)
  await expect(content()).toBeFocused()
  await page.keyboard.press('Alt+Enter')
  await expect(page.locator('.nb-cell')).toHaveCount(4)
  await expect(page.locator('.nb-cell').nth(1).locator('.cm-content')).toBeFocused()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})
