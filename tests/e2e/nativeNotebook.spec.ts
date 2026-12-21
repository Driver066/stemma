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
