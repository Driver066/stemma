import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, showPanel, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const source = '---\ntags: [draft]\n---\n\n# 走访\n\n第一段。留下。\n\nDr. Lee arrived. He sat.\n\n第三段。\n\n- one\n- two\n'

async function open(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'essay.md'), source)
  await treeItem('essay.md').click()
  await showPanel('outline')
  await page.getByRole('button', { name: 'Paragraph summaries' }).click()
  await expect(page.locator('.paragraph-label')).toHaveCount(5)
}

test('keeps summaries local, jumps to the paragraph and resets to the first sentence', async () => {
  await open()
  const row = page.locator('.paragraph-row').nth(1)
  const label = row.locator('.paragraph-label')
  await expect(label).toHaveText('第一段。')
  await label.click()
  await expect(page.locator('.status-bar')).toContainText('Ln 7')
  await row.getByRole('button', { name: 'Edit summary' }).click()
  await row.getByRole('textbox').fill('渡口')
  await row.getByRole('textbox').press('Enter')
  const toggle = page.getByRole('button', { name: 'Paragraph summaries' })
  await toggle.click()
  await toggle.click()
  await expect(label).toHaveText('渡口')
  expect(await readFile('essay.md')).toBe(source)
  await row.getByRole('button', { name: 'Edit summary' }).click()
  await row.getByRole('button', { name: 'Use first sentence' }).click()
  await expect(label).toHaveText('第一段。')
})

test('reorders several paragraphs together with one undo, leaving front matter and lists intact', async () => {
  await open()
  await page.getByRole('button', { name: 'Reorder paragraphs' }).click()
  const dialog = page.getByRole('dialog', { name: 'Reorder paragraphs' })
  const rows = dialog.locator('.paragraph-stack button')
  await rows.nth(1).click()
  await rows.nth(2).click({ modifiers: ['Shift'] })
  await dialog.getByRole('button', { name: 'Move down' }).click()
  await expect(rows.nth(1)).toContainText('第三段。')
  await dialog.getByRole('button', { name: 'Apply order' }).click()
  await editor('essay.md').locator('.cm-content').click()
  await page.keyboard.press(modifier + '+s')
  await expect.poll(() => readFile('essay.md')).toBe(source.replace('第三段。\n\n', '').replace('第一段。', '第三段。\n\n第一段。'))
  await page.keyboard.press(modifier + '+z')
  await page.keyboard.press(modifier + '+s')
  await expect.poll(() => readFile('essay.md')).toBe(source)
})

test('drags a discontinuous selection together and discards the preview on Cancel', async () => {
  await open()
  await page.getByRole('button', { name: 'Reorder paragraphs' }).click()
  const rows = page.locator('.paragraph-stack button')
  await rows.nth(1).click()
  await rows.nth(3).click()
  await rows.nth(1).dragTo(rows.first(), { targetPosition: { x: 30, y: 4 } })
  await expect(rows.first()).toContainText('第一段。')
  await expect(rows.nth(1)).toContainText('第三段。')
  await page.getByRole('button', { name: 'Cancel', exact: true }).click()
  expect(await readFile('essay.md')).toBe(source)
})

test('refuses to overwrite a newer version of the note', async () => {
  await open()
  await page.getByRole('button', { name: 'Reorder paragraphs' }).click()
  await page.locator('.paragraph-stack button').nth(1).click()
  await page.getByRole('button', { name: 'Move down' }).click()
  const apply = page.getByRole('button', { name: 'Apply order' })
  await expect(apply).toBeEnabled()
  await fs.writeFile(path.join(workspace, 'essay.md'), source + '\nExtra paragraph.\n')
  await expect(apply).toBeDisabled()
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('The note changed')
})

test('keeps a summary with the moved paragraph after its text changes', async () => {
  await open()
  const rows = page.locator('.paragraph-row')
  await rows.nth(2).getByRole('button', { name: 'Edit summary' }).click()
  await rows.nth(2).getByRole('textbox').fill('Arrival')
  await rows.nth(2).getByRole('textbox').press('Enter')
  await page.getByRole('button', { name: 'Reorder paragraphs' }).click()
  await page.locator('.paragraph-stack button').nth(2).click()
  await page.getByRole('button', { name: 'Move down' }).click()
  await page.getByRole('button', { name: 'Apply order' }).click()
  await expect(rows.nth(3)).toContainText('Arrival')
  await editor('essay.md').getByText('Dr. Lee arrived. He sat.').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Later.')
  await expect(rows.nth(3).locator('.paragraph-label')).toHaveAttribute('title', 'Dr. Lee arrived.')
  await expect.poll(() => page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith('stemma.paragraphs.'))!
    return JSON.parse(localStorage.getItem(key)!)[0].index
  })).toBe(3)
  await expect(rows.nth(3)).toContainText('Arrival')
  await expect(rows.nth(2)).toContainText('第三段。')
})
