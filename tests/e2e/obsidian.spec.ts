import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

async function open(file: string): Promise<void> {
  await treeItem(path.basename(file)).click()
  await expect(editor(file).locator('.cm-content')).toBeVisible()
}

test('shows footnotes as numbers and goes to their definitions and back', async () => {
  await write(
    'HW.md',
    'Closest approach[^ex] and a remark^[said *inline*].\n\nMore text\n\n[^ex]: Morin, *Classical Mechanics*, p.298\n'
  )
  await open('HW.md')
  const note = editor('HW.md')
  await note.locator('.cm-line').nth(2).click()

  await expect(note.locator('.cm-footnote-widget-ref')).toHaveText('1')
  await expect(note.locator('.cm-footnote-widget-inline')).toHaveText('2')
  await expect(note.locator('.cm-footnote-widget-def')).toHaveText('1.')
  await expect(note.locator('.cm-content')).not.toContainText('[^ex]')

  await note.locator('.cm-footnote-widget-ref').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 5')
  // On its line, the definition shows its label to edit.
  await expect(note.locator('.cm-footnote-def')).toHaveText('[^ex]:')

  await note.locator('.cm-line').nth(2).click()
  await note.locator('.cm-footnote-widget-def').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 1')
})

test('leaves an inline footnote over two lines as written', async () => {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  await write('Note.md', 'Text^[first\nsecond] and <span\nstyle="color: red">red</span>\n\nOther\n')
  await open('Note.md')
  const note = editor('Note.md')
  await note.locator('.cm-line').last().click()
  await expect(note.locator('.cm-inline-footnote').first()).toBeVisible()
  await expect(note.locator('.cm-content')).toContainText('second] and')
  expect(errors).toEqual([])
})

test('shows highlights, tags, block ids, comments and formatting HTML', async () => {
  await write('Note.md', 'A ==key== idea #physics with <u>under</u> and <span style="color: red">red</span> ^abc\n%% hidden %%\n\nEnd\n')
  await open('Note.md')
  const note = editor('Note.md')
  await note.locator('.cm-line').last().click()
  const first = note.locator('.cm-line').first()
  await expect(first).toHaveText('A key idea #physics with under and red')
  await expect(note.locator('.cm-hashtag')).toHaveText('#physics')
  const underline = first.locator('span', { hasText: /^under$/ }).last()
  expect(await underline.evaluate((element) => getComputedStyle(element).textDecorationLine)).toBe('underline')
  const red = first.locator('span', { hasText: /^red$/ }).last()
  expect(await red.evaluate((element) => getComputedStyle(element).color)).toBe('rgb(255, 0, 0)')

  // With the cursor on the line, everything is there to edit.
  await first.click()
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await expect(first).toContainText('==key==')
  await expect(first).toContainText('^abc')
  await page.keyboard.press('End')
  await expect(first).not.toContainText('==key==')
  await expect(note.locator('.cm-line').nth(1)).toHaveText('%% hidden %%')
  // Comments are faint.
  await expect(note.locator('.cm-line').nth(1).locator('span').first()).toHaveCSS('color', 'rgb(165, 162, 153)')
})

test('turns 【【 into [[ and offers notes', async () => {
  await write('notes/Newton.md', '# Newton\n')
  await write('Index.md', '')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-content').click()

  await page.keyboard.type('见【【')
  await expect(index.locator('.cm-line').last()).toHaveText('见[[]]')
  await page.keyboard.type('New')
  const list = index.locator('.cm-tooltip-autocomplete')
  await expect(list.getByRole('option').first()).toContainText('Newton')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await page.keyboard.type('，再看！【【')
  await expect(list.getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(index).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Index.md')).toBe('见[[Newton]]，再看![[]]')
})

test('steps out of a link with 】】', async () => {
  await write('notes/Newton.md', '# Newton\n')
  await write('Index.md', '')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-content').click()

  await page.keyboard.type('1] 见【【Newton')
  await page.keyboard.press('Escape')
  await page.keyboard.type('】】，再看【x】')
  await expect(index).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Index.md')).toBe('1] 见[[Newton]]，再看【x】')
  // A 】 with no open bracket before it, or in code, is written as typed.
  await page.keyboard.type(' `[a]` 】')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type('】')
  await expect(index).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Index.md')).toBe('1] 见[[Newton]]，再看【x】 `[a】]` 】')
})

test('previews a linked note while the key is held, or on hover', async () => {
  await write('notes/Newton.md', '---\ntags: x\n---\n# Newton\n\nIntro\n\n## Third law\n\nEvery action has $F = -F$.\n\n## Other\n\nNot shown\n')
  await write('Index.md', 'See [[Newton#Third law]] and [[Missing]].\n\nLast line\n')
  await treeItem('notes').click()
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  const preview = page.locator('.link-preview')

  // Hovering alone shows nothing by default.
  await index.locator('.cm-wikilink').first().hover()
  await page.waitForTimeout(700)
  await expect(preview).toHaveCount(0)

  // Holding the key shows the section the link names.
  await page.keyboard.down(modifier)
  await expect(preview).toBeVisible()
  await page.keyboard.up(modifier)
  await expect(preview.locator('.link-preview-title')).toHaveText('Newton › Third law')
  await expect(preview.locator('.link-preview-body h2')).toHaveText('Third law')
  await expect(preview.locator('.link-preview-body .katex')).toHaveCount(1)
  await expect(preview).not.toContainText('Not shown')
  await expect(preview).not.toContainText('tags')

  // The box stays while the mouse moves into it; its title opens the note.
  await preview.hover()
  await page.waitForTimeout(400)
  await expect(preview).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)

  // On hover alone, once the setting says so.
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await page.mouse.move(5, 5)
  await index.locator('.cm-wikilink-missing').hover()
  await expect(preview).toContainText('does not exist yet')
  await page.mouse.move(5, 5)
  await expect(preview).toHaveCount(0)
  await index.locator('.cm-wikilink').first().hover()
  await preview.locator('.link-preview-title').click()
  await expect(editor('notes/Newton.md')).toBeVisible()
})

test('previews a footnote', async () => {
  await write('HW.md', 'Claim[^ex].\n\n[^ex]: Morin, p.298 with $v_0$\n')
  await open('HW.md')
  const note = editor('HW.md')
  await note.locator('.cm-line').nth(1).click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await note.locator('.cm-footnote-widget-ref').hover()
  const preview = page.locator('.link-preview')
  await expect(preview.locator('.link-preview-title')).toHaveText('Footnote 1')
  await expect(preview).toContainText('Morin, p.298 with')
  await expect(preview.locator('.katex')).toHaveCount(1)
})
