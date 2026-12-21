import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, installed, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
test('JDT LS imports a completion, formats it and resolves assignment-local classes', async () => {
  test.skip(!process.env.JDTLS_HOME, 'Requires JDT LS')
  test.setTimeout(120000)
  expect(await page.evaluate(() => window.stemma.languageServer.find('java'))).toBeTruthy()
  await page.evaluate(() => window.stemma.settings.update({ autoImport: true }))
  for (const name of ['first', 'second']) {
    await fs.mkdir(path.join(workspace, name))
    await fs.writeFile(path.join(workspace, name, 'Main.java'), 'public class Main {\nstatic int v = Helper.answer();\nArrayLis\n}')
    await fs.writeFile(path.join(workspace, name, 'Helper.java'), 'class Helper {\nstatic int answer() { return ' + (name === 'first' ? 1 : 2) + '; }\n}')
  }
  await treeItem('first').click()
  await treeItem('Main.java').click()
  const first = editor('first/Main.java')
  await first.locator('.cm-line').filter({ hasText: 'ArrayLis' }).click()
  await page.keyboard.press('End')
  const option = first.getByRole('option').filter({ hasText: /ArrayList.*java.util/ }).first()
  await expect(async () => {
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Space')
    await expect(option).toBeVisible({ timeout: 2500 })
  }).toPass({ timeout: 60000 })
  await page.waitForTimeout(180)
  await option.click()
  await page.keyboard.type('<String> names;')
  await expect(first.locator('.cm-content')).toContainText('import java.util.ArrayList;')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'format-code'))
  await expect(first.locator('.cm-content')).toContainText('ArrayList<String> names;', { timeout: 15000 })
  await expect(first.locator('.cm-line').filter({ hasText: 'static int' })).toHaveText(/^\s+static int/)
  await treeItem('second').click()
  await expect(treeItem('Main.java')).toHaveCount(2)
  await treeItem('Main.java').last().click()
  const second = editor('second/Main.java')
  await second.locator('.cm-line').filter({ hasText: 'answer' }).click({ timeout: 8000 })
  await page.keyboard.press('End')
  for (let n = 0; n < 5; n++) await page.keyboard.press('ArrowLeft')
  await expect(async () => {
    await page.keyboard.press('F12')
    await expect(editor('second/Helper.java').locator('.cm-content')).toContainText('return 2', { timeout: 2500 })
  }).toPass({ timeout: 25000 })
  expect(await fs.readdir(path.join(workspace, 'first'))).toEqual(['Helper.java', 'Main.java'])
})

const output = () => page.locator('.output-panel')
const status = () => output().locator('.output-status')

test('runs a packaged assignment with input and jumps to the other source file', async () => {
  test.skip(!installed('javac'), 'Requires a JDK')
  test.setTimeout(90000)
  const folder = path.join(workspace, 'code', '课程 1')
  await fs.mkdir(path.join(folder, 'lab'), { recursive: true })
  await fs.mkdir(path.join(folder, 'math'), { recursive: true })
  await fs.writeFile(path.join(folder, 'lab', 'Main.java'), [
    'package lab;',
    'public class Main {',
    '    public static void main(String[] args) {',
    '        System.out.println("Type a number");',
    '        math.Helper.twice(new java.util.Scanner(System.in).nextInt());',
    '    }',
    '}'
  ].join('\n'))
  await fs.writeFile(path.join(folder, 'math', 'Helper.java'), [
    'package math;',
    'public class Helper {',
    '    public static void twice(int n) {',
    '        System.out.println(2 * n);',
    '        throw new RuntimeException("done");',
    '    }',
    '}'
  ].join('\n'))
  await treeItem('code').click()
  await treeItem('课程 1').click()
  await treeItem('lab').click()
  await treeItem('Main.java').click()
  await expect(editor('code/课程 1/lab/Main.java').locator('.cm-content')).toContainText('Scanner')
  await page.locator('.run-button').click()
  await expect(output()).toContainText('Type a number', { timeout: 30000 })
  const input = output().getByRole('textbox')
  await input.fill('21')
  await input.press('Enter')
  await expect(status()).toHaveAttribute('data-state', 'failed')
  // Windows may deliver the exception prefix on stderr before the final stdout line.
  const stream = (name: 'stdout' | 'stderr') => output().locator('[data-stream="' + name + '"]').allTextContents()
  expect((await stream('stdout')).join('')).toMatch(/^42$/m)
  expect((await stream('stderr')).join('')).toContain('java.lang.RuntimeException: done')
  await output().locator('.output-link').filter({ hasText: 'Helper.java:5' }).click()
  await expect(editor('code/课程 1/math/Helper.java').locator('.cm-content')).toContainText('twice')
  await expect(page.locator('.status-bar')).toContainText('Ln 5')
  await page.locator('.check-button').click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 30000 })
  expect(await fs.readdir(path.join(folder, 'math'))).toEqual(['Helper.java'])
  await fs.writeFile(path.join(folder, 'math', 'Helper.java'), 'package math;\nclass Helper { int a = ; }')
  await expect(editor('code/课程 1/math/Helper.java').locator('.cm-content')).toContainText('int a')
  await page.locator('.check-button').click()
  await expect(status()).toHaveAttribute('data-state', 'failed', { timeout: 30000 })
  await expect(output().locator('.output-link').filter({ hasText: 'Helper.java:2' }).first()).toBeVisible()
})
