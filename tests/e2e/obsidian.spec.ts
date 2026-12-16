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

async function expectSaved(file: string, text: string): Promise<void> {
  // Let autosave finish replacing the file before opening it for reading on Windows.
  await expect(editor(file)).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile(file)).toBe(text)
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
  await page.keyboard.type('Ne')
  const list = index.locator('.cm-tooltip-autocomplete')
  await expect(list.getByRole('option', { selected: true })).toContainText('Newton')
  // Press Enter while the list is refreshing for the last letter.
  await page.keyboard.type('w')
  await page.keyboard.press('Enter')
  await expect(list).toBeHidden()
  await page.keyboard.type('，再看！【【')
  await expect(list.getByRole('option').first()).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(index).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('Index.md')).toBe('见[[Newton]]，再看![[]]')
})

test('does not accept a file that no longer matches the link being typed', async () => {
  await write('notes/Newton.md', '# Newton\n')
  await write('Index.md', '')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-content').click()

  await page.keyboard.type('[[New')
  await expect(index.getByRole('option', { selected: true })).toContainText('Newton')
  await page.keyboard.type('x')
  await page.keyboard.press('Enter')
  await expect(index).toHaveAttribute('data-save-state', 'saved')
  expect(await readFile('Index.md')).toBe('[[Newx\n]]')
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
  // The section shows as it looks in live preview, without its markers.
  await expect(preview.locator('.cm-line').filter({ hasText: 'Third law' })).toHaveText('Third law')
  await expect(preview.locator('.link-preview-body .katex')).toHaveCount(1)
  await expect(preview).not.toContainText('Not shown')
  await expect(preview).not.toContainText('tags')
  await expect(preview).not.toContainText('Intro')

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

test('wraps a previewed note at the width of the box beside a wider formula, and keeps the section in its title', async () => {
  const wide = Array.from({ length: 6 }, () => '\\sum_{i=1}^{n} a_i b_i c_i d_i').join(' + ')
  const words = Array.from({ length: 40 }, (_, i) => `word${i}`).join(' ')
  const name = '2026-11-10_Dual_Bases_Double_Dual_Naturality_and_the_Four_Subspaces'
  await write(`${name}.md`, `# Sheet\n\n${words}\n\n$$\n${wide}\n$$\n`)
  await write('Index.md', `See [[${name}#Sheet]].\n\nLast line\n`)
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await page.mouse.move(5, 5)
  await index.locator('.cm-wikilink').first().hover()
  const preview = page.locator('.link-preview')
  await expect(preview.locator('.katex-display')).toBeVisible()
  // The text starts at the box's left edge and wraps inside it; the formula scrolls in its own box.
  const sizes = await preview.evaluate((box) => {
    const scroller = box.querySelector('.cm-scroller') as HTMLElement
    const content = box.querySelector('.cm-content') as HTMLElement
    const formula = box.querySelector('.cm-math-display') as HTMLElement
    return { scroller: scroller.clientWidth, scrolls: scroller.scrollWidth, left: content.offsetLeft, content: content.offsetWidth, formula: formula.scrollWidth }
  })
  expect(sizes.formula).toBeGreaterThan(sizes.scroller)
  expect(sizes.left).toBe(0)
  expect(sizes.content).toBeLessThanOrEqual(sizes.scroller)
  expect(sizes.scrolls).toBeLessThanOrEqual(sizes.scroller)

  // A long name is cut short so that the section stays in sight; the whole title shows on hover.
  const title = preview.locator('.link-preview-title')
  await expect(title).toHaveText(`${name} › Sheet`)
  await title.hover()
  await expect(title).toHaveAttribute('title', `${name} › Sheet`)
  const fits = await title.evaluate((element) => {
    const name = element.querySelector('.link-preview-name') as HTMLElement
    const part = element.querySelector('.link-preview-part') as HTMLElement
    return { cut: name.scrollWidth > name.clientWidth, whole: part.scrollWidth <= part.clientWidth, inside: part.getBoundingClientRect().right <= element.getBoundingClientRect().right }
  })
  expect(fits).toEqual({ cut: true, whole: true, inside: true })
})

test('previews a second link to the same note right after the first', async () => {
  // The first box has the note open; the second must still show it once that box is gone.
  await write('Newton.md', '## Second law\n\nForce is $ma$.\n\n## Third law\n\nEqual and opposite.\n\n^third\n')
  await write('Index.md', 'By [[Newton#Second law|the second law]] and [[Newton#^third]].\n\nLast line\n')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  const preview = page.locator('.link-preview')
  const links = index.locator('.cm-wikilink')
  // The file tree can show Index.md before the link index knows about Newton.md.
  await expect(index.locator('.cm-wikilink:not(.cm-wikilink-missing)')).toHaveCount(2, { timeout: 15_000 })

  await page.keyboard.down(modifier)
  for (let round = 0; round < 3; round++) {
    await links.first().hover()
    await expect(preview.locator('.link-preview-title')).toHaveText('Newton › Second law')
    await expect(preview).toContainText('Force is')
    await links.last().hover()
    await expect(preview.locator('.link-preview-title')).toHaveText('Newton › ^third')
    await expect(preview).toContainText('Equal and opposite.')
    await expect(preview).not.toContainText('no such heading or block')
  }
  await page.keyboard.up(modifier)
  await page.keyboard.press('Escape')
})

test('shows the text of an inline footnote before its preview is clicked', async () => {
  await write('HW.md', 'Claim[^ex] and a remark^[said *inline*].\n\n[^ex]: First note.\n')
  await open('HW.md')
  const note = editor('HW.md')
  await note.locator('.cm-line').nth(1).click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await note.locator('.cm-footnote-widget-inline').hover()
  const preview = page.locator('.link-preview')
  await expect(preview.locator('.link-preview-title')).toHaveText('Footnote 2')
  await expect(preview.locator('.cm-content')).toHaveText('said inline')

  await preview.locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' here')
  await expectSaved('HW.md', 'Claim[^ex] and a remark^[said *inline* here].\n\n[^ex]: First note.\n')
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

test('previews a footnote and its first reference in both directions with Cmd/Ctrl', async () => {
  await write('HW.md', 'Newton’s first law is the law of inertia[^law]\n[^law]: From the Principia\n\nAnother mention[^law].\n')
  await open('HW.md')
  const note = editor('HW.md')
  await note.locator('.cm-line').last().click()
  const preview = page.locator('.link-preview')
  await page.keyboard.down(modifier)
  await note.locator('.cm-footnote-widget-ref').first().hover()
  await expect(preview.locator('.cm-content')).toHaveText('From the Principia')
  await page.keyboard.up(modifier)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)

  await note.locator('.cm-footnote-widget-def').hover()
  await page.keyboard.down(modifier)
  await expect(preview.locator('.link-preview-title')).toHaveText('Footnote 1 in context')
  await page.keyboard.up(modifier)
  await expect(preview.locator('.cm-content')).toHaveText('Newton’s first law is the law of inertia1')
  await expect(preview.locator('.cm-footnote-widget-ref')).toHaveText('1')
  await preview.locator('.link-preview-title').click()
  await expect(page.locator('.status-bar')).toContainText('Ln 1')
})

test('previews the cited line from a visible footnote label and edits only that line', async () => {
  await write('HW.md', 'Intro\nForce is $ma$[^f].\nMore text\n\n[^f]: Second law\n')
  await open('HW.md')
  const note = editor('HW.md')
  await note.locator('.cm-line').nth(4).click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await note.locator('.cm-footnote-def').hover()
  const preview = page.locator('.link-preview')
  await expect(preview.locator('.katex')).toHaveCount(1)
  await expect(preview.locator('.cm-content')).not.toContainText('More text')
  await preview.locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' Updated.')
  await expect.poll(() => readFile('HW.md')).toBe('Intro\nForce is $ma$[^f]. Updated.\nMore text\n\n[^f]: Second law\n')
})

test('edits a linked note in its preview, and previews links inside it', async () => {
  await write('Waves.md', '# Waves\n\nSee [[Energy]] too.\n')
  await write('Energy.md', 'Energy is $E = mc^2$.\n')
  await write('Index.md', 'Read [[Waves]] first.\n\nLast line\n')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  const boxes = page.locator('.link-preview')

  await index.locator('.cm-wikilink').hover()
  const first = boxes.first()
  await expect(first.locator('.link-preview-title')).toHaveText('Waves')
  // Until it is clicked, the preview reads like the finished note.
  await expect(first.locator('.cm-line').first()).toHaveText('Waves')
  await expect(first).not.toHaveClass(/editing/)

  // A link in the preview opens a second box on top of the first.
  await first.locator('.cm-wikilink').hover()
  await expect(boxes).toHaveCount(2)
  const second = boxes.nth(1)
  await expect(second.locator('.link-preview-title')).toHaveText('Energy')
  await expect(second.locator('.katex')).toHaveCount(1)

  // A click in the second box edits the note there; the box stays while the mouse is away.
  await second.locator('.cm-line').first().click({ position: { x: 4, y: 8 } })
  await expect(second).toHaveClass(/editing/)
  // Pointing at another link meanwhile leaves the box being edited alone.
  await index.locator('.cm-wikilink').hover()
  await page.waitForTimeout(700)
  await expect(boxes).toHaveCount(2)
  await page.keyboard.press(modifier === 'Meta' ? 'Meta+ArrowLeft' : 'Home')
  await page.keyboard.type('Rest ')
  await page.mouse.move(5, 5)
  await page.waitForTimeout(700)
  await expect(second).toBeVisible()
  await expect.poll(() => readFile('Energy.md'), { timeout: 5000 }).toBe('Rest Energy is $E = mc^2$.\n')

  // Escape closes the box being edited, and a click outside closes the rest.
  await page.keyboard.press('Escape')
  await expect(boxes).toHaveCount(1)
  await page.locator('.status-bar').click()
  await expect(boxes).toHaveCount(0)
})

test('keeps a preview and the note open in a tab in step', async () => {
  await write('Waves.md', '# Waves\n\nAmplitude\n')
  await write('Index.md', 'Read [[Waves]] first.\n\nLast line\n')
  await open('Waves.md')
  await treeItem('Index.md').click({ modifiers: [modifier] })
  await expect(editor('Index.md').locator('.cm-content')).toBeVisible()
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))

  await index.locator('.cm-wikilink').hover()
  const preview = page.locator('.link-preview')
  await preview.locator('.cm-line').filter({ hasText: 'Amplitude' }).click()
  await page.keyboard.press('End')
  await page.keyboard.type(' and phase')
  // The tab of the note has the change, and saves it.
  await expect.poll(() => readFile('Waves.md'), { timeout: 5000 }).toBe('# Waves\n\nAmplitude and phase\n')
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await page.locator('.dv-tab', { hasText: 'Waves.md' }).click()
  await expect(editor('Waves.md').locator('.cm-content')).toContainText('Amplitude and phase')
})

test('edits a footnote in its preview', async () => {
  await write('HW.md', 'Claim[^ex].\n\n[^ex]: Morin, p.298\n')
  await open('HW.md')
  const note = editor('HW.md')
  await note.locator('.cm-line').nth(1).click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  await note.locator('.cm-footnote-widget-ref').hover()
  const preview = page.locator('.link-preview')
  await expect(preview.locator('.cm-content')).toHaveText('Morin, p.298')
  await preview.locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' (2nd ed.)')
  await expectSaved('HW.md', 'Claim[^ex].\n\n[^ex]: Morin, p.298 (2nd ed.)\n')
})

test('keeps a preview whose edits cannot be saved until they are given up', async () => {
  await write('Waves.md', 'Amplitude\n')
  await write('Index.md', 'Read [[Waves]] first.\n\nLast line\n')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))

  await index.locator('.cm-wikilink').hover()
  const preview = page.locator('.link-preview')
  await preview.locator('.cm-line').first().click()
  await page.keyboard.press('End')
  await page.keyboard.type(' mine')
  // Another program changes the note before the edit is saved.
  await write('Waves.md', 'Amplitude theirs\n')
  await expect(preview.locator('.link-preview-status')).toBeVisible({ timeout: 5000 })

  // A click outside does not take the unsaved edit away.
  await page.locator('.status-bar').click()
  await expect(preview).toHaveCount(1)
  await preview.getByRole('button', { name: 'Discard my edits' }).click()
  await expect(preview).toHaveCount(0)
  expect(await readFile('Waves.md')).toBe('Amplitude theirs\n')
})
