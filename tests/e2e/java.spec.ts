import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, installed, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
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
  await expect(output().locator('.output-body')).toContainText(/^42$/m)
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
