import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

/** A Python with SymPy, by its full path; the one found from a login shell may not have it. */
function sympyPython(): string {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sympy, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 30000 }).trim()
    } catch {
      // Not this one.
    }
  }
  throw new Error('These tests need a Python with SymPy: python -m pip install sympy')
}

const python = sympyPython()

async function openNote(text: string): Promise<void> {
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), python)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(python)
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
