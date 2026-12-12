import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

/**
 * The outline: headings formatted as in the text, pinning it to a file,
 * opening a heading in a second view of the file beside, and previewing a
 * heading's section. Also a second view of a file from its tab.
 */

useWorkspace()

const NOTE =
  '# Week 15\n\nIntro\n\n## Stage 2: $\\operatorname{Hom}(V,W)$\n\nhom text\n\n## **Bold** and ~~old~~ and *it*\n\nbold text\n\n## Last\n\nlast text\n'

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

async function openNote(relPath: string, text?: string, newTab = false): Promise<void> {
  if (text !== undefined) await fs.writeFile(path.join(workspace, relPath), text)
  for (const folder of relPath.split('/').slice(0, -1)) {
    if ((await treeItem(relPath.split('/').pop()!).count()) === 0) await treeItem(folder).click()
  }
  await treeItem(relPath.split('/').pop()!).click({ modifiers: newTab ? [modifier] : [] })
  await expect(editor(relPath).first().locator('.cm-content')).toBeVisible()
}

const outline = () => page.getByRole('tree', { name: 'Outline' })
const tab = (name: string) => page.locator('.dv-tab', { hasText: name })

test('shows math and formatting in the headings', async () => {
  await openNote('notes/week.md', NOTE)
  await menuCommand('show-outline')
  const items = outline().getByRole('treeitem')
  await expect(items).toHaveCount(4)
  await expect(items.nth(1).locator('.katex')).toBeVisible()
  await expect(items.nth(1)).not.toContainText('$')
  await expect(items.nth(2).locator('strong')).toHaveText('Bold')
  await expect(items.nth(2).locator('del')).toHaveText('old')
  await expect(items.nth(2).locator('em')).toHaveText('it')

  // Copying a link to a heading: a wiki link, or a Markdown link when the heading has a |.
  const clipboard = (): Promise<string> => app.evaluate(({ clipboard }) => clipboard.readText())
  await chooseFromNextMenu('Copy Link to Heading')
  await items.nth(3).click({ button: 'right' })
  await expect.poll(clipboard).toBe('[[week#Last]]')
  await fs.appendFile(path.join(workspace, 'notes/week.md'), '\n## Norm $|x|$\n')
  await expect(items).toHaveCount(5)
  await chooseFromNextMenu('Copy Link to Heading')
  await items.nth(4).click({ button: 'right' })
  await expect.poll(clipboard).toBe('[Norm $|x|$](/notes/week.md#Norm%20%24%7Cx%7C%24)')
})

test('stays on a pinned file while others are edited, until it is closed', async () => {
  await openNote('notes/week.md', NOTE)
  await menuCommand('show-outline')
  await expect(outline().getByRole('treeitem')).toHaveCount(4)
  await page.getByRole('button', { name: 'Keep the outline on this file' }).click()
  await expect(page.locator('.outline-pinned-name')).toHaveText(/week\.md/)

  await menuCommand('show-files')
  await openNote('README.md', undefined, true)
  await menuCommand('show-outline')
  await expect(outline().getByRole('treeitem')).toHaveCount(4)
  // A heading of the pinned file brings its tab back.
  await outline().locator('.outline-text', { hasText: 'Last' }).click()
  await expect(page.locator('.status-bar')).toContainText('Ln 13')

  // Closing the file lets go of the pin.
  await tab('week.md').locator('.editor-tab-close').click()
  await expect(page.locator('.outline-pinned-name')).toHaveCount(0)
  await expect(page.locator('.outline-empty')).toHaveText('This file has no headings.')
})

test('opens a heading in a second view beside, which edits the same file', async () => {
  await openNote('notes/week.md', NOTE)
  await menuCommand('show-outline')
  await outline().locator('.outline-text', { hasText: 'Last' }).click({ modifiers: ['Alt'] })
  const views = editor('notes/week.md')
  await expect(views).toHaveCount(2)
  await expect(page.locator('.dv-groupview')).toHaveCount(2)
  const second = page.locator('.editor-panel[data-second-view="true"]')
  await expect(second).toHaveCount(1)
  await expect(page.locator('.status-bar')).toContainText('Ln 13')

  // Typing in the second view shows in the first and is saved once.
  await page.keyboard.press('End')
  await page.keyboard.type(' (added)')
  await expect(views.first().locator('.cm-content')).toContainText('Last (added)')
  await expect.poll(() => readFile('notes/week.md')).toContain('## Last (added)')

  // Alt-clicking again goes to the view beside rather than opening a third.
  await outline().locator('.outline-text', { hasText: 'Week 15' }).click({ modifiers: ['Alt'] })
  await expect(views).toHaveCount(2)

  // With the first tab closed, the second one saves the file itself.
  await tab('week.md').first().locator('.editor-tab-close').click()
  await expect(views).toHaveCount(1)
  await expect(page.locator('.editor-panel[data-second-view="true"]')).toHaveCount(0)
  await views.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('more')
  await expect.poll(() => readFile('notes/week.md')).toContain('last text\nmore')
})

test('opens another view of a file from its tab and from the View menu', async () => {
  await openNote('notes/hw1.md')
  await chooseFromNextMenu('Open Another View on the Right')
  await tab('hw1.md').click({ button: 'right' })
  const views = editor('notes/hw1.md')
  await expect(views).toHaveCount(2)
  // Each view keeps a cursor of its own; edits go both ways.
  await views.nth(0).locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('\nfrom one')
  await expect(views.nth(1).locator('.cm-content')).toContainText('from one')
  await views.nth(1).getByText('Homework 1').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' notes')
  await expect(views.nth(0).locator('.cm-content')).toContainText('Homework 1 notes')
  await expect.poll(() => readFile('notes/hw1.md')).toBe('# Homework 1 notes\n\nNewton: $F = ma$\n\nfrom one')

  // The menu's command opens a third, beside the one in front.
  await menuCommand('open-view')
  await expect(views).toHaveCount(3)

  // The views come back with the window, still in step. The layout is kept a moment after it changes.
  await page.waitForTimeout(800)
  await app.close()
  await launch()
  const restored = editor('notes/hw1.md')
  await expect(restored).toHaveCount(3)
  await restored.nth(2).locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(' again')
  await expect(restored.nth(0).locator('.cm-content')).toContainText('from one again')
  await expect.poll(() => readFile('notes/hw1.md')).toBe('# Homework 1 notes\n\nNewton: $F = ma$\n\nfrom one again')
})

test('previews the section of a heading while Cmd is held over it', async () => {
  await openNote('notes/week.md', NOTE)
  await menuCommand('show-outline')
  const row = outline().locator('.outline-item', { hasText: 'Bold' })
  await row.hover()
  await page.keyboard.down(modifier)
  const box = page.locator('.link-preview')
  await expect(box).toBeVisible()
  await expect(box.locator('.link-preview-title')).toContainText('week › Bold and old and it')
  await expect(box.locator('.link-preview-part strong')).toHaveText('Bold')
  await expect(box).toContainText('bold text')
  await expect(box).not.toContainText('hom text')
  await expect(box).not.toContainText('last text')
  await page.keyboard.up(modifier)
  await page.mouse.move(600, 500)
  await expect(box).toHaveCount(0)

  // The math of a heading is typeset in the title too, not shown as its source.
  const hom = outline().locator('.outline-item', { hasText: 'Stage 2' })
  await hom.hover()
  await expect(hom).not.toHaveAttribute('title')
  await page.keyboard.down(modifier)
  await expect(box.locator('.link-preview-part .katex')).toHaveCount(1)
  await expect(box.locator('.link-preview-title')).not.toContainText('$')
  await page.keyboard.up(modifier)
  await page.mouse.move(600, 500)
  await expect(box).toHaveCount(0)
})
