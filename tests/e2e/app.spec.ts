import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, launch, modifier, page, useWorkspace, workspace } from './harness'

useWorkspace()

test('shows the workspace with folders before files', async () => {
  await expect(page.locator('.search-button')).toHaveText('coursework')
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
  await expect(panel.locator('.cm-content')).toContainText('Newton:')

  await panel.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('Energy: $E = mc^2$')
  await expect(panel).toHaveAttribute('data-save-state', 'dirty')

  // Allow for the autosave delay and disk I/O on a busy runner.
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 10_000 })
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
  await page.getByRole('treeitem', { name: 'README.md' }).click({ modifiers: [modifier] })
  await page.getByRole('treeitem', { name: 'code' }).click({ modifiers: [modifier] })
  await page.getByRole('treeitem', { name: 'util.py' }).click({ modifiers: [modifier] })
  await page.getByRole('treeitem', { name: 'README.md' }).click({ modifiers: [modifier] })

  await expect(page.locator('.dv-tab')).toHaveCount(2)
  await expect(editor('README.md')).toBeVisible()
  await expect(page.getByRole('treeitem', { name: 'README.md' })).toHaveAttribute(
    'aria-selected',
    'true'
  )
})

test('takes a tab closed from the overflow list out of the list', async () => {
  // Full-width tabs, so that they overflow (narrower tabs fit more).
  await page.evaluate(() => window.stemma.settings.update({ tabWidth: 'full' }))
  const names = Array.from(
    { length: 10 },
    (_, i) => `MATH_5520H_Midterm2_Chapter_${i + 1}_Solutions.md`
  )
  for (const name of names) await fs.writeFile(path.join(workspace, name), `# ${name}\n`)
  for (const name of names) {
    await page.getByRole('treeitem', { name, exact: true }).click({ modifiers: [modifier] })
    await expect(editor(name)).toBeVisible()
  }

  // The tabs do not fit, so the rest are in a list behind the chevron.
  await page.locator('.dv-tabs-overflow-dropdown-root').click()
  const list = page.locator('.dv-tabs-overflow-container')
  const rows = list.locator('.dv-tab')
  const count = await rows.count()
  expect(count).toBeGreaterThan(1)

  const first = rows.first()
  const closed = (await first.locator('.editor-tab-name').textContent()) ?? ''
  await first.hover()
  await first.locator('.editor-tab-close').click()

  // The tab is gone from the header and from the list, which stays open.
  await expect(
    page.locator('.dv-tabs-container .editor-tab-name', { hasText: closed })
  ).toHaveCount(0)
  await expect(rows).toHaveCount(count - 1)
  await expect(list.locator('.editor-tab-name', { hasText: closed })).toHaveCount(0)

  // Closing the last row hides the list.
  while ((await rows.count()) > 0) {
    await rows.first().hover()
    await rows.first().locator('.editor-tab-close').click()
  }
  await expect(list).toHaveCount(0)
})

test('does not overwrite a file that changed on disk', async () => {
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  const panel = editor('README.md')
  await expect(panel.locator('.cm-content')).toContainText('Coursework')

  await panel.locator('.cm-line').first().click()
  await page.keyboard.type('my edit ')

  // Another program edits the file before the edit above has been saved.
  const file = path.join(workspace, 'README.md')
  await fs.writeFile(file, 'Edited in another app\n')
  const later = new Date(Date.now() + 10_000)
  await fs.utimes(file, later, later)

  await expect(panel.getByRole('alert')).toContainText('changed outside Stemma', { timeout: 5000 })
  await panel.getByRole('button', { name: 'Dismiss' }).click()
  await expect(panel.getByRole('alert')).toHaveCount(0)
  await page.locator('.status-save[data-state=conflict]').click()
  await expect(panel.getByRole('alert')).toBeVisible()
  expect(await fs.readFile(file, 'utf8')).toBe('Edited in another app\n')

  await panel.getByRole('button', { name: 'Reload from disk' }).click()
  await expect(panel.locator('.cm-line').first()).toHaveText('Edited in another app')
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

  // The edit comes first: a file with no changes of its own would just
  // take the new text from the disk, as soon as the change is noticed.
  await panel.locator('.cm-content').click()
  await page.keyboard.type('my edit ')
  const file = path.join(workspace, 'README.md')
  await fs.writeFile(file, 'Edited in another app\n')
  const later = new Date(Date.now() + 10_000)
  await fs.utimes(file, later, later)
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

test('calls itself Stemma, which is the name the macOS app menu shows', async () => {
  expect(await app.evaluate(({ app: electronApp }) => electronApp.name)).toBe('Stemma')
})

test('compares a conflict, rejects a new disk change and saves the editor version beside it', async () => {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await page.getByRole('treeitem', { name: 'README.md' }).click()
  const panel = editor('README.md')
  await panel.locator('.cm-line').first().click()
  await page.keyboard.press(modifier + '+End')
  await page.keyboard.type('my text')
  const file = path.join(workspace, 'README.md')
  await fs.writeFile(file, 'external change\n')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'save'))
  await panel.getByRole('button', { name: 'Compare changes' }).click()
  const dialog = page.locator('.version-dialog')
  await expect(dialog).toContainText('my text')
  await expect(dialog).toContainText('external change')
  await page.keyboard.press('Escape')
  expect(await fs.readFile(file, 'utf8')).toBe('external change\n')
  await panel.getByRole('button', { name: 'Compare changes' }).click()
  await dialog.getByRole('button', { name: 'Overwrite…' }).click()
  await fs.writeFile(file, 'changed again\n')
  await dialog.getByRole('button', { name: 'Confirm overwrite' }).click()
  await expect(page.locator('.app-notice')).toContainText('changed again')
  await panel.getByRole('button', { name: 'Save my copy' }).click()
  await expect(editor('README-2.md').locator('.cm-content')).toContainText('my text')
  await expect(panel).toHaveAttribute('data-save-state', 'saved')
  await expect(panel.locator('.cm-content')).toContainText('changed again')
  expect(await fs.readFile(file, 'utf8')).toBe('changed again\n')
})

for (const action of ['moved', 'deleted']) {
  test('offers exclusive recreation when the file was ' + action, async () => {
    await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
    await page.getByRole('treeitem', { name: 'README.md' }).click()
    const panel = editor('README.md')
    await panel.locator('.cm-line').first().click()
    await page.keyboard.type('mine')
    const file = path.join(workspace, 'README.md')
    if (action === 'moved') await fs.rename(file, file + '.bak')
    else await fs.unlink(file)
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'save'))
    const recreate = panel.getByRole('button', { name: 'Recreate here' })
    await expect(recreate).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Reload from disk' })).toHaveCount(0)
    await recreate.click()
    await expect(panel).toHaveAttribute('data-save-state', 'saved')
    expect(await fs.readFile(file, 'utf8')).toContain('mine')
    if (action === 'moved') expect(await fs.readFile(file + '.bak', 'utf8')).not.toContain('mine')
  })
}
