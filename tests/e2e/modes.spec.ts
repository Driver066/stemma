import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  app,
  base,
  chooseFromNextMenu,
  editor,
  launch,
  modifier,
  page,
  storedSettings,
  treeItem,
  useWorkspace,
  workspace
} from './harness'

useWorkspace()

const NOTE = '# Forces\n\nplain **bold** and *soft* words\n\nSee [the book](https://example.org/book).\n\nlast line\n'

const panel = () => editor('modes.md')
const line = (index: number) => panel().locator('.cm-line').nth(index)
const modeButton = () => page.locator('.mode-button')
const tab = (name: string) => page.locator('.dv-tab', { hasText: name })

async function openNote(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'modes.md'), NOTE)
  await treeItem('modes.md').click()
  await expect(panel().locator('.cm-content')).toBeVisible()
}

async function switchMode(label: string): Promise<void> {
  await chooseFromNextMenu(label)
  await modeButton().click()
}

/** Shows a page of the settings, such as Editor. */
async function settingsPage(name: string): Promise<void> {
  await page.getByRole('tab', { name, exact: true }).click()
}

async function openSettings(): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
}


/** Puts the cursor at the end of the note, away from all formatting. */
async function cursorToLastLine(): Promise<void> {
  await line(6).click()
}

test('hides markers in live preview until the cursor reaches the formatted text', async () => {
  await openNote()
  await expect(panel()).toHaveAttribute('data-mode', 'live')
  await cursorToLastLine()

  await expect(line(0)).toHaveText('Forces')
  await expect(line(2)).toHaveText('plain bold and soft words')
  await expect(line(4)).toHaveText('See the book.')

  // Into the bold word: its markers come back, the others stay hidden.
  await panel().getByText('bold', { exact: true }).click()
  await expect(line(2)).toHaveText('plain **bold** and soft words')

  // Right next to the closing marker still counts as being at the word.
  await page.keyboard.press('End')
  await expect(line(2)).toHaveText('plain bold and soft words')
  await panel().getByText('bold', { exact: true }).click()
  await page.keyboard.press('Home')
  for (let step = 0; step < 'plain '.length; step++) await page.keyboard.press('ArrowRight')
  await expect(line(2)).toHaveText('plain **bold** and soft words')
  await page.keyboard.press('ArrowLeft')
  await expect(line(2)).toHaveText('plain bold and soft words')

  // A heading shows its marker while the cursor is on its line.
  await line(0).click()
  await expect(line(0)).toHaveText('# Forces')
  await expect(line(2)).toHaveText('plain bold and soft words')
})

test('reveals a Markdown escape only at the escaped character and keeps later code spans intact', async () => {
  const shortcut = 'Ctrl+Shift+\\`'
  const source = '> ' + shortcut + ' then `python3 "greet.py"` or `python`.'
  const note = [
    'start',
    source,
    '',
    '\\*literal\\* and `\\*` and \\alpha',
    '',
    '```js',
    'const text = "\\n";',
    '```'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'modes.md'), note)
  await treeItem('modes.md').click()
  await line(0).click()
  await expect(line(1)).toHaveText('Ctrl+Shift+` then python3 "greet.py" or python.')
  await expect(line(3)).toHaveText('*literal* and \\* and \\alpha')
  await expect(line(6)).toHaveText('const text = "\\n";')

  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  for (let step = 0; step < source.indexOf('\\'); step++) await page.keyboard.press('ArrowRight')
  await expect(line(1)).toHaveText('> ' + shortcut + ' then python3 "greet.py" or python.')
  await page.keyboard.press('ArrowRight')
  await expect(line(1)).toContainText(shortcut)
  await page.keyboard.press('End')
  await expect(line(1)).toHaveText('> Ctrl+Shift+` then python3 "greet.py" or python.')

  await switchMode('Live Preview with Markers')
  await expect(line(1)).toHaveText(source)
})

test('keeps the text on disk unchanged while markers are hidden', async () => {
  await openNote()
  await cursorToLastLine()
  await page.keyboard.press('End')
  await page.keyboard.type(' done')
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await fs.readFile(path.join(workspace, 'modes.md'), 'utf8')).toBe(
    NOTE.replace('last line', 'last line done')
  )
})

test('switches among the four editing modes with the button', async () => {
  await openNote()
  await cursorToLastLine()
  const fontFamily = () =>
    panel()
      .locator('.cm-content')
      .evaluate((element) => getComputedStyle(element).fontFamily)
  // The size of the largest text on the heading's line.
  const headingSize = () =>
    line(0).evaluate((element) =>
      Math.max(
        ...[element, ...element.querySelectorAll('span')].map((part) =>
          Number.parseFloat(getComputedStyle(part).fontSize)
        )
      )
    )
  const proseFont = await fontFamily()
  const proseHeading = await headingSize()

  await switchMode('Live Preview with Markers')
  await expect(panel()).toHaveAttribute('data-mode', 'live-marks')
  await expect(line(2)).toHaveText('plain **bold** and *soft* words')
  await expect(line(4)).toHaveText('See [the book](https://example.org/book).')
  expect(await fontFamily()).toBe(proseFont)
  expect(await headingSize()).toBe(proseHeading)

  await switchMode('Source with Highlighting')
  await expect(panel()).toHaveAttribute('data-mode', 'source-highlight')
  await expect(line(0)).toHaveText('# Forces')
  expect(await fontFamily()).not.toBe(proseFont)
  // Source shows every line at the same size.
  expect(await headingSize()).toBeLessThan(proseHeading)
  expect(await headingSize()).toBe(
    await line(2).evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
  )
  await expect(line(2).locator('span').first()).toBeVisible()

  await switchMode('Plain Source')
  await expect(panel()).toHaveAttribute('data-mode', 'source')
  await expect(line(2)).toHaveText('plain **bold** and *soft* words')
  // No styling at all: the line holds nothing but its text.
  await expect(line(2).locator('span')).toHaveCount(0)

  await switchMode('Live Preview')
  await expect(panel()).toHaveAttribute('data-mode', 'live')
  await expect(line(2)).toHaveText('plain bold and soft words')
  await expect(modeButton()).toHaveAttribute('aria-label', 'Editing mode: Live Preview')
})

test('marks the current mode in the menu and leaves it alone when the menu is dismissed', async () => {
  await openNote()
  const checked = app.evaluate(
    ({ Menu }) =>
      new Promise<string[]>((resolve) => {
        const original = Menu.prototype.popup
        Menu.prototype.popup = function (options) {
          Menu.prototype.popup = original
          resolve(this.items.map((item) => `${item.checked ? '*' : ' '}${item.label}`))
          options?.callback?.()
        }
      })
  )
  await modeButton().click()
  expect(await checked).toEqual([
    '*Live Preview',
    ' Live Preview with Markers',
    ' Source with Highlighting',
    ' Plain Source'
  ])
  await expect(panel()).toHaveAttribute('data-mode', 'live')
})

test('switches one tab only and offers the button for notes only', async () => {
  await openNote()
  await switchMode('Plain Source')
  await expect(panel()).toHaveAttribute('data-mode', 'source')

  await treeItem('README.md').click({ modifiers: [modifier] })
  await expect(editor('README.md')).toHaveAttribute('data-mode', 'live')
  await expect(modeButton()).toHaveAttribute('data-mode', 'live')

  await treeItem('code').click({ modifiers: [modifier] })
  await treeItem('util.py').click({ modifiers: [modifier] })
  await expect(editor('code/util.py')).toBeVisible()
  await expect(modeButton()).toHaveCount(0)

  await tab('modes.md').click()
  await expect(modeButton()).toHaveAttribute('data-mode', 'source')
})

test('forgets a switch on restart but keeps the default chosen in the settings', async () => {
  await openNote()
  await switchMode('Plain Source')
  await expect(panel()).toHaveAttribute('data-mode', 'source')
  // The layout is stored a moment after it changes.
  await page.waitForTimeout(600)

  await app.close()
  await launch()
  await expect(panel()).toHaveAttribute('data-mode', 'live')

  await openSettings()
  await settingsPage('Editor')
  await page.getByRole('radio', { name: /^Source with Highlighting/ }).check()
  await expect.poll(async () => (await storedSettings()).editingMode).toBe('source-highlight')
  // Open notes that were not switched by hand follow the new default at once.
  await tab('modes.md').click()
  await expect(panel()).toHaveAttribute('data-mode', 'source-highlight')
  await page.waitForTimeout(600)

  await app.close()
  await launch()
  await expect(panel()).toHaveAttribute('data-mode', 'source-highlight')
  await tab('Settings').click()
  // The settings open on the page that was shown last.
  await expect(page.getByRole('tab', { name: 'Editor', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('radio', { name: /^Source with Highlighting/ })).toBeChecked()
})

test('a tab switched by hand keeps its mode when the default changes', async () => {
  await openNote()
  await switchMode('Live Preview with Markers')
  await treeItem('README.md').click({ modifiers: [modifier] })

  await openSettings()
  await settingsPage('Editor')
  await page.getByRole('radio', { name: /^Plain Source/ }).check()
  await tab('README.md').click()
  await expect(editor('README.md')).toHaveAttribute('data-mode', 'source')
  await tab('modes.md').click()
  await expect(panel()).toHaveAttribute('data-mode', 'live-marks')
})

test('applies the text size and the title setting to open notes', async () => {
  await openNote()
  const fontSize = () =>
    line(2).evaluate((element) => Number.parseFloat(getComputedStyle(element).fontSize))
  expect(await fontSize()).toBe(16)
  await expect(panel().locator('.cm-inline-title')).toHaveText('modes')

  await openSettings()
  await settingsPage('Appearance')
  const slider = page.getByRole('slider', { name: 'Text size' })
  await slider.focus()
  // One step at a time, as a person presses keys: a step taken before the
  // last one is shown would start from the value before it.
  for (const size of ['17', '18', '19', '20']) {
    await page.keyboard.press('ArrowRight')
    await expect(slider).toHaveValue(size)
  }
  await settingsPage('Editor')
  await page.getByRole('switch', { name: 'Show the title above a note' }).uncheck()
  await expect
    .poll(storedSettings)
    .toMatchObject({ fontSize: 20, inlineTitle: false })

  await tab('modes.md').click()
  expect(await fontSize()).toBe(20)
  await expect(panel().locator('.cm-inline-title')).toHaveCount(0)
  await cursorToLastLine()
  await expect(line(0)).toHaveText('Forces')
})

test('opens the settings from the menu command and stores the language choice', async () => {
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  )
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
  // Asking again brings the same tab forward instead of opening another.
  await page.getByRole('button', { name: 'Settings' }).click()
  await expect(tab('Settings')).toHaveCount(1)

  await settingsPage('General')
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN')
  await expect.poll(async () => (await storedSettings()).language).toBe('zh-CN')
  // The interface changes at once, the menus included, without a restart.
  await expect(page.getByRole('heading', { name: '设置', level: 1 })).toBeVisible()
  await expect(tab('设置')).toHaveCount(1)
  await expect(page.getByRole('tab', { name: '通用', exact: true })).toHaveAttribute('aria-selected', 'true')
  await expect(page.locator('.title-bar').getByRole('button', { name: '设置' })).toBeVisible()
  const menuLabels = () =>
    app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? [])
  await expect.poll(menuLabels).toContain('文件')
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('zh-CN')

  await page.getByRole('combobox', { name: '语言' }).selectOption('en')
  await expect(page.getByRole('heading', { name: 'Settings', level: 1 })).toBeVisible()
  await expect.poll(menuLabels).toContain('File')
})

test('hides the address of a link that is written across several lines', async () => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await fs.writeFile(
    path.join(workspace, 'modes.md'),
    'See [the\nbook](\nhttps://example.org/book\n"A title"\n) today.\n\nlast line\n'
  )
  await treeItem('modes.md').click()
  await panel().getByText('last line').click()

  await expect(panel().locator('.cm-content')).not.toContainText('example.org')
  await expect(line(0)).toHaveText('See the')
  await expect(line(1)).toHaveText('book')
  await expect(panel().locator('.cm-content')).toContainText('today.')

  // Back into the link: all of it shows again. A click on its text would
  // open the page, so the cursor goes in from the start of the line.
  await line(0).click({ position: { x: 2, y: 5 } })
  await page.keyboard.press('End')
  await expect(panel().locator('.cm-content')).toContainText('https://example.org/book')
  expect(errors).toEqual([])
})

test('switches between the light and the dark look whatever the system uses', async () => {
  const look = () => page.evaluate(() => document.documentElement.dataset.theme)
  const systemLook = await page.evaluate(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
  )
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor)
  // Electron passes the choice on to the window's controls, menus and web pages.
  const nativeTheme = () => app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)
  expect(await look()).toBe(systemLook)
  expect(await nativeTheme()).toBe('system')

  await openSettings()
  await settingsPage('Appearance')
  const choice = page.getByRole('combobox', { name: 'Light or dark' })
  await expect(choice).toHaveValue('system')

  await choice.selectOption('dark')
  await expect.poll(look).toBe('dark')
  expect(await background()).toBe('rgb(28, 27, 26)')
  await expect.poll(async () => (await storedSettings()).theme).toBe('dark')
  await expect.poll(nativeTheme).toBe('dark')

  await choice.selectOption('light')
  await expect.poll(look).toBe('light')
  expect(await background()).toBe('rgb(246, 245, 242)')
  await expect.poll(nativeTheme).toBe('light')

  await choice.selectOption('system')
  await expect.poll(look).toBe(systemLook)
  await expect.poll(nativeTheme).toBe('system')
  await expect.poll(async () => (await storedSettings()).theme).toBe('system')
})

test('starts in the look that was chosen', async () => {
  await fs.writeFile(path.join(base, 'user-data', 'settings.json'), JSON.stringify({ theme: 'dark' }))
  await app.close()
  await launch()
  expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  expect(await app.evaluate(({ nativeTheme }) => nativeTheme.themeSource)).toBe('dark')
})
