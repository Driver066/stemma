import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { emptyNotebook, newCell, serializeNotebook, withKernel } from '../../src/shared/notebook'
import { page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function open(name: string, language: 'c' | 'cpp', cells: string[]): Promise<void> {
  const file = withKernel(emptyNotebook(), { language, name, display: name })
  file.cells = cells.map((code) => newCell('code', code))
  await fs.writeFile(path.join(workspace, 'Native.ipynb'), serializeNotebook(file))
  await treeItem('Native.ipynb').click()
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-language', language)
}

test('losing a C kernel cancels queued writes and restarting does not replay them', async () => {
  test.skip(!process.env.STEMMA_XEUS_PYTHON, 'Set STEMMA_XEUS_PYTHON to a Python with xeus-cpp')
  test.setTimeout(60_000)
  await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON!)
  await open('xc11', 'c', [
    '#include <stdio.h>\n#include <stdlib.h>\nvoid mark(void) { FILE *f = fopen("mark.txt", "a"); if (f) { fputs("once", f); fclose(f); } }',
    'mark();', 'exit(0);', 'mark();', '#include <stdio.h>\nputs("ready");'
  ])
  const toolbar = page.locator('.nb-toolbar')
  await toolbar.getByRole('button', { name: 'Run all' }).click()
  await expect(page.locator('.nb-failure')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.nb-count').nth(3)).toHaveText('[ ]')
  await toolbar.getByRole('button', { name: 'Restart' }).click()
  await page.locator('.nb-run').last().click()
  await expect(page.locator('.nb-stream').last()).toHaveText('ready', { timeout: 15_000 })
  expect(await fs.readFile(path.join(workspace, 'mark.txt'), 'utf8')).toBe('once')
})

test('C++ draft cells share state until switching to a C kernel', async () => {
  test.skip(!process.env.STEMMA_XEUS_PYTHON, 'Set STEMMA_XEUS_PYTHON to a Python with xeus-cpp')
  test.setTimeout(60_000)
  await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON!)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await page.getByRole('tab', { name: 'Code Draft' }).click()
  await page.locator('.draft-language').selectOption('native:xcpp23')
  const run = async (index: number, code: string): Promise<void> => {
    await page.locator('.nb-cell .cm-content').nth(index).click()
    await page.keyboard.insertText(code)
    await page.keyboard.press('Shift+Enter')
  }
  await run(0, '#include <stdio.h>\nint x = 6;')
  await run(1, 'printf("%d\\n", x * 7);')
  await expect(page.locator('.nb-stream')).toHaveText('42', { timeout: 20_000 })
  await page.locator('.draft-language').selectOption('native:xc11')
  await run(2, 'x++;')
  await expect(page.locator('.nb-error')).toContainText('undeclared', { timeout: 20_000 })
})

test('a missing C++ kernel clears the queue and never runs code in Python', async () => {
  if (process.env.STEMMA_XEUS_PYTHON) {
    await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON)
  }
  await open('missing-stemma-xcpp', 'cpp', ['print("unexpected Python")'])
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  await expect(page.locator('.nb-failure')).toContainText('missing-stemma-xcpp', { timeout: 30000 })
  await expect(page.locator('.nb-count')).toHaveText('[ ]')
  await expect(page.locator('.nb-stream')).toHaveCount(0)
})

for (const language of ['c', 'cpp'] as const) {
  test('shares state and stops the batch on a compilation error in ' + language, async () => {
    test.skip(!process.env.STEMMA_XEUS_PYTHON, 'Set STEMMA_XEUS_PYTHON to a Python with xeus-cpp')
    await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON!)
    await open(language === 'c' ? 'xc17' : 'xcpp20', language, [
      '#include <stdio.h>\nint width = 6;', 'printf("%d\\n", width * 7);', 'missing_function();', 'width++;'
    ])
    await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
    await expect(page.locator('.nb-stream').first()).toHaveText('42', { timeout: 30000 })
    await expect(page.locator('.nb-error').first()).toContainText('missing_function')
    await expect(page.locator('.nb-count').last()).toHaveText('[ ]')
  })
}
