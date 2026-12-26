import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const HOMEWORK = [
  '# Problem 1',
  '',
  '$$',
  'a = (b + c)^2 = b^2 + c^2',
  '$$',
  '',
  '## Problem 2',
  '',
  '$[m] = \\mathrm{kg}$, $[v] = \\mathrm{m/s}$, $[g] = \\mathrm{m/s^2}$',
  '',
  '$$',
  'E = \\frac12 m v^2 + m g',
  '$$',
  '',
  'Burning: $\\ce{2H2 + O2 -> H2O}$',
  '',
  'last line',
  ''
].join('\n')

const OTHER = ['$$', 'y = (x + 1)^2 = x^2 + 1', '$$', '', 'other end', ''].join('\n')

const right = () => page.locator('.side-bar[data-side="right"]')
const problems = () => right().locator('.problems-panel')
const items = () => problems().locator('.problem-item')

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

/** Opens the homework, in a tab of its own when `newTab`, as a click with Cmd (Ctrl) does. */
async function openHomework(newTab = false): Promise<void> {
  await fs.writeFile(path.join(workspace, 'hw.md'), HOMEWORK)
  await treeItem('hw.md').click(newTab ? { modifiers: [modifier] } : undefined)
  await editor('hw.md').getByText('last line').click()
}

test('distinguishes an unopened file, a clean file and disabled checks', async () => {
  await showPanel('problems')
  const empty = problems().locator('.panel-empty')
  const info = problems().getByRole('button', { name: 'About Problems' })
  await expect(empty).toHaveText('No file open.')
  await info.press('Enter')
  const help = problems().getByRole('dialog')
  await expect(help).toContainText('LaTeX')
  await page.keyboard.press('Escape')
  await expect(help).toBeHidden()
  await expect(info).toBeFocused()
  await treeItem('README.md').click()
  await expect(empty).toHaveText('No problems found.')
  await problems().getByRole('radio', { name: 'Open files' }).click()
  await expect(empty).toHaveText('No problems found in open files.')
  await page.evaluate(() => window.stemma.settings.update({ checkUnits: false }))
  await expect(empty).toHaveText('No problems found by the enabled checks.')
  await expect(problems().getByRole('button', { name: 'Settings' })).toBeVisible()
  await info.click()
  await showPanel('tasks')
  await expect(page.locator('.panel-help:popover-open')).toHaveCount(0)
})

test('lists what the checks find in the file in front, and goes to it', async () => {
  await openHomework()
  await showPanel('problems')
  await expect(right().getByRole('tab', { name: 'Problems' })).toHaveAttribute('aria-selected', 'true')
  // The step that lost its middle term, the energy that adds J and N, and the unbalanced equation.
  await expect(items()).toHaveCount(3)
  await expect(items().nth(0)).toHaveAttribute('data-severity', 'error')
  await expect(items().nth(0).locator('.problem-source')).toHaveText('Step check')
  await expect(items().nth(1).locator('.problem-source')).toHaveText('Unit check')
  await expect(items().nth(2)).toHaveAttribute('data-severity', 'warning')
  await expect(items().nth(2).locator('.problem-source')).toHaveText('Chemistry check')
  await expect(problems().locator('.problems-header .problems-summary-item[data-severity="error"]')).toHaveText('2')
  await expect(problems().locator('.problems-header .problems-summary-item[data-severity="warning"]')).toHaveText('1')

  // The tab and the status bar count the errors and warnings.
  await expect(right().locator('.side-tab[data-panel="problems"] .side-tab-badge')).toHaveText('3')
  await expect(page.locator('.status-problems')).toContainText('2')

  // Choosing one goes to its line.
  await items().nth(1).click()
  await expect(page.locator('.status-bar')).toContainText('Ln 12,')

  // Notes, such as why a step was not checked, show only when asked for.
  const before = await items().count()
  await problems().getByLabel('Notes').check()
  expect(await items().count()).toBeGreaterThanOrEqual(before)
  await problems().getByLabel('Notes').uncheck()
  await expect(items()).toHaveCount(3)

  // A fixed step leaves the list.
  await editor('hw.md').getByText('Burning').click()
  await page.keyboard.press('End')
  for (let i = 0; i < 'H2O}$'.length; i++) await page.keyboard.press('ArrowLeft')
  await page.keyboard.type('2')
  await expect(items()).toHaveCount(2)
  await expect(right().locator('.side-tab[data-panel="problems"] .side-tab-badge')).toHaveText('2')
})

test('lists every open file, the one in front first', async () => {
  await fs.writeFile(path.join(workspace, 'other.md'), OTHER)
  await treeItem('other.md').click()
  await editor('other.md').getByText('other end').click()
  await openHomework(true)
  await showPanel('problems')
  await expect(items()).toHaveCount(3)
  await problems().getByRole('radio', { name: 'Open files' }).click()
  const files = problems().locator('.problems-file')
  await expect(files).toHaveCount(2)
  await expect(files.nth(0)).toHaveAttribute('data-path', 'hw.md')
  await expect(files.nth(1)).toHaveAttribute('data-path', 'other.md')
  await expect(files.nth(1).locator('.problem-item')).toHaveCount(1)
  // A file's problems fold away.
  await files.nth(0).locator('.problems-file-name').click()
  await expect(files.nth(0).locator('.problem-item')).toHaveCount(0)
  // The file in front alone has no header to unfold it by: it is never folded there.
  await problems().getByRole('radio', { name: 'This file' }).click()
  await expect(items()).toHaveCount(3)
  await problems().getByRole('radio', { name: 'Open files' }).click()

  // Choosing a problem of another file opens it there.
  await files.nth(1).locator('.problem-item').click()
  await expect(page.locator('.dv-tab.dv-active-tab', { hasText: 'other' }).first()).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 2,')
})

test('warns before a note with problems is exported to PDF', async () => {
  await openHomework()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  const warning = dialog.locator('.pdf-export-problems')
  await expect(warning).toContainText('This note still has 2 errors and 1 warning')
  await expect(warning).toContainText('Step check')
  await warning.getByRole('button', { name: 'Show Problems' }).click()
  await expect(dialog).toBeHidden()
  await expect(problems()).toBeVisible()
  await expect(problems().getByRole('radio', { name: 'This file' })).toHaveAttribute('aria-checked', 'true')
})

test('says nothing before exporting a note without problems', async () => {
  await fs.writeFile(path.join(workspace, 'fine.md'), '$$\nx = 2 + 3 = 5\n$$\n\nfine end\n')
  await treeItem('fine.md').click()
  await editor('fine.md').getByText('fine end').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('1 page', { timeout: 30000 })
  await expect(dialog.locator('.pdf-export-problems')).toHaveCount(0)
})
