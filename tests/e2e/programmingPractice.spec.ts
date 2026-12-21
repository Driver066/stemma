import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('only credits a successful run with input, even when the exercise is in front', async () => {
  const name = 'practice.md'
  await fs.writeFile(path.join(workspace, name), 'Practice\n\n> [!exercise] Give input %%event run:with-input ask.py%%\n')
  await fs.writeFile(path.join(workspace, 'ask.py'), 'print(int(input()))\n')
  const badge = editor(name).locator('.cm-exercise-badge')
  const status = page.locator('.output-status')
  await treeItem('ask.py').click()
  await page.locator('.run-button').click()
  await treeItem(name).click()
  await expect(badge).toHaveText('○ To do')
  const input = page.locator('.output-panel').getByRole('textbox')
  await input.fill('oops')
  await input.press('Enter')
  await expect(status).toHaveAttribute('data-state', 'failed', { timeout: 15000 })
  await expect(badge).toHaveText('○ To do')
  await page.locator('.output-panel').getByRole('button', { name: 'Run again' }).click()
  await input.fill('42')
  await input.press('Enter')
  await expect(status).toHaveAttribute('data-state', 'ok', { timeout: 15000 })
  await expect(badge).toHaveText('✓ Done')
})

test('explains why a missing definition can pass the C++ syntax check but fail at link time', async () => {
  test.setTimeout(90000)
  await fs.writeFile(path.join(workspace, 'main.cpp'), 'int twice(int);\nint main() { return twice(21); }\n')
  await treeItem('main.cpp').click()
  await expect(editor('main.cpp')).toContainText('twice')
  const output = page.locator('.output-body')
  await page.locator('.check-button').click()
  await expect(output).toContainText('Syntax check passed. Linking was not checked.', { timeout: 30000 })
  await page.locator('.run-button').click()
  await expect(output).toContainText('C++ → Run with Command…', { timeout: 45000 })
  await expect(output).toContainText('twice')
})
