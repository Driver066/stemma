import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function open(name: string, source: string) {
  await fs.writeFile(path.join(workspace, name), source)
  await treeItem(name).click()
  return editor(name)
}

test('CSV edits share source history and save only the changed field, including on Windows line endings', async () => {
  const source = 'name,note\r\n"X, Y","one\r\ntwo"\r\n\r\nZ,007\r\n'
  const panel = await open('data.csv', source)
  const field = panel.getByRole('textbox', { name: 'B2', exact: true })
  await expect(field).toHaveValue('one\ntwo')
  await field.fill('new, "value"')
  await field.press(`${modifier}+z`)
  await expect(field).toHaveValue('one\ntwo')
  await field.press(`${modifier}+Shift+z`)
  await expect(field).toHaveValue('new, "value"')
  await field.press('Enter')
  await expect(panel.getByRole('textbox', { name: 'B3', exact: true })).toBeFocused()
  await panel.locator('.text-view-source').click()
  await expect(panel.locator('.cm-lineNumbers')).toBeVisible()
  await expect(panel.locator('.cm-content')).toContainText('"X, Y","new, ""value"""')
  await expect.poll(() => readFile('data.csv')).toBe(source.replace('one\r\ntwo', 'new, ""value""'))
  await panel.locator('.cm-content').click()
  await panel.locator('.cm-content').press(`${modifier}+z`)
  await panel.locator('.text-view-table').click()
  await expect(field).toHaveValue('one\ntwo')
  await expect.poll(() => readFile('data.csv')).toBe(source)
})

test('adding a row and a column to a TSV keeps tabs as separators', async () => {
  const panel = await open('notes.tsv', 'a\tb\n')
  await panel.getByRole('button', { name: 'Add row' }).click()
  await panel.getByRole('button', { name: 'Add column' }).click()
  const last = panel.getByRole('textbox', { name: 'C2', exact: true })
  await expect(panel.getByRole('textbox', { name: 'C1' })).toBeFocused()
  await page.keyboard.press(modifier + '+z')
  await expect(panel.getByRole('textbox', { name: 'B1' })).toBeFocused()
  await page.keyboard.press(modifier + '+Shift+z')
  await last.fill('x\ty')
  await expect.poll(() => readFile('notes.tsv')).toBe('a\tb\t\n\t\t"x\ty"\n')
})

test('malformed quotes leave the original CSV editable in source view', async () => {
  const source = 'a,"open\nvalue\n'
  const panel = await open('broken.csv', source)
  await expect(panel.locator('.cm-content')).toBeVisible()
  await expect(panel.locator('.delimited-table')).toHaveCount(0)
  await expect(panel.locator('.cm-content')).toContainText('a,"open')
  expect(await readFile('broken.csv')).toBe(source)
})
