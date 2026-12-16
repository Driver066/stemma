import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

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
