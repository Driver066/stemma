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
  await expect(grid()).toBeVisible()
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
