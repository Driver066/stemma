import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { emptyNotebook, newCell, serializeNotebook, withKernel } from '../../src/shared/notebook'
import { app, page, treeItem, useWorkspace, workspace } from './harness'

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

test('clangd completes members of a vector from an earlier notebook cell', async () => {
  test.skip(!(await page.evaluate(() => window.stemma.languageServer.find('cpp'))), 'clangd is not installed')
  test.setTimeout(60000)
  await open('xcpp20', 'cpp', ['#include <vector>\nstd::vector<int> values;', 'values.pu'])
  const editor = page.locator('.nb-cell').last().locator('.cm-content')
  const option = page.getByRole('option').filter({ hasText: /push_back/ }).first()
  await expect(async () => {
    await editor.click()
    await page.keyboard.press('End')
    await page.keyboard.press('Control+Space')
    await expect(option).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 30000 })
  await option.click()
  await expect(editor).toContainText('values.push_back')
})

test('uses C documentation from the current notebook cell', async () => {
  await open('xc11', 'c', ['printf("hello");'])
  await expect(page.getByRole('button', { name: 'Print the final expression with cout', includeHidden: true })).toHaveCount(0)
  await page.locator('.nb-cell .cm-content').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'docs-lookup'))
  await expect(page.locator('.docs-panel').getByRole('searchbox')).toHaveValue('printf')
})

for (const [name, expected] of [
  ['xc11', '201112'], ['xc17', '201710'], ['xc23', '202311'],
  ['xcpp17', '201703'], ['xcpp20', '202002'], ['xcpp23', '202302']
]) {
  test(name + ' reports its standard from the running compiler', async () => {
    test.skip(!process.env.STEMMA_XEUS_PYTHON, 'Set STEMMA_XEUS_PYTHON to a Python with xeus-cpp')
    await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON!)
    const cpp = name.startsWith('xcpp')
    const macro = cpp ? '__cplusplus' : '__STDC_VERSION__'
    await open(name, cpp ? 'cpp' : 'c', ['#include <stdio.h>\nprintf("%ld\\n", (long)' + macro + ');'])
    await page.locator('.nb-run').click()
    await expect(page.locator('.nb-stream').first()).toHaveText(expected, { timeout: 30000 })
  })
}

test('the cout action is an undoable source edit, limited to C++', async () => {
  await open('xcpp20', 'cpp', ['++n'])
  const editor = page.locator('.nb-cell .cm-content')
  await editor.click()
  await page.getByRole('button', { name: 'Print the final expression with cout' }).click()
  await expect(editor).toContainText("std::cout << (++n) << '\\n';")
  await expect(page.locator('.nb-count')).toHaveText('[ ]')
  await page.keyboard.press('ControlOrMeta+z')
  await expect(editor).toHaveText('++n')
})

test('the cout action prints the search index and length of the same vector', async () => {
  test.skip(!process.env.STEMMA_XEUS_PYTHON, 'Set STEMMA_XEUS_PYTHON to a Python with xeus-cpp')
  await page.evaluate((nativeKernelPython) => window.stemma.settings.update({ nativeKernelPython }), process.env.STEMMA_XEUS_PYTHON!)
  await open('xcpp20', 'cpp', [
    '#include <vector>\n#include <algorithm>\nusing namespace std;\nvector<int> a = {1,3,5,7,9};',
    'lower_bound(a.begin(), a.end(), 5) - a.begin()', 'a.push_back(11);\na.size()'
  ])
  for (const cell of [1, 2]) {
    await page.locator('.nb-cell').nth(cell).hover()
    await page.locator('.nb-cell').nth(cell).getByRole('button', { name: 'Print the final expression with cout' }).click()
  }
  await page.locator('.nb-toolbar').getByRole('button', { name: 'Run all' }).click()
  await expect(page.locator('.nb-stream')).toHaveText(['2', '6'], { timeout: 30000 })
})
