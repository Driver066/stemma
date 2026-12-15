import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, launch, page, showPanel, storedSettings, useWorkspace } from './harness'

/** The to-do list of the side bar, and the quick capture that adds to it from anywhere. */

useWorkspace()

const panel = () => page.locator('.side-bar[data-side="right"] .tasks-panel')
const group = (name: string) => panel().locator('.tasks-group', { has: page.locator('.tasks-group-name', { hasText: name }) })
const row = (text: string) => panel().locator('.task-row', { hasText: text })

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
  await page.evaluate(() => window.stemma.settings.update({ motion: 'off' }))
  await showPanel('tasks')
  await expect(panel().getByText('Nothing to do yet', { exact: false })).toBeVisible()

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
  const capture = await opened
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
  const again = app.waitForEvent('window')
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
  const second = await again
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

/** A group to capture into, shown in the panel. */
async function panelReady(): Promise<void> {
  await app.close()
  await fs.mkdir(path.join(base, 'user-data'), { recursive: true })
  await fs.writeFile(path.join(base, 'user-data', 'tasks.json'), JSON.stringify({ groups: [{ id: 'chem', name: 'CHEM 1210' }], tasks: [] }))
  await launch()
  await showPanel('tasks')
  await expect(group('CHEM 1210')).toBeVisible()
}
