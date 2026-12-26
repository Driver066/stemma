import { _electron as electron, expect, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, page, useWorkspace, workspace } from './harness'

useWorkspace()

const rootOf = async (target: Page): Promise<string | undefined> =>
  (await target.evaluate(() => window.stemma.workspace.current()))?.root

/** Opens a new window and waits for its page. */
async function newWindow(from: Page = page): Promise<Page> {
  const opened = app.waitForEvent('window')
  await from.evaluate(() => window.stemma.workspace.newWindow())
  const created = await opened
  await created.waitForLoadState('domcontentloaded')
  return created
}

/** Makes the next folder picker choose `folder`. */
async function pickNext(folder: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showOpenDialog
    dialog.showOpenDialog = (async () => {
      dialog.showOpenDialog = original
      return { canceled: false, filePaths: [chosen] }
    }) as typeof dialog.showOpenDialog
  }, folder)
}

async function makeFolder(name: string, files: Record<string, string>): Promise<string> {
  const folder = path.join(base, name)
  await fs.mkdir(folder, { recursive: true })
  for (const [file, text] of Object.entries(files)) await fs.writeFile(path.join(folder, file), text)
  return folder
}

test('opens folders in windows of their own, and lists them as recent', async () => {
  const physics = await makeFolder('physics', { 'waves.md': '# Waves\n' })

  // A new window starts on the welcome page, and the first keeps its folder.
  const second = await newWindow()
  await expect(second.locator('.welcome')).toBeVisible()
  expect(await rootOf(page)).toBe(workspace)
  expect(await rootOf(second)).toBeUndefined()

  // Picking a folder there opens it there only.
  await pickNext(physics)
  await second.getByRole('button', { name: 'Open Folder…' }).click()
  await expect(second.getByRole('treeitem', { name: 'waves.md', exact: true })).toBeVisible()
  expect(await rootOf(second)).toBe(physics)
  expect(await rootOf(page)).toBe(workspace)
  await expect(page.getByRole('treeitem', { name: 'waves.md', exact: true })).toHaveCount(0)
  // Each page reads files from its own folder.
  expect((await second.evaluate(() => window.stemma.fs.read('waves.md'))).content).toBe('# Waves\n')
  expect((await page.evaluate(() => window.stemma.fs.read('README.md'))).content).toBe('Coursework\n')
  expect(await second.title()).toBe('physics — Stemma')

  // A change on disk shows in the window of its folder.
  await fs.writeFile(path.join(physics, 'optics.md'), '# Optics\n')
  await expect(second.getByRole('treeitem', { name: 'optics.md', exact: true })).toBeVisible()

  // A folder that another window shows is not opened twice: that window comes forward.
  expect(await second.evaluate((folder) => window.stemma.workspace.openRecent(folder), workspace)).toBeNull()
  expect(await rootOf(second)).toBe(physics)

  // A third window lists the folder among the recent ones, as open in another window.
  const third = await newWindow()
  const recent = third.locator('.recent-folders')
  await expect(recent.getByRole('button', { name: 'Open physics' })).toContainText('Open in another window')

  // The File menu lists it too, under Open Recent.
  const recentMenu = await app.evaluate(({ Menu }) => {
    const file = Menu.getApplicationMenu()?.items.find((item) => item.label === 'File')
    const submenu = file?.submenu?.items.find((item) => item.label === 'Open Recent')?.submenu
    return submenu?.items.map((item) => item.label)
  })
  expect(recentMenu?.[0]).toContain('physics')
  expect(recentMenu).toContain('Clear Recently Opened')

  // Closing the second window frees its folder, which the third then opens.
  await second.close()
  await recent.getByRole('button', { name: 'Open physics' }).click()
  await expect(third.getByRole('treeitem', { name: 'waves.md', exact: true })).toBeVisible()
  expect(await rootOf(third)).toBe(physics)
})

test('removes a folder from the recent list, and clears it', async () => {
  const one = await makeFolder('one', { 'a.md': 'a\n' })
  const two = await makeFolder('two', { 'b.md': 'b\n' })
  const other = await newWindow()
  for (const folder of [one, two]) {
    await pickNext(folder)
    await other.evaluate(() => window.stemma.workspace.pick())
  }
  const third = await newWindow()
  const recent = third.locator('.recent-folders')
  await expect(recent.locator('.recent-folder-name')).toHaveText(['two', 'one'])
  await recent.getByRole('button', { name: 'Open one', exact: true }).hover()
  await recent.getByRole('button', { name: 'Remove from the list: one', exact: true }).click()
  await expect(recent.locator('.recent-folder-name')).toHaveText(['two'])

  await third.evaluate(() => window.stemma.workspace.forgetRecent(null))
  await expect(recent).toHaveCount(0)
})

test('opens the folders of its windows again at the next start', async () => {
  const physics = await makeFolder('physics', { 'waves.md': '# Waves\n' })
  const second = await newWindow()
  await pickNext(physics)
  await second.getByRole('button', { name: 'Open Folder…' }).click()
  await expect(second.getByRole('treeitem', { name: 'waves.md', exact: true })).toBeVisible()
  // A window in the sandbox opens again on the folder it showed before.
  await page.evaluate(() => window.stemma.workspace.openSandbox())
  await app.close()

  // Started without a folder named, as the app is outside tests.
  const env: Record<string, string> = { ...(process.env as Record<string, string>) }
  delete env.STEMMA_WORKSPACE
  const packaged = process.env.STEMMA_APP
  let again: ElectronApplication | null = null
  try {
    again = await electron.launch({
      ...(packaged ? { executablePath: packaged } : {}),
      args: [...(packaged ? [] : ['.']), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
      env: { ...env, STEMMA_USER_DATA: path.join(base, 'user-data'), STEMMA_LOCALE: 'en' }
    })
    const started = again
    await expect.poll(() => started.windows().length).toBe(2)
    const roots = await Promise.all(
      started.windows().map((target) => rootOf(target))
    )
    expect(roots.sort()).toEqual([workspace, physics].sort())
  } finally {
    await again?.close()
  }
})

test('opens a new window from the File menu, with its shortcut', async () => {
  const item = await app.evaluate(({ Menu }) => {
    const file = Menu.getApplicationMenu()?.items.find((entry) => entry.label === 'File')
    const found = file?.submenu?.items.find((entry) => entry.label === 'New Window')
    return { accelerator: found?.accelerator ?? null }
  })
  expect(item.accelerator).toMatch(/Shift/)
  expect(item.accelerator).toMatch(/\+N$/)
  const opened = app.waitForEvent('window')
  await app.evaluate(({ Menu }) => {
    const file = Menu.getApplicationMenu()?.items.find((entry) => entry.label === 'File')
    file?.submenu?.items.find((entry) => entry.label === 'New Window')?.click()
  })
  const window = await opened
  await expect(window.locator('.welcome')).toBeVisible()
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(2)
})

test('shares the scratchpad between windows, as they change', async () => {
  const physics = await makeFolder('physics', { 'waves.md': '# Waves\n' })
  const second = await newWindow()
  await pickNext(physics)
  await second.getByRole('button', { name: 'Open Folder…' }).click()
  await expect(second.getByRole('treeitem', { name: 'waves.md', exact: true })).toBeVisible()

  // Each window shows the calculator; the menu would send this to the window in front.
  const showCalculator = async (target: Page): Promise<void> => {
    const id = await target.evaluate(() => window.stemma.pageId)
    await app.evaluate(({ webContents }, page) => webContents.fromId(page)?.send('menu:command', 'show-draft-calculator'), id)
  }
  await showCalculator(second)
  await showCalculator(page)
  const input = page.locator('.drafts .calc-input')
  await expect(input).toBeFocused()
  await page.keyboard.type('6*7')
  await page.keyboard.press('Enter')
  await expect(page.locator('.drafts .calc-entry')).toHaveCount(1)

  // The other window, open all along, shows the calculation too, to go on from.
  const entries = second.locator('.drafts .calc-entry')
  await expect(entries).toHaveCount(1)
  await expect(entries.first().locator('.calc-entry-value')).toContainText('42')
})
