import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

function command(name: string): Promise<void> {
  return app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

/** The items of a menu of the menu bar: label and accelerator. */
function menuItems(title: string): Promise<{ label: string; accelerator: string | null; visible: boolean }[]> {
  return app.evaluate(({ Menu }, title) => {
    const menu = Menu.getApplicationMenu()?.items.find((item) => item.label === title)?.submenu
    return (menu?.items ?? [])
      .filter((item) => item.type !== 'separator')
      .map((item) => ({ label: item.label, accelerator: item.accelerator ?? null, visible: item.visible }))
  }, title)
}

/** Chooses an item of a menu of the menu bar. */
function choose(title: string, label: string): Promise<void> {
  return app.evaluate(({ Menu }, [title, label]) => {
    const menu = Menu.getApplicationMenu()?.items.find((item) => item.label === title)?.submenu
    menu?.items.find((item) => item.label === label)?.click()
  }, [title, label])
}

async function openNote(name: string, text: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), text)
  await treeItem(name).click()
  await editor(name).locator('.cm-content').click()
}

test('Cmd/Ctrl+B and Cmd/Ctrl+I make text bold and italic in a note and in LaTeX', async () => {
  await openNote('note.md', 'one word two\n')
  const line = editor('note.md').locator('.cm-line', { hasText: 'one word two' })
  await line.click()
  await page.keyboard.press('Home')
  for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowRight')
  for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowRight')
  await page.keyboard.press(`${modifier}+b`)
  await expect.poll(() => readFile('note.md')).toBe('one **word** two\n')
  // Again takes the bold off; italic wraps in one star.
  await page.keyboard.press(`${modifier}+b`)
  await expect.poll(() => readFile('note.md')).toBe('one word two\n')
  await page.keyboard.press(`${modifier}+i`)
  await expect.poll(() => readFile('note.md')).toBe('one *word* two\n')
  // The sidebar stays where it was.
  await expect(page.locator('.sidebar')).toBeVisible()

  await fs.writeFile(path.join(workspace, 'paper.tex'), 'Hello\n')
  await treeItem('paper.tex').click()
  await editor('paper.tex').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.press(`${modifier}+b`)
  await expect.poll(() => readFile('paper.tex')).toContain('\\textbf{Hello')
})

test('a focused Markdown editor leaves the right sidebar shortcut to the View menu', async () => {
  await openNote('note.md', 'one\ntwo\n')
  const content = editor('note.md').locator('.cm-content')
  await expect(content).toBeFocused()
  const view = await menuItems('View')
  expect(view.find((item) => item.label === 'Toggle Right Sidebar')?.accelerator).toBe('Alt+CmdOrCtrl+\\')

  // Synthetic key events never reach the native menu. Check that CodeMirror
  // lets the event through, then invoke the same menu item to test the toggle.
  const allowed = await content.evaluate((node, mac) => node.dispatchEvent(new KeyboardEvent('keydown', {
    key: '\\', code: 'Backslash', altKey: true, metaKey: mac, ctrlKey: !mac, bubbles: true, cancelable: true
  })), process.platform === 'darwin')
  expect(allowed).toBe(true)
  await choose('View', 'Toggle Right Sidebar')
  await expect(page.locator('.drafts')).toBeVisible()
  await choose('View', 'Toggle Right Sidebar')
  await expect(page.locator('.drafts')).toBeHidden()
})

test('the View menu lists every panel of the sidebar with keys of its own', async () => {
  const view = await menuItems('View')
  const panels = view.filter((item) => /^Ctrl\+Shift\+\d$|^Ctrl\+CmdOrCtrl\+\d$/.test(item.accelerator ?? ''))
  expect(panels.map((item) => item.label)).toEqual(['Files', 'Outline', 'Links', 'Formulas', 'Constants', 'Chemistry', 'Functions', 'Variables and Assumptions', 'Problems'])
  expect(view.find((item) => item.label === 'Toggle Left Sidebar')?.accelerator).toBe('CmdOrCtrl+\\')

  await choose('View', 'Constants')
  await expect(page.locator('.sidebar-tabs [data-view="constants"]')).toHaveAttribute('aria-selected', 'true')
  await choose('View', 'Chemistry')
  await expect(page.locator('.sidebar-tabs [data-view="chemistry"]')).toHaveAttribute('aria-selected', 'true')
  const mac = process.platform === 'darwin'
  expect(panels[5].accelerator).toBe(mac ? 'Ctrl+CmdOrCtrl+6' : 'Ctrl+Shift+6')
  await expect(page.locator('.chemistry-panel kbd')).toHaveText(mac ? '⌃⌘6' : 'Ctrl+Shift+6')
  await expect(page.locator('.chemistry-panel .chem-search')).toBeFocused()
  await choose('View', 'Functions')
  await expect(page.locator('.sidebar-tabs [data-view="functions"]')).toHaveAttribute('aria-selected', 'true')
  await choose('View', 'Files')
  await expect(page.locator('.sidebar-tabs [data-view="files"]')).toHaveAttribute('aria-selected', 'true')
})

test('Search in Files looks only at the text of the files', async () => {
  const file = (await menuItems('File')).find((item) => item.label === 'Search in Files…')
  expect(file?.accelerator).toBe('Shift+CmdOrCtrl+F')
  await command('search-contents')
  const box = page.getByRole('combobox', { name: 'Search the text of all files' })
  await expect(page.locator('.quick-open-empty')).toHaveText('Type at least two characters.')
  // "hw" names a file, but no file has it in its text.
  await box.fill('hw')
  await expect(page.locator('.quick-open-empty')).toHaveText('Nothing found')
  await box.fill('Newton')
  await expect(page.getByRole('option')).toHaveText([/Newton: \$F = ma\$\s*notes\/hw1\.md:3/])
})

test('the Run menu and the Markdown menu name things as the note does', async () => {
  await openNote('note.md', 'Some $1+2$ math\n\n```python\nprint(42)\n```\n')
  await editor('note.md').locator('.cm-line', { hasText: 'print(42)' }).click()
  await expect
    .poll(async () => (await menuItems('Run')).slice(0, 2).map((item) => item.label))
    .toEqual(['Run Code Block', 'Check Code Block'])
  const markdown = await app.evaluate(({ Menu }) => {
    const menu = Menu.getApplicationMenu()?.items.find((item) => item.label === 'Markdown')?.submenu
    const math = menu?.items.find((item) => item.label === 'Math')?.submenu
    return (math?.items ?? []).filter((item) => item.type !== 'separator').map((item) => item.label)
  })
  expect(markdown).toEqual(
    expect.arrayContaining(['Work Out Result', 'Significant Figures in This Note', 'Symbolic Math', 'Plot Math', 'Formula Library'])
  )

  await fs.writeFile(path.join(workspace, 'code', 'run.py'), 'print(1)\n')
  await treeItem('code').click()
  await treeItem('run.py').click()
  await expect
    .poll(async () => (await menuItems('Run')).slice(0, 2).map((item) => item.label))
    .toEqual(['Run File', 'Check Syntax'])
})

test('Plot Math outside a note says where plots are drawn', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await editor('code/util.py').locator('.cm-content').click()
  await command('plot-math')
  await expect(page.locator('.app-notice')).toContainText('Plots are drawn in notes')
  expect(await readFile('code/util.py')).toBe('def area(r):\n    return 3.14 * r * r\n')
})

test('notifications leave the editor in place, merge repeats and accept Escape from the text', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  const content = editor('code/util.py').locator('.cm-content')
  await content.click()
  const before = await content.boundingBox()
  await command('plot-math')
  const card = page.locator('.notification-stack .app-notice')
  await expect(card).toContainText('Plots are drawn in notes')
  await command('plot-math')
  await expect(card).toContainText('(×2)')
  expect(await content.boundingBox()).toEqual(before)
  await expect(content).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(content).toBeFocused()
  const bell = page.getByRole('button', { name: 'Notifications', exact: true })
  await bell.click()
  const history = page.locator('.notification-history')
  await expect(history).toContainText('(×2)')
  await history.getByText('Clear history').click()
  await expect(history).toContainText('No recent notifications')
  await page.keyboard.press('Escape')
  await expect(history).toHaveCount(0)
})

test('hovering starts a fresh countdown on exit before a notification fades away', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await editor('code/util.py').locator('.cm-content').click()
  await page.clock.install()
  await command('plot-math')
  const card = page.locator('.notification-stack .app-notice')
  await expect(card).toBeVisible()
  await page.clock.fastForward(3000)
  await card.hover()
  await page.clock.fastForward(6000)
  await expect(card).toHaveAttribute('data-leaving', 'false')
  await page.mouse.move(10, 10)
  await page.clock.fastForward(3200)
  await expect(card).toHaveAttribute('data-leaving', 'false')
  await page.clock.fastForward(2000)
  await expect(card).toHaveAttribute('data-leaving', 'true')
  await page.clock.fastForward(500)
  await expect(card).toHaveCount(0)
})
