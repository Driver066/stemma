import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

async function openNote(text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  await panel().locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
}

function command(name: string): Promise<void> {
  return app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

test('simplifies the math before the cursor with SymPy', async () => {
  await openNote('Work\n\n$\\cosh^2 x - \\sinh^2 x$')
  await page.keyboard.press('ArrowLeft')
  await command('symbolic-simplify')
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe('Work\n\n$\\cosh^2 x - \\sinh^2 x = 1$')
})

test('solves the equations of a formula for the unknowns chosen', async () => {
  await openNote('Work\n\n$$\nT - m g = m a, \\quad M g - T = M a\n$$\n\nlast line')
  // Into the formula, which shows its source then.
  await panel().locator('.cm-math-display').first().click()
  await command('symbolic-solve')
  const picker = page.locator('.symbol-picker')
  await expect(picker).toBeVisible()
  await picker.getByRole('button', { name: 'a', exact: true }).click()
  await picker.getByRole('button', { name: 'T', exact: true }).click()
  await picker.getByRole('button', { name: 'Work Out' }).click()
  await expect.poll(() => readFile('work.md'), { timeout: 30_000 }).toBe(
    'Work\n\n$$\nT - m g = m a, \\quad M g - T = M a\n$$\n\n$$\n\\Rightarrow\\quad T = \\frac{2 M g m}{M + m},\\quad a = \\frac{g \\left(M - m\\right)}{M + m}\n$$\n\nlast line'
  )
})
