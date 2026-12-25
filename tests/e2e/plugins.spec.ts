import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

/**
 * What Stemma takes from popular Obsidian plugins: the outline and links
 * panes, callout kinds of one's own, templates, file history, Advanced
 * Tables' table changes and the word count.
 */

useWorkspace()

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

async function openNote(relPath: string, text?: string): Promise<void> {
  if (text !== undefined) await fs.writeFile(path.join(workspace, relPath), text)
  for (const folder of relPath.split('/').slice(0, -1)) await treeItem(folder).click()
  await treeItem(relPath.split('/').pop()!).click()
  await expect(editor(relPath).locator('.cm-content')).toBeVisible()
}

test('lists the headings of the note in front and goes to one', async () => {
  await openNote('notes/hw1.md', '# Homework 1\n\nIntro\n\n## Problem 1\n\nfirst\n\n### Part a\n\n## Problem 2\n\nsecond\n')
  await menuCommand('show-outline')
  const outline = page.getByRole('tree', { name: 'Outline' })
  await expect(outline.getByRole('treeitem')).toHaveText(['Homework 1', 'Problem 1', 'Part a', 'Problem 2'])
  await outline.locator('.outline-text', { hasText: 'Problem 2' }).click()
  await expect(page.locator('.status-bar')).toContainText('Ln 11')

  // The outline follows typing.
  await editor('notes/hw1.md').getByText('second').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('## Problem 3')
  await expect(outline.getByRole('treeitem')).toHaveText(['Homework 1', 'Problem 1', 'Part a', 'Problem 2', 'Problem 3'])
})

test('shows the notes that link to the one in front and those that only name it', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'week2.md'), 'Builds on [[hw1]] and [[README]].\n')
  await fs.writeFile(path.join(workspace, 'notes', 'todo.md'), 'Finish hw1 by Friday.\n')
  await openNote('notes/hw1.md')
  await menuCommand('show-links')
  const links = page.getByRole('region', { name: 'Links' })
  await expect(links.locator('.links-section').nth(0)).toContainText('week2')
  // The line reads as the note does, the link to hw1 highlighted.
  await expect(links.locator('.links-section').nth(0)).toContainText('Builds on hw1 and README.')
  await expect(links.locator('.links-section').nth(0).locator('.links-hit')).toHaveText('hw1')
  await expect(links.locator('.links-section').nth(2).locator('.links-hit')).toHaveText('hw1')
  await expect(links.locator('.links-section').nth(2)).toContainText('todo')
  await links.locator('.links-note-name', { hasText: 'week2' }).click()
  await expect(editor('notes/week2.md').locator('.cm-content')).toBeVisible()
  // Now the outgoing links of week2.
  await expect(links.locator('.links-section').nth(1)).toContainText('hw1')
  await expect(links.locator('.links-section').nth(1)).toContainText('README')
})

test('previews file names in Links without navigating until the preview title is clicked', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'week2.md'), 'Builds on [[hw1]].\n')
  await fs.writeFile(path.join(workspace, 'notes', 'todo.md'), 'Finish hw1 by Friday.\n')
  await openNote('notes/hw1.md', 'See [[README]].\n')
  await menuCommand('show-links')
  const names = page.locator('.links-note-name')
  const backlink = names.filter({ hasText: 'week2' })
  const outgoing = names.filter({ hasText: 'README' })
  const mention = names.filter({ hasText: 'todo' })
  const preview = page.locator('.link-preview')

  await chooseFromNextMenu('Copy Wiki Link')
  await backlink.click({ button: 'right' })
  await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('[[week2]]')
  await expect(editor('notes/hw1.md')).toBeVisible()

  await backlink.hover()
  await page.waitForTimeout(500)
  await expect(preview).toHaveCount(0)
  await page.keyboard.down(modifier)
  await expect(preview).toContainText('Builds on')
  await expect(backlink).not.toHaveAttribute('title')
  await outgoing.hover()
  await expect(preview).toContainText('Coursework')
  await expect(backlink).toHaveAttribute('title', 'notes/week2.md')
  await page.keyboard.up(modifier)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)

  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'off' }))
  await backlink.hover({ modifiers: [modifier] })
  await page.waitForTimeout(300)
  await expect(preview).toHaveCount(0)

  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await mention.hover()
  await expect(preview).toContainText('Finish hw1 by Friday.')
  await expect(editor('notes/hw1.md')).toBeVisible()
  await preview.hover()
  await page.waitForTimeout(400)
  await preview.locator('.link-preview-title').click()
  await expect(preview).toHaveCount(0)
  await expect(editor('notes/todo.md')).toBeVisible()
})

test('typesets the places of links, searches them, folds them by note and shows more context', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'week2.md'), 'Energy: $E = mc^2$, see [[hw1]].\n\nLater **again** [[hw1|the homework]].\n')
  await fs.writeFile(path.join(workspace, 'notes', 'week3.md'), 'First line\nAlso [[hw1]] here\n$$\nF = ma\n$$\n')
  await openNote('notes/hw1.md')
  await menuCommand('show-links')
  const links = page.getByRole('region', { name: 'Links' })
  const linked = links.locator('.links-section').nth(0)
  await expect(linked.locator('.links-note')).toHaveCount(2)
  await expect(linked.locator('.links-place')).toHaveCount(3)
  // Math is typeset and the link is highlighted, with its own text.
  await expect(linked.locator('.links-place').first().locator('.katex')).toBeVisible()
  await expect(linked.locator('.links-hit')).toHaveText(['hw1', 'the homework', 'hw1'])

  // A search keeps the places with its words, and marks them.
  const search = links.getByRole('searchbox', { name: 'Search links and notes' })
  await search.fill('again')
  await expect(linked.locator('.links-place')).toHaveCount(1)
  await expect(linked.locator('.links-match')).toHaveText('again')
  await search.fill('week3')
  await expect(linked.locator('.links-note-name')).toHaveText('week3')
  // What a search finds still folds with the button.
  await links.getByRole('button', { name: 'Fold all notes' }).click()
  await expect(linked.locator('.links-place')).toHaveCount(0)
  await links.getByRole('button', { name: 'Unfold all notes' }).click()
  await expect(linked.locator('.links-place')).toHaveCount(1)
  await search.press('Escape')
  await expect(linked.locator('.links-place')).toHaveCount(3)

  // Notes fold one by one, and all at once.
  await linked.getByRole('button', { name: 'Fold week2' }).click()
  await expect(linked.locator('.links-place')).toHaveCount(1)
  await links.getByRole('button', { name: 'Fold all notes' }).click()
  await expect(linked.locator('.links-place')).toHaveCount(0)
  await links.getByRole('button', { name: 'Unfold all notes' }).click()
  await expect(linked.locator('.links-place')).toHaveCount(3)

  // More context shows the paragraph, its formula typeset.
  await links.getByRole('button', { name: 'Show more context' }).click()
  const third = linked.locator('.links-note', { hasText: 'week3' }).locator('.links-place')
  await expect(third).toContainText('First line')
  await expect(third.locator('.katex-display')).toBeVisible()
  await expect(third.locator('.links-hit')).toHaveText('hw1')

  // Opening a place selects the link.
  await third.click()
  await expect(editor('notes/week3.md').locator('.cm-content')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 2')
  await links.getByRole('button', { name: 'Show more context' }).click()
})

test('suggests callout kinds after > [! and takes kinds from Callout Manager', async () => {
  await fs.mkdir(path.join(workspace, '.obsidian', 'plugins', 'callout-manager'), { recursive: true })
  await fs.writeFile(
    path.join(workspace, '.obsidian', 'plugins', 'callout-manager', 'data.json'),
    JSON.stringify({ callouts: { custom: ['exam-tip'], settings: { 'exam-tip': [{ changes: { color: '255, 99, 71', icon: 'lucide-star' } }] } } })
  )
  // Read when the folder opens.
  await app.close()
  await launch()
  await openNote('notes/hw1.md', 'start\n')
  const view = editor('notes/hw1.md')
  await view.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('> [!exa')
  const suggestions = view.locator('.cm-tooltip-autocomplete')
  await expect(suggestions.locator('li').first()).toContainText('exam-tip')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.keyboard.type('Units first')
  await page.keyboard.press(`${modifier}+S`)
  await expect.poll(() => readFile('notes/hw1.md')).toBe('start\n> [!exam-tip] Units first')
  // Shown in the color Callout Manager gave it.
  await page.keyboard.press(`${modifier}+Home`)
  const title = view.locator('.cm-line.cm-callout-title')
  await expect(title).toHaveText('Units first')
  expect(await title.evaluate((node) => getComputedStyle(node).getPropertyValue('--callout-color').trim())).toBe('#ff6347')

  // A full-width bracket typed with a Chinese input method starts a callout too.
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('> 【！theo')
  await expect(suggestions.locator('li').first()).toContainText('theorem')
})

test('inserts a template with its variables filled in and its properties merged', async () => {
  await fs.mkdir(path.join(workspace, 'Templates'))
  await fs.writeFile(
    path.join(workspace, 'Templates', 'Problem set.md'),
    '---\ntags: [homework]\ncourse: {{folder}}\n---\n# {{title}}\n\nDue {{date:YYYY}}\n'
  )
  await openNote('notes/hw1.md', '---\ncourse: Physics\n---\n')
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await menuCommand('insert-template')
  const picker = page.getByRole('dialog', { name: 'Insert template' })
  await expect(picker.getByRole('option')).toHaveText([/Problem setTemplates\/Problem set\.md$/, /Homework$/, /Lecture notes$/])
  await picker.getByRole('combobox').fill('prob')
  await page.keyboard.press('Enter')
  await expect(picker).toBeHidden()
  await page.keyboard.press(`${modifier}+S`)
  const year = new Date().getFullYear()
  // The note's own value of a property wins.
  await expect.poll(() => readFile('notes/hw1.md')).toBe(`---\ntags:\n  - homework\ncourse: Physics\n---\n# hw1\n\nDue ${year}\n`)
})

test('keeps snapshots as a file is saved and puts one back', async () => {
  await openNote('notes/hw1.md')
  const view = editor('notes/hw1.md')
  await view.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('A paragraph lost by mistake.')
  await page.keyboard.press(`${modifier}+S`)
  await expect.poll(() => readFile('notes/hw1.md')).toContain('lost by mistake')
  await page.keyboard.press(`${modifier}+A`)
  await page.keyboard.type('Gone.')
  await page.keyboard.press(`${modifier}+S`)
  await expect.poll(() => readFile('notes/hw1.md')).toBe('Gone.\n')

  await menuCommand('file-history')
  const dialog = page.getByRole('dialog', { name: 'File history' })
  const snapshots = dialog.locator('.history-snapshots').first().getByRole('button')
  // The text from before the first save, and the latest save.
  await expect(snapshots).toHaveCount(2)
  await snapshots.nth(1).click()
  await expect(dialog.locator('.history-line[data-kind="added"]').first()).toContainText('# Homework 1')
  await dialog.getByRole('button', { name: 'Put this version back' }).click()
  await expect(dialog).toBeHidden()
  await expect(view.locator('.cm-content')).toContainText('Newton')
  // Undo takes it back.
  await view.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+Z`)
  await expect(view.locator('.cm-content')).toContainText('Gone.')
  await expect(view.locator('.cm-content')).not.toContainText('Newton')
})

test('restores a deleted file from its snapshots', async () => {
  await openNote('notes/lab.md', 'Measured g = 9.79\r\n')
  await editor('notes/lab.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type('Second try: 9.81')
  await page.keyboard.press(`${modifier}+S`)
  await expect.poll(() => readFile('notes/lab.md')).toContain('9.81')
  await fs.rm(path.join(workspace, 'notes', 'lab.md'))
  await expect(treeItem('lab.md')).toBeHidden()

  await menuCommand('file-history')
  const dialog = page.getByRole('dialog', { name: 'File history' })
  await dialog.getByRole('button', { name: /Deleted files/ }).click()
  await dialog.locator('.history-snapshot', { hasText: 'notes/lab.md' }).click()
  await expect(dialog.locator('.history-text')).toContainText('Second try: 9.81')
  await dialog.getByRole('button', { name: 'Restore file' }).click()
  await expect.poll(() => readFile('notes/lab.md')).toBe('Measured g = 9.79\r\nSecond try: 9.81')
})

test('lines up a table on Tab and changes it from the Markdown menu', async () => {
  await openNote('notes/table.md', '| Quantity | Unit |\n| - | - |\n| 力 | N |\n')
  const view = editor('notes/table.md')
  await view.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+Home`)
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.press('Tab')
  await page.keyboard.type('能量')
  await page.keyboard.press('Tab')
  await page.keyboard.type('J')
  await menuCommand('lang:table:insert-column-right')
  // The menu command arrives through the main process; type once it has made the column.
  await expect(view.locator('.cm-line', { hasText: '能量' })).toHaveText(/能量\s*\|\s*J\s*\|\s*\|/)
  await page.keyboard.type('SI')
  await menuCommand('lang:table:align-center')
  await expect(view.locator('.cm-line', { hasText: ':-:' })).toHaveCount(1)
  await page.keyboard.press(`${modifier}+S`)
  await expect
    .poll(() => readFile('notes/table.md'))
    .toBe(['| Quantity | Unit |     |', '| -------- | ---- | :-: |', '| 力       | N    |     |', '| 能量     | J    | SI  |', ''].join('\n'))
})

test('counts the words of the note in the status bar', async () => {
  await openNote('notes/hw1.md', '牛顿第二定律 F=ma\n')
  await expect(page.locator('.status-words')).toHaveText('8 words')
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+A`)
  await expect(page.locator('.status-words')).toContainText('8')
})

test('goes into a table shown as a grid with the arrow keys', async () => {
  await openNote('notes/grid.md', 'above\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\nbelow\n')
  const view = editor('notes/grid.md')
  await view.getByText('above').click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await expect(page.locator('.status-bar')).toContainText('Ln 3')
  await view.getByText('below').click()
  await page.keyboard.press('ArrowUp')
  await page.keyboard.press('ArrowUp')
  await expect(page.locator('.status-bar')).toContainText('Ln 5')
})

test('puts the cursor on the line clicked below properties and tables', async () => {
  await openNote('notes/props.md', '---\ncourse: 力学\n---\n# 标题\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n\n段落一\n\n段落二\n\n段落三\n')
  const view = editor('notes/props.md')
  await view.getByText('段落三').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 14')
  await view.getByText('段落二').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 12, Col')
  await view.getByText('段落一').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 10, Col')
})

test('uses the source note’s equation numbers and labels in expanded link contexts', async () => {
  const source = [
    '$$ a \\label{first} $$',
    '',
    'See [[hw1]] and \\eqref{first}, \\ref{later}, \\eqref{unknown}.',
    '',
    '$$ b \\label{second} $$',
    '',
    'Another paragraph.',
    '',
    '$$ c \\tag{K} \\label{later} $$'
  ].join('\r\n')
  const file = path.join(workspace, 'notes', 'week2.md')
  await fs.writeFile(file, source)
  await openNote('notes/hw1.md')
  await menuCommand('show-links')
  const links = page.getByRole('region', { name: 'Links' })
  await links.getByRole('button', { name: 'Show more context' }).click()
  const context = links.locator('.links-note', { hasText: 'week2' }).locator('.links-context')
  await expect(context.locator('.links-hit')).toHaveText('hw1')
  await expect(context.locator('.equation-ref')).toHaveText(['(1)', 'K', '(??)'])
  await expect(context.locator('.katex-display .katex-tag')).toHaveText('(2)')

  // Only the earlier part of the file changes. The same excerpt needs new numbers.
  await fs.writeFile(file, '$$ z \\label{zero} $$\n\n' + source)
  await expect(context.locator('.equation-ref')).toHaveText(['(2)', 'K', '(??)'])
  await expect(context.locator('.katex-display .katex-tag')).toHaveText('(3)')

  // Follow the source and check its outgoing link against the open editor.
  await links.locator('.links-note-name', { hasText: 'week2' }).click()
  await expect(editor('notes/week2.md').locator('.cm-content')).toBeVisible()
  const outgoing = links.locator('.links-note', { hasText: 'hw1' }).locator('.links-context')
  await expect(outgoing.locator('.equation-ref')).toHaveText(['(2)', 'K', '(??)'])
  await expect(outgoing.locator('.katex-display .katex-tag')).toHaveText('(3)')
})

test('restores only the chosen group as one undoable edit', async () => {
  await openNote('draft.md', 'Original\n\nUnchanged\n\nFirst ending\n')
  const body = editor('draft.md').locator('.cm-content')
  await body.click()
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText('Revised\n\nUnchanged\n\nNew ending\n')
  await menuCommand('save')
  await expect.poll(() => readFile('draft.md')).toContain('New ending')
  await menuCommand('file-history')
  const dialog = page.locator('.history-dialog')
  await dialog.locator('.history-snapshot').last().click()
  const buttons = dialog.getByRole('button', { name: 'Restore this change' })
  await expect(buttons).toHaveCount(2)
  await buttons.last().click()
  await expect(dialog).toBeHidden()
  await expect(body).toContainText('Revised')
  await expect(body).toContainText('First ending')
  await body.click()
  await page.keyboard.press(modifier + '+z')
  await expect(body).toContainText('New ending')
  await expect(body).toContainText('Revised')
})
