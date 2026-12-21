import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, installed, page, treeItem, useWorkspace, workspace } from './harness'
import { emptyNotebook, JSHELL_SPEC, newCell, parseNotebook, serializeNotebook, withKernel } from '../../src/shared/notebook'

useWorkspace()

const cell = (index: number) => page.locator('.nb-cell').nth(index)
const button = (name: string) => page.locator('.nb-toolbar').getByRole('button', { name })
const saved = async () => parseNotebook(await fs.readFile(path.join(workspace, 'Steps.ipynb'), 'utf8'))

async function open(java: boolean, ...code: string[]): Promise<void> {
  const notebook = java ? withKernel(emptyNotebook(), JSHELL_SPEC) : emptyNotebook()
  notebook.cells = code.map((source) => newCell('code', source))
  await fs.writeFile(path.join(workspace, 'Steps.ipynb'), serializeNotebook(notebook))
  await treeItem('Steps.ipynb').click()
  await expect(page.locator('.notebook-panel')).toBeVisible()
}

test('chooses the built-in Java kernel, keeps state and input, saves results and exports JShell', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(120_000)
  await open(false, 'int twice(int x) { return x * 2; }', 'int n = new Scanner(System.in).nextInt();', 'System.out.println("答案");\ntwice(n)')
  await chooseFromNextMenu('Java (JShell) — JDK 17+')
  await page.locator('.nb-kernel').click()
  await expect(page.locator('.nb-kernel-name')).toHaveText('Java (JShell)', { timeout: 30_000 })
  await button('Run all').click()
  const input = cell(1).locator('.nb-input input')
  await expect(input).toBeVisible({ timeout: 60_000 })
  await input.fill('21')
  await input.press('Enter')
  await expect(cell(2).locator('.nb-stream')).toHaveText('答案')
  await expect(cell(2).locator('[data-type="execute_result"]')).toHaveText('42')
  await expect.poll(async () => (await saved()).cells[2].outputs.length).toBe(2)
  expect((await saved()).metadata.kernelspec).toMatchObject({ language: 'java', name: JSHELL_SPEC.name })
  expect((await saved()).metadata.language_info).toMatchObject({ name: 'java' })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'lang:nb:export-python'))
  await expect.poll(async () => fs.readFile(path.join(workspace, 'Steps.jsh'), 'utf8').catch(() => '')).toContain('twice(n)')
})

test('Java notebook reports errors, interrupts a busy cell and restarts with fresh state', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(120_000)
  await open(true, 'int width = 6;', 'width * 7', '12 / 0', 'while (true) { }')
  await button('Run all').click()
  await expect(cell(1).locator('.nb-outputs')).toHaveText('42', { timeout: 60_000 })
  await expect(cell(2).locator('.nb-error')).toContainText('ArithmeticException')
  await expect(cell(3).locator('.nb-count')).toHaveText('[ ]')
  await cell(3).locator('.cm-content').click()
  await page.keyboard.press('Shift+Enter')
  await expect(cell(3).locator('.nb-count')).toHaveText('[*]')
  await button('Interrupt').click()
  await expect(cell(3).locator('.nb-error')).toContainText('InterruptedException', { timeout: 15_000 })
  await button('Restart').click()
  await expect(page.locator('.nb-kernel-state')).toHaveText('Idle', { timeout: 30_000 })
  await cell(1).locator('.cm-content').click()
  await page.keyboard.press('Shift+Enter')
  await expect(cell(1).locator('.nb-error')).toContainText('CompilationError', { timeout: 30_000 })
  await expect(cell(1).locator('.nb-count')).toHaveText('[1]')
})

test('JDT LS completes a string from another Java cell', async () => {
  test.skip(!process.env.JDTLS_HOME, 'Requires JDT LS')
  test.setTimeout(110_000)
  await open(true, 'String greeting = "Hello";', 'greeting.subst')
  await cell(1).locator('.cm-content').click()
  await page.keyboard.press('End')
  const option = page.getByRole('option').filter({ hasText: /substring/ }).first()
  await expect(async () => {
    await cell(1).locator('.cm-content').click()
    await page.keyboard.press('End')
    await page.keyboard.press('Control+Space')
    await expect(option).toBeVisible({ timeout: 2500 })
  }).toPass({ timeout: 60_000 })
  await option.click()
  await expect(cell(1).locator('.cm-content')).toContainText('greeting.substring')
})

test('the notebook in the code draft can also use Java', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(90_000)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await page.getByRole('tab', { name: 'Code Draft' }).click()
  await page.locator('.draft-language').selectOption('java')
  await cell(0).locator('.cm-content').click()
  await page.keyboard.insertText('int x = 6;')
  await page.keyboard.press('Shift+Enter')
  await expect(cell(0).locator('.nb-outputs')).toHaveText('6', { timeout: 60_000 })
  await cell(1).locator('.cm-content').click()
  await page.keyboard.insertText('x * 7')
  await page.keyboard.press('Shift+Enter')
  await expect(cell(1).locator('.nb-outputs')).toHaveText('42')
})
