import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  'By \\eqref{eq:newton}, and see \\ref{eq:rows}.',
  '',
  '$$',
  'F = ma \\label{eq:newton}',
  '$$',
  '',
  '$$',
  'E = mc^2',
  '$$',
  '',
  '$$',
  '\\begin{align}',
  'a &= b \\\\',
  'c &= d \\label{eq:rows}',
  '\\end{align}',
  '$$',
  '',
  '| Law | Where |',
  '| --- | --- |',
  '| Newton | \\eqref{eq:newton} and $\\ref{eq:rows}$ |',
  '| Table | $$x \\label{eq:table}$$ |',
  '',
  'Not \\eqref{eq:none}, and written out: \\\\eqref{eq:newton}.',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('numbers.md')
const tags = () => panel().locator('.cm-math-display:not(.cm-math-preview) .katex-tag')

test('numbers display math as LaTeX does, and shows references as numbers', async () => {
  await fs.writeFile(path.join(workspace, 'numbers.md'), NOTE)
  await treeItem('numbers.md').click()
  await panel().getByText('last line').click()

  // The labeled formula and both rows of align; not the formula without a label.
  // align's numbers are one column, with a number for each row.
  await expect(tags()).toHaveText(['(1)', /^\(2\)\s*\(3\)\W*$/])
  const references = panel().locator('.cm-equation-ref')
  await expect(references).toHaveText(['(1)', '3', '(??)'])
  await expect(panel().locator('.cm-equation-ref-missing')).toHaveText('(??)')
  // A table shows the numbers of the whole note's formulas too.
  await expect(panel().locator('.cm-table-preview .equation-ref')).toHaveText('(1)')
  await expect(panel().locator('.cm-table-preview .katex').first()).toHaveText('3')
  await expect(panel().locator('.cm-table-preview .katex-tag')).toHaveText('(4)')

  // A click on a reference goes to its formula, whose source then shows.
  await references.first().click()
  await expect(panel().locator('.cm-math-source', { hasText: 'F = ma' })).toBeVisible()

  // The reference to a missing label is a problem.
  await showPanel('problems')
  await expect(page.locator('.problems-panel')).toContainText('eq:none')
})

test('numbers every formula, or none, as the setting says', async () => {
  await fs.writeFile(path.join(workspace, 'numbers.md'), NOTE)
  await treeItem('numbers.md').click()
  await panel().getByText('last line').click()
  await expect(tags()).toHaveText(['(1)', /^\(2\)\s*\(3\)\W*$/])

  await page.evaluate(() => window.stemma.settings.update({ equationNumbers: 'all' }))
  await expect(tags()).toHaveText(['(1)', '(2)', /^\(3\)\s*\(4\)\W*$/])
  await expect(panel().locator('.cm-equation-ref')).toHaveText(['(1)', '4', '(??)'])
  // Tables follow the setting too.
  await expect(panel().locator('.cm-table-preview .katex-tag')).toHaveText('(5)')

  await page.evaluate(() => window.stemma.settings.update({ equationNumbers: 'off' }))
  await expect(tags()).toHaveCount(0)
  await expect(panel().locator('.cm-table-preview .katex-tag')).toHaveCount(0)
  // KaTeX's own numbers for align are kept away too.
  await expect(panel().locator('.eqn-num')).toHaveCount(0)
})

test('shows the numbers of the whole note in the table cell being edited', async () => {
  await fs.writeFile(path.join(workspace, 'numbers.md'), NOTE)
  await treeItem('numbers.md').click()
  await panel().getByText('last line').click()
  await panel().locator('.cm-table-preview td', { hasText: 'Newton' }).click()
  // The keys go to the cell's editor once it has the focus.
  await expect(panel().locator('.cm-table-cell-active .cm-content')).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('End')
  const cell = panel().locator('.cm-table-cell-active')
  await expect(cell).toContainText('and')
  // The reference in the cell is to a formula outside it, numbered as in the note.
  await expect(cell.locator('.cm-equation-ref')).toHaveText('(1)')
  await expect(cell.locator('.cm-equation-ref-missing')).toHaveCount(0)
  // And a click on it goes there, out of the table.
  await cell.locator('.cm-equation-ref').click()
  await expect(panel().locator('.cm-table-cell-active')).toHaveCount(0)
  await expect(panel().locator('.cm-math-source', { hasText: 'F = ma' })).toBeVisible()
})
