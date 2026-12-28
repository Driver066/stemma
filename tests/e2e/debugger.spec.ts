import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, installed, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

for (const example of [
  { file: 'pause.py', source: 'def calc():\n    value = 41\n    print(value + 1)\ncalc()', line: 3, stop: '(Pdb)', local: /'value': 41/, stack: /pause\.py\(\d+\)calc/ },
  { file: 'Pause.java', source: 'class Pause {\n public static void main(String[] args){\n int value = 41;\n System.out.println(value + 1);\n }\n}', line: 4, stop: 'main[1]', local: /value = 41/, stack: /Pause\.main \(Pause\.java:4\)/ },
  { file: 'pause.cpp', source: 'int main() {\n int value = 41;\n value++;\n return value;\n}', line: 3, stop: '(gdb)', local: /value = 41/, stack: /#0\s+main/ }
]) {
  test('pauses on the requested line and inspects locals and frames in ' + example.file, async () => {
    test.setTimeout(90000)
    test.skip(example.file.endsWith('.java') && !installed('javac'), 'Requires a JDK')
    test.skip(example.file.endsWith('.cpp') && (process.platform !== 'linux' || !installed('gdb')), 'Requires Linux GDB')
    await fs.writeFile(path.join(workspace, example.file), example.source)
    await treeItem(example.file).click()
    await editor(example.file).locator('.cm-line').nth(example.line - 1).click()
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:debug-line'))
    const output = page.locator('.output-body')
    const controls = page.locator('.output-debug')
    await expect(output).toContainText(example.stop, { timeout: 40000 })
    await controls.getByRole('button', { name: 'Local variables' }).click()
    await expect(output).toContainText(example.local)
    await controls.getByRole('button', { name: 'Call stack' }).click()
    await expect(output).toContainText(example.stack)
    await page.locator('.output-panel').getByRole('button', { name: 'Stop', exact: true }).click()
    await expect(controls).toHaveCount(0)
  })
}
