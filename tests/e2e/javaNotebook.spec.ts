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
  await expect(cell(2).locator('.nb-duration')).toHaveAttribute('data-state', 'ok')
  await expect(page.locator('.status-nb-time')).toContainText('Last full run')
  await expect.poll(async () => (await saved()).cells[2].outputs.length).toBe(2)
  expect((await saved()).metadata.kernelspec).toMatchObject({ language: 'java', name: JSHELL_SPEC.name })
  expect((await saved()).metadata.language_info).toMatchObject({ name: 'java' })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'lang:nb:export-python'))
  await expect.poll(async () => fs.readFile(path.join(workspace, 'Steps.jsh'), 'utf8').catch(() => '')).toContain('twice(n)')
})

test('looks up Java API names from the selected notebook cell', async () => {
  await open(true, 'System.out.println(42);')
  await cell(0).locator('.cm-content').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'docs-lookup'))
  await expect(page.locator('.docs-panel').getByRole('searchbox')).toHaveValue('PrintStream.println')
})

test('Java notebook reports errors, interrupts a busy cell and restarts with fresh state', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(120_000)
  await open(true, 'int width = 6;', 'width * 7', '12 / 0', '{ System.out.println("Loop started"); while (true) { } }')
  await button('Run all').click()
  await expect(cell(1).locator('.nb-outputs')).toHaveText('42', { timeout: 60_000 })
  await expect(cell(2).locator('.nb-error')).toContainText('ArithmeticException')
  await expect(cell(3).locator('.nb-count')).toHaveText('[ ]')
  await cell(3).locator('.cm-content').click()
  await page.keyboard.press('Shift+Enter')
  await expect(cell(3).locator('.nb-count')).toHaveText('[*]')
  // JShell marks the cell busy before it compiles it. Interrupt the running loop.
  await expect(cell(3).locator('.nb-stream')).toContainText('Loop started', { timeout: 15000 })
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

test('late output belongs to the original cell and Chinese output survives packet boundaries', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(100_000)
  await open(true, [
    'new Thread(() -> {',
    '  try { Thread.sleep(700); } catch (InterruptedException ignored) {}',
    '  System.out.print("你".repeat(100));',
    '}).start();'
  ].join('\n'), 'Thread.sleep(1800);\nSystem.err.print("second");')
  await button('Run all').click()
  await expect(cell(1).locator('.nb-stream')).toHaveText('second', { timeout: 60_000 })
  await expect(cell(0).locator('.nb-stream')).toHaveText('你'.repeat(100))
  await expect.poll(async () => (await saved()).cells[0].outputs[0]?.text).toBe('你'.repeat(100))
})

test('interrupting System.in preserves the JShell state and another read can succeed', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(100_000)
  await open(true, 'int kept = 41;', 'new Scanner(System.in).nextLine()', 'kept + new Scanner(System.in).nextInt()')
  await button('Run all').click()
  await expect(cell(1).locator('.nb-input')).toBeVisible({ timeout: 60_000 })
  await button('Interrupt').click()
  await expect(cell(1).locator('.nb-error')).toContainText('InterruptedException', { timeout: 15_000 })
  await cell(2).locator('.cm-content').click()
  await page.keyboard.press('Shift+Enter')
  const input = cell(2).locator('.nb-input input')
  await input.fill('1')
  await input.press('Enter')
  await expect(cell(2).locator('.nb-outputs')).toHaveText('42')
})

test('keeps saved outputs marked after a kernel change until each cell runs', async () => {
  test.skip(!installed('jshell'), 'JDK required')
  test.setTimeout(90000)
  const notebook = emptyNotebook()
  notebook.cells = ['1 + 1', '2 + 2'].map((source, i) => ({
    ...newCell('code', source), execution_count: i + 1,
    outputs: [{ output_type: 'stream' as const, name: 'stdout', text: 'old result\n' }]
  }))
  await fs.writeFile(path.join(workspace, 'Steps.ipynb'), serializeNotebook(notebook))
  await treeItem('Steps.ipynb').click()
  await cell(1).locator('.cm-content').click()
  const command = (name: string) => app.evaluate(({ BrowserWindow }, action) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', action), name)
  await command('lang:nb:delete')
  await expect(page.locator('.nb-cell')).toHaveCount(1)
  await chooseFromNextMenu('Java (JShell) — JDK 17+')
  await page.locator('.nb-kernel').click()
  // Discovery and the menu choice are asynchronous. Undo after the switch
  // so this exercises the kernel marker retained on the deleted cell.
  await expect(page.locator('.nb-kernel-name')).toHaveText('Java (JShell)', { timeout: 30000 })
  await expect(cell(0).locator('.nb-output-warning')).toContainText('Previous output (Python')
  await command('lang:nb:undo-delete')
  await expect(page.locator('.nb-output-warning')).toHaveCount(2)
  await expect(cell(0).locator('.nb-output-warning')).toContainText('Previous output (Python')
  await cell(0).locator('.nb-output-warning button').click()
  // A running cell hides its old warning before the kernel has produced its replacement.
  await expect(cell(0).locator('.nb-outputs')).toHaveText('2', { timeout: 60000 })
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'idle')
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-save-state', 'saved', { timeout: 10000 })
  await expect(cell(0).locator('.nb-output-warning')).toHaveCount(0)
  await expect(cell(1).locator('.nb-output-warning')).toContainText('Previous output (Python')
  await expect(cell(1)).toContainText('old result')
})
