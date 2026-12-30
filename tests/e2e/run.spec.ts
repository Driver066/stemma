import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const output = () => page.locator('.output-panel')
const outputText = () => output().locator('.output-body')
const status = () => output().locator('.output-status')

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

const NOTE = [
  '# Sums',
  '',
  '```python',
  'total = sum(range(5))',
  'print("total", total)',
  '```',
  '',
  '> [!example]',
  '> ```py',
  '> import os',
  '> print(os.path.basename(os.getcwd()))',
  '> ```',
  '',
  '```cpp',
  '#include <iostream>',
  'int main() { std::cout << "from c++" << std::endl; }',
  '```',
  '',
  'The end.'
].join('\n')

test('runs the code blocks of a note from their buttons and with the keyboard', async () => {
  // The first C++ compile on Windows can take most of the default timeout
  // on its own, after app startup and two Python runs.
  test.setTimeout(90_000)
  await write('notes/sums.md', NOTE)
  await treeItem('notes').click()
  await treeItem('sums.md').click()
  const panel = editor('notes/sums.md')
  await expect(panel.locator('.cm-code-actions')).toHaveCount(3)
  // The editor registers its document before focusing it. Let the heading
  // and toolbar fonts settle before aiming at the first fence's buttons.
  await expect(panel.locator('.cm-content')).toBeFocused()
  await page.evaluate(() => document.fonts.ready.then(() => undefined))
  const runButtons = panel.getByRole('button', { name: 'Run block alone', exact: true })
  await expect(runButtons).toHaveCount(3)
  // macOS can still resize the window after the fonts load. Re-aim if the
  // toolbar moved under the pointer, but only click Run once.
  const first = runButtons.first()
  await expect.poll(async () => {
    await first.hover()
    return first.evaluate((button) => button.matches(':hover'))
  }).toBe(true)
  await first.click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 15000 })
  await expect(outputText()).toContainText('total 10')
  await expect(output().locator('.output-name')).toHaveText('sums.md')

  // A block in a callout runs without its quote marks, in the note's folder.
  await runButtons.nth(1).click()
  await expect(outputText()).toContainText(/^notes$/m, { timeout: 15000 })
  await expect(status()).toHaveAttribute('data-state', 'ok')

  // With the cursor in a block, the key runs that block.
  await panel.getByText('from c++').click()
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(outputText()).toContainText('from c++', { timeout: 60_000 })
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 30000 })
  await expect(outputText()).toContainText('$ ')
  // The key ran the code and did not add a line to the note.
  expect(await readFile('notes/sums.md')).toBe(NOTE)

  // Outside a block, the key does what it does in any text.
  await panel.getByText('The end.').click()
  await page.keyboard.press('End')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  await expect.poll(() => readFile('notes/sums.md')).toBe(NOTE + '\n')

  // The output panel closes and comes back with the menu command.
  await output().getByRole('button', { name: 'Close' }).click()
  await expect(output()).toHaveCount(0)
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'toggle-output')
  })
  await expect(outputText()).toContainText('from c++')
})

test('lets the code of a block use files beside its note', async () => {
  await write('notes/helper.py', 'def triple(x):\n    return 3 * x\n')
  await write('notes/helper.h', 'inline int twice(int x) { return 2 * x; }\n')
  await write(
    'notes/uses.md',
    [
      '```python',
      'from helper import triple',
      'print("py", triple(5))',
      '```',
      '',
      '```cpp',
      '#include <cstdio>',
      '#include "helper.h"',
      'int main() { std::printf("cpp %d\\n", twice(21)); }',
      '```',
      ''
    ].join('\n')
  )
  await treeItem('notes').click()
  await treeItem('uses.md').click()
  const panel = editor('notes/uses.md')
  await panel.locator('.cm-code-action-run').first().click()
  await expect(outputText()).toContainText('py 15', { timeout: 15000 })
  await panel.locator('.cm-code-action-run').nth(1).click()
  await expect(outputText()).toContainText('cpp 42', { timeout: 30000 })
})

test('stops a program whose own programs outlive it', async () => {
  await write(
    'code/spawn.py',
    'import subprocess, sys\nsubprocess.Popen([sys.executable, "-c", "import time\\nprint(\'child\', flush=True)\\ntime.sleep(60)"])\n'
  )
  await treeItem('code').click()
  await treeItem('spawn.py').click()
  await expect(editor('code/spawn.py').locator('.cm-content')).toContainText('Popen')
  await page.locator('.run-button').click()
  await expect(outputText()).toContainText('child', { timeout: 15000 })
  // The program itself has ended; the one it started holds the output open.
  await expect(status()).toHaveText('Running…')
  await output().getByRole('button', { name: 'Stop' }).click()
  await expect(status()).toHaveText(/Stopped/, { timeout: 5000 })
})

test('copies the code of a block without its quote marks', async () => {
  await write('notes/sums.md', NOTE)
  await treeItem('notes').click()
  await treeItem('sums.md').click()
  const panel = editor('notes/sums.md')
  await panel.locator('.cm-code-action-copy').nth(1).click()
  await expect(panel.locator('.cm-code-action-copy').nth(1)).toContainText('Copied')
  // Windows keeps text on the clipboard with its own line endings.
  const copied = (await app.evaluate(({ clipboard }) => clipboard.readText())).replaceAll('\r\n', '\n')
  expect(copied).toBe('import os\nprint(os.path.basename(os.getcwd()))\n')
})

test('runs a file, sends it input, and links an error to its line', async () => {
  await write('code/ask.py', 'name = input("name? ")\nprint("hello " + name)\nprint(1 / 0)\n')
  await treeItem('code').click()
  await treeItem('ask.py').click()
  await expect(editor('code/ask.py').locator('.cm-content')).toContainText('input')

  await page.locator('.run-button').click()
  const input = output().getByRole('textbox')
  await expect(input).toBeVisible()
  await expect(outputText()).toContainText('name? ', { timeout: 15000 })
  await input.fill('Ada')
  await input.press('Enter')
  await expect(outputText()).toContainText('hello Ada', { timeout: 15000 })
  await expect(outputText()).toContainText('ZeroDivisionError')
  await expect(status()).toHaveText(/Exit code 1/)
  await expect(input).toHaveCount(0)

  // The place in the traceback opens the file at that line.
  await editor('code/ask.py').locator('.cm-content').click()
  await output().locator('.output-link').getByText('line 3').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 3')
})

test('preserves pasted lines, blank lines and an unterminated last line in program input', async () => {
  test.setTimeout(60_000)
  await write('code/read.py', 'import sys\nprint(repr(sys.stdin.read()))\n')
  await treeItem('code').click()
  await treeItem('read.py').click()
  await expect(editor('code/read.py').locator('.cm-content')).toContainText('stdin')
  await page.locator('.run-button').click()
  const input = output().getByRole('textbox')
  await input.click()
  await app.evaluate(({ clipboard }) => clipboard.writeText('Ada\n\n18\n'))
  await input.press(`${modifier}+v`)
  await expect(input).toHaveValue('Ada\n\n18\n')
  await input.press('Enter')
  await expect(input).toHaveValue('')
  await input.fill('one')
  await input.press('Shift+Enter')
  await page.keyboard.type('two')
  await expect(input).toHaveValue('one\ntwo')
  await output().getByRole('button', { name: 'Send', exact: true }).click()
  await input.fill('last')
  await input.press('Control+d')
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 15000 })
  await expect(outputText()).toContainText("'Ada\\n\\n18\\none\\ntwo\\nlast'")

  // Stopping a run with unsent text must not pre-fill the next run.
  await output().getByRole('button', { name: 'Run again' }).click()
  await expect(input).toHaveValue('')
  await input.fill('private draft')
  await output().getByRole('button', { name: 'Stop' }).click()
  await expect(status()).toHaveText(/Stopped/, { timeout: 15000 })
  await output().getByRole('button', { name: 'Run again' }).click()
  await expect(input).toHaveValue('')
  await output().getByRole('button', { name: 'End input' }).click()
  await expect(outputText()).toContainText("''", { timeout: 15000 })
})

test('forwards early input and EOF to the compiled program, echoing it only after the program starts', async () => {
  test.setTimeout(90_000)
  await write('code/early.cpp', [
    '#include <iostream>',
    'int main() {',
    '  int total = 0, n;',
    '  while (std::cin >> n) total += n;',
    '  std::cout << "sum = " << total << std::endl;',
    '}'
  ].join('\n'))
  await treeItem('code').click()
  await treeItem('early.cpp').click()
  await expect(editor('code/early.cpp').locator('.cm-content')).toContainText('total')
  await page.locator('.run-button').click()
  const input = output().getByRole('textbox')
  await input.fill('20\n22')
  await input.press('Enter')
  await input.press('Control+d')
  await expect(outputText()).toContainText('sum = 42', { timeout: 60000 })
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 30000 })
  await expect(output().locator('.output-input')).toHaveCount(1)
  await expect(output().locator('.output-step ~ .output-step ~ .output-input')).toHaveText('20\n22')
})

test('compiles and runs C++, and shows compiler errors at their line', async () => {
  await write('code/sum.cpp', '#include <cstdio>\nint main() {\n  std::printf("%d\\n", 6 * 7);\n}\n')
  await treeItem('code').click()
  await treeItem('sum.cpp').click()
  await expect(editor('code/sum.cpp').locator('.cm-content')).toContainText('printf')
  await page.locator('.run-button').click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 30000 })
  await expect(outputText()).toContainText('Compiling…')
  await expect(outputText()).toContainText(/^42$/m)

  // A mistake: the check finds it without running anything.
  await write('code/sum.cpp', '#include <cstdio>\nint main() {\n  undefined_name();\n}\n')
  await expect(editor('code/sum.cpp').locator('.cm-content')).toContainText('undefined_name')
  await page.locator('.check-button').click()
  await expect(status()).toHaveAttribute('data-state', 'failed', { timeout: 30000 })
  await expect(outputText()).toContainText('-fsyntax-only')
  const link = output().locator('.output-link').filter({ hasText: 'sum.cpp:3' }).first()
  await link.click()
  await expect(page.locator('.status-bar')).toContainText('Ln 3')
})

test('compiles and runs C with the math library, from a file and from a block', async () => {
  // sqrt of a number known only when the program runs needs the math library.
  await write(
    'code/root.c',
    '#include <math.h>\n#include <stdio.h>\nint main(int argc, char **argv) {\n  (void)argv;\n  printf("root %.1f\\n", sqrt(15.0 + argc));\n  return 0;\n}\n'
  )
  await treeItem('code').click()
  await treeItem('root.c').click()
  await expect(editor('code/root.c').locator('.cm-content')).toContainText('sqrt')
  await page.locator('.run-button').click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 30000 })
  await expect(outputText()).toContainText('root 4.0')
  await expect(outputText()).toContainText('-lm')
  await expect(outputText()).toContainText('-std=c17')

  await write('notes/c.md', ['# C', '', '```c', '#include <stdio.h>', 'int main(void) { puts("from c"); }', '```', ''].join('\n'))
  await treeItem('notes').click()
  await treeItem('c.md').click()
  await editor('notes/c.md').locator('.cm-code-action-run').click()
  await expect(outputText()).toContainText(/^from c$/m, { timeout: 30000 })
  await expect(status()).toHaveAttribute('data-state', 'ok')
  await expect(outputText()).toContainText('block.c')
})

test('checks Python without running it, and stops a program that does not end', async () => {
  await write('code/loop.py', 'import time\nprint("start", flush=True)\nwhile True:\n    time.sleep(0.1)\n')
  await treeItem('code').click()
  await treeItem('loop.py').click()
  await expect(editor('code/loop.py').locator('.cm-content')).toContainText('while')

  await page.locator('.check-button').click()
  await expect(outputText()).toContainText('No errors found.', { timeout: 15000 })
  await expect(outputText()).not.toContainText('start')

  await page.locator('.run-button').click()
  await expect(outputText()).toContainText('start', { timeout: 15000 })
  await expect(status()).toHaveText('Running…')
  await output().getByRole('button', { name: 'Stop' }).click()
  await expect(status()).toHaveText(/Stopped/, { timeout: 5000 })

  // A syntax error is found and named by its line.
  await write('code/bad.py', 'x = 1\nif x\n    print(x)\n')
  await treeItem('bad.py').click()
  await expect(editor('code/bad.py').locator('.cm-content')).toContainText('if x')
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'check')
  })
  await expect(status()).toHaveAttribute('data-state', 'failed', { timeout: 15000 })
  await expect(outputText()).toContainText('SyntaxError')
  await expect(output().locator('.output-link')).toContainText('line 2')
})

test('uses the Python set in the settings and says when it is missing', async () => {
  await write('code/hi.py', 'print("hi")\n')
  await page.locator('.title-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Run', exact: true }).click()
  await expect(page.locator('.settings-tool').first()).toHaveAttribute('data-found', 'true', { timeout: 10000 })
  // The Pythons found on the computer are offered, with the one in use marked.
  const picker = page.getByRole('combobox', { name: 'Python', exact: true })
  await expect(picker.locator('option', { hasText: '(in use)' })).toHaveCount(1, { timeout: 15000 })
  const found = await picker.locator('option', { hasText: '(in use)' }).getAttribute('value')
  await picker.selectOption(found as string)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(found)
  await expect(picker.locator('option:checked')).toContainText('(in use)')
  await picker.selectOption({ label: 'Other command or path…' })
  const python = page.getByRole('textbox', { name: 'Python' })
  await python.fill('/no/such/python')
  await expect(page.locator('.settings-tool').first()).toHaveText('Not found', { timeout: 10000 })
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe('/no/such/python')

  await treeItem('code').click()
  await treeItem('hi.py').click()
  await expect(editor('code/hi.py').locator('.cm-content')).toContainText('print')
  await page.locator('.run-button').click()
  await expect(outputText()).toContainText('Could not find /no/such/python for Python', { timeout: 10000 })
})

test('lists the keyboard shortcuts and the math snippets in the settings', async () => {
  await page.locator('.title-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Keyboard shortcuts', exact: true }).click()
  const shortcuts = page.locator('.cheat-row').filter({ hasText: 'Run Code' })
  await expect(shortcuts.locator('kbd').first()).toHaveText(
    process.platform === 'darwin' ? '⌘↩' : 'Ctrl+Enter'
  )
  await expect(page.locator('.cheat-row').filter({ hasText: 'Check Code' }).locator('kbd').first()).toHaveText(
    process.platform === 'darwin' ? '⇧⌘↩' : 'Ctrl+Shift+Enter'
  )

  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  const filter = page.getByRole('searchbox', { name: 'Filter, such as frac or sr' })
  await filter.fill('sqrt')
  const rows = page.locator('.cheat-table tbody tr')
  await expect(rows.filter({ hasText: 'sq' }).first().locator('.katex')).toBeVisible()
  await expect(rows.filter({ has: page.locator('kbd', { hasText: /^3rt$/ }) })).toHaveCount(1)
  await filter.fill('zzz-nothing')
  await expect(rows).toHaveCount(0)
})

test('keeps old output marked through saves until undo or a new run', async () => {
  await write('range.py', 'print(20)')
  await write('other.py', 'print(1)')
  await treeItem('range.py').click()
  await page.locator('.run-button').click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 20000 })
  const changed = output().locator('.output-changed')
  const content = editor('range.py').locator('.cm-content')
  await content.focus()
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText('print(10)')
  await expect(changed).toBeVisible()
  await page.keyboard.press(modifier + '+s')
  await expect.poll(() => readFile('range.py')).toBe('print(10)')
  await expect(outputText()).toContainText('20')
  await expect(changed).toBeVisible()
  await page.keyboard.press(modifier + '+z')
  await expect(changed).toBeHidden()
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText('print(10)')
  await expect(changed).toBeVisible()
  await treeItem('other.py').click()
  await expect(changed).toBeVisible()
  await output().getByRole('button', { name: 'Run again' }).click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 20000 })
  await expect(outputText()).toContainText('10')
  await expect(changed).toBeHidden()
})

test('compares same-length replacements even while the file stays dirty', async () => {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await write('replace.py', 'print(20)')
  await treeItem('replace.py').click()
  await page.locator('.run-button').click()
  await expect(status()).toHaveAttribute('data-state', 'ok', { timeout: 20000 })
  await editor('replace.py').locator('.cm-content').focus()
  await page.keyboard.press(modifier + '+f')
  await page.getByRole('button', { name: 'Show or hide replace' }).click()
  for (const [before, after] of [['20', '10'], ['10', '20']]) {
    await page.getByRole('textbox', { name: 'Find', exact: true }).fill(before)
    await page.getByRole('textbox', { name: 'Replace', exact: true }).fill(after)
    await page.getByRole('button', { name: 'Replace All' }).click()
    await expect(editor('replace.py').locator('.cm-content')).toContainText('print(' + after + ')')
    await expect(output().locator('.output-changed')).toHaveCount(after === '20' ? 0 : 1)
  }
  await page.keyboard.press('Escape')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'save'))
  await expect(editor('replace.py')).toHaveAttribute('data-save-state', 'saved', { timeout: 10000 })
})
