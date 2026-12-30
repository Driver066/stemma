import { expect, test } from '@playwright/test'
import type { Page } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, chooseFromNextMenu, editor, launch, page, showPanel, storedSettings, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

/** The to-do list of the side bar, and the quick capture that adds to it from anywhere. */

useWorkspace()

const panel = () => page.locator('.side-bar[data-side="right"] .tasks-panel')
const group = (name: string) => panel().locator('.tasks-group', { has: page.locator('.tasks-group-name', { hasText: name }) })
const row = (text: string) => panel().locator('.task-row', { hasText: text })

test('a task finds the selected passage after a restart and can be relinked or detached', async () => {
  test.setTimeout(60_000)
  const essay = '# Essay\n\nCheck this citation.\n'
  await fs.writeFile(path.join(workspace, 'essay.md'), essay)
  await treeItem('essay.md').click()
  await editor('essay.md').locator('.cm-line', { hasText: 'Check this' }).click()
  await page.keyboard.press('Shift+ArrowLeft')
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'add-task-here'))
  await expect(panel().locator('.task-pending')).toContainText('essay.md · line 3')
  const add = panel().getByRole('textbox', { name: 'Add a task', exact: true })
  await add.fill('Verify quote')
  await add.press('Enter')
  const link = () => row('Verify quote').locator('.task-location')
  await expect(link()).toContainText('essay.md · line 3')
  await add.fill('Send email')
  await add.press('Enter')
  await expect(row('Send email')).toBeVisible()
  await expect(row('Send email').locator('.task-location')).toHaveCount(0)
  await app.close()
  await fs.writeFile(path.join(workspace, 'essay.md'), 'Preface\n' + essay)
  await launch()
  await showPanel('tasks')
  await treeItem('README.md').click()
  await link().press('Enter')
  await expect(editor('essay.md')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 4')
  await expect(row('Verify quote').getByRole('checkbox')).toHaveAttribute('aria-checked', 'false')
  await treeItem('README.md').click()
  await page.evaluate(() => window.stemma.fs.move('essay.md', 'draft.md'))
  await expect(link()).toContainText('draft.md')
  await fs.unlink(path.join(workspace, 'draft.md'))
  await link().click()
  await expect(page.getByText(/Cannot find draft.md/).first()).toBeVisible()
  await expect(editor('README.md')).toBeVisible()
  await chooseFromNextMenu('Change Link to Current Location')
  await row('Verify quote').click({ button: 'right' })
  await expect(link()).toContainText('README.md')
  await chooseFromNextMenu('Remove Link')
  await row('Verify quote').click({ button: 'right' })
  await expect(link()).toHaveCount(0)
  await expect(row('Verify quote')).toBeVisible()
})

test('a linked CSV line reveals the source even when the table is in front', async () => {
  await fs.writeFile(path.join(workspace, 'lab.csv'), 'time,distance\n1,4.9\n2,19.6\n')
  await treeItem('lab.csv').click()
  const csv = editor('lab.csv')
  await expect(csv.locator('.delimited-table')).toBeVisible()
  await showPanel('tasks')
  const attach = panel().getByRole('button', { name: 'Link to current location' })
  await attach.click()
  await expect(page.locator('.app-notice')).toContainText('switch to Source')
  await expect(panel().locator('.task-pending')).toHaveCount(0)
  await csv.locator('.text-view-source').click()
  await csv.locator('.cm-line', { hasText: '2,19.6' }).click()
  await attach.click()
  const add = panel().getByRole('textbox', { name: 'Add a task', exact: true })
  await add.fill('Review reading')
  await add.press('Enter')
  const link = row('Review reading').locator('.task-location')
  await expect(link).toContainText('lab.csv · line 3')
  await csv.locator('.cm-line', { hasText: '1,4.9' }).click()
  await csv.locator('.text-view-table').click()
  await expect(csv.locator('.delimited-table')).toBeVisible()
  await link.click()
  await expect(csv.locator('.cm-content')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 3')
})

test('the link button captures a specific PDF page', async () => {
  await fs.writeFile(path.join(workspace, 'reading.pdf'), pdf(['one', 'two', 'three']))
  await treeItem('reading.pdf').click()
  const field = page.locator('.pdf-page-input')
  await expect(field).toHaveValue('1')
  await field.fill('2')
  await field.press('Enter')
  await showPanel('tasks')
  await panel().getByRole('button', { name: 'Link to current location' }).click()
  await expect(panel().locator('.task-pending')).toContainText('reading.pdf · page 2')
  const add = panel().getByRole('textbox', { name: 'Add a task', exact: true })
  await add.fill('Recheck figure')
  await add.press('Enter')
  await field.fill('1')
  await field.press('Enter')
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await row('Recheck figure').locator('.task-location').click()
  await expect(field).toBeVisible()
  await expect(field).toHaveValue('2')
})

test('a link from a different course opens the original folder even when filenames match', async () => {
  test.setTimeout(60_000)
  const other = path.join(base, 'physics')
  await fs.mkdir(other)
  await fs.writeFile(path.join(other, 'README.md'), 'Other course\n')
  await fs.writeFile(path.join(other, 'cover.md'), 'Cover\n')
  const opened = app.waitForEvent('window')
  await page.evaluate((folder) => window.stemma.workspace.openRecent(folder, true), other)
  const second = await opened
  await second.getByRole('treeitem', { name: 'README.md' }).click()
  await second.locator('.cm-line', { hasText: 'Other course' }).click()
  const secondWindow = await app.browserWindow(second)
  await secondWindow.evaluate((win) => win.webContents.send('menu:command', 'add-task-here'))
  const add = second.getByRole('textbox', { name: 'Add a task', exact: true })
  await add.fill('Read physics')
  await add.press('Enter')
  await expect(second.locator('.task-row .task-location')).toContainText('README.md')
  await second.getByRole('treeitem', { name: 'cover.md' }).click()
  await expect(second.locator('.editor-panel[data-path="cover.md"]')).toBeVisible()
  await second.close()
  await treeItem('README.md').click()
  await showPanel('tasks')
  const restored = app.waitForEvent('window')
  await row('Read physics').locator('.task-location').click()
  const original = await restored
  const source = original.locator('.editor-panel[data-path="README.md"]')
  await expect(source).toBeVisible()
  await expect(source).toContainText('Other course')
  await expect(editor('README.md')).toContainText('Coursework')
})

test('leaving the sandbox offers to keep temporary tasks without their practice links', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'open-sandbox'))
  await expect(editor('Start here.md')).toContainText('This is a temporary folder')
  await showPanel('tasks')
  await panel().getByRole('button', { name: 'Link to current location' }).click()
  const add = panel().getByRole('textbox', { name: 'Add a task', exact: true })
  await add.fill('Read example')
  await add.press('Enter')
  await expect(row('Read example')).toContainText('Temporary sandbox task')
  await app.evaluate(({ dialog }) => {
    dialog.showMessageBox = (async () => ({ response: 0, checkboxChecked: false })) as typeof dialog.showMessageBox
  })
  await page.locator('.sandbox-badge').getByRole('button', { name: 'Leave' }).click()
  await expect(treeItem('notes')).toBeVisible()
  await showPanel('tasks')
  await expect(row('Read example')).toBeVisible()
  await expect(row('Read example').locator('.task-location')).toHaveCount(0)
  await expect.poll(async () => (await stored()).tasks.map((task) => task.text)).toEqual(['Read example'])
})

function day(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

async function stored(): Promise<{ groups: { id: string; name: string }[]; tasks: { text: string; group: string; done: boolean; due: string | null }[] }> {
  return JSON.parse(await fs.readFile(path.join(base, 'user-data', 'tasks.json'), 'utf8'))
}

test('adds tasks to groups with a day due, ticks them off, edits them, and keeps them', async () => {
  test.setTimeout(60_000)
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off' }))
  await showPanel('tasks')
  await expect(panel().locator('.panel-empty')).toHaveText('Nothing to do yet.')
  await page.evaluate(() => window.stemma.settings.update({ quickCaptureKey: 'Alt+Shift+U' }))
  const info = panel().getByRole('button', { name: 'About To-Do' })
  await info.click()
  await expect(panel().getByRole('dialog')).toContainText(process.platform === 'darwin' ? '⌥⇧U' : 'Alt+Shift+U')
  await panel().getByRole('button', { name: 'Close help' }).click()
  await expect(panel().getByRole('dialog')).toBeHidden()

  // A group of its own.
  await panel().getByRole('button', { name: 'New group' }).click()
  await page.keyboard.type('CHEM 1210')
  await page.keyboard.press('Enter')
  await expect(group('CHEM 1210')).toBeVisible()

  // #group and @day are read from the text.
  const add = panel().getByRole('textbox', { name: 'Add a task' })
  await add.fill('Lab report 7 #chem @tomorrow')
  await add.press('Enter')
  await add.fill('Email the TA @today')
  await add.press('Enter')
  await expect(add).toHaveValue('')
  await expect(panel().locator('.panel-empty')).toHaveCount(0)
  await expect(info).toBeVisible()
  await expect(group('CHEM 1210').locator('.task-row')).toHaveText(['Lab report 7Tomorrow'])
  await expect(group('Inbox').locator('.task-row')).toHaveText(['Email the TAToday'])
  await expect(row('Email the TA').locator('.task-due')).toHaveAttribute('data-due', 'today')
  // The tab counts what is due today.
  await expect(page.locator('.side-tab-badge', { hasText: '1' })).toBeVisible()

  // Ticked off, it goes among those done, folded away.
  await row('Email the TA').getByRole('checkbox').click()
  await expect(group('Inbox').locator('.task-row')).toHaveCount(0)
  await group('Inbox').getByRole('button', { name: 'Done (1)' }).click()
  await expect(row('Email the TA')).toHaveAttribute('data-done', 'true')
  await expect(row('Email the TA').getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
  await expect(page.locator('.side-tab-badge', { hasText: '1' })).toHaveCount(0)

  // Edited where it is.
  await row('Lab report 7').locator('.task-text').dblclick()
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+A`)
  await page.keyboard.type('Lab report 7: titration')
  await page.keyboard.press('Enter')
  await expect(row('Lab report 7: titration')).toBeVisible()

  // Its day changed in a date field in place of the chip.
  await row('Lab report 7: titration').locator('.task-due').click()
  const field = row('Lab report 7: titration').locator('.task-due-field')
  await expect(field).toBeVisible()
  await expect(field).toHaveValue(day(1))
  // A day picked closes the field.
  await field.fill(day(3))
  await expect(field).toHaveCount(0)
  await expect(row('Lab report 7: titration').locator('.task-due')).toHaveAttribute('title', day(3))

  // Kept for every window, and after a restart.
  await expect
    .poll(async () => (await stored()).tasks.map(({ text, done, due }) => ({ text, done, due })))
    .toEqual([
      { text: 'Lab report 7: titration', done: false, due: day(3) },
      { text: 'Email the TA', done: true, due: day(0) }
    ])
  await app.close()
  await launch()
  await showPanel('tasks')
  await expect(row('Lab report 7: titration')).toBeVisible()
  await expect(group('CHEM 1210')).toBeVisible()
})

test('filters across folded groups without changing them and updates the due count', async () => {
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off' }))
  await showPanel('tasks')
  await panel().getByRole('button', { name: 'New group' }).click()
  await page.keyboard.type('Math')
  await page.keyboard.press('Enter')
  const add = panel().getByRole('textbox', { name: 'Add a task' })
  for (const title of ['Email @today', 'Read #math @tomorrow', 'Quiz #math @' + day(-1), 'Notes @' + day(-3)]) {
    await add.fill(title)
    await add.press('Enter')
  }
  await group('Math').locator('.tasks-group-toggle').click()
  const filter = panel().locator('.tasks-due-filter')
  await expect(filter).toHaveText('Due 3')
  await filter.click()
  await expect(filter).toHaveAttribute('aria-pressed', 'true')
  await expect(panel().locator('.task-words')).toHaveText(['Notes', 'Quiz', 'Email'])
  await expect(row('Quiz').locator('.task-source')).toHaveText('Math')
  await expect(row('Quiz')).toHaveAttribute('draggable', 'false')
  await row('Quiz').getByRole('checkbox').click()
  await expect(filter).toHaveText('Due 2')
  // Typing a future year first must not unmount the field before editing month/day.
  await row('Email').locator('.task-due').click()
  const field = row('Email').locator('.task-due-field')
  await field.evaluate((input, date) => {
    input.dispatchEvent(new KeyboardEvent('keydown', { key: '2', bubbles: true }))
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    setter.call(input, date)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }, day(365))
  await expect(field).toHaveValue(day(365))
  // Target the field itself even on platforms where the native picker takes the first Escape.
  await field.dispatchEvent('keydown', { key: 'Escape', bubbles: true })
  await expect(row('Email').locator('.task-due')).toHaveAttribute('title', day(0))
  await row('Email').locator('.task-due').click()
  await panel().locator('.task-due-field').fill(day(1))
  await expect(filter).toHaveText('Due 1')
  await row('Notes').press('Space')
  await expect(panel().locator('.panel-empty')).toContainText('Nothing due')
  await filter.click()
  await expect(group('Math').locator('.tasks-group-toggle')).toHaveAttribute('aria-expanded', 'false')
  await group('Math').locator('.tasks-group-toggle').click()
  await expect(group('Math').locator('.task-words')).toHaveText(['Read'])
})

test('ticks a task off with a pop and a line through it before it moves', async () => {
  await app.close()
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  const task = { id: 'a', text: 'Read chapter 15', group: 'inbox', done: false, doneAt: null, created: 0, due: null }
  await fs.writeFile(path.join(base, 'user-data', 'tasks.json'), JSON.stringify({ groups: [], tasks: [task] }))
  await launch()
  await page.evaluate(() => window.stemma.settings.update({ motion: 'full' }))
  await showPanel('tasks')
  await row('Read chapter 15').getByRole('checkbox').click()
  // For a moment it stays, ticked; then it goes among those done.
  await expect(row('Read chapter 15')).toHaveAttribute('data-settling', 'true')
  await expect(row('Read chapter 15').getByRole('checkbox')).toHaveAttribute('aria-checked', 'true')
  await expect(group('Inbox').getByRole('button', { name: 'Done (1)' })).toBeVisible()
  await expect(row('Read chapter 15')).toHaveCount(0)
})

test('jots a task down in the small window of the quick capture', async () => {
  await panelReady()
  const capture = await openCapture()
  const field = capture.getByRole('textbox', { name: 'Quick capture' })
  await expect(field).toBeFocused()
  await field.fill('Study group #chem @fri')
  await expect(capture.locator('.quick-capture-target')).toContainText('To CHEM 1210')
  const closed = capture.waitForEvent('close')
  // The window closes as the key goes down.
  await field.press('Enter').catch(() => {})
  await closed
  await expect(group('CHEM 1210').locator('.task-row', { hasText: 'Study group' })).toBeVisible()

  // Esc puts it away without adding anything.
  const second = await openCapture()
  await second.getByRole('textbox', { name: 'Quick capture' }).fill('Never mind')
  const gone = second.waitForEvent('close')
  await second.keyboard.press('Escape').catch(() => {})
  await gone
  expect((await stored()).tasks.map((task) => task.text)).toEqual(['Study group'])
})

test('sets the key of the quick capture, or turns it off', async () => {
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', 'settings')
  })
  await page.getByRole('tab', { name: 'General', exact: true }).click()
  const key = page.getByRole('textbox', { name: 'Key', exact: true })
  await expect(key).toHaveValue(process.platform === 'darwin' ? '⌥⇧⌘T' : 'Ctrl+Alt+Shift+T')
  await key.click()
  await page.keyboard.press('Alt+Shift+K')
  await expect.poll(async () => (await storedSettings()).quickCaptureKey).toBe('Alt+Shift+K')
  await page.getByRole('button', { name: 'Default' }).click()
  await expect.poll(async () => (await storedSettings()).quickCaptureKey).toBe('CommandOrControl+Alt+Shift+T')
  await page.getByRole('switch', { name: 'Quick capture key' }).click()
  await expect.poll(async () => (await storedSettings()).quickCapture).toBe(false)
  await expect(key).toHaveCount(0)
})

/** Groups to capture into, shown in the panel. */
async function panelReady(groups = [{ id: 'chem', name: 'CHEM 1210' }]): Promise<void> {
  await app.close()
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(path.join(base, 'user-data', 'tasks.json'), JSON.stringify({ groups, tasks: [] }))
  await launch()
  await showPanel('tasks')
  await expect(group(groups[0].name)).toBeVisible()
}

/** Opens the quick capture's window from the menu. */
async function openCapture(): Promise<Page> {
  const opened = app.waitForEvent('window')
  await app.evaluate(({ Menu }) => {
    const find = (items: Electron.MenuItem[]): Electron.MenuItem | undefined => {
      for (const item of items) {
        if (item.label === 'Quick Capture…') return item
        const inner = item.submenu ? find(item.submenu.items) : undefined
        if (inner) return inner
      }
    }
    find(Menu.getApplicationMenu()!.items)!.click()
  })
  return opened
}

test('offers the groups as a #word is typed, in the panel and in the quick capture', async () => {
  await panelReady([
    { id: 'chem', name: 'CHEM 1210' },
    { id: 'math', name: 'MATH 5520H' },
    { id: 'lab', name: 'Physics lab' }
  ])
  const add = panel().getByRole('textbox', { name: 'Add a task' })
  const list = panel().locator('.tasks-suggest')
  await add.click()

  // A beginning: the one group it may name, put in with Return, spaces and all taken out.
  await page.keyboard.type('Homework #ma')
  await expect(list.getByRole('option')).toHaveText(['MATH 5520H'])
  await page.keyboard.press('Enter')
  await expect(add).toHaveValue('Homework #MATH5520H ')
  await expect(list).toHaveCount(0)
  await page.keyboard.type('@明天')
  await expect(add).toHaveValue('Homework #MATH5520H @明天')
  await page.keyboard.press('Enter')
  await expect(group('MATH 5520H').locator('.task-row')).toHaveText(['HomeworkTomorrow'])

  // # alone offers them all; ↓ chooses, Esc puts the list away and keeps the text.
  await page.keyboard.type('Report #')
  await expect(list.getByRole('option')).toHaveText(['CHEM 1210', 'MATH 5520H', 'Physics lab'])
  await page.keyboard.press('ArrowDown')
  await expect(list.getByRole('option', { name: 'MATH 5520H' })).toHaveAttribute('aria-selected', 'true')
  await page.keyboard.press('Escape')
  await expect(list).toHaveCount(0)
  await expect(add).toHaveValue('Report #')
  // A click picks one too.
  await page.keyboard.type('p')
  await list.getByRole('option', { name: 'Physics lab' }).click()
  await expect(add).toHaveValue('Report #Physicslab ')
  await page.keyboard.press('Enter')
  await expect(group('Physics lab').locator('.task-row')).toHaveText(['Report'])

  // A whole name typed: Return adds the task at once. The full-width ＃ of an input method works as #.
  await page.keyboard.type('Quiz ＃chem1210')
  await expect(list.getByRole('option')).toHaveText(['CHEM 1210'])
  await page.keyboard.press('Enter')
  await expect(add).toHaveValue('')
  await expect(group('CHEM 1210').locator('.task-row')).toHaveText(['Quiz'])

  // The field under a group's own list offers them too.
  await group('CHEM 1210').getByRole('button', { name: 'Add a task to CHEM 1210' }).click()
  await page.keyboard.type('Move me #phy')
  await expect(group('CHEM 1210').locator('.tasks-suggest').getByRole('option')).toHaveText(['Physics lab'])
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(group('Physics lab').locator('.task-row')).toHaveText(['Report', 'Move me'])
  await page.keyboard.press('Escape')

  // In the quick capture, in a row under the field.
  const capture = await openCapture()
  const field = capture.getByRole('textbox', { name: 'Quick capture' })
  await expect(field).toBeFocused()
  // Completing a group in the middle keeps the caret before the remaining text.
  await field.fill('Read  notes')
  await field.evaluate((input: HTMLInputElement) => input.setSelectionRange(5, 5))
  await capture.keyboard.type('#ph')
  await expect(capture.locator('.quick-capture-suggest').getByRole('option')).toHaveText(['Physics lab'])
  await capture.keyboard.press('Tab')
  await capture.keyboard.type('lab ')
  await expect(field).toHaveValue('Read #Physicslab lab notes')
  await expect(capture.locator('.quick-capture-target')).toContainText('To Physics lab')
  const closed = capture.waitForEvent('close')
  await field.press('Enter').catch(() => {})
  await closed
  await expect(group('Physics lab').locator('.task-row', { hasText: 'Read lab notes' })).toBeVisible()
})
