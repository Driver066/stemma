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

test('links straight from the sandbox home to practice, and deletes it when it is left', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1024, 640))
  const root = await openSandbox()
  expect(path.basename(root)).toBe('Stemma Sandbox')
  await expect(page.locator('.title-bar')).toContainText('Stemma Sandbox')
  await expect(editor('Start here.md')).toContainText('This is a temporary folder')
  await expect(treeItem('00 Worked examples')).toBeVisible()
  await expect(treeItem('F Workflow tools')).toBeVisible()
  // The samples are files of a folder, like any other.
  expect(await fs.readFile(path.join(root, 'D Code and notebooks', '08 Running code', 'greet.py'), 'utf8')).toContain('input(')

  await editor('Start here.md').getByText('Edit a note', { exact: true }).click()
  const practice = editor('A Note basics/01 Editing modes and live preview/Exercises - Editing modes and live preview.md')
  await expect(practice).toContainText('Newton')
  await expect(page.locator('.status-exercises').first()).toHaveText(/^Basics 0\/[1-9]/)

  await page.locator('.sandbox-badge').getByRole('button', { name: 'Leave' }).click()
  await expect(page.locator('.sandbox-badge')).toHaveCount(0)
  await expect(treeItem('notes')).toBeVisible()
  expect(await currentRoot()).toBe(workspace)
  expect(await exists(path.dirname(root))).toBe(false)
})

test('runs the three routes linked from the hiking example', async () => {
  await openSandbox()
  await treeItem('00 Worked examples').click()
  const hike = '12 Elevation gain on a hike.md'
  await treeItem(hike).click()
  await editor('00 Worked examples/' + hike).getByText('ascent.py', { exact: true }).first().click()
  await expect(editor('D Code and notebooks/08 Running code/ascent.py')).toContainText('zip(')
  await page.locator('.samples-button').click()
  const panel = page.locator('.samples-panel')
  await expect(panel.locator('.sample-row')).toHaveCount(3)
  await panel.locator('.sample-run-all').click()
  await expect(panel.locator('.sample-row[data-status="passed"]')).toHaveCount(3, { timeout: 15000 })
})

test('counts current and unvisited exercises on the learning path before opening them', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1024, 640))
  const root = await openSandbox()
  const tables = '06 Tables/Exercises - Tables'
  const file = path.join(root, 'A Note basics', tables + '.md')
  const text = await fs.readFile(file, 'utf8')
  const exercises = findExercises(text)
  const basics = exercises.filter((item) => !item.optional)
  // The previous version counted all exercises together. A new basic exercise
  // increases the denominator, while completed optional work stays in history.
  const done = exercises.filter((item) => item !== basics.at(-1)).map((exercise) => exercise.title)
  const saved = JSON.stringify({ ['sandbox|' + tables]: { total: done.length, done } })
  await page.evaluate((value) => localStorage.setItem('stemma.exercises', value), saved)

  await treeItem('Learning path.md').click()
  const route = editor('Learning path.md')
  const row = (name: string) => route.locator('.cm-line').filter({ hasText: name })
  // CodeMirror renders only the lines near the viewport. The introduction wraps
  // differently on small screens, so scroll until the link itself is rendered.
  const tablesRow = row('Tables')
  await expect(async () => {
    if (!(await tablesRow.isVisible())) {
      await route.locator('.cm-scroller').evaluate((el) => el.scrollBy(0, el.clientHeight / 2))
    }
    await expect(tablesRow).toBeVisible({ timeout: 500 })
  }).toPass({ timeout: 10_000 })
  await tablesRow.scrollIntoViewIfNeeded()
  const count = (name: string) => row(name).locator('.cm-exercise-progress')
  await expect(count('Tables')).toHaveText(`Basics ${basics.length - 1}/${basics.length}`)
  await expect(count('Callouts')).toHaveText(/^Basics 0\/[1-9]\d*$/)
  expect(await page.evaluate(() => localStorage.getItem('stemma.exercises'))).toBe(saved)

  // Removing a completed exercise changes both counts while the path is open.
  await fs.writeFile(file, text.slice(basics[1].lineFrom))
  await expect(count('Tables')).toHaveText(`Basics ${basics.length - 2}/${basics.length - 1}`)

  await command('reset-exercises')
  await page.getByRole('button', { name: 'Reset sandbox progress' }).click()
  await expect(count('Tables')).toHaveText(`Basics 0/${basics.length - 1}`)
})

test('returns to the same sandbox and preserves a copy before an explicit reset', async () => {
  test.slow()
  const first = await openSandbox()
  const note = 'Start here.md'
  // The middle of the page may be a link to another note.
  await editor(note).locator('.cm-line').first().click({ position: { x: 5, y: 8 } })
  await page.keyboard.insertText('Still here')
  await command('save')
  await expect.poll(() => fs.readFile(path.join(first, note), 'utf8')).toContain('Still here')
  await command('sandbox-learning-path')
  await expect(editor('Learning path.md')).toContainText('A Note basics')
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
  await expect(treeItem('B Math and plots')).toBeVisible()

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
  await treeItem('B 数学与绘图').click()
  await expect(treeItem('07 公式库与计算')).toBeVisible()
  await editor('从这里开始.md').getByText('综合样例索引', { exact: true }).click()
  const index = editor('00 综合样例/综合样例索引.md')
  await index.getByText('01 借书情景复习卡', { exact: true }).click()
  await expect(editor('00 综合样例/01 借书情景复习卡.md')).toContainText('borrow')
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
  const inside = path.join(root, 'D Code and notebooks', '08 Running code')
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
  await treeItem('A Note basics').click()
  await treeItem(folder).click()
  await treeItem(note).click()
  const read = () => fs.readFile(path.join(root, 'A Note basics', folder, note), 'utf8')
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
