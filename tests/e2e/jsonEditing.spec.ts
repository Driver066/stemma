import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('follows nested JSON fields, navigates their path, formats and undoes', async () => {
  const file = 'score.samples.json'
  const original = '{"cases":[{"name":"A"},{"name":"B","id":9007199254740993}]}\r\n'
  await fs.writeFile(path.join(workspace, file), original)
  await treeItem(file).click()
  const panel = editor(file)
  await panel.locator('.text-format-json').click()
  await expect.poll(() => readFile(file)).toContain('\r\n  "cases": [\r\n')
  expect(await readFile(file)).toContain('9007199254740993')
  await expect(panel.locator('.cm-lineNumbers')).toBeVisible()
  await expect(panel.locator('.cm-foldGutter')).toBeVisible()
  await panel.locator('.cm-json-key', { hasText: '"name"' }).last().click()
  const trail = panel.locator('.cm-json-path')
  await expect(trail.getByRole('button')).toHaveText(['JSON', 'cases', '[1]', 'name'])
  await expect(trail.getByText('[1]')).toHaveAttribute('title', 'Item 2')
  await trail.getByText('cases').click()
  await expect(page.locator('.status-position')).toHaveText('Ln 2, Col 3')
  await page.keyboard.press(modifier + '+f')
  const find = panel.locator('.cm-panels-top')
  await expect(find).toBeVisible()
  expect((await find.boundingBox())!.y).toBeGreaterThanOrEqual((await trail.boundingBox())!.y + (await trail.boundingBox())!.height - 1)
  await page.keyboard.press('Escape')
  await page.keyboard.press(modifier + '+z')
  await expect.poll(() => readFile(file)).toBe(original)
})

test('reports malformed JSON, leaves invalid source intact, and preserves JSONC comments', async () => {
  const broken = '{"x":1 "y":2}'
  await fs.writeFile(path.join(workspace, 'broken.json'), broken)
  await fs.writeFile(path.join(workspace, 'demo.jsonc'), '// hello\n{"key":2,}')
  await treeItem('broken.json').click()
  await editor('broken.json').locator('.text-format-json').click()
  await showPanel('problems')
  await expect(page.locator('.problem-item').first()).toContainText('comma')
  expect(await readFile('broken.json')).toBe(broken)
  await treeItem('broken.json').focus()
  await page.keyboard.press('F2')
  const name = page.getByRole('textbox', { name: 'Name' })
  await name.fill('broken.txt')
  await name.press('Enter')
  await expect(editor('broken.txt')).toBeVisible()
  await expect(editor('broken.txt').locator('.cm-json-path')).toHaveCount(0)
  await expect(page.locator('.problem-item')).toHaveCount(0)
  await treeItem('demo.jsonc').click()
  await editor('demo.jsonc').locator('.text-format-json').click()
  await expect.poll(() => readFile('demo.jsonc')).toBe('// hello\n{\n  "key": 2,\n}')
  await expect(page.locator('.problem-item')).toHaveCount(0)
})
