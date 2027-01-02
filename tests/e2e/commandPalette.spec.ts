import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { existsSync, promises as fs } from 'node:fs'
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

test('About Stemma identifies the build and copies its full commit', async () => {
  await openPalette()
  await input().fill('About Stemma')
  const about = palette().getByRole('option').filter({ hasText: 'About Stemma' }).first()
  await expect(about).toContainText(process.platform === 'darwin' ? 'Stemma' : 'Help')
  await about.click()
  const dialog = page.getByRole('dialog', { name: 'About Stemma' })
  const version = await app.evaluate(({ app }) => app.getVersion())
  await expect(dialog.getByRole('heading')).toContainText(version)
  const link = dialog.getByRole('link', { name: /^[0-9a-f]{8}$/ })
  const commit = (await link.count()) ? (await link.getAttribute('href'))!.split('/').pop()! : null
  if (!process.env.STEMMA_APP) {
    const head = existsSync('.git') ? execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim() : null
    expect(commit).toBe(head)
  }
  if (commit) {
    await expect(link).toHaveText(commit.slice(0, 8))
    await expect(link).toHaveAttribute('href', `https://github.com/Driver066/stemma/commit/${commit}`)
  } else {
    await expect(dialog).toContainText('Unknown')
  }
  await dialog.getByRole('button', { name: 'Copy version info' }).click()
  await expect(dialog.getByRole('status')).toHaveText('Copied')
  const platform = process.platform === 'darwin' ? 'macOS' : process.platform === 'win32' ? 'Windows' : 'Linux'
  const changes = await dialog.getByText(/Local changes/).count() ? ' (Local changes)' : ''
  expect(await app.evaluate(({ clipboard }) => clipboard.readText())).toBe(`Stemma ${version} · ${platform} · ${commit ?? 'Unknown'}${changes}`)
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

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
  // A cold Electron launch on Windows can take most of the default test budget.
  test.setTimeout(60_000)
  await fs.writeFile(path.join(workspace, 'work.md'), 'Sum: $2 \\cdot 3 + 4 =$')
  await treeItem('work.md').click()
  const content = editor('work.md').locator('.cm-content')
  await content.click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('ArrowLeft')
  await openPalette()
  await input().fill('work out')
  await expect(palette().getByRole('option').first()).toContainText('Work Out Result')
  await input().press('Enter')
  await expect.poll(() => readFile('work.md'), { timeout: 15_000 }).toBe('Sum: $2 \\cdot 3 + 4 = 10$')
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

test('finds the tags of the notes and goes to where one is used', async () => {
  await fs.mkdir(path.join(workspace, 'physics'), { recursive: true })
  await fs.writeFile(path.join(workspace, 'physics', 'waves.md'), '# Waves\n\nStanding waves #physics/waves\n')
  await fs.writeFile(path.join(workspace, 'review.md'), '---\ntags: [exam]\n---\nReview #physics and #exam\n\n```\n#notatag\n```\n')
  await openPalette()
  await input().fill('#')
  const options = palette().getByRole('option')
  await expect(options).toHaveText([/#exam\s*2×/, /#physics\s*1×/, /#physics\/waves\s*1×/])
  await input().fill('#phys')
  await expect(options.first()).toContainText('#physics')
  await input().press('Enter')
  // The places of #physics and of the tags under it.
  await expect(input()).toHaveValue('#physics ')
  await expect(options).toHaveCount(2)
  await input().press('End')
  await input().pressSequentially('waves')
  await expect(options).toHaveCount(1)
  await expect(options.first()).toContainText('waves.md:3')
  await input().press('Enter')
  await expect(palette()).toBeHidden()
  await expect(page.locator('.status-bar')).toContainText('Ln 3, Col')
})

test('goes to a line of the file in front, and back on Escape', async () => {
  const text = Array.from({ length: 80 }, (_, index) => `line ${index + 1}`).join('\n')
  await fs.writeFile(path.join(workspace, 'long.md'), text)
  await treeItem('long.md').click()
  await editor('long.md').getByText('line 1', { exact: true }).click()
  await expect(page.locator('.status-bar')).toContainText('Ln 1')

  await openPalette()
  await input().fill(':60')
  await expect(palette().getByRole('option').first()).toHaveText('Go to line 60')
  // Shown while typed: the line is selected and in view, the keyboard stays in the box.
  await expect(editor('long.md').getByText('line 60', { exact: true })).toBeInViewport()
  await expect(input()).toBeFocused()
  // Back to commands: the editor is where it was, for a command to act there.
  await input().fill('>')
  await expect(page.locator('.status-bar')).toContainText('Ln 1, Col')
  await input().fill(':60')
  await expect(page.locator('.status-bar')).toContainText('Ln 60')
  await input().press('Escape')
  await expect(page.locator('.status-bar')).toContainText('Ln 1, Col')
  await expect(editor('long.md').getByText('line 1', { exact: true })).toBeInViewport()

  // Closed by opening the file search: the line looked at is left too.
  await openPalette()
  await input().fill(':50')
  await expect(page.locator('.status-bar')).toContainText('Ln 50')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'quick-open'))
  await expect(palette()).toBeHidden()
  await expect(page.locator('.status-bar')).toContainText('Ln 1, Col')
  await page.keyboard.press('Escape')
  await editor('long.md').getByText('line 1', { exact: true }).click()

  // Several cursors are kept when the look is called off.
  await page.keyboard.press(`${modifier}+Alt+ArrowDown`)
  await expect(page.locator('.status-cursors')).toContainText('2')
  await openPalette()
  await input().fill(':40')
  await expect(page.locator('.status-cursors')).toHaveCount(0)
  await input().press('Escape')
  await expect(page.locator('.status-cursors')).toContainText('2')
  await editor('long.md').getByText('line 1', { exact: true }).click()

  await openPalette()
  await input().fill('：70:3')
  await input().press('Enter')
  await expect(palette()).toBeHidden()
  await expect(page.locator('.status-bar')).toContainText('Ln 70, Col 3')
  // Back returns to where the editor was before the line was looked at.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'navigate-back'))
  await expect(page.locator('.status-bar')).toContainText('Ln 1, Col')
})

test('hands a prefix typed in the file search to the palette, and opens a file at a line', async () => {
  await fs.writeFile(path.join(workspace, 'target.md'), 'one\ntwo\nthree\nfour\n')
  const search = () => page.getByRole('combobox').first()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'quick-open'))
  await search().fill('target:3')
  const first = page.getByRole('option').first()
  await expect(first).toContainText('target.md')
  await expect(first).toContainText('line 3')
  await search().press('Enter')
  await expect(page.locator('.status-bar')).toContainText('Ln 3, Col 1')

  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'quick-open'))
  await search().pressSequentially('>')
  await expect(palette()).toBeVisible()
  await expect(input()).toHaveValue('>')
  await input().pressSequentially('wkout')
  await expect(palette().getByRole('option').first()).toContainText('Work Out Result')
  // The keyboard goes back to the editor, where it was before the search box opened.
  await input().press('Escape')
  await expect(palette()).toBeHidden()
  await expect(editor('target.md').locator('.cm-content')).toBeFocused()
})
