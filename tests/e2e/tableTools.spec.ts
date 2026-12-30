import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { fitLines, tableFit } from '../../src/shared/tableFit'
import { app, editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const grid = () => editor('sample.md').locator('.cm-table-preview table')
const cell = (row: number, column: number) => grid().locator('tr').nth(row).locator('td,th').nth(column)
const tools = () => page.locator('.grid-bar')

async function openTable(rows: string[]): Promise<void> {
  await fs.writeFile(path.join(workspace, 'sample.md'), ['# Trials', '', ...rows, '', 'end of note'].join('\n'))
  await treeItem('sample.md').click()
  await editor('sample.md').getByText('end of note').click()
  await expect(grid().first()).toBeVisible()
}

test('keeps paper patterns on the note while editing a table cell', async () => {
  await openTable(['| Quantity | Unit |', '| --- | --- |', '| Mass | kg |'])
  const unit = cell(1, 1)
  await unit.click()
  await expect(unit.locator('.cm-content')).toBeFocused()
  const paper = editor('sample.md').locator('.editor-host > .cm-editor > .cm-scroller')
  for (const colorTheme of ['blueprint', 'graph'] as const) {
    await page.evaluate((colorTheme) => window.stemma.settings.update({ theme: 'light', colorTheme }), colorTheme)
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
    await expect(paper).toHaveCSS('background-image', /linear-gradient/)
    await expect(unit.locator('.cm-scroller')).toHaveCSS('background-image', 'none')
  }
})

test('extends a series, summarizes a column and sorts whole rows', async () => {
  await openTable(['| Run | Time |', '| --- | --- |', '| 1 | 2.5 |', '| 2 | 1.5 |', '| | 2 |', '| | 3 |'])
  await cell(1, 0).dragTo(cell(2, 0))
  await page.locator('.grid-fill').dragTo(cell(4, 0))
  await expect(cell(4, 0)).toHaveText('4')
  await page.locator('.grid-column').nth(1).click()
  const summary = page.locator('.grid-summary')
  await expect(summary).toContainText('Mean2.25')
  await expect(summary).toContainText('Sum9')
  await tools().getByTitle('Sort ascending').click()
  await expect(cell(1, 0)).toHaveText('2')
  await expect(cell(0, 0)).toHaveText('Run')
  await expect.poll(() => readFile('sample.md')).toMatch(/\| 2 +\| 1.5 +\|/)
})

test('drags row and column handles and adds a row and column at the edges', async () => {
  await openTable(['| Run | Time |', '| --- | ---: |', '| a | 2 |', '| b | 1 |'])
  await cell(1, 1).hover()
  await page.locator('.grid-row').nth(1).dragTo(cell(2, 0))
  await expect(cell(1, 0)).toHaveText('b')
  await page.locator('.grid-column').nth(1).dragTo(cell(0, 0))
  await expect(cell(0, 0)).toHaveText('Time')
  await expect(cell(2, 0)).toHaveCSS('text-align', 'right')
  await page.locator('.grid-plus.row').click()
  await expect(grid().locator('tr')).toHaveCount(4)
  await page.locator('.grid-plus.column').click()
  await expect(grid().locator('th')).toHaveCount(3)
})

test('analyzes compatible units, previews a condition and splits without overwriting a neighbor', async () => {
  await openTable(['| Period (s) | Note |', '| --- | --- |', '| 2 s | a |', '| 3000 ms | b |', '| 4 s | c |'])
  await cell(1, 0).hover()
  await page.locator('.grid-column').first().click()
  await expect(page.locator('.grid-summary')).toContainText('Mean3')
  await tools().getByTitle('Analyze').click()
  const panel = page.locator('.grid-analysis')
  await expect(panel).toContainText('Sample SD1 s')
  await panel.getByTitle('Above mean').click()
  await expect(grid().locator('.grid-match')).toHaveText('4 s')
  await expect(panel.locator('svg circle')).toHaveCount(3)
  await panel.getByTitle('Flash fill').click()
  await expect(panel.locator('.grid-suggestions b')).toHaveText(['2', 's', '3000', 'ms', '4', 's'])
  await expect(grid().locator('th')).toHaveCount(2)
  await panel.getByTitle('Apply fill').click()
  await expect(cell(2, 1)).toHaveText('3000')
  await expect(cell(2, 3)).toHaveText('b')
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await expect(grid().locator('th')).toHaveCount(2)
})

test('fills missing examples and commits highlights only when requested', async () => {
  await openTable(['| Label | ID |', '| --- | --- |', '| A-12 | 12 |', '| A-13 | |', '| A-14 | |'])
  await cell(1, 1).hover()
  const analyze = async () => {
    await page.locator('.grid-column').last().click()
    await tools().getByTitle('Analyze').click()
  }
  await analyze()
  const panel = page.locator('.grid-analysis')
  await panel.getByTitle('Flash fill').click()
  await panel.getByTitle('Apply fill').click()
  await expect(cell(3, 1)).toHaveText('14')
  await analyze()
  await panel.getByTitle('Maximum').click()
  await expect(grid().locator('mark')).toHaveCount(0)
  await panel.getByTitle('Highlight matches').click()
  await expect(grid().locator('mark')).toHaveText('14')
})

test('previews a two-column fit, inserts an editable plot and refreshes only on request', async () => {
  await openTable(['| Current (mA) | Voltage (V) |', '| --- | --- |', '| 10 | 1 |', '| 20 | 2000 mV |', '| 30 | 3 |'])
  await cell(1, 0).dragTo(cell(3, 1))
  await tools().getByTitle('Fit line').click()
  const panel = page.locator('.grid-analysis')
  await expect(panel).toContainText('0.1 V/mA = 100 Ω')
  await expect(panel).toContainText('R²1')
  await expect(panel.locator('svg')).toBeVisible()
  await panel.getByTitle('Swap axes').click()
  await expect(panel).toContainText('10 mA/V')
  await panel.getByTitle('Swap axes').click()
  await panel.getByTitle('Insert plot').click()
  const link = page.locator('.cm-fit-link')
  await expect(link).toContainText('x · Current (mA)')
  await expect(link.locator('.cm-plot-problem')).toHaveCount(0)
  await expect.poll(() => readFile('sample.md')).toContain('(20, 2), (30, 3)')
  const mod = process.platform === 'darwin' ? 'Meta' : 'Control'
  await cell(3, 1).click()
  await page.keyboard.press(mod + '+a')
  await page.keyboard.insertText('3.2')
  await editor('sample.md').getByText('end of note').click()
  await expect(link).toContainText('Table readings changed')
  await expect.poll(() => readFile('sample.md')).toContain('(30, 3)')
  await link.getByRole('button', { name: 'Refresh from table' }).click()
  await expect(link.locator('.cm-plot-problem')).toHaveCount(0)
  await expect.poll(() => readFile('sample.md')).toContain('(30, 3.2)')
  await page.keyboard.press(mod + '+z')
  await expect(link).toContainText('Table readings changed')
  await expect(cell(3, 1)).toHaveText('3.2')
})

test('fits separate columns in a quote and points to a missing reading', async () => {
  await openTable(['> | T (s) | Note | V (m) |', '> | --- | --- | --- |', '> | 1 | a | 3 |', '> | 2 | b | 5 |', '> | 3 | c | |'])
  await cell(1, 0).hover()
  const grips = page.locator('.grid-column')
  await grips.first().click()
  await grips.last().click({ modifiers: ['ControlOrMeta'] })
  await tools().getByTitle('Fit line').click()
  const panel = page.locator('.grid-analysis')
  await expect(panel).toContainText('Check C4')
  await expect(panel.getByTitle('Insert plot')).toHaveCount(0)
  await panel.getByTitle('Close').click()
  await cell(3, 2).click()
  await page.keyboard.insertText('7')
  await editor('sample.md').getByText('end of note').click()
  await cell(1, 0).hover()
  await grips.first().click()
  await grips.last().click({ modifiers: ['ControlOrMeta'] })
  await tools().getByTitle('Fit line').click()
  await panel.getByTitle('Insert plot').click()
  const link = page.locator('.cm-fit-link')
  await expect(link).toContainText('y · V (m)')
  await expect(link.locator('.cm-plot-problem')).toHaveCount(0)
  await expect.poll(() => readFile('sample.md')).toContain('> S = \\{(1, 3), (2, 5), (3, 7)\\}')
})

test('keeps custom plot lines on refresh and protects hand-edited fit coordinates', async () => {
  const original = tableFit({
    prefix: '', hasDelimiter: true, aligns: [null, null], rows: [['T', 'V'], ['1', '2'], ['2', '4']]
  }, { x: 0, y: 1, first: 1, last: null })
  if ('problem' in original) throw new Error(original.problem)
  const lines = fitLines(original)
  await openTable([
    '| T | V |', '| --- | --- |', '| 1 | 2 |', '| 2 | 5 |', '',
    '```plot local', ...lines, 'y = x + 1', '```', '',
    '```plot local', lines[0], lines[1].replace('(2, 4)', '(2, 6)'), lines[2], '```'
  ])
  const links = page.locator('.cm-fit-link')
  await expect(links.last()).toContainText('The coordinates were edited')
  await expect(links.last().getByRole('button')).toHaveCount(0)
  await links.first().getByRole('button', { name: 'Refresh from table' }).click()
  await expect.poll(() => readFile('sample.md')).toMatch(/\(2, 5\)[\s\S]+y = x \+ 1[\s\S]+\(2, 6\)/)
  await expect(links.last()).toContainText('The coordinates were edited')
})

test('keeps the next callout grid clickable when the summary needs more space', async () => {
  const rows = ['> | Run | Time |', '> | --- | --- |', '> | 1 | 2 |']
  await openTable(['> [!info] Samples', ...rows, '>', ...rows])
  await grid().first().locator('td').first().dragTo(grid().first().locator('td').last())
  const next = grid().last().locator('th').first()
  await expect(page.locator('.grid-summary')).toBeVisible()
  await next.click()
  await expect(next.locator('.cm-content')).toBeFocused()
})

test('keeps the column grips off the formula preview while editing a header', async () => {
  await openTable(['| $f(x)$ | Value |', '| --- | --- |', '| x | 2 |'])
  await cell(0, 0).click()
  await expect(cell(0, 0).locator('.cm-content')).toBeFocused()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await expect(cell(0, 0).locator('.cm-math-tooltip')).toBeVisible()
  await expect(page.locator('.grid-column')).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.grid-column')).toHaveCount(2)
})

test('analyzes one row, skips a label and gaps, and highlights only the selected readings', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(850, 760))
  await openTable(['| Run | Trial A | Trial B | Trial C | Trial D |', '| --- | --- | --- | --- | --- |',
    '| Time (s) | 2 | | 3000 ms | 4 |', '| Other | 7 | 8 | 9 | 10 |'])
  await cell(1, 1).hover()
  await page.locator('.grid-row').nth(1).click()
  const summary = page.locator('.grid-summary')
  await expect(summary.locator('div')).toHaveCount(1)
  await expect(summary).toContainText('Row 2 · s')
  await expect(summary).toContainText('Mean3')
  await expect(tools().getByTitle('Analyze', { exact: true })).toHaveCount(0)
  await tools().getByTitle('Analyze row').click()
  const panel = page.locator('.grid-analysis')
  await expect(panel.locator('header')).toContainText('Time (s)')
  await expect(panel).toContainText('Sample SD1 s')
  await expect(panel.locator('svg text').filter({ hasText: /^[A-Z]+$/ })).toHaveText(['B', 'D', 'E'])
  await panel.getByTitle('Above mean').click()
  await expect(grid().locator('.grid-match')).toHaveText(['4'])
  const match = (await grid().locator('.grid-match').boundingBox())!
  const box = (await panel.boundingBox())!
  expect(box.y >= match.y + match.height || box.y + box.height <= match.y).toBe(true)
  await panel.getByTitle('Highlight matches').click()
  await expect(cell(1, 4).locator('mark')).toHaveText('4')
  await expect(grid().locator('mark')).toHaveCount(1)
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await expect(grid().locator('mark')).toHaveCount(0)
  await cell(1, 3).dragTo(cell(1, 1))
  await expect(summary).toContainText('Mean2.5')
  await cell(1, 1).dragTo(cell(2, 2))
  await expect(tools().getByTitle('Analyze row')).toHaveCount(0)
  await expect(summary.locator('div')).toHaveCount(2)
})

test('keeps the accent background on analysis actions when hovering in the dark Glacier theme', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', colorTheme: 'glacier' }))
  await openTable(['| Time |', '| --- |', '| 1 s |', '| 2 s |'])
  await cell(1, 0).hover()
  await page.locator('.grid-column').first().click()
  await tools().getByTitle('Analyze').click()
  const panel = page.locator('.grid-analysis')
  await panel.getByTitle('Maximum').click()
  for (const title of ['Highlight matches', 'Flash fill', 'Apply fill']) {
    const action = panel.getByTitle(title)
    await page.mouse.move(1, 1)
    const colors = () => action.evaluate((el) => {
      const { backgroundColor, color } = getComputedStyle(el)
      return { backgroundColor, color }
    })
    const before = await colors()
    expect(before.backgroundColor).toBe('rgb(0, 179, 255)')
    await action.hover()
    expect(await colors()).toEqual(before)
    if (title === 'Flash fill') await action.click()
  }
})
