import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { findExercises } from '../../src/shared/exercises'
import { app, base, editor, launch, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const currentRoot = async (): Promise<string | undefined> =>
  (await page.evaluate(() => window.stemma.workspace.current()))?.root

async function command(name: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, command) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', command)
  }, name)
}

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
  // A small screen, as on CI's Macs, shows only the top of the guide.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1024, 640))
  const root = await openSandbox()
  expect(path.basename(root)).toBe('Stemma Sandbox')
  await expect(page.locator('.title-bar')).toContainText('Stemma Sandbox')
  await expect(editor('Start here.md')).toContainText('This is a temporary folder')
  await expect(treeItem('01 Editing modes and live preview')).toBeVisible()
  await expect(treeItem('14 Browser')).toBeVisible()
  // The samples are files of a folder, like any other.
  expect(await fs.readFile(path.join(root, '08 Running code', 'greet.py'), 'utf8')).toContain('input(')

  // A link in the guide leads to a folder's guide. The editor draws only
  // the lines in view, so the list of guides is scrolled into view first.
  const link = editor('Start here.md').getByText('03 Callouts', { exact: true })
  await expect(async () => {
    await editor('Start here.md').locator('.cm-scroller').evaluate((scroller) => scroller.scrollBy(0, 200))
    await expect(link).toBeVisible({ timeout: 500 })
  }).toPass()
  await link.click()
  await expect(editor('03 Callouts/Guide - Callouts.md')).toContainText('Callouts are written as in Obsidian')

  await page.locator('.sandbox-badge').getByRole('button', { name: 'Leave' }).click()
  await expect(page.locator('.sandbox-badge')).toHaveCount(0)
  await expect(treeItem('notes')).toBeVisible()
  expect(await currentRoot()).toBe(workspace)
  expect(await exists(path.dirname(root))).toBe(false)
})

test('counts current and unvisited exercises on the learning path before opening them', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1024, 640))
  const root = await openSandbox()
  const tables = '06 Tables/Exercises - Tables'
  const file = path.join(root, tables + '.md')
  const text = await fs.readFile(file, 'utf8')
  const exercises = findExercises(text)
  // The previous version had four fewer exercises, all completed.
  const done = exercises.slice(0, -4).map((exercise) => exercise.title)
  const saved = JSON.stringify({ ['sandbox|' + tables]: { total: done.length, done } })
  await page.evaluate((value) => localStorage.setItem('stemma.exercises', value), saved)

  await treeItem('Learning path.md').click()
  const route = editor('Learning path.md')
  const row = (name: string) => route.locator('.cm-line').filter({ hasText: name })
  // CodeMirror renders only the lines near the viewport. The introduction wraps
  // differently on small screens, so scroll until the link itself is rendered.
  const tablesRow = row('Exercises - Tables')
  await expect(async () => {
    if (!(await tablesRow.isVisible())) {
      await route.locator('.cm-scroller').evaluate((el) => el.scrollBy(0, el.clientHeight / 2))
    }
    await expect(tablesRow).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 10_000 })
  await tablesRow.scrollIntoViewIfNeeded()
  const count = (name: string) => row(name).locator('.cm-exercise-progress')
  await expect(count('Exercises - Tables')).toHaveText(`${done.length}/${exercises.length}`)
  await expect(count('Exercises - Callouts')).toHaveText(/^0\/[1-9]\d*$/)
  expect(await page.evaluate(() => localStorage.getItem('stemma.exercises'))).toBe(saved)

  // Removing a completed exercise changes both counts while the path is open.
  await fs.writeFile(file, text.slice(exercises[1].lineFrom))
  await expect(count('Exercises - Tables')).toHaveText(`${done.length - 1}/${exercises.length - 1}`)

  await command('reset-exercises')
  await page.getByRole('button', { name: 'Reset sandbox progress' }).click()
  await expect(count('Exercises - Tables')).toHaveText(`0/${exercises.length - 1}`)
})

test('returns to the same sandbox and preserves a copy before an explicit reset', async () => {
  test.slow()
  const first = await openSandbox()
  const note = 'Start here.md'
  await editor(note).locator('.cm-content').first().click()
  await page.keyboard.insertText('Still here')
  await command('save')
  await expect.poll(() => fs.readFile(path.join(first, note), 'utf8')).toContain('Still here')
  await command('sandbox-learning-path')
  await expect(editor('Learning path.md')).toContainText('Stage 1')
  await expect(editor('Learning path.md')).not.toContainText('%%exercise-progress%%')
  await command('open-sandbox')
  await expect(editor(note)).toBeVisible()
  expect(await currentRoot()).toBe(first)
  await expect(editor(note)).toContainText('Still here')

  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  expect(await page.evaluate(() => window.stemma.workspace.resetSandbox())).toBeNull()
  expect(await currentRoot()).toBe(first)
  const copies = path.join(base, 'copies')
  await fs.mkdir(copies)
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [chosen] })) as typeof dialog.showOpenDialog
  }, first)
  await expect(page.evaluate(() => window.stemma.workspace.copySandbox())).rejects.toThrow(/outside/)
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [chosen] })) as typeof dialog.showOpenDialog
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
  }, copies)
  await command('copy-sandbox')
  await expect(page.getByText(/Practice files copied to/).first()).toBeVisible({ timeout: 15000 })
  const copy = path.join(copies, (await fs.readdir(copies))[0])
  await command('reset-sandbox')
  await expect.poll(currentRoot, { timeout: 15000 }).not.toBe(first)
  const second = (await currentRoot())!
  expect(await fs.readFile(path.join(copy, note), 'utf8')).toContain('Still here')
  expect(await fs.readFile(path.join(second, note), 'utf8')).not.toContain('Still here')
  expect(await exists(path.dirname(first))).toBe(false)
  await expect(treeItem('02 Math and snippets')).toBeVisible()

  await app.close()
  expect(await exists(path.dirname(second))).toBe(false)

  // The next start opens the folder that was open before the sandbox.
  await launch()
  expect(await currentRoot()).toBe(workspace)
})

test('resets only the selected folder and keeps the other histories after restart', async () => {
  const first = path.join(base, 'biology') + '|quiz'
  const second = path.join(base, 'physics') + '|quiz'
  const history = { total: 1, done: ['Task'] }
  const personal = { [first]: history, [second]: history }
  await page.evaluate((data) => localStorage.setItem('stemma.exercises', JSON.stringify(data)), { ...personal, 'sandbox|quiz': history })
  const stored = () => page.evaluate(() => JSON.parse(localStorage.getItem('stemma.exercises') ?? '{}'))
  await command('reset-exercises')
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('radio')).toHaveCount(3)
  await expect(dialog.getByRole('radio').first()).toBeChecked()
  await dialog.getByRole('button', { name: 'Cancel' }).click()
  expect(await stored()).toEqual({ ...personal, 'sandbox|quiz': history })
  await command('reset-exercises')
  await dialog.getByRole('button', { name: 'Reset sandbox progress' }).click()
  expect(await stored()).toEqual(personal)
  await command('reset-exercises')
  await dialog.getByRole('radio', { name: /physics/ }).check()
  await dialog.getByRole('button', { name: 'Reset this folder’s progress' }).click()
  expect(await stored()).toEqual({ [first]: history })
  await app.close()
  await launch()
  expect(await stored()).toEqual({ [first]: history })
})

test('keeps practice layouts local, restores each group and shares on explicit confirmation', async () => {
  test.slow()
  const buttons = ['md.italic', 'md.bold', 'math.greek.alpha']
  await page.evaluate((markdown) => window.stemma.settings.update({
    formatBarLayout: { markdown, latex: null },
    panelLayout: { left: ['files', 'outline', 'links'], right: ['functions'], hidden: ['functions'] }
  }), buttons)
  const personal = await storedSettings()
  await openSandbox()
  await command('settings')
  await page.getByRole('tab', { name: 'Appearance', exact: true }).click()
  const panels = page.locator('[data-practice="panels"]')
  const resetPanels = page.getByRole('button', { name: 'Restore Default Layout' })
  await resetPanels.click()
  await expect(resetPanels).toBeDisabled()
  await panels.getByRole('button', { name: 'Restore my layout' }).click()
  await expect(resetPanels).toBeEnabled()
  await resetPanels.click()
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  const format = page.locator('[data-practice="format"]')
  const rows = page.locator('.format-bar-row')
  await expect(rows).toHaveCount(3)
  await page.getByRole('button', { name: 'Restore the default buttons' }).click()
  await expect(rows).not.toHaveCount(3)
  // A settings broadcast from the main process keeps the exercise in progress.
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await expect(rows).not.toHaveCount(3)
  await format.getByRole('button', { name: 'Restore my layout' }).click()
  await expect(rows).toHaveCount(3)
  await page.getByRole('button', { name: 'Restore the default buttons' }).click()
  await format.getByRole('button', { name: 'Apply to my settings…' }).click()
  await format.getByRole('button', { name: 'Cancel' }).click()
  expect((await storedSettings()).formatBarLayout).toEqual(personal.formatBarLayout)
  expect((await storedSettings()).panelLayout).toEqual(personal.panelLayout)
  await page.locator('.sandbox-badge button').click()
  await expect(page.locator('.sandbox-badge')).toHaveCount(0)
  await command('settings')
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await expect(format).toHaveCount(0)
  await expect(rows).toHaveCount(3)
  await openSandbox()
  await command('settings')
  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await page.getByRole('button', { name: 'Restore the default buttons' }).click()
  await format.getByRole('button', { name: 'Apply to my settings…' }).click()
  await format.getByRole('button', { name: 'Apply to all windows' }).click()
  await expect.poll(async () => (await storedSettings()).formatBarLayout).toEqual({ markdown: null, latex: null })
  expect((await storedSettings()).panelLayout).toEqual(personal.panelLayout)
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

const isRunning = (pid: number): boolean => {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

test('ends the terminals of the sandbox when it is left, and keeps those of the folder before', async () => {
  const windows = process.platform === 'win32'
  const savePid = (file: string) => (windows ? `Set-Content -Path "${file}" -Value $PID -Encoding ascii` : `echo $$ > "${file}"`)
  const pidOf = async (file: string): Promise<number> => {
    await expect.poll(() => fs.readFile(file, 'utf8').catch(() => '')).toMatch(/\d/)
    return Number((await fs.readFile(file, 'utf8')).trim())
  }
  const menu = (name: string) =>
    app.evaluate(({ BrowserWindow }, command) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', command), name)
  const type = async (text: string) => {
    await page.locator('.output-panel .xterm').last().click()
    await page.keyboard.type(text)
    await page.keyboard.press('Enter')
  }

  await menu('toggle-terminal')
  await expect(page.locator('.output-panel .xterm')).toBeVisible()
  const ownPid = path.join(path.dirname(workspace), 'own.pid')
  await type(savePid(ownPid))
  const own = await pidOf(ownPid)

  await openSandbox()
  await menu('new-terminal')
  const tabs = page.locator('.output-panel .terminal-tab')
  await expect(tabs).toHaveCount(2)
  const sandboxPid = path.join(path.dirname(workspace), 'sandbox.pid')
  await type(savePid(sandboxPid))
  const inSandbox = await pidOf(sandboxPid)

  await page.locator('.sandbox-badge').getByRole('button', { name: 'Leave' }).click()
  await expect(treeItem('notes')).toBeVisible()
  await expect.poll(() => isRunning(inSandbox)).toBe(false)
  expect(isRunning(own)).toBe(true)

  // Check that the original shell still accepts commands and let it finish
  // before Electron shuts down the Windows terminal workers.
  await tabs.first().getByRole('tab').click()
  await type('exit')
  await expect(tabs.first()).toHaveAttribute('data-exited', 'true', { timeout: 10000 })
})

test('refuses to open a folder inside the sandbox, which leaving it would delete', async () => {
  const root = await openSandbox()
  const inside = path.join(root, '08 Running code')
  await app.evaluate(({ dialog }, chosen) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [chosen] })) as typeof dialog.showOpenDialog
  }, inside)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-folder'))
  await expect(page.locator('.app-notice')).toContainText('cannot be opened on its own')
  expect(await currentRoot()).toBe(root)
  expect(await exists(inside)).toBe(true)
})

test('Replace All in the sandbox fixes the examples without rewriting the exercise or its checks', async () => {
  const root = await openSandbox()
  const folder = '13 Organizing notes'
  const note = 'Exercises - Organizing notes.md'
  await treeItem(folder).click()
  await treeItem(note).click()
  const read = () => fs.readFile(path.join(root, folder, note), 'utf8')
  const before = await read()
  // The harness starts with automatic saving on, which already completes one unrelated exercise.
  const done = () => page.evaluate(() => {
    const stored = JSON.parse(localStorage.getItem('stemma.exercises') ?? '{}') as Record<string, { done: string[] }>
    return stored['sandbox|13 Organizing notes/Exercises - Organizing notes']?.done ?? []
  })
  const replacements = ['Change several files at once', 'The match left on purpose']
  await expect.poll(done).toContain('Save automatically')
  for (const title of replacements) expect(await done()).not.toContain(title)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'replace-in-files'))
  await page.getByRole('combobox', { name: 'Search the text of all files' }).fill('acceleraton')
  await page.getByRole('textbox', { name: 'Replace with' }).fill('acceleration')
  const matches = page.locator('.quick-open-item')
  await expect(matches).toHaveCount(4)
  const kept = matches.filter({ hasText: 'deliberate example' })
  await kept.hover()
  await kept.getByRole('button', { name: 'Leave this match out' }).click()
  await expect(matches).toHaveCount(3)
  await page.getByRole('button', { name: 'Replace All · 2 files', exact: true }).click()
  await expect(page.locator('.quick-open-summary')).toContainText('Replaced 3 matches in 2 files.')
  await page.keyboard.press('Escape')
  // Both checks on the sample notes must now hold.
  await expect.poll(done).toEqual(expect.arrayContaining(replacements))
  expect(await read()).toBe(before)
})
