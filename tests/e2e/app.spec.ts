import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

let base: string
let workspace: string
let app: ElectronApplication
let page: Page

const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'

async function launch(locale = 'en'): Promise<void> {
  app = await electron.launch({
    // Chromium's sandbox cannot start as root, which is how CI containers run.
    args: ['.', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      STEMMA_WORKSPACE: workspace,
      STEMMA_USER_DATA: path.join(base, 'user-data'),
      // The tests check interface text, so they must not follow the system language.
      STEMMA_LOCALE: locale
    }
  })
  page = await app.firstWindow()
  await page.waitForSelector('.file-tree')
}

function editor(file: string) {
  return page.locator(`.editor-panel[data-path="${file}"]`)
}

test.beforeEach(async () => {
  base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-e2e-'))
  workspace = path.join(base, 'coursework')
  await fs.mkdir(path.join(workspace, 'notes'), { recursive: true })
  await fs.mkdir(path.join(workspace, 'code'))
  await fs.writeFile(
    path.join(workspace, 'notes', 'hw1.md'),
    '# Homework 1\n\nNewton: $F = ma$\n'
  )
  await fs.writeFile(path.join(workspace, 'code', 'util.py'), 'def area(r):\n    return 3.14 * r * r\n')
  await fs.writeFile(path.join(workspace, 'README.md'), 'Coursework\n')
  await fs.writeFile(path.join(base, 'outside.txt'), 'private')
  await launch()
})

test.afterEach(async () => {
  // A test may already have closed the app.
  await app.close().catch(() => undefined)
  await fs.rm(base, { recursive: true, force: true })
})

test('shows the workspace with folders before files', async () => {
  await expect(page.locator('.title-bar-title')).toHaveText('coursework')
  await expect(page.locator('.tree-root > li > .tree-row .tree-name')).toHaveText([
    'code',
    'notes',
    'README.md'
  ])
})

test('opens a file from the tree and saves edits to disk', async () => {
  await page.getByRole('treeitem', { name: 'notes' }).click()
  await page.getByRole('treeitem', { name: 'hw1.md' }).click()

  const panel = editor('notes/hw1.md')
  await expect(panel.locator('.cm-content')).toContainText('Newton: $F = ma$')

  await panel.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('Energy: $E = mc^2$')
  await expect(panel).toHaveAttribute('data-save-state', 'dirty')

  // Autosave writes the file without any further action.
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  const saved = await fs.readFile(path.join(workspace, 'notes', 'hw1.md'), 'utf8')
  expect(saved).toBe('# Homework 1\n\nNewton: $F = ma$\nEnergy: $E = mc^2$')
})

test('saves at once on the Save menu command', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  const panel = editor('README.md')
  await panel.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('saved now')

  // What File > Save (Cmd/Ctrl+S) sends to the page.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'save')
  )
  // Well inside the autosave delay, so this can only be the explicit save.
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 600 })
  expect(await fs.readFile(path.join(workspace, 'README.md'), 'utf8')).toBe(
    'Coursework\nsaved now'
  )
})

test('opens each file in one tab and reuses it', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  await page.getByRole('treeitem', { name: 'code' }).click()
  await page.getByRole('treeitem', { name: 'util.py' }).click()
  await page.getByRole('treeitem', { name: 'README.md' }).click()

  await expect(page.locator('.dv-tab')).toHaveCount(2)
  await expect(editor('README.md')).toBeVisible()
  await expect(page.getByRole('treeitem', { name: 'README.md' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
})

test('does not overwrite a file that changed on disk', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  const panel = editor('README.md')
  await expect(panel.locator('.cm-content')).toContainText('Coursework')

  // Another program edits the file while it is open.
  const file = path.join(workspace, 'README.md')
  await fs.writeFile(file, 'Edited in another app\n')
  const later = new Date(Date.now() + 10_000)
  await fs.utimes(file, later, later)

  await panel.locator('.cm-content').click()
  await page.keyboard.type('my edit ')
  await expect(panel.getByRole('alert')).toContainText('changed outside Stemma', { timeout: 5000 })
  expect(await fs.readFile(file, 'utf8')).toBe('Edited in another app\n')

  await panel.getByRole('button', { name: 'Reload from disk' }).click()
  await expect(panel.locator('.cm-content')).toHaveText('Edited in another app')
  await expect(panel.getByRole('alert')).toHaveCount(0)
})

test('saves unsaved edits when the window closes', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  const panel = editor('README.md')
  await panel.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('last words')

  // Close right away, before autosave has had time to run.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())
  await expect
    .poll(() => fs.readFile(path.join(workspace, 'README.md'), 'utf8'))
    .toBe('Coursework\nlast words')
})

test('asks before closing when changes could not be saved', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  const panel = editor('README.md')
  await expect(panel.locator('.cm-content')).toContainText('Coursework')

  const file = path.join(workspace, 'README.md')
  await fs.writeFile(file, 'Edited in another app\n')
  const later = new Date(Date.now() + 10_000)
  await fs.utimes(file, later, later)
  await panel.locator('.cm-content').click()
  await page.keyboard.type('my edit ')
  await expect(panel.getByRole('alert')).toBeVisible({ timeout: 5000 })

  // Answer the confirmation with "Cancel": the window stays open.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 0
  })
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())
  await page.waitForTimeout(500)
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1)
  await expect(panel.locator('.cm-content')).toContainText('my edit')

  // Opening another folder is held back for the same reason.
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'open-folder')
  )
  await expect(page.locator('.app-notice')).toContainText('Could not save README.md')
  await expect(panel).toBeVisible()

  // Answer with "Close Anyway": the window closes and the disk version is kept.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBoxSync = () => 1
  })
  const windowClosed = page.waitForEvent('close')
  await app
    .evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.close())
    // Closing the last window can end the app before the call returns.
    .catch(() => undefined)
  await windowClosed
  expect(await fs.readFile(file, 'utf8')).toBe('Edited in another app\n')
})

test('keeps Windows line endings when saving', async () => {
  await fs.writeFile(path.join(workspace, 'windows.md'), 'first\r\nsecond\r\n')
  await page.getByRole('button', { name: 'Refresh' }).click()
  await page.getByRole('treeitem', { name: 'windows.md' }).click()

  const panel = editor('windows.md')
  await expect(panel.locator('.cm-line')).toHaveText(['first', 'second', ''])
  await panel.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('third')
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })

  expect(await fs.readFile(path.join(workspace, 'windows.md'), 'utf8')).toBe(
    'first\r\nsecond\r\nthird'
  )
})

test('expands folders named like built-in object properties', async () => {
  await fs.mkdir(path.join(workspace, 'constructor'))
  await fs.writeFile(path.join(workspace, 'constructor', 'inner.md'), 'x')
  await page.getByRole('button', { name: 'Refresh' }).click()

  await page.getByRole('treeitem', { name: 'constructor' }).click()
  await expect(page.getByRole('treeitem', { name: 'inner.md' })).toBeVisible()
})

test('restores open tabs after a restart', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  await expect(editor('README.md')).toBeVisible()
  // The layout is stored a moment after it changes.
  await page.waitForTimeout(600)

  await app.close()
  await launch()

  await expect(editor('README.md').locator('.cm-content')).toContainText('Coursework')
})

test('cannot reach files outside the workspace', async () => {
  const error = await page.evaluate(() =>
    window.stemma.fs.read('../outside.txt').then(
      () => null,
      (reason: Error) => reason.message
    )
  )
  expect(error).toContain('outside the workspace')
})

test('shows the interface in Simplified Chinese for a Chinese system language', async () => {
  await app.close()
  await launch('zh-Hans-CN')

  await expect(page.locator('.file-tree-header')).toContainText('文件')
  await expect(page.locator('.watermark')).toContainText('没有打开的文件')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-CN')

  const fileMenu = await app.evaluate(({ Menu }) =>
    Menu.getApplicationMenu()?.items.map((item) => item.label)
  )
  expect(fileMenu).toContain('文件')

  const error = await page.evaluate(() =>
    window.stemma.fs.read('../outside.txt').then(
      () => null,
      (reason: Error) => reason.message
    )
  )
  expect(error).toContain('路径不在当前文件夹内')
})
