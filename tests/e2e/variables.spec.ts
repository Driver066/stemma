import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, showPanel, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  'A cart of mass $m = 2\\,\\mathrm{kg}$, with $g = 9.81\\,\\mathrm{m/s^2}$.',
  '',
  '# Problem 1',
  '',
  '> [!given] Given',
  '> $h = 3\\,\\mathrm{m}$ and $x > 0$',
  '',
  '$U = m g h$',
  '',
  '$f(x) = x^2 + 1$',
  '',
  'end of one',
  '',
  '# Problem 2',
  '',
  '$m = 5\\,\\mathrm{kg}$',
  '',
  'end of two'
].join('\n')

const panel = () => page.locator('.variables-panel')
const entry = (name: string) => panel().locator(`.variables-item[data-name="${name}"]`)

async function openNote(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), NOTE)
  await treeItem('work.md').click()
  await editor('work.md').locator('.cm-content').click()
}

/** Puts the cursor at the end of the line that has `text`. */
async function cursorAfter(text: string): Promise<void> {
  await editor('work.md').locator('.cm-line', { hasText: text }).click()
  await page.keyboard.press('End')
}

test('lists the values, functions and conditions the math at the cursor can use', async () => {
  await openNote()
  await showPanel('variables')
  await expect(panel()).toBeVisible()

  await cursorAfter('end of one')
  await expect(panel().locator('.variables-scope')).toContainText('This section: Problem 1')
  await expect(entry('m')).toBeVisible()
  await expect(entry('h')).toContainText('Given')
  // The value worked out where the definition does not show it.
  await expect(entry('U').locator('.variables-value')).toContainText('58.86')
  await expect(entry('f')).toBeVisible()
  await expect(entry('x > 0')).toContainText('Symbolic math takes it as positive')

  // Another section: what Problem 1 gave is not there, and m is given again.
  await cursorAfter('end of two')
  await expect(panel().locator('.variables-scope')).toContainText('This section: Problem 2')
  await expect(entry('U')).toHaveCount(0)
  await expect(entry('m')).toContainText('Given 1 time(s) before; the last counts')

  // The whole file, as the setting says.
  await panel().getByRole('combobox', { name: 'Values to use' }).selectOption('file')
  await expect.poll(async () => (await storedSettings()).valueScope).toBe('file')
  await expect(entry('U')).toBeVisible()
  await expect(panel().locator('.variables-scope')).toContainText('The whole file')
})

test('goes to where an entry was written, and puts its symbol in at the cursor', async () => {
  await openNote()
  await showPanel('variables')
  await cursorAfter('end of one')
  await expect(entry('U')).toBeVisible()

  await entry('U').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 8,')

  await cursorAfter('end of one')
  await entry('U').hover()
  await entry('U').getByRole('button', { name: 'Put in at the cursor: U' }).click()
  await expect.poll(() => readFile('work.md')).toContain('end of one$U$')
})

test('asks for a note when the file is not one', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await showPanel('variables')
  await expect(panel()).toContainText('Open a note')
  await page.keyboard.press(`${modifier}+W`)
})
