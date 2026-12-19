import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const tab = (name: string) => page.locator('.dv-tab', { hasText: name })
const searchBox = () => page.getByRole('combobox').first()

/** The labels of the next native menu, which is then closed without a choice. */
async function nextMenuLabels(): Promise<void> {
  await app.evaluate(({ Menu }) => {
    const original = Menu.prototype.popup
    Menu.prototype.popup = function (options) {
      Menu.prototype.popup = original
      ;(globalThis as { shownLabels?: string[] }).shownLabels = this.items
        .filter((item) => item.type !== 'separator')
        .map((item) => `${item.label}${item.enabled ? '' : ' (off)'}`)
      options?.callback?.()
    }
  })
}

const shownLabels = (): Promise<string[] | undefined> =>
  app.evaluate(() => (globalThis as { shownLabels?: string[] }).shownLabels)

async function openThree(): Promise<void> {
  await treeItem('README.md').click({ modifiers: [modifier] })
  await treeItem('notes').click({ modifiers: [modifier] })
  await treeItem('hw1.md').click({ modifiers: [modifier] })
  await treeItem('code').click({ modifiers: [modifier] })
  await treeItem('util.py').click({ modifiers: [modifier] })
  await expect(page.locator('.dv-tab')).toHaveCount(3)
}

test('Cmd/Ctrl previews a file tab without switching until the preview title is clicked', async () => {
  await openThree()
  const preview = page.locator('.link-preview')
  await tab('README.md').hover()
  await page.waitForTimeout(500)
  await expect(preview).toHaveCount(0)

  // Press the key over a tab, then move along the strip with it held.
  await page.keyboard.down(modifier)
  await expect(preview).toContainText('Coursework')
  await tab('hw1.md').hover()
  await expect(preview).toContainText('Newton')
  await page.keyboard.up(modifier)
  await expect(editor('code/util.py')).toBeVisible()
  await preview.hover()
  await page.waitForTimeout(400)
  await preview.locator('.link-preview-title').click()
  await expect(preview).toHaveCount(0)
  await expect(editor('notes/hw1.md')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(3)

  await tab('util.py').hover({ modifiers: [modifier] })
  await expect(preview).toContainText('def area')
  await page.mouse.move(5, 5)
  await expect(preview).toHaveCount(0)

  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'off' }))
  await tab('README.md').hover({ modifiers: [modifier] })
  await page.waitForTimeout(300)
  await expect(preview).toHaveCount(0)
})

test('a file tab has a menu with closing, the file tree and file actions', async () => {
  await openThree()
  await nextMenuLabels()
  await tab('util.py').click({ button: 'right' })
  await expect.poll(shownLabels).toEqual([
    'Close',
    'Close Other Tabs',
    // The last tab has none to its right.
    'Close Tabs to the Right (off)',
    'Close All Tabs',
    'Split Right',
    'Open Another View on the Right',
    'Save',
    'File History…',
    'Run',
    'Duplicate Saved File',
    'Copy Wiki Link',
    'Rename…',
    'Show in File Sidebar',
    expect.stringMatching(/^(Reveal in Finder|Show in File Manager)$/),
    'Copy Path',
    'Copy Relative Path',
    'Move to Trash'
  ])

  await chooseFromNextMenu('Close Tabs to the Right')
  await tab('README.md').click({ button: 'right' })
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await expect(tab('README.md')).toBeVisible()
})

test('closes the other tabs, and splits a tab to the right', async () => {
  await openThree()
  await chooseFromNextMenu('Split Right')
  await tab('hw1.md').click({ button: 'right' })
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  await expect(editor('notes/hw1.md')).toBeVisible()
  await expect(editor('code/util.py')).toBeVisible()

  // Others are those of the same group.
  await chooseFromNextMenu('Close Other Tabs')
  await tab('util.py').click({ button: 'right' })
  await expect(page.locator('.dv-tab')).toHaveText([/util\.py/, /hw1\.md/])
})

test('renames a file in its tab, taking the editor along', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md')).toBeVisible()

  await chooseFromNextMenu('Rename…')
  await tab('hw1.md').click({ button: 'right' })
  const field = page.locator('.editor-tab-rename').getByRole('textbox', { name: 'Name' })
  await expect(field).toBeFocused()
  // The name without its extension is selected, ready to be typed over.
  await page.keyboard.type('homework-1')
  await page.keyboard.press('Enter')

  await expect(editor('notes/homework-1.md')).toBeVisible()
  await expect(tab('homework-1.md')).toBeVisible()
  await expect(page.locator('.editor-tab-rename')).toHaveCount(0)
  await expect(treeItem('homework-1.md')).toBeVisible()
  expect(await readFile('notes/hw1.md')).toBeNull()
  expect(await readFile('notes/homework-1.md')).toContain('Newton')

  // Escape leaves the name as it was.
  await chooseFromNextMenu('Rename…')
  await tab('homework-1.md').click({ button: 'right' })
  await expect(field).toBeFocused()
  await page.keyboard.type('other')
  await page.keyboard.press('Escape')
  await expect(tab('homework-1.md')).toBeVisible()
  expect(await readFile('notes/homework-1.md')).not.toBeNull()
})

test('shows the file of a tab in the file sidebar, opening its folders', async () => {
  await fs.mkdir(path.join(workspace, 'notes', 'week 2'))
  await fs.writeFile(path.join(workspace, 'notes', 'week 2', 'ode.md'), 'ODE\n')
  // Opened by search, so the tree has not opened its folders.
  await page.getByRole('button', { name: 'Search in coursework' }).click()
  await searchBox().fill('ode')
  await page.keyboard.press('Enter')
  await expect(editor('notes/week 2/ode.md')).toBeVisible()
  await expect(treeItem('ode.md')).toHaveCount(0)

  // The sidebar comes back if it was hidden.
  await page.getByRole('button', { name: 'Hide left sidebar' }).click()
  await expect(page.locator('.file-tree')).toBeHidden()
  await chooseFromNextMenu('Show in File Sidebar')
  await tab('ode.md').click({ button: 'right' })
  await expect(treeItem('ode.md')).toBeVisible()
  await expect(treeItem('ode.md')).toHaveAttribute('aria-selected', 'true')
  await expect(treeItem('ode.md')).toBeFocused()
  await expect(treeItem('week 2')).toHaveAttribute('aria-expanded', 'true')
})

test('copies the path of a tab’s file', async () => {
  await treeItem('README.md').click()
  await chooseFromNextMenu('Copy Relative Path')
  await tab('README.md').click({ button: 'right' })
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('README.md')

  await chooseFromNextMenu('Copy Path')
  await tab('README.md').click({ button: 'right' })
  await expect
    .poll(() => app.evaluate(({ clipboard }) => clipboard.readText()))
    .toBe(path.join(workspace, 'README.md'))
})

test('the search box finds folders only under Folders, and shows them in the sidebar', async () => {
  await fs.mkdir(path.join(workspace, 'notes', 'week 2', 'empty folder'), { recursive: true })
  await page.getByRole('button', { name: 'Search in coursework' }).click()

  // Files only, as before, under every other filter.
  await searchBox().fill('week')
  await expect(page.getByRole('option')).toHaveCount(0)
  await page.getByRole('radio', { name: 'Notes' }).click()
  await expect(page.getByRole('option')).toHaveCount(0)

  await page.getByRole('radio', { name: 'Folders' }).click()
  await expect(page.getByRole('combobox', { name: 'Search folders by name' })).toBeVisible()
  await expect(page.getByRole('option')).toHaveText([/week 2\s*notes/, /empty folder\s*notes\/week 2/])
  // An empty folder is found too.
  await searchBox().fill('empty')
  await expect(page.getByRole('option')).toHaveText([/empty folder\s*notes\/week 2/])
  await page.keyboard.press('Enter')

  await expect(searchBox()).toHaveCount(0)
  await expect(treeItem('empty folder')).toHaveAttribute('aria-selected', 'true')
  await expect(treeItem('empty folder')).toBeFocused()
  await expect(treeItem('week 2')).toHaveAttribute('aria-expanded', 'true')
  // No tab opened for a folder.
  await expect(page.locator('.dv-tab')).toHaveCount(0)

  // The box opens searching files again.
  await page.getByRole('button', { name: 'Search in coursework' }).click()
  await expect(page.getByRole('radio', { name: 'Notes' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('combobox', { name: 'Search files by name or by text' })).toBeVisible()
})

test('tabs get narrower as more files open, unless the setting keeps whole names', async () => {
  const long = 'a rather long name for the notes of week three.md'
  await fs.writeFile(path.join(workspace, long), 'Week three\n')
  await treeItem(long).click({ modifiers: [modifier] })
  const longTab = tab('a rather long name')
  // Alone, a long name is still cut short.
  const name = longTab.locator('.editor-tab-name')
  expect((await name.boundingBox())!.width).toBeLessThanOrEqual(201)
  expect(await name.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(true)
  // A short name is not stretched.
  await treeItem('README.md').click({ modifiers: [modifier] })
  expect((await tab('README.md').boundingBox())!.width).toBeLessThan(160)

  // Many open: each gets narrower, down to a short name, before any leaves the strip.
  for (let index = 1; index <= 9; index++) {
    await fs.writeFile(path.join(workspace, `chapter ${index} notes.md`), `${index}\n`)
    await treeItem(`chapter ${index} notes.md`).click({ modifiers: [modifier] })
  }
  await expect(page.locator('.dv-tab')).toHaveCount(11)
  const strip = (await page.locator('.dv-tabs-container').first().boundingBox())!
  const widths = await page.locator('.dv-tab').evaluateAll((tabs) => tabs.map((element) => element.getBoundingClientRect().width))
  for (const each of widths) expect(each).toBeGreaterThanOrEqual(87)
  if (widths.reduce((sum, each) => sum + each, 0) > strip.width + 1) {
    // Too many even at their narrowest: they stay at it.
    for (const each of widths) expect(each).toBeLessThan(90)
  }

  // The whole name, always, with the setting.
  await page.evaluate(() => window.stemma.settings.update({ tabWidth: 'full' }))
  await expect.poll(() => name.evaluate((element) => element.scrollWidth > element.clientWidth)).toBe(false)
})

test('opens a file dragged from the file tree onto the tab bar in a tab there', async () => {
  await treeItem('README.md').click()
  await expect(editor('README.md').locator('.cm-content')).toBeVisible()
  await treeItem('notes').click()
  // Onto the empty part of the tab bar: a new tab at the end, in front.
  await treeItem('hw1.md').dragTo(page.locator('.dv-void-container').first())
  await expect(page.locator('.dv-tab')).toHaveCount(2)
  await expect(page.locator('.dv-tab').nth(1)).toContainText('hw1.md')
  await expect(editor('notes/hw1.md').locator('.cm-content')).toBeVisible()
  // README's text is as it was: no link was put in it.
  expect(await readFile('README.md')).toBe('Coursework\n')

  // Onto a tab: a new tab in its place, the others moving along.
  await treeItem('code').click()
  await treeItem('util.py').dragTo(tab('README.md'), { targetPosition: { x: 4, y: 10 } })
  await expect(page.locator('.dv-tab')).toHaveCount(3)
  await expect(page.locator('.dv-tab').nth(0)).toContainText('util.py')
  await expect(editor('code/util.py').locator('.cm-content')).toBeVisible()

  // A file that is open already is not opened twice: its tab moves there and comes to the front.
  await treeItem('hw1.md').dragTo(tab('util.py'), { targetPosition: { x: 4, y: 10 } })
  await expect(page.locator('.dv-tab')).toHaveCount(3)
  await expect(page.locator('.dv-tab').nth(0)).toContainText('hw1.md')
  await expect(editor('notes/hw1.md').locator('.cm-content')).toBeVisible()
  // Onto the empty part of the bar, it moves to the end.
  await treeItem('hw1.md').dragTo(page.locator('.dv-void-container').first())
  await expect(page.locator('.dv-tab')).toHaveCount(3)
  await expect(page.locator('.dv-tab').nth(2)).toContainText('hw1.md')

  // Onto the text of a note, a file is still linked.
  await treeItem('util.py').dragTo(editor('notes/hw1.md').locator('.cm-content'))
  await expect(page.locator('.dv-tab')).toHaveCount(3)
  await expect.poll(() => readFile('notes/hw1.md')).toContain('util.py')
})

test('history follows the clicked tab or unopened file and does not change the active editor', async () => {
  await treeItem('README.md').click({ modifiers: [modifier] })
  await treeItem('notes').click()
  await treeItem('hw1.md').click({ modifiers: [modifier] })
  await expect(editor('notes/hw1.md')).toBeVisible()
  const dialog = page.locator('.history-dialog')
  await chooseFromNextMenu('File History…')
  await tab('README.md').click({ button: 'right' })
  await expect(dialog.locator('header')).toContainText('README.md')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await treeItem('code').click()
  await chooseFromNextMenu('File History…')
  await treeItem('util.py').click({ button: 'right' })
  await expect(dialog.locator('header')).toContainText('util.py')
  await dialog.getByRole('button', { name: 'Enable for This File Type' }).click()
  await expect(dialog).toContainText('No snapshots yet')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(editor('notes/hw1.md')).toBeVisible()
  await expect(tab('util.py')).toHaveCount(0)
})

test('a folder search and a duplicate use the clicked directory', async () => {
  await fs.writeFile(path.join(workspace, 'other.md'), 'Newton outside')
  await chooseFromNextMenu('Search in This Folder…')
  await treeItem('notes').click({ button: 'right' })
  await page.locator('.quick-open-input').first().fill('Newton')
  await expect(page.locator('.quick-open-item')).toHaveCount(1)
  await expect(page.locator('.quick-open-item')).toContainText('hw1.md')
  await page.keyboard.press('Escape')
  await treeItem('notes').click()
  await chooseFromNextMenu('Duplicate Saved File')
  await treeItem('hw1.md').click({ button: 'right' })
  await expect.poll(() => readFile('notes/hw1 copy.md')).toContain('Newton')
})

test('the empty workspace reopens a deliberately closed file', async () => {
  await treeItem('README.md').click()
  await expect(editor('README.md')).toBeVisible()
  await tab('README.md').click({ button: 'middle' })
  await expect(tab('README.md')).toHaveCount(0)
  await chooseFromNextMenu('Reopen Closed Tab')
  await page.locator('.watermark').first().click({ button: 'right' })
  await expect(editor('README.md')).toBeVisible()
})
