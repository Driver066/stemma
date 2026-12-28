import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { SampleSet } from '../../src/shared/samples'
import { app, editor, installed, launch, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => page.locator('.samples-panel')
const rows = () => panel().locator('.sample-row')
const results = () => page.locator('.sample-results')
const write = (name: string, text: string) => fs.writeFile(path.join(workspace, name), text)

async function open(name: string): Promise<void> {
  // Unless the test explicitly saves, discard the session's sample drafts on teardown.
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 1, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await treeItem(name).click()
  await expect(editor(name).locator('.cm-content')).toBeVisible()
  if (!(await panel().isVisible())) await page.locator('.samples-button').click()
  await expect(panel()).toBeVisible()
}

test('checks Java samples with sibling classes and reruns only the wrong answer', async () => {
  test.skip(!installed('javac'), 'Requires a JDK')
  test.setTimeout(90000)
  await write('Helper.java', 'class Helper { static int twice(int n) { return 2*n; } }')
  await write('Main.java', 'class Main { public static void main(String[] args) { System.out.println(Helper.twice(new java.util.Scanner(System.in).nextInt())); } }')
  await open('Main.java')
  await panel().locator('.sample-stdin').fill('21')
  await panel().locator('.sample-stdout').fill('42')
  await panel().locator('.sample-add').click()
  await panel().locator('.sample-stdin').fill('-3')
  await panel().locator('.sample-stdout').fill('6')
  await panel().locator('.sample-save').click()
  await expect.poll(() => readFile('Main.java.samples.json')).toContain('-3')
  await panel().locator('.sample-run-all').click()
  await expect(rows().first()).toHaveAttribute('data-status', 'passed', { timeout: 30000 })
  await expect(rows().last()).toHaveAttribute('data-status', 'failed', { timeout: 30000 })
  await rows().last().click()
  await expect(results().locator('.sample-result-actual')).toContainText('-6')
  await panel().locator('.sample-stdout').fill('-6')
  await panel().locator('.sample-run-failed').click()
  await expect(rows().last()).toHaveAttribute('data-status', 'passed', { timeout: 30000 })
  expect((await fs.readdir(workspace)).filter((p) => p.endsWith('.class'))).toEqual([])
})

test('saves Python samples, reruns only failures, and keeps ordinary input separate', async () => {
  test.setTimeout(90_000)
  await write('add.py', 'print(int(input()) + int(input()))\n')
  await open('add.py')
  await panel().locator('.sample-name').fill('Two lines')
  await panel().locator('.sample-stdin').fill('2\n3')
  await panel().locator('.sample-stdout').fill('5')
  await panel().locator('.sample-add').click()
  await panel().locator('.sample-name').fill('Negative')
  await panel().locator('.sample-stdin').fill('-4\n2')
  await panel().locator('.sample-stdout').fill('6')
  expect(await readFile('add.py.samples.json')).toBeNull()
  await panel().locator('.sample-save').click()
  await expect.poll(() => readFile('add.py.samples.json')).toContain('Negative')
  const saved: SampleSet = JSON.parse((await readFile('add.py.samples.json'))!)
  expect(saved.cases).toMatchObject([
    { name: 'Two lines', stdin: '2\n3', stdout: '5' },
    { name: 'Negative', stdin: '-4\n2', stdout: '6' }
  ])

  // Restart the app so the cases have to be read from the saved file.
  await app.close()
  await launch()
  await open('add.py')
  await expect(rows()).toHaveCount(2)
  await rows().first().click()
  await expect(panel().locator('.sample-stdin')).toHaveValue('2\n3')
  await expect(rows().first()).toHaveAttribute('data-status', 'idle')
  await panel().locator('.sample-run-all').click()
  await expect(rows().first()).toHaveAttribute('data-status', 'passed', { timeout: 20_000 })
  await expect(rows().last()).toHaveAttribute('data-status', 'failed', { timeout: 20_000 })
  await rows().last().click()
  await expect(results().locator('.sample-result-expected')).toContainText('6')
  await expect(results().locator('.sample-result-actual')).toContainText('-2')

  // A row can keep its passing mark during a retry. Check which programs actually started.
  const observed = await page.evaluateHandle(() => {
    const ids: string[] = []
    const off = window.stemma.samples.onEvent((event) => {
      if (event.kind === 'running') ids.push(event.id)
    })
    return { ids, off }
  })
  await panel().locator('.sample-run-failed').click()
  await expect.poll(() => observed.evaluate((s) => s.ids), { timeout: 20_000 }).toContain(saved.cases[1].id)
  await expect(panel().locator('.sample-run-failed')).toBeEnabled({ timeout: 20_000 })
  expect(await observed.evaluate((s) => s.ids)).toEqual([saved.cases[1].id])
  await observed.evaluate((s) => s.off())
  await observed.dispose()

  await panel().locator('.sample-stdout').fill('-2')
  await panel().locator('.sample-run-one').click()
  await expect(rows().last()).toHaveAttribute('data-status', 'passed', { timeout: 20_000 })
  await page.locator('.run-button').click()
  const input = page.locator('.output-input-row textarea')
  await input.fill('40\n2')
  await input.press('Enter')
  await expect(page.locator('.output-status')).toHaveAttribute('data-state', 'ok', { timeout: 20_000 })
  await expect(page.locator('.output-body')).toContainText(/^42$/m)
  await expect(results()).not.toBeVisible()
  await expect(panel().locator('.sample-stdin')).toHaveValue('-4\n2')
})

test('compares files in fresh sample folders and leaves existing assignment files untouched', async () => {
  test.setTimeout(60_000)
  await write('files.py', [
    'from pathlib import Path',
    'assert not Path("sum.txt").exists()',
    'values = Path("data.in").read_text().split()',
    'Path("sum.txt").write_text(str(sum(map(int, values))))',
    'Path("extra.txt").write_text("notes")',
    'print("ungraded console output")'
  ].join('\n'))
  await write('data.in', 'original input')
  await write('sum.txt', 'original answer')
  const set: SampleSet = {
    version: 1,
    timeoutMs: 10_000,
    cases: [
      {
        id: 'first', name: 'Files only', stdin: '', stdout: null,
        inputs: [{ path: 'data.in', content: '1 2 3' }],
        outputs: [{ path: 'sum.txt', content: '6' }]
      },
      {
        id: 'next', name: 'Strict', stdin: '', stdout: null, strictFiles: true,
        inputs: [{ path: 'data.in', content: '3 -2 1' }],
        outputs: [{ path: 'sum.txt', content: '6' }, { path: 'report.txt', content: '', existsOnly: true }]
      }
    ]
  }
  await write('files.py.samples.json', JSON.stringify(set))
  await open('files.py')
  await expect(rows()).toHaveCount(2)
  await panel().locator('.sample-run-all').click()
  await expect(rows().first()).toHaveAttribute('data-status', 'passed', { timeout: 20_000 })
  await expect(rows().last()).toHaveAttribute('data-status', 'failed', { timeout: 20_000 })
  await rows().last().click()
  await expect(results().locator('.sample-result-entry[data-path="report.txt"]')).toHaveAttribute('data-verdict', 'missing')
  await expect(results().locator('.sample-result-entry[data-path="extra.txt"]')).toHaveAttribute('data-verdict', 'unexpected')
  await results().locator('.sample-result-entry[data-path="sum.txt"][data-verdict="different"]').click()
  await expect(results().locator('.sample-result-expected')).toContainText('6')
  await expect(results().locator('.sample-result-actual')).toContainText('2')
  expect(await readFile('data.in')).toBe('original input')
  expect(await readFile('sum.txt')).toBe('original answer')
  expect(await readFile('extra.txt')).toBeNull()
})

test('runs C and C++ samples and distinguishes compiler errors from wrong answers', async () => {
  test.setTimeout(150_000)
  await write('answer.c', '#include <stdio.h>\nint main(void) { int n; if (scanf("%d", &n) != 1) return 1; printf("%d\\n", n * 2); return 0; }\n')
  await write('words.cpp', '#include <cstdio>\nint main() { std::puts("hello"); std::fputs("trace", stderr); }\n')
  await open('answer.c')
  await panel().locator('.sample-stdin').fill('21')
  await panel().locator('.sample-stdout').fill('42')
  await panel().locator('.sample-run-one').click()
  await expect(results()).toHaveAttribute('data-status', 'passed', { timeout: 60_000 })

  await open('words.cpp')
  await expect(panel().locator('.sample-stdout')).toHaveValue('')
  await panel().locator('.sample-stdout').fill('hello')
  await panel().locator('.sample-run-one').click()
  await expect(results().locator('.sample-result-entry[data-stream="stderr"]')).toBeVisible({ timeout: 60_000 })
  await expect(results()).toHaveAttribute('data-status', 'passed')

  await write('words.cpp', '#error sample_compile_error\n')
  await expect(editor('words.cpp').locator('.cm-content')).toContainText('sample_compile_error')
  await panel().locator('.sample-run-one').click()
  await expect(results()).toHaveAttribute('data-status', 'compile', { timeout: 30_000 })
  await expect(results().locator('.sample-result-log')).toContainText('sample_compile_error')
})

test('builds a file assignment from the panel and marks results stale on edits', async () => {
  test.setTimeout(60_000)
  await write('files.py', [
    'from pathlib import Path',
    'n = int(Path("data.in").read_text())',
    'Path("out.txt").write_text(str(n * 2))',
    'print("message")'
  ].join('\n'))
  await open('files.py')
  await panel().locator('.sample-check-stdout').uncheck()
  await panel().locator('.sample-mode').getByRole('button', { name: 'Files' }).click()
  await panel().getByRole('button', { name: 'Add input file' }).click()
  await panel().locator('.sample-file-path').first().fill('data.in')
  await panel().locator('.sample-file-content').first().fill('21')
  await panel().getByRole('button', { name: 'Add expected file' }).click()
  await panel().locator('.sample-file-path').last().fill('out.txt')
  await panel().locator('.sample-file-content').last().fill('42')
  await panel().locator('.sample-run-all').click()
  await expect(rows()).toHaveAttribute('data-status', 'passed', { timeout: 20_000 })
  await expect(results().locator('.sample-result-actual')).toHaveText('42')
  await panel().locator('.sample-file-content').last().fill('41')
  await expect(rows()).toHaveAttribute('data-status', 'stale')
  await expect(results().locator('.sample-result-stale')).toBeVisible()
  await panel().locator('.sample-run-one').click()
  await expect(rows()).toHaveAttribute('data-status', 'failed', { timeout: 20_000 })
  await expect(results().locator('.sample-result-location')).toHaveText('Line 1, column 2')
  await editor('files.py').locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' # changed')
  await expect(rows()).toHaveAttribute('data-status', 'stale')
  await expect(panel().locator('.sample-run-failed')).toBeEnabled()
  expect(await readFile('out.txt')).toBeNull()
})

test('switches two named C++ profiles for the same entry in Run and Samples', async () => {
  test.setTimeout(150_000)
  await write('score.cpp', '#include <cstdio>\nint points();\nint main() { std::printf("%d\\n", points()); }\n')
  await write('version one.cpp', 'int points() { return 42; }')
  await write('other.cpp', 'int points() { return 22; }')
  await write('unrelated.cpp', 'int main() { return 1; }')
  await open('score.cpp')
  const dialog = page.getByRole('dialog', { name: 'C++ build profiles' })
  async function profile(name: string, file?: string) {
    await panel().locator('.cpp-profile').click()
    await dialog.locator('select').selectOption({ label: file ? 'New profile…' : name })
    if (file) {
      await dialog.getByPlaceholder('Profile name').fill(name)
      await dialog.getByRole('checkbox', { name: file }).check()
    }
    await dialog.getByRole('button', { name: 'Save and use' }).click()
    await expect(panel().locator('.cpp-profile')).toHaveText(name)
  }
  await panel().locator('.sample-stdout').fill('42')
  await profile('Double', 'version one.cpp')
  await page.locator('.run-button').click()
  await expect(page.locator('.output-body')).toContainText(/^42$/m, { timeout: 30000 })
  await expect(page.locator('.output-name')).toContainText('Double')
  await panel().locator('.sample-run-all').click()
  await expect(rows().first()).toHaveAttribute('data-status', 'passed', { timeout: 30000 })
  await write('version one.cpp', 'int points() { return 43; }')
  await expect(rows().first()).toHaveAttribute('data-status', 'stale', { timeout: 10000 })
  await write('version one.cpp', 'int points() { return 42; }')
  await expect(rows().first()).toHaveAttribute('data-status', 'passed', { timeout: 10000 })
  await profile('Plus', 'other.cpp')
  await expect(rows().first()).toHaveAttribute('data-status', 'stale')
  await expect(results()).toContainText('Double')
  await panel().locator('.sample-run-all').click()
  await expect(rows().first()).toHaveAttribute('data-status', 'failed', { timeout: 30000 })
  await expect(results().locator('.sample-result-actual')).toContainText('22')
  await expect(results()).toContainText('Plus')
  await profile('Double')
  await expect(rows().first()).toHaveAttribute('data-status', 'stale')
  if (process.platform === 'linux' && installed('gdb')) {
    await editor('score.cpp').locator('.cm-line').nth(2).click()
    await page.keyboard.press('F9')
    await expect(page.locator('.output-body')).toContainText('(gdb)', { timeout: 30000 })
    await expect(page.locator('.output-name')).toContainText('Double')
    await page.locator('.output-panel').getByRole('button', { name: 'Stop', exact: true }).click()
    await expect(page.locator('.output-debug')).toHaveCount(0)
  }
  await profile('Single file')
})
