import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const palette = () => page.getByRole('dialog', { name: /Command Palette|命令面板/ })
const input = () => palette().getByRole('combobox')

async function openPalette(): Promise<void> {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'command-palette')
  })
  await expect(palette()).toBeVisible()
}

test('finds commands of the menus with their keys, and runs the one chosen', async () => {
  await openPalette()
  // Nothing typed: the commands of the menus, in their order.
  await expect(palette().getByRole('option').first()).toBeVisible()

  await input().fill('wkout')
  const first = palette().getByRole('option').first()
  await expect(first).toContainText('Work Out Result')
  await expect(first).toContainText('Edit')
  await expect(first.locator('kbd')).toHaveText(process.platform === 'darwin' ? '⇧⌘E' : 'Ctrl+Shift+E')

  // The menus above count: Symbolic Math > Simplify.
  await input().fill('symbolic simp')
  await expect(palette().getByRole('option').first()).toContainText('Simplify')

  // A page of the settings.
  await input().fill('appearance')
  const setting = palette().getByRole('option').filter({ hasText: 'Settings' }).first()
  await expect(setting).toContainText('Appearance')
  await setting.click()
  await expect(palette()).toBeHidden()
  await expect(page.locator('.settings-page-title')).toHaveText('Appearance')

  // A command of the menu bar, chosen with the keyboard.
  await openPalette()
  await input().fill('toggle left sidebar')
  await expect(palette().getByRole('option').first()).toContainText(/left sidebar/i)
  await input().press('Enter')
  await expect(palette()).toBeHidden()
  await expect(page.locator('.file-tree')).toBeHidden()

  // A command of a role, which the menu carries out itself.
  await openPalette()
  await input().fill('zoom in')
  await expect(palette().getByRole('option').first()).toContainText('Zoom In')
  await input().press('Enter')
  await expect.poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.getZoomLevel())).toBe(0.5)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.setZoomLevel(0))

  // Used lately: listed first when nothing is typed.
  await openPalette()
  await expect(palette().locator('.quick-open-heading').first()).toHaveText('Recently used')
  await expect(palette().getByRole('option').first()).toContainText(/zoom in/i)
  await expect(palette().getByRole('option').nth(1)).toContainText(/left sidebar/i)
  await input().press('Escape')
  await expect(palette()).toBeHidden()
})

test('gives the keyboard back to the editor before a command for it runs', async () => {
  await fs.writeFile(path.join(workspace, 'work.md'), 'Sum: $2 \\cdot 3 + 4 =$')
  await treeItem('work.md').click()
  const content = editor('work.md').locator('.cm-content')
  await content.click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('ArrowLeft')
  await openPalette()
  await input().fill('work out')
  await input().press('Enter')
  await expect.poll(() => readFile('work.md')).toBe('Sum: $2 \\cdot 3 + 4 = 10$')
})

test('opens the manual at a section', async () => {
  await openPalette()
  await input().fill('tab stops')
  const section = palette().getByRole('option').filter({ hasText: 'Manual' }).first()
  await expect(section).toContainText('Tab stops')
  await section.click()
  await expect(page.locator('.manual-panel .manual-title')).toHaveText('Math and snippets')
  await expect(page.locator('#manual-tab-stops')).toBeInViewport()
})

test('finds Chinese names by pinyin initials', async () => {
  await app.close()
  await launch('zh-CN')
  await openPalette()
  await input().fill('scjg')
  await expect(palette().getByRole('option').first()).toContainText('算出结果')
  await input().fill('dkwjj')
  await expect(palette().getByRole('option').first()).toContainText('打开文件夹')
  await input().fill('符号 化简')
  await expect(palette().getByRole('option').first()).toContainText('化简')
})
