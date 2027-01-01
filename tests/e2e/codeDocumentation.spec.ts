import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('typesets a docstring in the sandbox notebook and links to the defining cell without a kernel', async () => {
  test.setTimeout(60000)
  await fs.copyFile('sandbox/en/D Code and notebooks/09 Notebooks/energy.ipynb', path.join(workspace, 'energy.ipynb'))
  await treeItem('energy.ipynb').click()
  const cell = page.locator('.nb-cell[data-cell="call"]')
  const card = cell.locator('.cm-lsp-hover-tooltip')
  await expect(async () => {
    await page.mouse.move(0, 0)
    await cell.locator('.cm-line').getByText('kinetic_energy', { exact: true }).hover()
    await expect(card.locator('.katex .mfrac').first()).toBeVisible({ timeout: 3000 })
  }).toPass({ timeout: 40000 })
  await expect(card.locator('.katex').first()).not.toContainText('_')
  const definition = card.locator('.cm-code-definition-link')
  await expect(definition).toHaveText('Defined in cell 2, line 1')
  await definition.click()
  await expect(page.locator('.nb-cell[data-cell="definition"] .cm-content')).toBeFocused()
})
