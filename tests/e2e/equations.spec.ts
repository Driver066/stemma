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

/** Takes the suggestion chosen, once the list has been up long enough for a key to be meant for it. */
async function accept(): Promise<void> {
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
}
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
  await expect(panel().locator('.cm-table-cell-active .cm-content')).toBeFocused()
  // As in tables.spec.ts, CellHost.open places the pointer's caret during
  // the next measurement. Let it finish before moving to the cell's end.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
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

test('suggests the labels inside \\eqref{} with their numbers, and previews the formula a reference names', async () => {
  const note = [
    '# Mechanics',
    '',
    '## Newton',
    '',
    '$$',
    'F = ma \\label{eq:newton}',
    '$$',
    '',
    '## Energy',
    '',
    '$$',
    'W = Fd \\tag{★} \\label{eq:work}',
    '$$',
    '',
    'By \\eqref{eq:newton} and \\ref{eq:missing}.',
    '',
    'last line',
    ''
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'refs.md'), note)
  await treeItem('refs.md').click()
  const refs = editor('refs.md')
  await refs.getByText('last line').click()
  const suggestions = refs.locator('.cm-tooltip-autocomplete')

  // In the text, \eq suggests the command, which goes on to the labels.
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('See \\eqr')
  await expect(suggestions.getByRole('option').first()).toContainText('\\eqref')
  await accept()
  // The labels in the order of the note, each with the number it shows; a tag of the formula's own too.
  await expect(suggestions.getByRole('option')).toHaveText([/eq:newton\s*\(1\)/, /eq:work\s*\(★\)/])
  // Beside the one chosen: the headings it is under, and the formula.
  const info = refs.locator('.cm-completionInfo')
  await expect(info.locator('.cm-reference-info-headings')).toHaveText('Mechanics › Newton')
  await expect(info.locator('.katex-display')).toContainText('F=ma')
  await page.keyboard.type('wo')
  await expect(suggestions.getByRole('option')).toHaveText([/eq:work/])
  await accept()
  await expect(refs.locator('.cm-line', { hasText: 'See' })).toHaveText('See \\eqref{eq:work}')
  // \ref shows the number without its brackets.
  await page.keyboard.type(' or \\ref{')
  await page.keyboard.press('Control+Space')
  await expect(suggestions.getByRole('option')).toHaveText([/eq:newton\s*1/, /eq:work\s*★/])
  await page.keyboard.press('Escape')

  // A reference previews its formula, as a link previews its note.
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await refs.getByText('last line').click()
  const preview = page.locator('.link-preview')
  await refs.locator('.cm-equation-ref').first().hover()
  await expect(preview.locator('.link-preview-title')).toHaveText('Formula (1) › Newton')
  await expect(preview.locator('.link-preview-formula .katex-display')).toContainText('F=ma')
  await expect(preview.locator('.link-preview-formula .katex-tag')).toHaveText('(1)')
  await page.mouse.move(5, 5)
  await expect(preview).toHaveCount(0)
  // A label no formula has says so.
  await refs.locator('.cm-equation-ref-missing[data-label="eq:missing"]').hover()
  await expect(preview).toContainText('eq:missing')
})
