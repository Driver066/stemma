import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import { existsSync } from 'node:fs'
import path from 'node:path'
import {
  app,
  chooseFromNextMenu,
  editor,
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
  await bar('note.md').getByRole('button', { name: 'Fraction' }).click()
  await page.keyboard.type('a')
  await page.keyboard.press('Tab')
  await page.keyboard.type('b')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toBe('one **word**\nx $\\alpha $\n$$\n\\frac{a}{b}\n$$\n')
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
  await editor('calc.py').locator('.cm-line').nth(3).click()
  await menu('lang:run-selection')
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('double: 42', { timeout: 15000 })

  // Once Python is left, the code goes to a new Python, not to the shell.
  await page.locator('.output-panel .xterm').click()
  await page.keyboard.type('exit()')
  await page.keyboard.press('Enter')
  await editor('calc.py').locator('.cm-line').nth(3).click()
  await page.keyboard.press('End')
  await page.keyboard.type('  # again')
  await menu('lang:run-selection')
  // A new Python reads it: it knows nothing of the function from before.
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('>>> print("double:", double(21))  # again', {
    timeout: 15000
  })
  await expect(page.locator('.output-panel .xterm-rows')).toContainText('NameError')
  await expect(page.locator('.output-panel .xterm-rows')).not.toContainText('command not found')
})

test('formats Python with the formatter that is installed, and Undo takes it back', async () => {
  test.skip(!process.env.PATH?.split(path.delimiter).some((dir) => ['ruff', 'black'].some((name) => existsSync(path.join(dir, name)))), 'needs ruff or black')
  await open('messy.py', 'x=[1,2 ,3]\n')
  await editor('messy.py').locator('.cm-line').first().click()
  await menu('lang:format')
  await expect(editor('messy.py').locator('.cm-content')).toHaveText('x = [1, 2, 3]', { timeout: 15000 })
  await page.keyboard.press(`${modifier}+z`)
  await expect(editor('messy.py').locator('.cm-content')).toHaveText('x=[1,2 ,3]')
})
