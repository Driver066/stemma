import { expect, test } from '@playwright/test'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

/**
 * Saving by hand, with Settings > General > Save automatically off, as it
 * is by default: unsaved tabs, Save, and the question on closing a tab or
 * the window. And the kinds of file File History keeps.
 */

useWorkspace()

// A question nobody answers would keep the app from closing after a test: unless a test says otherwise, edits are given up.
test.beforeEach(() => answerUnsaved())

const ORIGINAL = '# Homework 1\n\nNewton: $F = ma$\n'

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

/**
 * Answers the next questions about unsaved changes with these buttons, in
 * order: 0 Save, 1 Don't Save, 2 Cancel; then Don't Save. `asked` gives the messages asked.
 */
async function answerUnsaved(...responses: number[]): Promise<void> {
  await app.evaluate(({ dialog }, answers) => {
    const asked: string[] = []
    ;(globalThis as { unsavedAsked?: string[] }).unsavedAsked = asked
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const options = args[args.length - 1] as { message: string }
      asked.push(options.message)
      return { response: answers.shift() ?? 1, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  }, responses)
}

async function asked(): Promise<string[]> {
  return app.evaluate(() => (globalThis as { unsavedAsked?: string[] }).unsavedAsked ?? [])
}

async function saveByHand(): Promise<void> {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
}

async function typeInHomework(text: string): Promise<void> {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(text)
}

const tab = () => page.locator('.editor-tab', { hasText: 'hw1.md' })

test('keeps edits unsaved until Save, and saves them once saving by itself is turned on', async () => {
  await saveByHand()
  await typeInHomework('Unsaved line')
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  await page.waitForTimeout(2500)
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)

  await menuCommand('save')
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Unsaved line`)
  await expect(tab()).toHaveAttribute('data-unsaved', 'false')

  await page.keyboard.type(' and more')
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  await page.evaluate(() => window.stemma.settings.update({ autoSave: true }))
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Unsaved line and more`)
  await expect(tab()).toHaveAttribute('data-unsaved', 'false')
})

test('asks before closing a tab with unsaved edits: cancel, don’t save, save', async () => {
  await saveByHand()
  await typeInHomework('First try')
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  await answerUnsaved(2)
  await tab().locator('.editor-tab-close').click()
  await expect.poll(asked).toEqual(['Save the changes to “hw1.md”?'])
  // Cancelled: the tab and its edits stay.
  await expect(tab()).toBeVisible()
  await expect(editor('notes/hw1.md').locator('.cm-content')).toContainText('First try')

  await answerUnsaved(1)
  await tab().locator('.editor-tab-close').click()
  await expect(tab()).toHaveCount(0)
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)

  // Opened again: the text on disk, without the edits given up.
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md').locator('.cm-content')).not.toContainText('First try')
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('Second try')
  await answerUnsaved(0)
  await tab().locator('.editor-tab-close').click()
  await expect(tab()).toHaveCount(0)
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Second try`)
})

test('does not ask when another view of the file keeps the edits', async () => {
  await saveByHand()
  await typeInHomework('Kept in the other view')
  await menuCommand('open-view')
  await expect(page.locator('.editor-tab', { hasText: 'hw1.md' })).toHaveCount(2)
  await answerUnsaved(1)
  await page.locator('.editor-tab', { hasText: 'hw1.md' }).first().locator('.editor-tab-close').click()
  await expect(page.locator('.editor-tab', { hasText: 'hw1.md' })).toHaveCount(1)
  expect(await asked()).toEqual([])
  // Still unsaved, in the view left.
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)
  await menuCommand('save')
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Kept in the other view`)
})

test('saves edits when the window closes with saving by itself on, as before', async () => {
  await typeInHomework('Saved on closing')
  await answerUnsaved()
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Saved on closing`)
})

test('asks before the window closes with unsaved edits', async () => {
  await saveByHand()
  await typeInHomework('Window edits')
  await answerUnsaved(2)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await expect.poll(asked).toEqual(['Save the changes to “hw1.md”?'])
  // Cancelled, even after the time the window waits for its page otherwise.
  await page.waitForTimeout(3500)
  expect(await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().length)).toBe(1)
  expect(await readFile('notes/hw1.md')).toBe(ORIGINAL)

  await answerUnsaved(0)
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].close())
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Window edits`)
})

test('keeps edits given up for another folder when none is left after all', async () => {
  await saveByHand()
  await typeInHomework('Still mine')
  await answerUnsaved(1)
  await app.evaluate(({ dialog }) => {
    dialog.showOpenDialog = (async () => ({ canceled: true, filePaths: [] })) as unknown as typeof dialog.showOpenDialog
  })
  await menuCommand('open-folder')
  await expect.poll(asked).toEqual(['Save the changes to “hw1.md”?'])
  // The picker was cancelled: the folder stays open, and so do the edits, still to be saved.
  await page.waitForTimeout(500)
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  await menuCommand('save')
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Still mine`)

  // Picking the folder open already leaves its tabs, and their edits, as they are.
  await page.keyboard.type(' again')
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  await answerUnsaved(1)
  await app.evaluate(({ dialog }, folder) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [folder] })) as unknown as typeof dialog.showOpenDialog
  }, workspace)
  await menuCommand('open-folder')
  await expect.poll(asked).toEqual(['Save the changes to “hw1.md”?'])
  await page.waitForTimeout(500)
  await expect(tab()).toHaveAttribute('data-unsaved', 'true')
  await menuCommand('save')
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`${ORIGINAL}Still mine again`)
})

test('keeps the history of notes only, unless more kinds are picked', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await editor('code/util.py').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('# first')
  await expect.poll(() => readFile('code/util.py')).toContain('# first')
  expect(await page.evaluate(() => window.stemma.history.list('code/util.py'))).toEqual([])

  await page.evaluate(() => window.stemma.settings.update({ historyKinds: ['markdown', 'code'] }))
  await page.keyboard.type(' second')
  await expect.poll(() => readFile('code/util.py')).toContain('# first second')
  await expect.poll(async () => (await page.evaluate(() => window.stemma.history.list('code/util.py'))).length).toBe(2)

  // Picked on the settings page too.
  await menuCommand('settings')
  const settings = page.locator('.settings')
  await settings.getByRole('tab', { name: 'General' }).click()
  const kinds = settings.getByRole('group', { name: 'Keep history of' })
  await expect(kinds.getByRole('checkbox', { name: 'Code (Python, C, C++ …)' })).toBeChecked()
  await kinds.getByRole('checkbox', { name: 'Notebooks' }).check()
  await expect.poll(async () => (await storedSettings()).historyKinds).toEqual(['markdown', 'code', 'notebook'])
  // The tests start with saving by itself on.
  await expect(settings.getByRole('switch', { name: 'Save automatically' })).toBeChecked()
})
