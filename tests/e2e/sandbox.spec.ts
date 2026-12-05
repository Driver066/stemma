import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, launch, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const currentRoot = async (): Promise<string | undefined> =>
  (await page.evaluate(() => window.stemma.workspace.current()))?.root

async function openSandbox(): Promise<string> {
  const before = await currentRoot()
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-sandbox')
  })
  await expect.poll(currentRoot).not.toBe(before)
  await expect(page.locator('.sandbox-badge')).toBeVisible()
  return (await currentRoot())!
}

const exists = (folder: string): Promise<boolean> =>
  fs.stat(folder).then(
    () => true,
    () => false
  )

test('opens the sandbox on its guide, and deletes it when it is left', async () => {
  const root = await openSandbox()
  expect(path.basename(root)).toBe('Stemma Sandbox')
  await expect(page.locator('.title-bar')).toContainText('Stemma Sandbox')
  await expect(editor('Start here.md')).toContainText('This is a temporary folder')
  await expect(treeItem('01 Editing modes and live preview')).toBeVisible()
  await expect(treeItem('14 Browser')).toBeVisible()
  // The samples are files of a folder, like any other.
  expect(await fs.readFile(path.join(root, '08 Running code', 'greet.py'), 'utf8')).toContain('input(')

  // A link in the guide leads to a folder's guide.
  await editor('Start here.md').getByText('03 Callouts', { exact: true }).click()
  await expect(editor('03 Callouts/Guide - Callouts.md')).toContainText('Callouts are written as in Obsidian')

  await page.locator('.sandbox-badge').getByRole('button', { name: 'Leave' }).click()
  await expect(page.locator('.sandbox-badge')).toHaveCount(0)
  await expect(treeItem('notes')).toBeVisible()
  expect(await currentRoot()).toBe(workspace)
  expect(await exists(path.dirname(root))).toBe(false)
})

test('deletes the sandbox when another folder is opened or the app quits', async () => {
  const first = await openSandbox()
  // A second sandbox replaces the first, which is deleted.
  const second = await openSandbox()
  expect(second).not.toBe(first)
  expect(await exists(path.dirname(first))).toBe(false)
  await expect(treeItem('02 Math and snippets')).toBeVisible()

  await app.close()
  expect(await exists(path.dirname(second))).toBe(false)

  // The next start opens the folder that was open before the sandbox.
  await launch()
  expect(await currentRoot()).toBe(workspace)
})

test('opens the sandbox in Chinese for a Chinese interface', async () => {
  await app.close()
  await launch('zh-CN')
  const root = await openSandbox()
  expect(path.basename(root)).toBe('Stemma 测试沙盒')
  await expect(page.locator('.sandbox-badge')).toContainText('沙盒')
  await expect(editor('从这里开始.md')).toContainText('这是一个临时文件夹')
  await expect(treeItem('07 公式库与计算')).toBeVisible()
})
