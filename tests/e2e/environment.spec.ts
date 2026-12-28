import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, page, sympyPython, useWorkspace } from './harness'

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
  await expect(group.locator('.env-check-row')).toHaveCount(18)
  for (const id of ['javaNotebook', 'jdt', 'ruff', 'black', 'clangFormat', 'pyright']) {
    await expect(group.locator(`[data-item="${id}"]`)).toHaveCount(1)
  }
  await expect(group.getByRole('status')).not.toHaveText('Checking…', { timeout: 60_000 })
  // The tests run with a Python, as the notebook tests need.
  await expect(group.locator('.env-check-row[data-item="python"]')).toHaveAttribute('data-found', 'true')
  await expect(group.locator('.env-check-row[data-item="python"] .settings-tool')).toContainText('Found: Python 3')
})

test('shows each Python package version and refreshes a partially installed group', async () => {
  test.setTimeout(90_000)
  // These packages need not be installed on the test machine.
  for (const [name, version] of Object.entries({ matplotlib: '3.11.2', numpy: '2.3.5', ipykernel: '7.4.0', jupyter_client: '8.10.0' })) {
    await fs.writeFile(path.join(base, name + '.py'), `__version__ = "${version}"\n`)
  }
  await app.evaluate((_, dir) => { process.env.PYTHONPATH = dir }, base)
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), sympyPython())
  await menuCommand('check-environment')
  const group = page.locator('#environment-check')
  const plots = group.locator('[data-item="matplotlib"]')
  await expect(plots).toHaveAttribute('data-found', 'true', { timeout: 60_000 })
  await expect(plots.locator('.settings-tool')).toHaveText(['Found: matplotlib 3.11.2', 'Found: numpy 2.3.5'])
  await expect(group.locator('[data-item="jupyter"] .settings-tool')).toHaveText(['Found: ipykernel 7.4.0', 'Found: jupyter_client 8.10.0'])
  await expect(plots.locator('.env-check-guide')).toHaveCount(0)
  // In a narrow settings pane each version must wrap instead of being cut off.
  await plots.locator('.settings-control').evaluate((control) => { control.style.maxWidth = '120px' })
  expect(await plots.locator('.settings-tool').evaluateAll((tools) => tools.every((tool) => tool.scrollWidth <= tool.clientWidth))).toBe(true)

  await fs.writeFile(path.join(base, 'numpy.py'), 'raise ImportError("numpy unavailable")\n')
  await group.getByRole('button', { name: 'Check Again' }).click()
  await expect(plots).toHaveAttribute('data-found', 'false', { timeout: 60_000 })
  await expect(plots.locator('.settings-tool')).toHaveText(['Found: matplotlib 3.11.2', 'Missing: numpy'])
  await expect(plots.getByText('How to install')).toBeVisible()
})

test('shows a failed LaTeX version check separately from a missing program', async () => {
  test.skip(process.platform === 'win32', 'The stand-in for latexmk is a shell script')
  test.setTimeout(90_000)
  const command = path.join(base, 'latexmk')
  const failure = 'Sorry, but latexmk did not succeed for the following reason:'
  await fs.writeFile(command, `#!/bin/sh\necho "${failure}" >&2\necho "Missing Perl" >&2\nexit 1\n`, { mode: 0o755 })
  await page.evaluate((texCommand) => window.stemma.settings.update({ texCommand }), command)
  await menuCommand('check-environment')
  const row = page.locator('#environment-check [data-item="latex"]')
  await expect(row).toHaveAttribute('data-found', 'false', { timeout: 60_000 })
  await expect(row.locator('.settings-tool').first()).toHaveText('Could not read the latexmk version')
  await row.getByText('Show version check output').click()
  await expect(row.locator('pre')).toHaveText(`${failure}\nMissing Perl`)
  await expect(row.getByText('How to install')).toBeVisible()

  await page.getByRole('tab', { name: 'LaTeX', exact: true }).click()
  const status = page.locator('.settings-tool')
  await expect(status).toHaveAttribute('data-found', 'false')
  await expect(status).toHaveAttribute('title', command)
  await expect(status).toHaveText('Could not read the latexmk version')
  // A launcher may print a version before failing. Keep the path for manual builds.
  await fs.writeFile(command, '#!/bin/sh\necho "Latexmk 4.86"\nexit 1\n')
  expect(await page.evaluate(() => window.stemma.tex.tool())).toMatchObject({ path: command, version: null, versionError: 'Latexmk 4.86' })
  await fs.writeFile(command, '#!/bin/sh\necho "Latexmk 4.86" >&2\n')
  expect(await page.evaluate(() => window.stemma.tex.tool())).toMatchObject({ path: command, version: 'latexmk 4.86' })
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
  await expect(group.locator('[data-item="matplotlib"] .settings-tool')).toHaveText('Missing: matplotlib, numpy')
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

test('checks the selected Python for C/C++ kernels and refreshes after installation', async () => {
  test.setTimeout(60_000)
  // Keep discovery deterministic even on machines with user-wide Jupyter kernels.
  const client = path.join(base, 'jupyter_client')
  await fs.mkdir(client)
  await fs.writeFile(path.join(client, '__init__.py'), '')
  const module = path.join(client, 'kernelspec.py')
  await fs.writeFile(module, `class KernelSpecManager:
    def get_all_specs(self):
        return {"python3": {"spec": {"language": "python"}}}
`)
  await app.evaluate((_, dir) => { process.env.PYTHONPATH = dir }, base)
  const python = sympyPython()
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), python)
  await page.locator('.title-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Run', exact: true }).click()
  const row = page.locator('.settings-row').filter({ hasText: 'Python for C/C++ kernels' })
  const status = row.locator('.settings-tool')
  const picker = row.getByRole('combobox')
  await expect(status).toContainText('No C/C++ kernels found', { timeout: 15000 })
  await expect(picker.locator('option:checked')).toContainText(python)

  await page.evaluate(() => window.stemma.settings.update({ pythonPath: '/no/such/python' }))
  await expect(status).toContainText('Python not found')
  await picker.selectOption({ label: 'Other command or path…' })
  await row.getByRole('textbox').fill(python)
  await expect(status).toContainText('No C/C++ kernels found')
  await fs.writeFile(module, `class KernelSpecManager:
    def get_all_specs(self):
        return {"xcpp20": {"spec": {"display_name": "C++20"}}, "python3": {"spec": {"language": "python"}}}
`)
  await row.getByRole('button', { name: 'Refresh' }).click()
  await expect(status).toHaveText('C/C++ kernels: C++20')
  await fs.writeFile(module, 'raise ImportError("missing jupyter_client")')
  await row.getByRole('button', { name: 'Refresh' }).click()
  await expect(status).toContainText('Could not read the kernel list')
  await picker.selectOption({ value: '' })
  await expect(status).toContainText('Python not found')
})
