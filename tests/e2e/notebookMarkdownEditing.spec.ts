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
  // The first editable frame already has the Markdown configuration.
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

test('the first press edits the displayed number, formula, quote and code line in place', async () => {
  test.setTimeout(60_000)
  await open([
    'Start', '', '| time | distance |', '| --- | --- |', '| 2 | 19.6 |', '',
    'Values $x$ and $x$.', '', '$$', 'x^2', '$$', '',
    '> same word', '> same word', '', '```python', 't = 2', 'distance = t', '```', '',
    'first<br>second', '', 'second', '', 'End'
  ].join('\n'))
  const body = cell().locator('.nb-markdown')
  const insert = async (selector: string, match: string, offset: number, expected: string) => {
    const element = body.locator(selector).last()
    await element.scrollIntoViewIfNeeded()
    if (match) {
      const point = await element.evaluate((el, { match, offset }) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
        let result
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          const found = node.textContent?.lastIndexOf(match) ?? -1
          if (found < 0) continue
          const range = document.createRange()
          range.setStart(node, found + offset)
          range.collapse(true)
          const rect = range.getBoundingClientRect()
          result = { x: rect.x, y: rect.y + rect.height / 2 }
        }
        if (!result) throw new Error('Missing text in the preview')
        return result
      }, { match, offset })
      await page.mouse.click(point.x, point.y)
    } else await element.click()
    await page.keyboard.insertText('Q')
    await expect.poll(saved).toContain(expected)
    await page.keyboard.press(`${modifier}+z`)
    await expect.poll(saved).not.toContain('Q')
    await cell('next').locator('.nb-gutter').click()
    await expect(body).toBeVisible()
  }
  await insert('td', '19.6', 2, '19Q.6')
  await insert('[data-cell-latex="x"]', '', 0, 'Values $x$ and $Qx$.')
  await insert('.math-block', '', 0, '$$Q\nx^2')
  await insert('blockquote', 'same word', 4, '> same word\n> sameQ word')
  await insert('pre code', 'distance', 4, 'distQance = t')
  await insert('p:has(br)', 'second', 3, 'first<br>secQond')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
})

test('switching cells preserves the layout of untouched blocks and the fold a reader opened', async () => {
  await open([
    'Start', '', '| a | b |', '| --- | --- |', '| 2 | 19.6 |', '',
    '> same', '> same', '', '```python', 'print(4)', '```', '',
    '$$', 'x^2', '$$', '', '- [ ] Check', '',
    '> [!note]- Answer', '> Keep open', '', 'End'
  ].join('\n'))
  const body = cell().locator('.nb-markdown')
  await body.locator('summary').click()
  await expect(body.getByText('Keep open')).toBeVisible()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const height = () => cell().locator('.nb-body').evaluate((el) => el.getBoundingClientRect().height)
  const before = await height()
  await body.getByText('End', { exact: true }).click()
  await expect(content()).toBeFocused()
  await expect(content().getByText('Keep open', { exact: false }).last()).toBeVisible()
  expect(Math.abs(await height() - before)).toBeLessThanOrEqual(2)
  await cell('next').locator('.nb-gutter').click()
  await expect(body.getByText('Keep open')).toBeVisible()
  expect(Math.abs(await height() - before)).toBeLessThanOrEqual(2)
  await body.getByText('End', { exact: true }).click()
  await content().locator('.cm-callout-fold').click()
  await cell('next').locator('.nb-gutter').click()
  await expect(body.locator('details')).not.toHaveAttribute('open')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved')
})

test('decorative callout borders and reading titles do not move a live cell', async () => {
  await open('> [!tip] Experiment\n> Read the units\n> Check the value')
  const measure = (selector: string) => cell().locator(selector).first().evaluate((line) => {
    const box = line.closest('.nb-body')!.getBoundingClientRect()
    return [box.height, line.getBoundingClientRect().top - box.top]
  })
  for (const colorTheme of ['paper', 'blueprint', 'porcelain'] as const) {
    await page.evaluate((colorTheme) => window.stemma.settings.update({ theme: 'light', colorTheme, themeCallouts: true }), colorTheme)
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
    await page.evaluate(() => document.fonts.ready.then(() => undefined))
    const before = await measure('.nb-markdown .callout p')
    await cell().locator('.nb-markdown .callout p').click()
    await expect(content()).toBeFocused()
    const during = await measure('.cm-callout:not(.cm-callout-title)')
    await cell('next').locator('.nb-gutter').click()
    const after = await measure('.nb-markdown .callout p')
    for (const [height, top] of [during, after]) {
      expect(Math.abs(height - before[0])).toBeLessThanOrEqual(2)
      expect(Math.abs(top - before[1])).toBeLessThanOrEqual(2)
    }
  }
})

test('a wide table keeps its horizontal position across live preview switches', async () => {
  const wide = Array.from({ length: 32 }, (_, i) => 'column' + i)
  const row = (items: string[]) => '| ' + items.join(' | ') + ' |'
  await open([row(wide), row(wide.map(() => '---')), row(wide), '', 'End'].join('\n'))
  const table = cell().locator('.nb-table')
  const scroll = await table.evaluate((el) => el.scrollLeft = 200)
  expect(scroll).toBe(200)
  await cell().getByText('End', { exact: true }).click()
  const grid = content().locator('.cm-table-preview')
  await expect(grid).toHaveJSProperty('scrollLeft', 200)
  await grid.evaluate((el) => { el.scrollLeft = 120 })
  await page.keyboard.press('Escape')
  await expect(table).toHaveJSProperty('scrollLeft', 120)
})
