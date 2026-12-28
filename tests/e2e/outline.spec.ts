import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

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

const NOTEBOOK = {
  cells: [
    { cell_type: 'markdown', id: 'm1', metadata: {}, source: ['# Falling $g$\n', '\n', 'text\n', '\n', '## Data'] },
    { cell_type: 'code', execution_count: 4, id: 'c1', metadata: {}, outputs: [], source: ['\n', 'g = 9.8\n', 'print(g)'] },
    ...Array.from({ length: 12 }, (_, index) => ({
      cell_type: 'code',
      execution_count: null,
      id: `f${index}`,
      metadata: {},
      outputs: [],
      source: [`x${index} = ${index}\n`, '\n'.repeat(4)]
    })),
    { cell_type: 'markdown', id: 'm2', metadata: {}, source: ['# Results'] },
    { cell_type: 'code', execution_count: null, id: 'c2', metadata: {}, outputs: [], source: ['result = 1'] }
  ],
  metadata: { kernelspec: { display_name: 'Python 3', language: 'python', name: 'python3' } },
  nbformat: 4,
  nbformat_minor: 5
}

test("lists a notebook's headings and code cells, and goes to them", async () => {
  await fs.writeFile(path.join(workspace, 'fall.ipynb'), JSON.stringify(NOTEBOOK, null, 1))
  await treeItem('fall.ipynb').click()
  await expect(page.locator('.notebook-panel')).toBeVisible()
  await menuCommand('show-outline')
  const items = outline().getByRole('treeitem')
  await expect(items).toHaveCount(17)
  await expect(items.nth(0).locator('.katex')).toBeVisible()
  await expect(items.nth(1)).toHaveText('Data')
  await expect(items.nth(2)).toHaveText('[4]g = 9.8')
  await expect(items.nth(2)).toHaveAttribute('aria-level', '3')
  await expect(items.nth(0)).toHaveAttribute('aria-current', 'location')

  // Going to a heading selects its cell, without editing it, and brings it into view.
  await outline().locator('.outline-text', { hasText: 'Results' }).click()
  const results = page.locator('.nb-cell[data-cell="m2"]')
  await expect(results).toHaveAttribute('data-selected', 'true')
  await expect(results.locator('.nb-markdown h1')).toBeInViewport()
  await expect(items.nth(15)).toHaveAttribute('aria-current', 'location')
  await outline().locator('.outline-text', { hasText: 'result = 1' }).click()
  await expect(page.locator('.nb-cell[data-cell="c2"]')).toHaveAttribute('data-selected', 'true')
  await expect(items.nth(16)).toHaveAttribute('aria-current', 'location')

  // Typing a heading in a cell shows it a moment later.
  await page.locator('.nb-cell[data-cell="c2"]').press('Enter')
  await page.keyboard.press('Escape')
  await page.locator('.nb-cell[data-cell="c2"]').press('m')
  await page.locator('.nb-cell[data-cell="c2"]').press('Enter')
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.type('## Typed')
  await expect(outline().locator('.outline-text', { hasText: 'Typed' })).toBeVisible()

  // Code cells can be left out.
  await page.getByRole('button', { name: 'Show code cells' }).click()
  await expect(items).toHaveCount(4)
  await page.getByRole('button', { name: 'Show code cells' }).click()
  await expect(items).toHaveCount(17)
})

test("lists a PDF's bookmarks with their pages, and goes to them", async () => {
  await fs.writeFile(
    path.join(workspace, 'book.pdf'),
    pdf(
      ['Contents', 'Momentum', 'Collisions', 'Energy', 'Power'],
      [],
      [
        { title: 'Contents', page: 0 },
        { title: '1. Momentum', page: 1, items: [{ title: 'Collisions', page: 2 }] },
        { title: '2. Energy', page: 3, closed: true, items: [{ title: 'Power', page: 4 }] }
      ]
    )
  )
  await treeItem('book.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="book.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(5)
  await menuCommand('show-outline')
  const items = outline().getByRole('treeitem')
  // A bookmark the PDF keeps closed starts folded.
  await expect(items).toHaveCount(4)
  await expect(items.nth(1).locator('.outline-page')).toHaveText('2')
  await expect(items.nth(2)).toHaveAttribute('aria-level', '2')
  await expect(items.nth(0)).toHaveAttribute('aria-current', 'location')

  await items.nth(3).locator('.outline-toggle').click()
  await expect(items).toHaveCount(5)
  await outline().locator('.outline-text', { hasText: 'Power' }).click()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('5')
  await expect(items.nth(4)).toHaveAttribute('aria-current', 'location')
  await outline().locator('.outline-text', { hasText: 'Collisions' }).click()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('3')
  await expect(items.nth(2)).toHaveAttribute('aria-current', 'location')

  // Pinned, it stays while a note is in front; going to a bookmark brings the PDF back.
  await page.getByRole('button', { name: 'Keep the outline on this file' }).click()
  await menuCommand('show-files')
  await openNote('README.md', undefined, true)
  await menuCommand('show-outline')
  await expect(items).toHaveCount(5)
  await outline().locator('.outline-text', { hasText: 'Contents' }).click()
  await expect(viewer).toBeVisible()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('1')

  // A PDF without bookmarks says so.
  await fs.writeFile(path.join(workspace, 'plain.pdf'), pdf(['Plain']))
  await page.getByRole('button', { name: 'Let the outline follow the file in front' }).click()
  await menuCommand('show-files')
  await treeItem('plain.pdf').click({ modifiers: [modifier] })
  await menuCommand('show-outline')
  await expect(page.locator('.outline-empty')).toHaveText('This PDF has no bookmarks.')
})

test("previews a notebook's cells and a PDF's pages while Cmd is held over the outline", async () => {
  await fs.writeFile(path.join(workspace, 'fall.ipynb'), JSON.stringify(NOTEBOOK, null, 1))
  await treeItem('fall.ipynb').click()
  await expect(page.locator('.notebook-panel')).toBeVisible()
  await menuCommand('show-outline')
  const box = page.locator('.link-preview')
  // The wide box can reach the middle of the window: away is its far corner.
  const [width, height] = await page.evaluate(() => [window.innerWidth, window.innerHeight])
  const away = async (): Promise<void> => {
    await page.keyboard.up(modifier)
    await page.mouse.move(width - 10, height - 40)
    await expect(box).toHaveCount(0)
  }

  // A heading: its cells, up to the next heading at its level.
  await outline().locator('.outline-item', { hasText: 'Results' }).hover()
  await page.keyboard.down(modifier)
  await expect(box.locator('.link-preview-title')).toContainText('fall.ipynb › Results')
  await expect(box).toContainText('result = 1')
  await expect(box).not.toContainText('g = 9.8')
  await away()
  await outline().locator('.outline-item').first().hover()
  await page.keyboard.down(modifier)
  await expect(box.locator('.link-preview-part .katex')).toHaveCount(1)
  await expect(box).toContainText('g = 9.8')
  await expect(box).toContainText('x11 = 11')
  await expect(box).not.toContainText('result = 1')
  await away()

  // A code cell: that cell alone. A click on the title goes to it.
  await outline().locator('.outline-item', { hasText: 'g = 9.8' }).hover()
  await page.keyboard.down(modifier)
  await expect(box).toContainText('print(g)')
  await expect(box).not.toContainText('x0 = 0')
  await page.keyboard.up(modifier)
  await box.locator('.link-preview-title').click()
  await expect(page.locator('.nb-cell[data-cell="c1"]')).toHaveAttribute('data-selected', 'true')
  await expect(box).toHaveCount(0)

  // A bookmark: the page it leads to.
  await fs.writeFile(
    path.join(workspace, 'book.pdf'),
    pdf(['Contents', 'Momentum', 'Collisions'], [], [
      { title: 'Contents', page: 0 },
      { title: '1. Momentum', page: 1, items: [{ title: 'Collisions', page: 2 }] }
    ])
  )
  await menuCommand('show-files')
  await treeItem('book.pdf').click({ modifiers: [modifier] })
  const viewer = page.locator('.pdf-panel[data-path="book.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(3)
  await menuCommand('show-outline')
  await outline().locator('.outline-item', { hasText: 'Collisions' }).hover()
  await page.keyboard.down(modifier)
  await expect(box.locator('.link-preview-title')).toContainText('book.pdf › Collisions · page 3')
  await expect(box.locator('[data-page="3"] canvas.link-preview-page')).toBeInViewport()
  await page.keyboard.up(modifier)
  await box.locator('.link-preview-body').evaluate((el) => el.scrollTop = 0)
  await expect(box.locator('[data-page="1"] canvas.link-preview-page')).toBeInViewport()
  await box.locator('.link-preview-title').click()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('3')
})

test("edits a PDF's bookmarks and writes them into the file", async () => {
  const file = path.join(workspace, 'edit.pdf')
  await fs.writeFile(
    file,
    pdf(
      ['Contents', 'Momentum', 'Collisions', 'Energy', 'Power'],
      [],
      [
        { title: 'Contents', page: 0 },
        { title: '1. Momentum', page: 1, items: [{ title: 'Collisions', page: 2 }] },
        { title: '2. Energy', page: 3 }
      ]
    )
  )
  await treeItem('edit.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="edit.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(5)
  await menuCommand('show-outline')
  await expect(outline().getByRole('treeitem')).toHaveCount(4)
  await page.getByRole('button', { name: 'Edit bookmarks' }).click()
  const editor = page.getByRole('tree', { name: 'Editing bookmarks' })
  const rows = editor.getByRole('treeitem')
  await expect(rows).toHaveCount(4)

  // Out a level with Shift+Tab, and back with Undo.
  await rows.nth(2).click()
  await page.keyboard.press('Shift+Tab')
  await expect(rows.nth(2)).toHaveAttribute('aria-level', '1')
  await page.keyboard.press(`${modifier}+z`)
  await expect(rows.nth(2)).toHaveAttribute('aria-level', '2')
  await page.keyboard.press('Shift+Tab')

  // Rename by double-clicking.
  await rows.nth(0).dblclick()
  await editor.getByRole('textbox', { name: 'Rename' }).fill('Table of contents')
  await page.keyboard.press('Enter')
  await expect(rows.nth(0)).toContainText('Table of contents')

  // A new bookmark for the page being read, after the selected one; selecting a bookmark shows its page.
  await rows.nth(2).click()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('3')
  await viewer.locator('.pdf-page-input').fill('5')
  await viewer.locator('.pdf-page-input').press('Enter')
  await page.getByRole('button', { name: 'Add a bookmark here' }).click()
  await editor.getByRole('textbox', { name: 'Rename' }).fill('Power')
  await page.keyboard.press('Enter')
  await expect(rows.nth(3)).toContainText('Power')
  await expect(rows.nth(3).getByRole('textbox', { name: 'Page' })).toHaveValue('5')

  // Another page typed in, and a bookmark deleted.
  await rows.nth(2).getByRole('textbox', { name: 'Page' }).fill('4')
  await rows.nth(2).getByRole('textbox', { name: 'Page' }).press('Enter')
  await rows.nth(4).click()
  await page.keyboard.press('Delete')
  await expect(rows).toHaveCount(4)

  await page.getByRole('button', { name: 'Save to PDF' }).click()
  await expect(editor).toHaveCount(0)
  // The outline is read from the file written.
  const items = outline().getByRole('treeitem')
  await expect(items).toHaveText(['Table of contents1', '1. Momentum2', 'Collisions4', 'Power5'])
  await expect(items.nth(2)).toHaveAttribute('aria-level', '1')
  const written = await fs.readFile(file, 'latin1')
  expect(written).toContain('/Outlines')
  await outline().locator('.outline-text', { hasText: 'Collisions' }).click()
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('4')

  // Cancel with changes asks to be pressed twice; the file is left as it was.
  await page.getByRole('button', { name: 'Edit bookmarks' }).click()
  await rows.nth(0).click()
  await page.keyboard.press('Delete')
  await page.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Discard Changes' }).click()
  await expect(editor).toHaveCount(0)
  await expect(items).toHaveCount(4)
  expect(await fs.readFile(file, 'latin1')).toBe(written)
})

test('keeps the marks made on a PDF when its bookmarks are written, and saves marks made after', async () => {
  const file = path.join(workspace, 'marks.pdf')
  await fs.writeFile(file, pdf(['Newton first law', 'Energy'], [], [{ title: 'First', page: 0 }]))
  await treeItem('marks.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="marks.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('Newton first law', { timeout: 10000 })
  const stroke = async (pageNumber: number): Promise<void> => {
    // Pick the pen on the target page. After a bookmark rewrite, pdf.js
    // redraws visible annotations before enabling the interactive layer.
    const sheet = viewer.locator(`.page[data-page-number="${pageNumber}"]`)
    await sheet.scrollIntoViewIfNeeded()
    await viewer.locator('.pdf-tool[data-tool="ink"]').click()
    const layer = sheet.locator('.annotationEditorLayer.inkEditing:not(.nonEditing):not(.disabled)')
    await expect(layer).toBeVisible({ timeout: 10000 })
    // Use the centre of the active layer, independent of the available window height.
    const box = (await layer.boundingBox())!
    const x = box.width / 2
    const y = box.height / 2
    await layer.hover({ position: { x, y } })
    const at = (await layer.boundingBox())!
    await page.mouse.down()
    await page.mouse.move(at.x + x + 150, at.y + y + 50, { steps: 10 })
    await page.mouse.up()
    await expect(sheet.locator('.inkEditor')).toHaveCount(1)
  }
  const inks = async (): Promise<number> => ((await fs.readFile(file)).toString('latin1').match(/\/Subtype\s*\/Ink/g) ?? []).length
  await stroke(1)
  await expect.poll(inks, { timeout: 10000 }).toBe(1)
  await page.keyboard.press('Escape')

  await menuCommand('show-outline')
  await page.getByRole('button', { name: 'Edit bookmarks' }).click()
  const editor = page.getByRole('tree', { name: 'Editing bookmarks' })
  await editor.getByRole('treeitem').first().dblclick()
  await editor.getByRole('textbox', { name: 'Rename' }).fill('Newton')
  await page.keyboard.press('Enter')
  await page.getByRole('button', { name: 'Save to PDF' }).click()
  await expect(outline().getByRole('treeitem')).toHaveText(['Newton1'])
  expect(await inks()).toBe(1)
  await expect(viewer.locator('.page[data-page-number="1"] .annotationLayer .inkAnnotation')).toHaveCount(1)

  // A mark made after the file was written anew is saved too, over the new file.
  await stroke(2)
  await expect.poll(inks, { timeout: 10000 }).toBe(2)
  await expect(page.locator('.notice', { hasText: 'changed on disk' })).toHaveCount(0)
})
