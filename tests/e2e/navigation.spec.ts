import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

async function open(file: string): Promise<void> {
  await treeItem(path.basename(file)).click()
  await expect(editor(file).locator('.cm-content')).toBeVisible()
}

/** Sends a command of the menu bar, as its keys would. */
async function menu(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

const tabs = () => page.locator('.dv-tab')
const status = () => page.locator('.status-bar')

const lines = (count: number, word: string) =>
  Array.from({ length: count }, (_, index) => `${word} ${index + 1}`).join('\n\n')

test('a link opens in the same tab, and back and forward return to where the tab was', async () => {
  await write('Target.md', `# Target\n\n${lines(10, 'Target line')}\n`)
  await write('Index.md', `${lines(30, 'Line')}\n\nSee [[Target]].\n\n${lines(10, 'More')}\n`)
  await open('Index.md')
  const index = editor('Index.md')
  const back = page.locator('.nav-back')
  const forward = page.locator('.nav-forward')
  await expect(back).toBeDisabled()
  await expect(forward).toBeDisabled()

  // Far down the note: the cursor on a line, then the link below it.
  await index.locator('.cm-scroller').evaluate((element) => (element.scrollTop = element.scrollHeight))
  await index.locator('.cm-line', { hasText: /^Line 28$/ }).click()
  await expect(status()).toContainText('Ln 55')
  await index.locator('.cm-wikilink').click()
  const target = editor('Target.md')
  await expect(target).toBeVisible()
  await expect(tabs()).toHaveCount(1)
  await expect(tabs()).toHaveText('Target.md')
  await expect(back).toBeEnabled()

  await menu('navigate-back')
  await expect(index).toBeVisible()
  await expect(tabs()).toHaveCount(1)
  // The cursor is where it was, and the note scrolled as it was.
  await expect(status()).toContainText('Ln 55')
  await expect(index.locator('.cm-line', { hasText: /^Line 28$/ })).toBeInViewport()
  await expect(index.locator('.cm-line', { hasText: /^Line 1$/ })).not.toBeInViewport()
  await expect(forward).toBeEnabled()

  await forward.click()
  await expect(target).toBeVisible()
  await expect(forward).toBeDisabled()
  await back.click()
  await expect(index).toBeVisible()
})

test('Cmd-click opens a new tab, and going back from it brings the first tab to the front', async () => {
  await write('Target.md', '# Target\n')
  await write('Index.md', 'See [[Target]].\n\nLast line\n')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  await index.locator('.cm-wikilink').click({ modifiers: [modifier] })
  await expect(editor('Target.md')).toBeVisible()
  await expect(tabs()).toHaveCount(2)

  await menu('navigate-back')
  await expect(index).toBeVisible()
  await expect(tabs()).toHaveCount(2)
  await menu('navigate-forward')
  await expect(editor('Target.md')).toBeVisible()
})

test('a note keeps where it was scrolled to while another tab is in front', async () => {
  await write('Target.md', `# Target\n\n${lines(10, 'Target line')}\n`)
  await write('Index.md', `${lines(30, 'Line')}\n\nSee [[Target]].\n\n${lines(10, 'More')}\n`)
  await open('Index.md')
  const index = editor('Index.md')
  // Let CodeMirror focus and measure the new editor before scrolling away from its initial selection.
  await expect(index.locator('.cm-content')).toBeFocused()
  await index.locator('.cm-scroller').evaluate((element) => new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      element.scrollTop = element.scrollHeight
      resolve()
    })
  }))
  const link = index.locator('.cm-wikilink')
  await link.scrollIntoViewIfNeeded()
  await expect(link).toBeInViewport()
  await expect(index.locator('.cm-line', { hasText: /^Line 1$/ })).not.toBeInViewport()
  await link.click({ modifiers: [modifier] })
  await expect(editor('Target.md')).toBeVisible()
  await expect(tabs()).toHaveCount(2)

  // Back to the note by its tab: it shows the link, not the top of the file.
  await page.locator('.dv-tab', { hasText: 'Index.md' }).click()
  await expect(index).toBeVisible()
  await expect(link).toBeInViewport()
  await expect(index.locator('.cm-line', { hasText: /^Line 1$/ })).not.toBeInViewport()

  // And again after a scroll elsewhere.
  const scroller = index.locator('.cm-scroller')
  await scroller.evaluate((element) => (element.scrollTop = 300))
  await expect.poll(() => scroller.evaluate((element) => element.scrollTop)).toBe(300)
  await page.locator('.dv-tab', { hasText: 'Target.md' }).click()
  await expect(editor('Target.md')).toBeVisible()
  await page.locator('.dv-tab', { hasText: 'Index.md' }).click()
  await expect(index).toBeVisible()
  await expect.poll(() => scroller.evaluate((element) => Math.round(element.scrollTop))).toBe(300)
})

test('in source mode Cmd-click opens the same tab and Cmd-Option-click a new one', async () => {
  await write('One.md', '# One\n')
  await write('Two.md', '# Two\n')
  await write('Index.md', 'See [[One]] and [[Two]].\n')
  await open('Index.md')
  await chooseFromNextMenu('Plain Source')
  await page.locator('.mode-button').click()
  const index = editor('Index.md')
  await index.locator('.cm-wikilink', { hasText: '[[One]]' }).click({ modifiers: [modifier] })
  await expect(editor('One.md')).toBeVisible()
  await expect(tabs()).toHaveCount(1)
  // The tab keeps its mode.
  await expect(page.locator('.editor-panel[data-path="One.md"]')).toHaveAttribute('data-mode', 'source')

  await menu('navigate-back')
  await expect(index).toBeVisible()
  await index.locator('.cm-wikilink', { hasText: '[[Two]]' }).click({ modifiers: [modifier, 'Alt'] })
  await expect(editor('Two.md')).toBeVisible()
  await expect(tabs()).toHaveCount(2)
})

test('a jump to a footnote and to a heading of the same note can be taken back', async () => {
  await write('Notes.md', `Text with a note[^a] and [[#End]].\n\n${lines(30, 'Line')}\n\n## End\n\nThe end\n\n[^a]: The footnote.\n`)
  await open('Notes.md')
  const notes = editor('Notes.md')
  await notes.locator('.cm-line', { hasText: /^Line 3$/ }).click()
  await notes.locator('.cm-wikilink').click()
  await expect(status()).toContainText('Ln 63')
  await menu('navigate-back')
  await expect(status()).toContainText('Ln 7')

  await notes.locator('.cm-footnote-widget-ref').click()
  await expect(status()).toContainText('Ln 67')
  await menu('navigate-back')
  await expect(status()).toContainText('Ln 7')
  await expect(tabs()).toHaveCount(1)
})

test('a note that cannot be saved keeps its tab, and the link opens a new one', async () => {
  await write('Target.md', '# Target\n')
  await write('Index.md', 'See [[Target]].\n\nLast line\n')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  await index.locator('.cm-content').press('End')
  await index.locator('.cm-content').pressSequentially(' edited')
  // Another program changes the file before the edit is saved: the save meets a conflict.
  await write('Index.md', 'Changed elsewhere\n\nSee [[Target]].\n')
  await expect(page.locator('.editor-panel[data-path="Index.md"]')).toHaveAttribute('data-save-state', 'conflict', { timeout: 10_000 })

  await index.locator('.cm-wikilink').click()
  await expect(editor('Target.md')).toBeVisible()
  await expect(tabs()).toHaveCount(2)
  await page.locator('.dv-tab', { hasText: 'Index.md' }).click()
  await expect(index.locator('.cm-content')).toContainText('Last line edited')
  // Settled, so that the app can quit without asking.
  await page.locator('.editor-panel[data-path="Index.md"] .editor-banner button').last().click()
  await expect(page.locator('.editor-panel[data-path="Index.md"]')).toHaveAttribute('data-save-state', 'saved')
})

test('a link to a cell of a notebook opens it in the same tab at that cell', async () => {
  const cell = (id: string, source: string) => ({ cell_type: 'code', id, metadata: {}, source: [source], outputs: [], execution_count: null })
  const notebook = {
    cells: [cell('one', 'a = 1'), cell('two', 'b = 2'), cell('three', 'c = 3')],
    metadata: {},
    nbformat: 4,
    nbformat_minor: 5
  }
  await write('calc.ipynb', JSON.stringify(notebook))
  await write('Index.md', 'See [[calc.ipynb#cell=2]].\n')
  await open('Index.md')
  await editor('Index.md').locator('.cm-wikilink').click()
  await expect(tabs()).toHaveCount(1)
  await expect(tabs()).toHaveText('calc.ipynb')
  await expect(page.locator('.nb-cell[data-cell="two"]')).toHaveAttribute('data-selected', 'true')
})

test('a click in the file tree opens the file in the same tab, and Cmd-click in a new one', async () => {
  await write('One.md', '# One\n')
  await write('Two.md', '# Two\n')
  await write('Three.md', '# Three\n')
  await open('One.md')
  await expect(tabs()).toHaveCount(1)

  // A plain click replaces the file in front, and back returns to it.
  await treeItem('Two.md').click()
  await expect(editor('Two.md')).toBeVisible()
  await expect(tabs()).toHaveCount(1)
  await expect(tabs()).toHaveText('Two.md')
  await menu('navigate-back')
  await expect(editor('One.md')).toBeVisible()
  await expect(tabs()).toHaveCount(1)

  // Cmd-click (Ctrl-click) and the middle button open a tab of their own.
  await treeItem('Two.md').click({ modifiers: [modifier] })
  await expect(editor('Two.md')).toBeVisible()
  await expect(tabs()).toHaveCount(2)
  await treeItem('Three.md').click({ button: 'middle' })
  await expect(editor('Three.md')).toBeVisible()
  await expect(tabs()).toHaveCount(3)

  // A file open already is brought to the front, not opened twice.
  await treeItem('One.md').click()
  await expect(editor('One.md')).toBeVisible()
  await expect(tabs()).toHaveCount(3)

  // So does Open in New Tab in the tree's menu.
  await write('Four.md', '# Four\n')
  await chooseFromNextMenu('Open in New Tab')
  await treeItem('Four.md').click({ button: 'right' })
  await expect(editor('Four.md')).toBeVisible()
  await expect(tabs()).toHaveCount(4)
})
