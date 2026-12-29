import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, installed, modifier, page, treeItem, useWorkspace, workspace } from './harness'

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

test('runs independent Java fences and maps errors through an implicit main in a callout', async () => {
  test.skip(!installed('javac'), 'Requires a JDK')
  test.setTimeout(90000)
  const main = 'public class Main { public static void main(String[] args) { System.out.println("first"); } }'
  const note = ['```java', main, '```', '', '```java', main.replace('first', 'second'), '```', '',
    '```java', 'public class Stats { static int twice(int x) { return 2 * x; } }', '```', '',
    '> [!example]', '> ```java', '> System.out.println(Stats.twice(21));', '> throw new RuntimeException("oops");', '> ```'].join('\n')
  await fs.writeFile(path.join(workspace, 'programs.md'), note)
  await treeItem('programs.md').click()
  const buttons = editor('programs.md').locator('.cm-code-action-run')
  await expect(buttons).toHaveCount(4)
  await expect(buttons.last()).toHaveAttribute('title', /helper classes.*same package.*Earlier statements do not run/)
  await expect(buttons.last()).not.toHaveAttribute('title', /headers/)
  await buttons.nth(1).click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 30000 })
  await expect(output()).toContainText('second')
  await expect(output()).not.toContainText('first')
  await buttons.last().click()
  await expect(status()).toHaveAttribute('data-state', 'failed', { timeout: 30000 })
  await expect(output().locator('.output-body')).toContainText(/^42$/m)
  await output().locator('.output-link').filter({ hasText: 'StemmaBlock.java:16' }).click()
  await expect(page.locator('.status-bar')).toContainText('Ln 16')

  await editor('programs.md').locator('.cm-line').filter({ hasText: 'public class Stats' }).click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await page.keyboard.insertText('public class Stats { static int twice(int x) { return 3 * x; } }')
  await output().getByRole('button', { name: 'Run again' }).click()
  await expect(output().locator('.output-body')).toContainText(/^63$/m, { timeout: 30000 })
})

test('runs a Java statement in the program draft without an explicit class', async () => {
  test.skip(!installed('javac'), 'Requires a JDK')
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await page.getByRole('tab', { name: 'Code Draft' }).click()
  await page.getByRole('radio', { name: 'Program' }).click()
  await page.locator('.draft-language').selectOption('java')
  await page.locator('.draft-code-editor .cm-content').click()
  await page.keyboard.insertText('System.out.println(6 * 7);')
  await page.keyboard.press(modifier + '+Enter')
  await expect(output().locator('.output-body')).toContainText(/^42$/m, { timeout: 30000 })
})

test('JDT LS keeps imports and formatting inside a quoted Java block', async () => {
  test.skip(!process.env.JDTLS_HOME, 'Requires JDT LS')
  test.setTimeout(100000)
  await page.evaluate(() => window.stemma.settings.update({ autoImport: true }))
  const name = 'programs.md'
  const file = path.join(workspace, name)
  const before = 'Before\n\n> [!example]\n> ```java\n'
  const after = '\n> ```\n\nAfter'
  await fs.writeFile(file, before + '> ArrayLis' + after)
  await treeItem(name).click()
  const panel = editor(name)
  await panel.locator('.cm-line').filter({ hasText: 'ArrayLis' }).click()
  await page.keyboard.press('End')
  const list = panel.getByRole('option').filter({ hasText: /ArrayList.*java.util/ }).first()
  await expect(async () => {
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+Space')
    await expect(list).toBeVisible({ timeout: 2500 })
  }).toPass({ timeout: 40000 })
  await page.waitForTimeout(180)
  await list.click()
  await page.keyboard.insertText('<String> names=new ArrayList<>();')
  await expect.poll(() => fs.readFile(file, 'utf8')).toContain(before + '> import java.util.ArrayList;')
  const unformatted = await fs.readFile(file, 'utf8')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'format-code'))
  await expect.poll(() => fs.readFile(file, 'utf8'), { timeout: 15000 }).toContain('> ArrayList<String> names = new ArrayList<>();' + after)
  await page.keyboard.press(modifier + '+z')
  await expect.poll(() => fs.readFile(file, 'utf8')).toBe(unformatted)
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

test('switching between Java and exported scripts updates the Java, Run and Edit menus', async () => {
  await fs.writeFile(path.join(workspace, 'Demo.java'), 'class Demo {}')
  await fs.writeFile(path.join(workspace, 'Steps.jsh'), 'int x = 1;')
  const menus = () => app.evaluate(({ Menu }) => {
    const items = Menu.getApplicationMenu()?.items ?? []
    const has = (title: string, label: string) => !!items.find((i) => i.label === title)?.submenu?.items.some((i) => i.label === label)
    return [
      has('Java', 'Compile Only'), has('Run', 'Compile Only'), has('Edit', 'Format Code'),
      has('Java', 'Run Script in JShell'), has('Run', 'Run Script in JShell')
    ]
  })
  for (const file of ['Demo.java', 'Steps.jsh', 'Demo.java']) {
    await treeItem(file).click()
    const script = file.endsWith('.jsh')
    await expect.poll(menus).toEqual([!script, !script, !script, script, script])
  }
})

test('F5 runs exported .jsh files in JShell without javac', async () => {
  test.skip(!installed('jshell'), 'Requires JShell')
  test.setTimeout(60000)
  const script = 'My steps.jsh'
  await fs.writeFile(path.join(workspace, script), 'int width = 6;\nSystem.out.println(width * 7);\n')
  await treeItem(script).click()
  await expect(page.locator('.check-button')).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Run Script in JShell' })).toBeVisible()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'run'))
  await expect(output().locator('.output-body')).toContainText(/^42$/m, { timeout: 30000 })
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 15000 })
  await expect(output()).not.toContainText('javac')
  await expect(output()).toContainText('jshell')
})
