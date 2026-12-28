import { test, expect } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('previews a semantic rename across Python files and never rewrites the same text in comments', async () => {
  test.setTimeout(90000)
  const helper = path.join(workspace, 'helper.py')
  const caller = path.join(workspace, 'main.py')
  const original = 'from helper import area\nprint(area(2)) # area(4)\nunknown_marker\n'
  await fs.writeFile(helper, 'def area(x):\n    return x*x\n')
  await fs.writeFile(caller, original)
  await treeItem('main.py').click()
  const view = editor('main.py')
  await expect(view.locator('.cm-lintRange-warning, .cm-lintRange-error').first()).toBeVisible({ timeout: 40000 })
  await view.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  const dialog = page.getByRole('dialog', { name: 'Rename symbol' })
  for (const apply of [false, true]) {
    await page.keyboard.press('F2')
    await dialog.getByRole('textbox').fill('square')
    await dialog.getByRole('button', { name: 'Preview changes' }).click()
    await expect(dialog.locator('code')).toHaveCount(3, { timeout: 15000 })
    await expect(dialog).toContainText('helper.py')
    expect(await fs.readFile(caller, 'utf8')).toBe(original)
    if (apply) await dialog.getByRole('button', { name: 'Apply changes' }).click()
    else await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
  }
  expect(await fs.readFile(helper, 'utf8')).toContain('def square(x)')
  expect(await fs.readFile(caller, 'utf8')).toContain('print(square(2)) # area(4)')
  await page.keyboard.press(`${modifier}+z`)
  await expect(view.locator('.cm-content')).toContainText('print(area(2))')
})
