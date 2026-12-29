import { _electron as electron, test } from '@playwright/test'
import type { ElectronApplication, Page } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * Shared setup for the end-to-end tests: every test gets a fresh workspace
 * folder and a freshly started app. The exported variables are reassigned
 * before each test.
 */

export let base: string
export let workspace: string
export let app: ElectronApplication
export let page: Page

export const modifier = process.platform === 'darwin' ? 'Meta' : 'Control'

/** A Python with SymPy, by its full path; the one found from a login shell may not have it. */
export function sympyPython(): string {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import sympy, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 30000 }).trim()
    } catch {
      // Not this one.
    }
  }
  throw new Error('These tests need a Python with SymPy: python -m pip install sympy')
}

/** Whether a program can be started, including .exe launchers on Windows. */
export function installed(command: string): boolean {
  try {
    execFileSync(command, ['--version'], { stdio: 'ignore', timeout: 20000 })
    return true
  } catch {
    return false
  }
}

/**
 * Starts the app on the test's folder. `beforeWindow` runs in the test once
 * the app has started and before its window is waited for, such as to answer
 * a question that the window asks as it opens.
 */
export async function launch(locale = 'en', beforeWindow?: () => Promise<void>): Promise<void> {
  // STEMMA_APP names a packaged app to test instead of the sources.
  const packaged = process.env.STEMMA_APP
  app = await electron.launch({
    ...(packaged ? { executablePath: packaged } : {}),
    // Chromium's sandbox cannot start as root, which is how CI containers run.
    args: [...(packaged ? [] : ['.']), ...(process.platform === 'linux' ? ['--no-sandbox'] : [])],
    env: {
      ...process.env,
      STEMMA_WORKSPACE: workspace,
      STEMMA_USER_DATA: path.join(base, 'user-data'),
      // Most tests expect edits to be saved by themselves; those of saving by hand turn it off.
      STEMMA_DEFAULT_SETTINGS: JSON.stringify({ autoSave: true }),
      // The tests check interface text, so they must not follow the system language.
      STEMMA_LOCALE: locale
    }
  })
  await beforeWindow?.()
  page = await app.firstWindow()
  await page.waitForSelector('.file-tree')
}

/** Brings a panel of the side bars to the front, as its View menu item does. */
export async function showPanel(panel: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', `show-${name}`)
  }, panel)
}

/** With both sidebars open, Settings may use its compact category menu. */
export async function chooseSettingsCategory(name: string): Promise<void> {
  const nav = page.locator('.settings-nav')
  await nav.waitFor()
  const picker = nav.getByRole('combobox', { name: 'Settings category' })
  if (await picker.isVisible()) await picker.selectOption({ label: name })
  else await nav.getByRole('tab', { name, exact: true }).click()
}

export function editor(file: string) {
  return page.locator(`.editor-panel[data-path="${file}"]`)
}

export function treeItem(name: string) {
  return page.getByRole('treeitem', { name, exact: true })
}

/** Reads a workspace file, or returns null if it does not exist. */
export async function readFile(relPath: string): Promise<string | null> {
  return fs.readFile(path.join(workspace, relPath), 'utf8').catch(() => null)
}

/**
 * The settings as stored on disk. Empty until the app has stored them for
 * the first time, so that a test can wait for a setting to arrive.
 */
export async function storedSettings(): Promise<Record<string, unknown>> {
  const text = await fs
    .readFile(path.join(base, 'user-data', 'settings.json'), 'utf8')
    .catch(() => '{}')
  return JSON.parse(text) as Record<string, unknown>
}

/**
 * Makes the next native context menu pick the item at this path of labels, since
 * native menus cannot be clicked from a test.
 */
export async function chooseFromNextMenu(label: string, ...submenu: string[]): Promise<void> {
  await app.evaluate(({ Menu }, wanted) => {
    const original = Menu.prototype.popup
    Menu.prototype.popup = function (options) {
      Menu.prototype.popup = original
      let item = this.items.find((candidate) => candidate.label === wanted[0])
      for (const name of wanted.slice(1)) item = item?.submenu?.items.find((candidate) => candidate.label === name)
      if (item) item.click()
      else options?.callback?.()
    }
  }, [label, ...submenu])
}

/** Registers the per-test setup and cleanup. Call once at the top of a test file. */
export function useWorkspace(): void {
  test.beforeEach(async () => {
    base = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-e2e-'))
    workspace = path.join(base, 'coursework')
    await fs.mkdir(path.join(workspace, 'notes'), { recursive: true })
    await fs.mkdir(path.join(workspace, 'code'))
    await fs.writeFile(
      path.join(workspace, 'notes', 'hw1.md'),
      '# Homework 1\n\nNewton: $F = ma$\n'
    )
    await fs.writeFile(
      path.join(workspace, 'code', 'util.py'),
      'def area(r):\n    return 3.14 * r * r\n'
    )
    await fs.writeFile(path.join(workspace, 'README.md'), 'Coursework\n')
    await fs.writeFile(path.join(base, 'outside.txt'), 'private')
    await launch()
  })

  test.afterEach(async () => {
    // A test may already have closed the app.
    await app.close().catch(() => undefined)
    // Chromium may briefly hold the profile's DIPS database open on Windows
    // after app.close(). Retry transient locks, but still report a lasting one.
    await fs.rm(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
  })
}
