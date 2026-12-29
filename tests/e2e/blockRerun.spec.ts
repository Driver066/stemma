import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const note = 'Example\n\n```python\nprint(111)\n```\n'
const panel = () => editor('example.md')
const rerun = () => page.locator('.output-panel').getByRole('button', { name: 'Run again', exact: true })

async function runBlock(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'example.md'), note)
  await treeItem('example.md').click()
  // Wait for document registration and the toolbar's final position, as in run.spec.ts.
  await expect(panel().locator('.cm-content')).toBeFocused()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  await panel().getByRole('button', { name: 'Run block alone', exact: true }).click()
  await expect(page.locator('.output-body')).toContainText('111', { timeout: 15000 })
  await expect(rerun()).toBeVisible()
}

test('runs the latest code even when another block occupies the old line', async () => {
  await runBlock()
  await panel().locator('.cm-line').filter({ hasText: 'print(111)' }).click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await page.keyboard.insertText('print(222)')
  await panel().getByText('Example', { exact: true }).click()
  await page.keyboard.press('End')
  await page.keyboard.insertText('\n\n```python\nprint(999)\n```')
  await expect(panel().locator('.cm-code-action-run')).toHaveCount(2)
  await rerun().click()
  await expect(page.locator('.output-body')).toContainText('222', { timeout: 15000 })

  // Replacing both fences destroys their identity even when another block
  // appears in the same place and has the same language.
  await panel().getByText('Example', { exact: true }).click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText(note)
  await expect(panel().locator('.cm-code-action-run')).toHaveCount(1)
  await rerun().click()
  await expect(page.locator('.notification-stack')).toContainText('Could not identify the original code block')
  await expect(page.locator('.output-body')).toContainText('222')
})

test('does not rerun a saved snapshot after closing and reopening the note', async () => {
  await runBlock()
  await page.locator('.dv-tab', { hasText: 'example.md' }).locator('.editor-tab-close').click()
  await expect(panel()).toHaveCount(0)
  await treeItem('example.md').click()
  await expect(panel().locator('.cm-code-action-run')).toBeVisible()
  await rerun().click()
  await expect(page.locator('.notification-stack')).toContainText('Could not identify the original code block')
})

test('asks for a new run if the language of the original block changed', async () => {
  await runBlock()
  await panel().locator('.cm-line').filter({ hasText: 'print(111)' }).click()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  for (const _ of 'python') await page.keyboard.press('Shift+ArrowLeft')
  await page.keyboard.insertText('cpp')
  await expect(panel().locator('.cm-code-action-run')).toHaveAttribute('title', /headers/)
  await rerun().click()
  await expect(page.locator('.notification-stack')).toContainText('Could not identify the original code block')
})
