import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, installed, page, treeItem, useWorkspace, workspace } from './harness'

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
