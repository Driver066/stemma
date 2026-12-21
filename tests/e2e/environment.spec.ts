import { expect, test } from '@playwright/test'
import { app, page, useWorkspace } from './harness'

/** Settings > General > Environment: what features need, and how to install what is missing. */

useWorkspace()

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

test('checks the programs that features use, from the Help menu', async () => {
  await menuCommand('check-environment')
  const group = page.locator('#environment-check')
  await expect(group).toBeVisible()
  await expect(group.locator('.env-check-row')).toHaveCount(13)
  await expect(group.getByRole('status')).not.toHaveText('Checking…', { timeout: 60_000 })
  // The tests run with a Python, as the notebook tests need.
  await expect(group.locator('.env-check-row[data-item="python"]')).toHaveAttribute('data-found', 'true')
  await expect(group.locator('.env-check-row[data-item="python"] .settings-tool')).toContainText('Found: Python 3')
})

test('says how to install what is missing, with commands to copy', async () => {
  await page.evaluate(() => window.stemma.settings.update({ pythonPath: '/no/such/python', texTool: 'tectonic', texCommand: '/no/such/tectonic' }))
  await menuCommand('check-environment')
  const group = page.locator('#environment-check')
  await expect(group.getByRole('status')).toContainText('missing', { timeout: 60_000 })
  const python = group.locator('.env-check-row[data-item="python"]')
  await expect(python).toHaveAttribute('data-found', 'false')
  await expect(python.locator('.settings-tool')).toHaveText('Not found')
  // Packages wait for a Python.
  const sympy = group.locator('.env-check-row[data-item="sympy"]')
  await expect(sympy.locator('.settings-tool')).toHaveText('Missing: sympy')
  await sympy.getByText('How to install').click()
  await expect(sympy.locator('.env-check-guide li')).toHaveText(['Install Python first (see above), then check again.'])

  const latex = group.locator('.env-check-row[data-item="latex"]')
  await latex.getByText('How to install').click()
  await expect(latex.locator('.env-check-guide')).toContainText(/tectonic/i)
  await python.getByText('How to install').click()
  const command = python.locator('.env-check-command').first()
  await command.getByRole('button', { name: 'Copy command' }).click()
  const shown = await command.locator('code').textContent()
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe(shown)
})
