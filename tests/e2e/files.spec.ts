import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import {
  app,
  chooseFromNextMenu,
  editor,
  modifier,
  page,
  readFile,
  treeItem,
  useWorkspace,
  workspace
} from './harness'

useWorkspace()

const nameField = () => page.getByRole('textbox', { name: 'Name' })
const title = () => page.locator('.cm-inline-title')

test('previews files beside the tree without changing selection or opening a tab', async () => {
  await treeItem('code').click()
  await treeItem('notes').click()
  await treeItem('README.md').click()
  const preview = page.locator('.link-preview')
  const note = treeItem('hw1.md')
  await note.hover()
  await page.waitForTimeout(500)
  await expect(preview).toHaveCount(0)

  await page.keyboard.down(modifier)
  await expect(preview).toContainText('Newton')
  await expect(preview.locator('.katex')).toBeVisible()
  const row = (await note.boundingBox())!
  expect((await preview.boundingBox())!.x).toBeGreaterThanOrEqual(row.x + row.width)
  await treeItem('util.py').hover()
  await expect(preview).toContainText('def area')
  await expect(note).toHaveAttribute('title', 'hw1.md')
  await expect(treeItem('README.md')).toHaveAttribute('aria-selected', 'true')
  await expect(editor('README.md')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await treeItem('notes').hover()
  await expect(preview).toHaveCount(0)
  await note.hover()
  await expect(preview).toContainText('Newton')
  await page.keyboard.up(modifier)

  // Enter the preview and edit the unopened file before following its title.
  await preview.getByText('Newton', { exact: false }).first().click()
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await preview.locator('.link-preview-title').click()
  await expect(preview).toHaveCount(0)
  await expect(editor('notes/hw1.md')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  expect(await readFile('notes/hw1.md')).toContain('Newton: $F = ma$!')
})

test('previews from the right sidebar, except when renaming or previews are off', async () => {
  await chooseFromNextMenu('Move to Right Sidebar')
  await page.getByRole('tab', { name: 'Files', exact: true }).click({ button: 'right' })
  const row = treeItem('README.md')
  const preview = page.locator('.link-preview')
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await row.hover()
  await expect(preview).toContainText('Coursework')
  const box = (await preview.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual((await row.boundingBox())!.x)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)

  await row.press('F2')
  await nameField().hover({ modifiers: [modifier] })
  await page.waitForTimeout(300)
  await expect(preview).toHaveCount(0)
  await nameField().press('Escape')
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'off' }))
  await page.mouse.move(5, 5)
  await row.hover({ modifiers: [modifier] })
  await page.waitForTimeout(300)
  await expect(preview).toHaveCount(0)
})

test('creates a note from the sidebar and opens it ready for typing', async () => {
  await page.getByRole('button', { name: 'New File', exact: true }).click()
  await nameField().fill('Lecture 5')
  await nameField().press('Enter')

  // A name without an extension becomes a Markdown note.
  const panel = editor('Lecture 5.md')
  await expect(panel).toBeVisible()
  await expect(treeItem('Lecture 5.md')).toHaveAttribute('aria-selected', 'true')
  await expect(title()).toHaveText('Lecture 5')

  await page.keyboard.type('first line')
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Lecture 5.md')).toBe('first line')
})

test('creates a folder inside the selected folder', async () => {
  await treeItem('notes').click()
  await page.getByRole('button', { name: 'New Folder' }).click()
  await nameField().fill('drafts')
  await nameField().press('Enter')

  await expect(treeItem('drafts')).toBeVisible()
  expect((await fs.stat(path.join(workspace, 'notes', 'drafts'))).isDirectory()).toBe(true)
})

test('starts a new file from the File menu command', async () => {
  await app.evaluate(({ BrowserWindow }) =>
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'new-file')
  )
  await nameField().fill('scratch.py')
  await nameField().press('Enter')
  await expect(editor('scratch.py')).toBeVisible()
})

test('does not replace an existing file when creating or renaming', async () => {
  await page.getByRole('button', { name: 'New File', exact: true }).click()
  await nameField().fill('README.md')
  await nameField().press('Enter')
  await expect(page.locator('.tree-input-error')).toContainText('already exists')
  await nameField().press('Escape')
  await expect(nameField()).toHaveCount(0)

  await treeItem('notes').click()
  await treeItem('hw1.md').focus()
  await page.keyboard.press('F2')
  await nameField().fill('.hidden')
  await nameField().press('Enter')
  await expect(page.locator('.tree-input-error')).toContainText('cannot be used')
  await nameField().press('Escape')

  expect(await readFile('README.md')).toBe('Coursework\n')
  expect(await readFile('notes/hw1.md')).toContain('Homework 1')
})

test('shows files that another program creates or deletes', async () => {
  await treeItem('notes').click()
  await fs.writeFile(path.join(workspace, 'from-outside.md'), 'hello\n')
  await fs.writeFile(path.join(workspace, 'notes', 'hw2.md'), 'more\n')
  await expect(treeItem('from-outside.md')).toBeVisible()
  await expect(treeItem('hw2.md')).toBeVisible()

  await fs.rm(path.join(workspace, 'notes', 'hw1.md'))
  await expect(treeItem('hw1.md')).toHaveCount(0)
})

test('updates an open document that another program changed', async () => {
  await treeItem('README.md').click()
  const panel = editor('README.md')
  await expect(panel.locator('.cm-line').first()).toHaveText('Coursework')

  await fs.writeFile(path.join(workspace, 'README.md'), 'Coursework\nadded elsewhere\n')
  await expect(panel.locator('.cm-line').nth(1)).toHaveText('added elsewhere')
  await expect(panel.getByRole('alert')).toHaveCount(0)

  // The document is still in step with the disk: a later edit saves normally.
  await panel.locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('mine')
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('README.md')).toBe('Coursework\nadded elsewhere\nmine')
})

test('closes the tab of a file that another program deleted', async () => {
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await fs.rm(path.join(workspace, 'README.md'))
  await expect(page.locator('.dv-tab')).toHaveCount(0)
  // Closing the tab must not write the file back.
  await page.waitForTimeout(300)
  expect(await readFile('README.md')).toBeNull()
})

test('renames an open file from the context menu and keeps editing it', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const before = editor('notes/hw1.md')
  await before.locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('unsaved edit')

  await chooseFromNextMenu('Rename')
  await treeItem('hw1.md').click({ button: 'right' })
  await expect(nameField()).toHaveValue('hw1.md')
  await nameField().fill('homework-1.md')
  await nameField().press('Enter')

  const after = editor('notes/homework-1.md')
  await expect(after).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await expect(page.locator('.dv-tab')).toContainText('homework-1.md')
  await expect(treeItem('homework-1.md')).toHaveAttribute('aria-selected', 'true')
  // The edit made before the rename moved with the file.
  expect(await readFile('notes/homework-1.md')).toContain('unsaved edit')

  await after.locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(' and more')
  await expect(after).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('notes/homework-1.md')).toContain('unsaved edit and more')
  expect(await readFile('notes/hw1.md')).toBeNull()
})

test('renames a note by editing the title above its text', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(title()).toHaveText('hw1')

  await title().click()
  await page.keyboard.press(`${modifier}+A`)
  await page.keyboard.type('Week 1 problems')
  await page.keyboard.press('Enter')

  await expect(editor('notes/Week 1 problems.md')).toBeVisible()
  await expect(treeItem('Week 1 problems.md')).toBeVisible()
  expect(await readFile('notes/Week 1 problems.md')).toContain('Homework 1')
  expect(await readFile('notes/hw1.md')).toBeNull()

  // Enter moved on to the text, so typing continues in the document.
  await page.keyboard.type('X')
  await expect(editor('notes/Week 1 problems.md').locator('.cm-line').first()).toHaveText(
    'X# Homework 1'
  )
  // The title is not part of the file.
  await expect(editor('notes/Week 1 problems.md')).toHaveAttribute('data-save-state', 'saved', {
    timeout: 5000
  })
  expect(await readFile('notes/Week 1 problems.md')).toBe('X# Homework 1\n\nNewton: $F = ma$\n')
})

test('shows the title when a rename turns a file into a note', async () => {
  await fs.writeFile(path.join(workspace, 'plan.txt'), 'steps\n')
  await treeItem('plan.txt').click()
  await expect(editor('plan.txt')).toBeVisible()
  await expect(title()).toHaveCount(0)

  await treeItem('plan.txt').focus()
  await page.keyboard.press('F2')
  await nameField().fill('plan.md')
  await nameField().press('Enter')

  await expect(editor('plan.md')).toBeVisible()
  await expect(title()).toHaveText('plan')
})

test('puts the old title back when the new one is taken', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'taken.md'), 'other\n')
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await title().click()
  await page.keyboard.press(`${modifier}+A`)
  await page.keyboard.type('taken')
  await page.keyboard.press('Enter')

  await expect(page.locator('.app-notice')).toContainText('already exists')
  await expect(title()).toHaveText('hw1')
  expect(await readFile('notes/taken.md')).toBe('other\n')
  expect(await readFile('notes/hw1.md')).toContain('Homework 1')
})

test('moves a file into a folder by dragging, taking its tab along', async () => {
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()

  await treeItem('README.md').dragTo(treeItem('notes'))

  await expect(editor('notes/README.md')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  expect(await readFile('notes/README.md')).toBe('Coursework\n')
  expect(await readFile('README.md')).toBeNull()
  // The folder it went into opens to show it.
  await expect(treeItem('hw1.md')).toBeVisible()
})

test('copies files dropped from Finder into the folder they are dropped on', async () => {
  // As Finder hands them over: files with their contents, one named as a file already there.
  const drop = (selector: string) =>
    page.locator(selector).evaluate((element) => {
      const data = new DataTransfer()
      data.items.add(new File(['dropped\n'], 'hw1.md', { type: 'text/markdown' }))
      data.items.add(new File(['%PDF-1.4\n'], 'scan.pdf', { type: 'application/pdf' }))
      data.items.add(new File(['x'], '.DS_Store'))
      data.items.add(new File(['out/\n'], '.gitignore'))
      for (const type of ['dragover', 'drop']) {
        element.dispatchEvent(new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }))
      }
    })

  await drop('.tree-row[data-path="notes"]')
  await expect.poll(() => readFile('notes/scan.pdf'), { timeout: 8000 }).toBe('%PDF-1.4\n')
  // A name already taken gets a number; the file there is left alone.
  expect(await readFile('notes/hw1 1.md')).toBe('dropped\n')
  expect(await readFile('notes/hw1.md')).toContain('Homework 1')
  expect(await readFile('notes/.DS_Store')).toBeNull()
  // A hidden file cannot be made in the workspace, and the notice says so.
  expect(await readFile('notes/.gitignore')).toBeNull()
  await expect(page.locator('.app-notice')).toContainText('1 hidden')
  // The folder opens to show them.
  await expect(treeItem('scan.pdf')).toBeVisible()

  // Dropped below the rows, they go to the top of the folder.
  await drop('.file-tree')
  await expect.poll(() => readFile('scan.pdf'), { timeout: 8000 }).toBe('%PDF-1.4\n')
})

test('moves a folder with an open file inside it', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await treeItem('notes').dragTo(treeItem('code'))

  await expect(editor('code/notes/hw1.md')).toBeVisible()
  expect(await readFile('code/notes/hw1.md')).toContain('Homework 1')
  await expect(treeItem('hw1.md')).toBeVisible()
})

test('moves a file to the trash after asking, and closes its tab', async () => {
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()

  // Answer the confirmation and stand in for the system trash.
  const answer = async (response: number): Promise<void> => {
    await app.evaluate(({ dialog, shell }, chosen) => {
      const state = globalThis as { trashed?: string[] }
      state.trashed ??= []
      dialog.showMessageBox = (async () => ({ response: chosen, checkboxChecked: false })) as never
      shell.trashItem = async (target: string) => {
        state.trashed?.push(target)
      }
    }, response)
  }
  const trashed = (): Promise<string[]> =>
    app.evaluate(() => (globalThis as { trashed?: string[] }).trashed ?? [])

  await answer(0) // Cancel
  await chooseFromNextMenu('Move to Trash')
  await treeItem('README.md').click({ button: 'right' })
  await page.waitForTimeout(300)
  expect(await trashed()).toEqual([])
  await expect(editor('README.md')).toBeVisible()

  // Saving was held back while the question was showing, and continues now.
  await editor('README.md').locator('.cm-line').first().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('kept')
  await expect(editor('README.md')).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('README.md')).toBe('Coursework\nkept')

  await answer(1) // Move to Trash
  await chooseFromNextMenu('Move to Trash')
  await treeItem('README.md').click({ button: 'right' })
  await expect(page.locator('.dv-tab')).toHaveCount(0)
  expect(await trashed()).toEqual([path.join(await fs.realpath(workspace), 'README.md')])
})

test('shows in the status bar and on the tab whether the document is saved', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  const status = page.locator('.status-bar')
  const tab = page.locator('.editor-tab')
  await expect(status).toContainText('Saved')
  await expect(status).toContainText('Python')
  await expect(tab).toHaveAttribute('data-unsaved', 'false')

  await editor('code/util.py').locator('.cm-line').nth(1).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' # edit')
  await expect(status).toContainText('Unsaved changes')
  await expect(status).toContainText('Ln 2, Col 31')
  await expect(tab).toHaveAttribute('data-unsaved', 'true')

  await expect(status).toContainText('Saved', { timeout: 5000 })
  await expect(tab).toHaveAttribute('data-unsaved', 'false')
})

test('moves between the title and the text with the arrow keys', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-line').first().click()

  await page.keyboard.press('ArrowUp')
  await expect(title()).toBeFocused()
  await page.keyboard.type(' v2')
  await page.keyboard.press('ArrowDown')

  await expect(editor('notes/hw1 v2.md').locator('.cm-content')).toBeFocused()
  expect(await readFile('notes/hw1 v2.md')).toContain('Homework 1')
})

test('offscreen tree rows keep keyboard focus, range selection and rename', async () => {
  const dir = path.join(workspace, 'many')
  await fs.mkdir(dir)
  const names = Array.from({ length: 180 }, (_, i) => `note-${100 + i}.md`)
  await Promise.all(names.map((name) => fs.writeFile(path.join(dir, name), '')))
  await treeItem('many').click()
  const last = treeItem('note-279.md')
  const previous = treeItem('note-278.md')
  await expect(last).toHaveCount(1)
  await expect(last).not.toBeInViewport()
  await last.focus()
  await expect(last).toBeInViewport()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Shift+ArrowUp')
  await expect(previous).toBeFocused()
  await expect(previous).toHaveAttribute('aria-selected', 'true')
  await expect(last).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('F2')
  await expect(nameField()).toBeFocused()
  await expect(nameField()).toHaveValue('note-278.md')
  await nameField().press('Escape')
  await expect(previous).toHaveCount(1)
})

test('Shift selects visible rows from a fixed anchor without opening files or toggling folders', async () => {
  const tree = page.locator('.tree-root')
  const selection = tree.getByRole('treeitem', { selected: true })
  await expect(tree).toHaveAttribute('aria-multiselectable', 'true')
  await treeItem('code').press('Shift+ArrowDown')
  await expect(selection).toHaveText(['code', 'notes'])
  await treeItem('notes').click()
  await expect(selection).toHaveText(['notes'])
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()

  await treeItem('code').click({ modifiers: ['Shift'] })
  await expect(selection).toHaveText(['code', 'notes', 'hw1.md', 'README.md'])
  await expect(treeItem('code')).toHaveAttribute('aria-expanded', 'false')
  await treeItem('hw1.md').click({ modifiers: ['Shift'] })
  await expect(selection).toHaveText(['hw1.md', 'README.md'])
  await expect(editor('README.md')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(1)

  await chooseFromNextMenu('Copy Relative Paths')
  await treeItem('README.md').click({ button: 'right' })
  await expect.poll(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).replace(/\r\n/g, '\n')))
    .toBe('notes/hw1.md\nREADME.md')
  await treeItem('hw1.md').press('Shift+ArrowUp')
  await expect(selection).toHaveText(['notes', 'hw1.md', 'README.md'])
  await page.keyboard.press('Escape')
  await expect(selection).toHaveText(['notes'])

  await treeItem('README.md').click({ modifiers: ['Shift'] })
  await expect(selection).toHaveText(['notes', 'hw1.md', 'README.md'])
  await treeItem('hw1.md').click({ modifiers: [modifier] })
  await expect(page.locator('.dv-tab')).toHaveCount(2)
  await expect(selection).toHaveText(['hw1.md'])
})

test('drags a range together and moves a selected folder with its children only once', async () => {
  await treeItem('notes').click()
  await expect(treeItem('hw1.md')).toBeVisible()
  await treeItem('README.md').click({ modifiers: ['Shift'] })
  await treeItem('hw1.md').dragTo(treeItem('code'))
  await expect.poll(() => readFile('code/README.md')).toBe('Coursework\n')
  expect(await readFile('code/notes/hw1.md')).toContain('Homework 1')
  expect(await readFile('code/hw1.md')).toBeNull()
  await expect(page.locator('.app-notice')).toHaveCount(0)
})

test('opens a range in tabs and confirms trash once, keeping failed files open', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await treeItem('README.md').click({ modifiers: ['Shift'] })
  await chooseFromNextMenu('Open in New Tabs')
  await treeItem('hw1.md').click({ button: 'right' })
  await expect(page.locator('.dv-tab')).toHaveCount(2)
  await expect(editor('README.md')).toBeVisible()

  await app.evaluate(({ dialog, shell }) => {
    const state = globalThis as { prompts?: string[] }
    state.prompts = []
    dialog.showMessageBox = (async (_owner: unknown, options: { message: string }) => {
      state.prompts?.push(options.message)
      return { response: 1, checkboxChecked: false }
    }) as never
    shell.trashItem = async (target) => {
      if (target.endsWith('README.md')) throw new Error('Trash unavailable')
    }
  })
  await treeItem('hw1.md').click({ modifiers: ['Shift'] })
  await treeItem('hw1.md').press('Delete')
  await expect(page.locator('.app-notice')).toContainText('Trash unavailable')
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await expect(editor('README.md')).toBeVisible()
  expect(await app.evaluate(() => (globalThis as { prompts?: string[] }).prompts))
    .toEqual(['Move 2 items to the Trash?'])
})

test('trash collects edits under a folder, cancels safely and saves before moving', async () => {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const panel = editor('notes/hw1.md')
  await panel.locator('.cm-line').first().click()
  await page.keyboard.press(modifier + '+End')
  await page.keyboard.type('last line')
  await expect(panel).toHaveAttribute('data-save-state', 'dirty')
  const ask = async (answer: number) => {
    await app.evaluate(({ dialog, shell }, response) => {
      const state = globalThis as { prompt?: unknown; moved?: string }
      delete state.prompt
      dialog.showMessageBox = (async (_owner: unknown, options: unknown) => {
        state.prompt = options
        return { response, checkboxChecked: false }
      }) as never
      shell.trashItem = async (target) => { state.moved = target }
    }, answer)
    await chooseFromNextMenu('Move to Trash')
    await treeItem('notes').click({ button: 'right' })
    await expect.poll(() => app.evaluate(() => (globalThis as { prompt?: unknown }).prompt)).toMatchObject({
      defaultId: 0,
      buttons: ['Cancel', 'Save and Move to Trash', 'Discard Changes and Move to Trash'],
      detail: expect.stringContaining('notes/hw1.md')
    })
  }
  await ask(0)
  await expect(panel).toHaveAttribute('data-save-state', 'dirty')
  await expect(panel.locator('.cm-content')).toContainText('last line')
  expect(await readFile('notes/hw1.md')).not.toContain('last line')
  await ask(1)
  await expect(panel).toHaveCount(0)
  expect(await readFile('notes/hw1.md')).toContain('last line')
  expect(await app.evaluate(() => (globalThis as { moved?: string }).moved)).toBe(path.join(await fs.realpath(workspace), 'notes'))
})

test('trash stops at a save conflict and keeps edits unless explicitly discarded', async () => {
  await page.evaluate(() => window.stemma.settings.update({ autoSave: false }))
  await treeItem('README.md').click()
  const panel = editor('README.md')
  await panel.locator('.cm-line').first().click()
  await page.keyboard.type('my edit')
  await fs.writeFile(path.join(workspace, 'README.md'), 'external edit')
  await app.evaluate(({ dialog, shell }) => {
    const state = globalThis as { moved?: boolean }
    let response = 1
    dialog.showMessageBox = (async () => ({ response: response++, checkboxChecked: false })) as never
    shell.trashItem = async () => { state.moved = true }
  })
  await treeItem('README.md').press('Delete')
  await expect(panel).toHaveAttribute('data-save-state', 'conflict')
  await expect(page.locator('.app-notice')).toContainText('Nothing moved')
  expect(await app.evaluate(() => (globalThis as { moved?: boolean }).moved)).toBeUndefined()
  await treeItem('README.md').press('Delete')
  await expect(panel).toHaveCount(0)
  expect(await readFile('README.md')).toBe('external edit')
})
