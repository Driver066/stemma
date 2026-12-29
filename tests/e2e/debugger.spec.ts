import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, installed, launch, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function stopDebugger(): Promise<void> {
  await page.locator('.output-panel').getByRole('button', { name: 'Stop', exact: true }).click()
  // On Windows the asynchronous PowerShell process-tree query must finish first.
  await expect(page.locator('.output-status')).toContainText('Stopped', { timeout: 15000 })
  await expect(page.locator('.output-debug')).toHaveCount(0)
}

const gdb = installed('gdb')
for (const example of [
  { file: 'pause.py', source: 'def calc():\n    value = 41\n    print(value + 1)\ncalc()', line: 3, stop: '(Pdb)', local: /'value': 41/, stack: /pause\.py\(\d+\)calc/ },
  { file: 'Pause.java', source: 'class Pause {\n public static void main(String[] args){\n System.out.println("Input? values[1]"); int value = new java.util.Scanner(System.in).nextInt();\n System.out.println(value + 1);\n }\n}', line: 4, stop: 'main[1]', local: /value = 41/, stack: /Pause\.main \(Pause\.java:4\)/ },
  { file: 'pause.cpp', source: 'int main() {\n int value = 41;\n value++;\n return value;\n}', line: 3, stop: gdb ? '(gdb)' : 'stop reason = breakpoint', local: /value = 41/, stack: gdb ? /#0\s+main/ : /thread backtrace[\s\S]*frame #0/ }
]) {
  test('pauses on the requested line and inspects locals and frames in ' + example.file, async () => {
    test.setTimeout(90000)
    test.skip(example.file.endsWith('.java') && !installed('javac'), 'Requires a JDK')
    test.skip(example.file.endsWith('.cpp') && (process.platform !== 'linux' || (!gdb && !installed('lldb'))), 'Requires Linux GDB or LLDB')
    await fs.writeFile(path.join(workspace, example.file), example.source)
    await treeItem(example.file).click()
    await editor(example.file).locator('.cm-line').nth(example.line - 1).click()
    if (example.file.endsWith('.java')) {
      await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:debug-line'))
    } else await page.keyboard.press('F9')
    const output = page.locator('.output-body')
    const controls = page.locator('.output-debug')
    if (example.file.endsWith('.java')) {
      await expect(output).toContainText('Input? values[1]', { timeout: 40000 })
      await expect(controls.getByRole('button', { name: 'Local variables' })).toBeDisabled()
      const input = page.locator('.output-input-row textarea')
      await input.fill('41')
      await input.press('Enter')
    }
    await expect(output).toContainText(example.stop, { timeout: 40000 })
    await controls.getByRole('button', { name: 'Local variables' }).click()
    await expect(output).toContainText(example.local)
    await controls.getByRole('button', { name: 'Call stack' }).click()
    await expect(output).toContainText(example.stack)
    await stopDebugger()
  })
}

test('stops before Python runs the first executable line after comments', async () => {
  const marker = path.join(workspace, 'ran.txt')
  await fs.writeFile(path.join(workspace, 'first.py'), '# comment\n\nopen("ran.txt", "w").write("ran")\n')
  await treeItem('first.py').click()
  await editor('first.py').locator('.cm-line').nth(2).click()
  await page.keyboard.press('F9')
  await expect(page.locator('.output-body')).toContainText('(Pdb)', { timeout: 20000 })
  await expect(fs.stat(marker)).rejects.toThrow()
  await page.locator('.output-debug').getByRole('button', { name: 'Continue' }).click()
  await expect.poll(() => fs.readFile(marker, 'utf8').catch(() => '')).toBe('ran')
  await stopDebugger()
})

for (const sample of [
  { file: 'two.py', code: 'x = 1\nx += 1\nprint(x)\n', first: /two\.py\(2\)/, second: /two\.py\(3\)/ },
  { file: 'Two.java', code: 'class Two { public static void main(String[] args) { int x = 1;\nx++;\nSystem.out.println(x);\n} }', first: /Two\.main.*line=2/, second: /Two\.main.*line=3/ },
  { file: 'two.cpp', code: 'int main() { int x = 1;\nx++;\nreturn x;\n}', first: /two\.cpp:2\b/, second: /two\.cpp:3\b/ }
]) {
  test('continues between two marked lines in ' + sample.file, async () => {
    test.setTimeout(90000)
    test.skip(sample.file.endsWith('.java') && !installed('javac'), 'Requires a JDK')
    test.skip(sample.file.endsWith('.cpp') && (process.platform !== 'linux' || (!gdb && !installed('lldb'))), 'Requires Linux GDB or LLDB')
    await fs.writeFile(path.join(workspace, sample.file), sample.code)
    await treeItem(sample.file).click()
    const view = editor(sample.file)
    const marks = view.locator('.cm-breakpoint[data-active=true]')
    await view.locator('.cm-breakpoint[data-line="3"]').click()
    await view.locator('.cm-line').nth(1).click()
    await page.keyboard.press('Shift+F9')
    await expect(marks).toHaveCount(2)
    await view.locator('.cm-line').first().click()
    await page.keyboard.press('F9')
    const output = page.locator('.output-body')
    await expect(output).toContainText(sample.first, { timeout: 40000 })
    await expect(page.locator('.output-debug strong')).toContainText('2, 3')
    await page.locator('.output-debug').getByRole('button', { name: 'Continue' }).click()
    await expect(output).toContainText(sample.second, { timeout: 20000 })
    await stopDebugger()
    await marks.first().click()
    await expect(marks).toHaveCount(1)
    if (sample.file.endsWith('.py')) {
      await page.locator('.output-panel').getByRole('button', { name: 'Run again' }).click()
      await expect(output).toContainText(sample.second, { timeout: 20000 })
      await expect(page.locator('.output-debug strong')).toHaveText('pdb · 3')
      await expect(output).not.toContainText(sample.first)
      await stopDebugger()
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:clear-breakpoints'))
    await expect(marks).toHaveCount(0)
  })
}

test('marks follow line edits and ordinary runs ignore them', async () => {
  await fs.writeFile(path.join(workspace, 'mark.py'), 'x = 42\nprint(x)\n')
  await treeItem('mark.py').click()
  const view = editor('mark.py')
  await view.locator('.cm-breakpoint[data-line="2"]').click()
  await view.locator('.cm-line').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  await expect(view.locator('.cm-breakpoint[data-active=true]')).toHaveAttribute('data-line', '3')
  await page.locator('.run-button').click()
  await expect(page.locator('.output-body')).toContainText(/^42$/m, { timeout: 20000 })
  await expect(page.locator('.output-debug')).toHaveCount(0)
})

test('restores moved breakpoints after restarting and remembers clearing them', async () => {
  test.setTimeout(90000)
  await fs.writeFile(path.join(workspace, 'work.py'), 'x = 1\nx += 1\nprint(x)\n')
  await treeItem('work.py').click()
  const dots = (name: string) => editor(name).locator('.cm-breakpoint[data-active=true]')
  for (const line of [2, 3]) await editor('work.py').locator('.cm-breakpoint[data-line="' + line + '"]').click()
  await expect(dots('work.py')).toHaveCount(2)
  await chooseFromNextMenu('Rename')
  await treeItem('work.py').click({ button: 'right' })
  const name = page.getByRole('textbox', { name: 'Name' })
  await name.fill('moved.py')
  await name.press('Enter')
  await expect(dots('moved.py')).toHaveCount(2)
  await app.close()
  await fs.writeFile(path.join(workspace, 'work.py'), 'x = 2\nx += 1\nprint(x)\n')
  await launch()
  await treeItem('work.py').click()
  await expect(editor('work.py').locator('.cm-breakpoint').first()).toBeVisible()
  await expect(dots('work.py')).toHaveCount(0)
  await treeItem('moved.py').click()
  await expect(dots('moved.py')).toHaveCount(2)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:clear-breakpoints'))
  await expect(dots('moved.py')).toHaveCount(0)
  await app.close()
  await launch()
  await treeItem('moved.py').click()
  await expect(editor('moved.py').locator('.cm-breakpoint').first()).toBeVisible()
  await expect(dots('moved.py')).toHaveCount(0)
})
