import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  app,
  base,
  chooseFromNextMenu,
  editor,
  installed,
  modifier,
  page,
  readFile,
  storedSettings,
  treeItem,
  useWorkspace,
  workspace
} from './harness'

useWorkspace()

async function menu(command: string): Promise<void> {
  await app.evaluate(
    ({ BrowserWindow }, name) => BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name),
    command
  )
}

/** The names of the menus in the menu bar. */
async function menuBar(): Promise<string[]> {
  return app.evaluate(({ Menu }) => Menu.getApplicationMenu()?.items.map((item) => item.label) ?? [])
}

async function open(name: string, content: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), content)
  await treeItem(name).click()
  await expect(editor(name).locator('.cm-content')).toBeVisible()
}

const bar = (name: string) => editor(name).locator('.format-bar')

test('the format bar beside a note writes Markdown and math', async () => {
  await open('note.md', 'one word\n')
  await expect(bar('note.md')).toBeVisible()

  // Select "word" and make it bold.
  await editor('note.md').locator('.cm-line').first().click()
  await page.keyboard.press('End')
  for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowLeft')
  await bar('note.md').getByRole('button', { name: 'Bold', exact: true }).click()
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('one **word**\n')

  // A list from the bar, and a Greek letter, which goes in as math.
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('x ')
  await chooseFromNextMenu('α    \\alpha')
  await bar('note.md').getByRole('button', { name: 'Greek Letters' }).click()
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('one **word**\nx $\\alpha $\n')

  // A fraction: Tab goes from the top to the bottom.
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await chooseFromNextMenu('Fraction    \\frac{a}{b}')
  await bar('note.md').getByRole('button', { name: 'Common Math' }).click()
  await page.keyboard.type('a')
  await page.keyboard.press('Tab')
  await page.keyboard.type('b')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('one **word**\nx $\\alpha $\n$$\n\\frac{a}{b}\n$$\n')
})

test('text styles toggle and insert without entering math', async () => {
  await open('note.md', 'H2O')
  const note = bar('note.md')
  await expect(note.locator('button')).toHaveCount(22)
  await editor('note.md').locator('.cm-line').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('Shift+ArrowRight')
  await note.getByRole('button', { name: 'Underline' }).click()
  await expect.poll(() => readFile('note.md')).toBe('H<u>2</u>O')
  await note.getByRole('button', { name: 'Underline' }).click()
  await chooseFromNextMenu('Text Subscript    <sub>text</sub>')
  await note.getByRole('button', { name: 'More Formatting' }).click()
  await expect.poll(() => readFile('note.md')).toBe('H<sub>2</sub>O')
  await page.keyboard.press('End')
  await chooseFromNextMenu('Line Break    <br>')
  await note.getByRole('button', { name: 'Insert', exact: true }).click()
  await expect.poll(() => readFile('note.md')).toBe('H<sub>2</sub>O<br>')
})

test('inserts anchors from the format bar and the context menu', async () => {
  await open('note.md', 'First paragraph.\n\nSecond paragraph.')
  const panel = editor('note.md')
  await panel.locator('.cm-line').first().click()
  await chooseFromNextMenu('Insert Anchor    <a id="anchor"></a>')
  await bar('note.md').getByRole('button', { name: 'Insert', exact: true }).click()
  await expect(panel.locator('.cm-block-marker')).toHaveText('<a id="anchor"></a>')
  await page.keyboard.type('start')
  await page.keyboard.press('Tab')
  await expect(panel.locator('.cm-anchor-label')).toHaveText('#start')
  const second = panel.locator('.cm-line', { hasText: 'Second paragraph.' })
  await second.click()
  await chooseFromNextMenu('Insert', 'Insert Anchor')
  await second.click({ button: 'right' })
  await expect(panel.locator('.cm-block-marker')).toHaveText('<a id="anchor"></a>')
  await page.keyboard.type('trial')
  await page.keyboard.press('Tab')
  await expect(panel.locator('.cm-anchor-label')).toHaveText(['#start', '#trial'])
  await expect.poll(() => readFile('note.md')).toBe('<a id="start"></a>\nFirst paragraph.\n\n<a id="trial"></a>\nSecond paragraph.')
})

test('finds Insert Anchor in the command palette and edits an existing anchor in place', async () => {
  await open('note.md', '<a name="old"></a>\nBody')
  const panel = editor('note.md')
  await panel.locator('.cm-line').first().click()
  await menu('command-palette')
  const palette = page.locator('.command-palette')
  await palette.getByRole('combobox').fill('insert anchor')
  await palette.getByRole('option').filter({ hasText: 'Insert Anchor' }).first().click()
  await expect(palette).toBeHidden()
  await page.keyboard.type('new')
  await expect.poll(() => readFile('note.md')).toBe('<a name="new"></a>\nBody')
})

test('a LaTeX file gets LaTeX aids, and the setting hides the bar', async () => {
  await open('paper.tex', 'Some text\n')
  await expect(bar('paper.tex')).toHaveAttribute('data-kind', 'latex')
  await editor('paper.tex').locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await bar('paper.tex').getByRole('button', { name: 'Bold', exact: true }).click()
  await page.keyboard.type('bold')
  await expect.poll(() => readFile('paper.tex'), { timeout: 5000 }).toBe('Some text\\textbf{bold}\n')

  await menu('lang:toggle-format-bar')
  await expect(bar('paper.tex')).toHaveCount(0)
  await expect.poll(async () => (await storedSettings()).formatBar).toBe(false)
})

test('the menu bar has a menu for the language of the file in front', async () => {
  await open('script.py', 'x = 1\n')
  await expect.poll(menuBar).toContain('Python')

  // Code from the menu goes in at the cursor.
  await editor('script.py').locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+End`)
  await menu('lang:insert:py.forRange')
  // The menu's command arrives on its own way; type once it has.
  await expect(editor('script.py').locator('.cm-content')).toContainText('for i in range(n):')
  await page.keyboard.type('k')
  await expect.poll(() => readFile('script.py'), { timeout: 5000 }).toBe('x = 1\nfor k in range(n):\n    ')

  await open('main.cpp', 'int main() {}\n')
  await expect.poll(menuBar).toContain('C++')
  await expect.poll(menuBar).not.toContain('Python')
  await menu('lang:std:c++20')
  await expect.poll(async () => (await storedSettings()).cppFlags).toBe('-std=c++20 -O2 -Wall')

  await open('plain.txt', 'nothing\n')
  await expect.poll(menuBar).not.toContain('C++')

  await open('note.md', 'text\n')
  await expect.poll(menuBar).toContain('Markdown')
  // The editing mode of the note is switched from the menu.
  await menu('lang:mode:source')
  await expect(editor('note.md')).toHaveAttribute('data-mode', 'source')
})

test('runs a Python file in a terminal, from the status bar menu', async () => {
  await open('hello.py', 'print("hello from", 6 * 7)\n')
  await chooseFromNextMenu('Run in Terminal')
  await page.locator('.status-language').click()
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('hello from 42', { timeout: 15000 })
})

test('sends the line at the cursor to a Python prompt', async () => {
  await open('calc.py', 'def double(x):\n    return 2 * x\n\nprint("double:", double(21))\n')
  // The function first, selected as a block, then the line that uses it.
  await editor('calc.py').locator('.cm-line').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+ArrowDown')
  await page.keyboard.press('Shift+End')
  await menu('lang:run-selection')
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('>>>', { timeout: 15000 })
  await editor('calc.py').locator('.cm-line').nth(3).click({ position: { x: 3, y: 5 } })
  await expect(editor('calc.py').locator('.cm-content')).toBeFocused()
  await menu('lang:run-selection')
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('double: 42', { timeout: 15000 })

  // Once Python is left, the code goes to a new Python, not to the shell.
  await page.locator('.output-panel .xterm').click()
  await page.keyboard.type('exit()')
  await page.keyboard.press('Enter')
  await editor('calc.py').locator('.cm-line').nth(3).click({ position: { x: 3, y: 5 } })
  await expect(editor('calc.py').locator('.cm-content')).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type('  # again')
  await expect(editor('calc.py').locator('.cm-line').nth(3)).toContainText('# again')
  await menu('lang:run-selection')
  await expect(page.locator('.terminal-tab[data-exited=true]')).toHaveCount(1, { timeout: 15000 })
  // A new Python reads it: it knows nothing of the function from before.
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('>>> print("double:", double(21))  # again', {
    timeout: 15000
  })
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('NameError')
  await expect(page.locator('.output-panel .xterm-rows')).not.toContainText('command not found')
})

test('sending Python code leaves a partially typed command untouched', async () => {
  await open('sending.py', 'print(6 * 7)\n')
  await menu('lang:python-repl')
  const rows = page.locator('.output-panel .xterm-rows')
  await expect(rows).toContainText('>>>', { timeout: 15000 })
  await page.locator('.output-panel .xterm').click()
  await page.keyboard.type('value = ')
  await expect(rows).toContainText('>>> value =')
  await editor('sending.py').locator('.cm-line').first().click({ position: { x: 3, y: 5 } })
  await menu('lang:run-selection')
  await expect(page.getByText('Finish the current input or wait for an empty Python prompt before sending code.')).toBeVisible()
  await expect(rows).not.toContainText('print(6 * 7)')
  await expect(rows).toContainText('>>> value =')
})

test('a Python prompt exiting in the background leaves focus in the editor', async () => {
  await open('focus.py', `import os,time; print(142*3); exec("while not os.path.exists('go.txt'): time.sleep(0.05)"); exit()`)
  await editor('focus.py').locator('.cm-line').first().click()
  await menu('lang:run-selection')
  const rows = page.locator('.output-panel .xterm-rows')
  await expect(rows).toContainText('426', { timeout: 15000 })
  const content = editor('focus.py').locator('.cm-content')
  await content.click()
  await expect(content).toBeFocused()
  await fs.writeFile(path.join(workspace, 'go.txt'), 'go')
  await expect(page.locator('.terminal-tab[data-exited=true]')).toHaveCount(1, { timeout: 15000 })
  await expect(content).toBeFocused()
  await page.keyboard.insertText('value')
  await expect(content).toContainText('value')
})

// Finish both prompts before closing Electron. Simultaneous teardown of
// two live terminals can stall the Windows worker after the assertions.
async function exitPythonPrompts(): Promise<void> {
  for (const tab of await page.locator('.terminal-tab').all()) {
    await tab.getByRole('tab').click()
    await page.locator('.output-panel .xterm').click()
    await page.keyboard.type('exit()')
    await page.keyboard.press('Enter')
    await expect(tab).toHaveAttribute('data-exited', 'true', { timeout: 10000 })
  }
}

test('sends selections to the chosen Python and keeps the previous prompt for switching back', async () => {
  test.setTimeout(60000)
  const windows = process.platform === 'win32'
  const folder = path.join(base, 'course env')
  execFileSync(windows ? 'python' : 'python3', ['-m', 'venv', '--without-pip', folder], { timeout: 20000 })
  const python = path.join(folder, windows ? 'Scripts/python.exe' : 'bin/python')
  await open('session.py', [
    'answer = 42; print("first", answer)',
    'import sys, os; print("using", os.path.basename(sys.prefix))',
    'print("resumed", answer)'
  ].join('\n'))
  const lines = editor('session.py').locator('.cm-line')
  const rows = page.locator('.output-panel .xterm-rows')
  const prompts = page.locator('.terminal-tab').getByRole('tab')
  await lines.nth(0).click()
  await menu('lang:run-selection')
  await expect(rows).toContainText('first 42', { timeout: 15000 })

  await menu(`lang:python:${python}`)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(python)
  await lines.nth(1).click()
  await menu('lang:run-selection')
  await expect(rows).toContainText('using course env', { timeout: 15000 })
  await expect(prompts).toHaveCount(2)
  await expect(prompts.last()).toHaveAttribute('title', python)

  // Switching back through Settings should restore the original variables.
  await page.evaluate(() => window.stemma.settings.update({ pythonPath: '' }))
  await menu('lang:python-repl')
  await expect(prompts.first()).toHaveAttribute('aria-selected', 'true')
  await lines.nth(2).click()
  await menu('lang:run-selection')
  await expect(rows).toContainText('resumed 42', { timeout: 15000 })
  await expect(prompts).toHaveCount(2)
  await exitPythonPrompts()
})

test('formats Python with the formatter that is installed, and Undo takes it back', async () => {
  test.skip(!installed('ruff') && !installed('black'), 'needs ruff or black')
  await open('messy.py', 'x=[1,2 ,3]\n')
  await editor('messy.py').locator('.cm-line').first().click()
  await menu('lang:format')
  await expect(editor('messy.py').locator('.cm-content')).toHaveText('x = [1, 2, 3]', { timeout: 15000 })
  await page.keyboard.press(`${modifier}+z`)
  await expect(editor('messy.py').locator('.cm-content')).toHaveText('x=[1,2 ,3]')
})

/** The layouts of the format bars as stored. */
async function layouts(): Promise<{ markdown: string[] | null; latex: string[] | null } | undefined> {
  return (await storedSettings()).formatBarLayout as { markdown: string[] | null; latex: string[] | null } | undefined
}

test('the buttons of the format bar are chosen and ordered in the settings', async () => {
  await open('note.md', 'one\n')
  const buttons = () => bar('note.md').locator('.format-button')
  await expect(buttons().first()).toHaveAttribute('data-entry', 'md.bold')

  await menu('settings')
  await page.getByRole('tab', { name: 'Editor' }).click()
  const settings = page.locator('.format-bar-settings')
  const rows = settings.locator('.format-bar-row')
  await expect(rows.first()).toContainText('Bold')

  // A Greek letter of its own, then moved to the top.
  await settings.getByRole('searchbox').fill('alpha')
  await settings.getByRole('button', { name: 'Add α', exact: true }).click()
  await expect(rows.last()).toContainText('α')
  await expect(rows.last()).toHaveAttribute('data-id', 'math.greek.alpha')
  const count = await rows.count()
  for (let index = 0; index < count - 1; index++) await settings.getByRole('button', { name: 'Move α up' }).click()
  await expect(rows.first()).toContainText('α')
  // Bold taken off.
  await settings.getByRole('button', { name: 'Remove Bold', exact: true }).click()
  await expect.poll(async () => (await layouts())?.markdown?.slice(0, 2)).toEqual(['math.greek.alpha', 'md.italic'])

  // The bar follows at once, and the new button writes its letter.
  await page.locator('.dv-tab').filter({ hasText: 'note.md' }).click()
  await expect(buttons().first()).toHaveAttribute('data-entry', 'math.greek.alpha')
  await expect(bar('note.md').getByRole('button', { name: 'Bold', exact: true })).toHaveCount(0)

  // A right-click takes a button off the bar.
  await chooseFromNextMenu('Remove “Italic” from the Format Bar')
  await bar('note.md').getByRole('button', { name: 'Italic', exact: true }).click({ button: 'right' })
  await expect(bar('note.md').getByRole('button', { name: 'Italic', exact: true })).toHaveCount(0)

  // And the bar comes back as it was.
  await menu('settings')
  await page.locator('.format-bar-settings').getByRole('button', { name: 'Restore the default buttons' }).click()
  await page.locator('.dv-tab').filter({ hasText: 'note.md' }).click()
  await expect(buttons().first()).toHaveAttribute('data-entry', 'md.bold')
  await expect.poll(async () => (await layouts())?.markdown).toBeNull()
})

test('pins a background color by name and applies it to the selected text', async () => {
  await open('note.md', 'one word')
  await menu('settings')
  await page.getByRole('tab', { name: 'Editor' }).click()
  const settings = page.locator('.format-bar-settings')
  await settings.getByRole('searchbox').fill('blue background')
  await settings.getByRole('button', { name: 'Add Blue Background' }).click()
  await expect.poll(async () => (await layouts())?.markdown?.at(-1)).toBe('md.background.blue')
  await page.locator('.dv-tab').filter({ hasText: 'note.md' }).click()
  await editor('note.md').locator('.cm-line').first().click()
  await page.keyboard.press('End')
  for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowLeft')
  const button = bar('note.md').getByRole('button', { name: 'Blue Background' })
  await button.click()
  await expect.poll(() => readFile('note.md')).toBe('one <span style="background-color: var(--background-blue)">word</span>')
  await button.click()
  await expect.poll(() => readFile('note.md')).toBe('one word')
})

test('the LaTeX bar is arranged on its own', async () => {
  // The bar of a LaTeX file opens the settings at its own buttons, even after they showed the notes' bar.
  await menu('settings')
  await page.getByRole('tab', { name: 'Editor' }).click()
  const settings = page.locator('.format-bar-settings')
  await expect(settings).toHaveAttribute('data-kind', 'markdown')
  await open('paper.tex', '\\documentclass{article}\n')
  await chooseFromNextMenu('Customize the Format Bar…')
  await bar('paper.tex').getByRole('button', { name: 'Bold', exact: true }).click({ button: 'right' })
  await expect(settings).toHaveAttribute('data-kind', 'latex')
  await expect(settings).toBeInViewport()
  await expect(settings.locator('.format-bar-row').first()).toContainText('Bold')
  await settings.getByRole('combobox').selectOption({ label: 'Environment' })
  await settings.getByRole('button', { name: 'Add Figure', exact: true }).click()
  await expect.poll(async () => (await layouts())?.latex?.at(-1)).toBe('tex.figure')
  expect((await layouts())?.markdown).toBeNull()
  await settings.getByText('Notes', { exact: true }).click()
  await expect(settings).toHaveAttribute('data-kind', 'markdown')
  await expect(settings.locator('.format-bar-settings-top')).toBeInViewport()
  await expect(settings.getByRole('searchbox')).toHaveValue('')
})

test('keeps Python selections in their script folder unless another prompt is chosen', async () => {
  test.setTimeout(60000)
  const rows = page.locator('.output-panel .xterm-rows')
  for (const folder of ['first', 'second']) {
    await fs.mkdir(path.join(workspace, folder))
    await fs.writeFile(path.join(workspace, folder, 'data.txt'), folder)
    await fs.writeFile(path.join(workspace, folder, folder + '.py'),
      'saved = open("data.txt").read(); print("from", saved)\nprint("reused", saved)\n')
    await treeItem(folder).click()
    await treeItem(folder + '.py').click()
    await editor(folder + '/' + folder + '.py').locator('.cm-line').first().click({ position: { x: 3, y: 5 } })
    await page.mouse.move(0, 0)
    await menu('lang:run-selection')
    await expect(rows).toContainText('from ' + folder, { timeout: 15000 })
  }
  await editor('second/second.py').locator('.cm-line').nth(1).click({ position: { x: 3, y: 5 } })
  await chooseFromNextMenu('first')
  await menu('lang:python-choose-session')
  await expect(rows).toContainText('reused first')
  await menu('lang:run-selection')
  await expect(rows).toContainText('reused second')
  await expect(page.locator('.terminal-tab')).toHaveCount(2)
  await exitPythonPrompts()
})
