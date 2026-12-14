import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

/**
 * Crash recovery: the edits not saved yet are kept every few seconds, and
 * when the app is killed with some, opening the folder again offers them
 * back. Closing normally forgets them.
 */

useWorkspace()

const ORIGINAL = '# Homework 1\n\nNewton: $F = ma$\n'

/**
 * Answers the questions of native message boxes with these buttons, in
 * order, then with the last one; `asked` gives the messages asked.
 */
async function answer(...responses: number[]): Promise<void> {
  await app.evaluate(({ dialog }, answers) => {
    const asked: string[] = []
    ;(globalThis as { asked?: string[] }).asked = asked
    const last = answers[answers.length - 1] ?? 1
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const options = args[args.length - 1] as { message: string }
      asked.push(options.message)
      return { response: answers.shift() ?? last, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  }, responses)
}

async function asked(): Promise<string[]> {
  return app.evaluate(() => (globalThis as { asked?: string[] }).asked ?? [])
}

/** The text of every file of unsaved edits the app keeps. */
async function kept(): Promise<string> {
  const folder = path.join(base, 'user-data', 'recovery')
  const texts: string[] = []
  for (const workspace of await fs.readdir(folder).catch(() => [])) {
    for (const name of await fs.readdir(path.join(folder, workspace)).catch(() => [])) {
      if (name.endsWith('.json')) texts.push(await fs.readFile(path.join(folder, workspace, name), 'utf8').catch(() => ''))
    }
  }
  return texts.join('\n')
}

async function typeInHomework(text: string): Promise<void> {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(text)
  await expect(page.locator('.editor-tab', { hasText: 'hw1.md' })).toHaveAttribute('data-unsaved', 'true')
}

/**
 * Kills the app at once, as a crash would. On Windows its other processes
 * would live on and keep the app's single-instance lock, so the whole tree goes.
 */
async function crash(): Promise<void> {
  const child = app.process()
  const closed = app.waitForEvent('close').catch(() => undefined)
  // Gone for good, not only cut off from the test, before the app starts again.
  const exited = child.exitCode !== null ? Promise.resolve() : new Promise<void>((resolve) => child.once('exit', () => resolve()))
  const pid = child.pid
  if (process.platform === 'win32' && pid !== undefined) {
    execFileSync('taskkill', ['/pid', String(pid), '/T', '/F'], { stdio: 'ignore' })
  } else {
    child.kill('SIGKILL')
  }
  await Promise.all([closed, exited])
}

/** Kills the app, as a crash would, and starts it again, answering the questions it asks as it opens. */
async function crashAndRestart(...responses: number[]): Promise<void> {
  await crash()
  await launch('en', () => answer(...responses))
}

test('offers back the edits a crash left unsaved, which open unsaved in their tab', async () => {
  await typeInHomework('Lost in a crash?')
  await expect.poll(kept, { timeout: 10_000 }).toContain('Lost in a crash?')

  await crashAndRestart(0)
  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('Lost in a crash?')
  await expect(page.locator('.editor-tab', { hasText: 'hw1.md' })).toHaveAttribute('data-unsaved', 'true')
  expect((await asked())[0]).toContain('did not close normally')
  // Restored, not saved: the file is as it was until the user saves.
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)
  await expect(page.locator('.app-notice')).toContainText('Restored the unsaved changes of hw1.md')

  // They are kept again as edits of this window, and no longer offered as left over.
  await expect.poll(kept).toContain('Lost in a crash?')
  await page.evaluate(() => window.stemma.recovery.offer())
  expect(await asked()).toHaveLength(1)
})

test('writes a file back, with its folder, when both were deleted after the crash', async () => {
  await typeInHomework('Folder gone')
  await expect.poll(kept, { timeout: 10_000 }).toContain('Folder gone')

  await crash()
  await fs.rm(path.join(workspace, 'notes'), { recursive: true, force: true })
  await launch('en', () => answer(0))
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Folder gone`)
  await expect(page.locator('.app-notice')).toContainText('written again')
})

test('does not save over a file changed on disk after the crash, even saving by itself', async () => {
  await typeInHomework('Kept edit')
  await expect.poll(kept, { timeout: 10_000 }).toContain('Kept edit')

  await crash()
  await fs.writeFile(path.join(workspace, 'notes', 'hw1.md'), 'Changed elsewhere\n')
  const settingsFile = path.join(base, 'user-data', 'settings.json')
  const settings = JSON.parse(await fs.readFile(settingsFile, 'utf8')) as Record<string, unknown>
  await fs.writeFile(settingsFile, JSON.stringify({ ...settings, autoSave: true }))
  await launch('en', () => answer(0))
  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('Kept edit')
  await expect(page.locator('.app-notice')).toContainText('changed on disk since then')
  await page.waitForTimeout(2500)
  expect(await readFile('notes/hw1.md')).toBe('Changed elsewhere\n')

  // Another crash before the user chose: still a conflict, still not saved over.
  await expect.poll(kept).toContain('Kept edit')
  await crashAndRestart(0)
  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('Kept edit')
  await expect(page.locator('.app-notice')).toContainText('changed on disk since then')
  await page.waitForTimeout(2500)
  expect(await readFile('notes/hw1.md')).toBe('Changed elsewhere\n')

  // The user picks the version on disk, and the window can close without asking.
  await editor('notes/hw1.md').getByRole('button', { name: 'Reload from disk' }).click()
  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('Changed elsewhere')
})

test('Later asks again next time; Discard Changes forgets the edits', async () => {
  await typeInHomework('Maybe later')
  await expect.poll(kept, { timeout: 10_000 }).toContain('Maybe later')

  await crashAndRestart(2)
  await expect.poll(asked).toHaveLength(1)
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('Newton')
  await expect(editor('notes/hw1.md').locator('.cm-content')).not.toContainText('Maybe later')
  expect(await kept()).toContain('Maybe later')

  await crashAndRestart(1)
  await expect.poll(asked).toHaveLength(1)
  await expect.poll(kept).not.toContain('Maybe later')
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)
})

test('closing normally forgets the edits kept, saved or not', async () => {
  await typeInHomework('Given up on purpose')
  await expect.poll(kept, { timeout: 10_000 }).toContain('Given up on purpose')

  // Don't Save, as asked on closing.
  await answer(1)
  await app.close()
  expect(await kept()).not.toContain('Given up on purpose')

  await launch('en', () => answer(0))
  await page.waitForTimeout(1000)
  expect(await asked()).toEqual([])
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)
})
