import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { PDFDocument } from 'pdf-lib'
import { app, base, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

/** Answer the next native save dialog with `file`, or cancel it with null. */
async function saveNextAs(file: string | null): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async () => {
      dialog.showSaveDialog = original
      return { canceled: chosen === null, filePath: chosen ?? '' }
    }) as typeof dialog.showSaveDialog
  }, file)
}

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

test('exports the open note to a PDF as it reads', async () => {
  await fs.writeFile(path.join(workspace, 'graph.png'), Buffer.from(PNG, 'base64'))
  await fs.writeFile(
    path.join(workspace, 'notes', 'hw1.md'),
    '# Problem 1\n\nNewton: $F = ma$\n\n> [!theorem] Work and energy\n> $$W = \\Delta K$$\n\n![[graph.png]]\n'
  )
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press('End')
  await page.keyboard.type(' unsaved')

  const target = path.join(workspace, 'hw1.pdf')
  await saveNextAs(target)
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('1 page', { timeout: 30000 })
  await expect(dialog.locator('.pdf-export-pages canvas')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('.app-toast')).toHaveText('Exported hw1.pdf.', { timeout: 30000 })
  const data = await fs.readFile(target)
  expect(data.subarray(0, 5).toString()).toBe('%PDF-')

  // Opened in Stemma, the PDF has the note's text, including the edit not yet saved.
  await treeItem('hw1.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="hw1.pdf"]')
  const text = viewer.locator('.textLayer').first()
  await expect(text).toContainText('Problem 1', { timeout: 15000 })
  await expect(text).toContainText('Work and energy')
  await expect(text).toContainText('unsaved')
  // The pages carry numbers.
  await expect(text).toContainText('1 / 1')
})

test('credits the PDF exercise when the save dialog uses another path to the same folder', async () => {
  test.setTimeout(60000)
  await fs.writeFile(
    path.join(workspace, 'practice.md'),
    'Practice\n\n> [!exercise] Export a note %%event pdf-exported%%\n\n> [!exercise] Title in header %%event pdf-title-header%%\n'
  )
  await treeItem('practice.md').click()
  const badge = editor('practice.md').locator('.cm-exercise-badge')
  await expect(badge).toHaveText(['○ To do', '○ To do'])

  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  async function exportTo(file: string | null): Promise<void> {
    await menuCommand('export-pdf')
    await dialog.getByRole('tab', { name: 'Header and footer', exact: true }).click()
    await dialog.locator('input[name="header"]').fill('Course||{title}')
    await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('1 page', { timeout: 30000 })
    await saveNextAs(file)
    await dialog.getByRole('button', { name: 'Export…' }).click()
    await expect(dialog).toBeHidden()
  }

  await exportTo(null)
  await treeItem('practice.md').click()
  await expect(badge).toHaveText(['○ To do', '○ To do'])
  await treeItem('hw1.md').click()
  // Like /var and /private/var on macOS, these names lead to the same directory.
  const alias = path.join(base, 'alias')
  await fs.symlink(path.join(workspace, 'notes'), alias, 'junction')
  await exportTo(path.join(alias, 'hw1.pdf'))
  await expect(page.locator('.app-toast')).toHaveText('Exported hw1.pdf.', { timeout: 30000 })
  await expect(treeItem('hw1.pdf')).toBeVisible()
  await treeItem('practice.md').click()
  await expect(badge).toHaveText(['✓ Done', '✓ Done'])
})

/** The size of each page of a PDF, in points, from its page boxes. */
function pageSizes(data: Buffer): [number, number][] {
  return [...data.toString('latin1').matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/g)].map((match) => [
    Math.round(Number(match[1])),
    Math.round(Number(match[2]))
  ])
}

test('lays the PDF out with the choices of the dialog and remembers them', async () => {
  await fs.writeFile(
    path.join(workspace, 'notes', 'long.md'),
    '---\ncourse: Mechanics\n---\n# Part A\n\nfirst\n\n# Part B\n\nsecond\n\n\\newpage\n\nthird\n'
  )
  await treeItem('notes').click()
  await treeItem('long.md').click()
  await editor('notes/long.md').locator('.cm-content').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  const status = dialog.locator('.pdf-export-preview-status')
  // The title, then both parts and the text after \newpage: two pages.
  await expect(status).toHaveText('2 pages', { timeout: 30000 })

  // The choices are in sections, one shown at a time.
  const section = (name: string) => dialog.getByRole('tab', { name, exact: true })
  await section('Page').click()
  await dialog.locator('select[name="pageSize"]').selectOption('Letter')
  await dialog.getByText('Landscape', { exact: true }).click()
  await expect(section('Page')).toContainText('Letter · Landscape')
  await section('Page breaks').click()
  await dialog.locator('select[name="pageBreak"]').selectOption('h1')
  await section('Text').click()
  await dialog.getByLabel('Properties (front matter) under the title').check()
  await section('Header and footer').click()
  await dialog.locator('input[name="footer"]').fill('{title}||{page}')
  await expect(section('Header and footer')).toContainText('Footer')
  // Part A, Part B and the page after \newpage.
  await expect(status).toHaveText('3 pages', { timeout: 30000 })

  const target = path.join(workspace, 'long.pdf')
  await saveNextAs(target)
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Exported long.pdf.', { timeout: 30000 })
  const data = await fs.readFile(target)
  expect(pageSizes(data)).toEqual([
    [792, 612],
    [792, 612],
    [792, 612]
  ])
  // Bookmarks from the headings.
  expect(data.toString('latin1')).toContain('/Outlines')

  await treeItem('long.pdf').click()
  const text = page.locator('.pdf-panel[data-path="long.pdf"] .textLayer').first()
  await expect(text).toContainText('Mechanics', { timeout: 15000 })
  await expect(text).toContainText('long')

  // The dialog opens with the choices used last.
  await treeItem('long.md').click()
  await editor('notes/long.md').locator('.cm-content').click()
  await menuCommand('export-pdf')
  await expect(dialog.locator('select[name="pageSize"]')).toHaveValue('Letter')
  await expect(dialog.locator('input[name="footer"]')).toHaveValue('{title}||{page}')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
})

test('exports homework with each problem on its own page and lists the pages', async () => {
  const long = Array.from({ length: 70 }, (_, index) => `Line ${index + 1} of the working.`).join('\n\n')
  await fs.writeFile(
    path.join(workspace, 'notes', 'hw3.md'),
    `---\ncourse: PHYSICS 1250\nassignment: Homework 3\n---\n# hw3\n\n## Problem 1\n\nShort.\n\n## Problem 2 $F=ma$\n\n${long}\n\n## Problem 3\n\nLast.\n`
  )
  await treeItem('notes').click()
  await treeItem('hw3.md').click()
  await editor('notes/hw3.md').locator('.cm-content').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('3 pages', { timeout: 30000 })
  await dialog.getByRole('tab', { name: 'Homework', exact: true }).click()
  await dialog.getByLabel(/Homework mode/).check()
  await expect(dialog.getByRole('tab', { name: 'Homework', exact: true })).toContainText('On')
  await expect(dialog.getByTestId('homework-found').locator('.pdf-export-chip-value')).toHaveText(['PHYSICS 1250', 'Homework 3'])
  await dialog.locator('input[name="studentName"]').fill('Ada Lovelace')

  // Problem 1 stays under the cover on page 1; problem 2 runs over pages of its own; problem 3 starts on the next.
  const table = dialog.locator('.pdf-export-problem-pages')
  await expect(table.locator('tbody tr')).toHaveCount(3, { timeout: 30000 })
  await expect(table.locator('.problem-pages-title')).toHaveText(['Problem 1', 'Problem 2 F=ma', 'Problem 3'])
  const spans = await table.locator('.problem-pages-span').allTextContents()
  expect(spans[0]).toBe('1')
  const [from, to] = spans[1].split('–').map(Number)
  expect(from).toBe(2)
  expect(to).toBeGreaterThan(2)
  expect(spans[2]).toBe(String(to + 1))
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText(`${to + 1} pages`)

  const target = path.join(workspace, 'hw3.pdf')
  await saveNextAs(target)
  await dialog.getByRole('button', { name: 'Export…' }).click()
  const pages = page.getByRole('dialog', { name: 'Pages of each problem' })
  await expect(pages.locator('tbody tr')).toHaveCount(3, { timeout: 30000 })
  await pages.getByRole('button', { name: 'Copy' }).click()
  await expect(pages.getByRole('button', { name: 'Copied' })).toBeVisible()
  // Windows keeps clipboard text with \r\n line ends.
  expect((await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n')).toBe(
    `1. Problem 1\tp. 1\n2. Problem 2 F=ma\tpp. 2–${to}\n3. Problem 3\tp. ${to + 1}`
  )
  await pages.getByRole('button', { name: 'Done' }).click()
  await expect(pages).toBeHidden()

  // The marks the pages were read from are not in the PDF.
  const document = await PDFDocument.load(await fs.readFile(target))
  expect(document.getPageCount()).toBe(to + 1)
  const objects = document.context
    .enumerateIndirectObjects()
    .map(([, object]) => object.toString())
    .join('\n')
  expect(objects).not.toContain('stemma.invalid')
  await treeItem('hw3.pdf').click()
  const text = page.locator('.pdf-panel[data-path="hw3.pdf"] .textLayer').first()
  await expect(text).toContainText('Ada Lovelace', { timeout: 15000 })
  await expect(text).toContainText('PHYSICS 1250')
  await expect(text).toContainText('Problem 1')
})

test('says that only notes can be exported', async () => {
  await treeItem('code').click()
  await treeItem('util.py').click()
  await menuCommand('export-pdf')
  await expect(page.locator('.app-notice')).toContainText('Only notes can be exported')
})

test('puts footnotes on the citing page and can collect them at the end', async () => {
  await fs.writeFile(path.join(workspace, 'cited.md'),
    'First citation[^a] and again[^a].\n\n\\newpage\n\nSecond citation^[Second source].\n\n[^a]: First source\n')
  await treeItem('cited.md').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('2 pages', { timeout: 30000 })
  await dialog.getByRole('tab', { name: 'Text', exact: true }).click()
  await expect(dialog.locator('input[name=endnotes]')).not.toBeChecked()
  await saveNextAs(path.join(workspace, 'pages.pdf'))
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await treeItem('pages.pdf').waitFor()
  await treeItem('pages.pdf').click()
  const text = page.locator('.pdf-panel[data-path="pages.pdf"] .textLayer').first()
  await expect(text).toContainText('First source', { timeout: 15000 })
  await expect(text).not.toContainText('Second source')
  expect(await text.evaluate((layer) => {
    const source = [...layer.querySelectorAll('span')].find((span) => span.getBoundingClientRect().height > 0 && span.textContent?.includes('First source'))!
    return (source.getBoundingClientRect().top - layer.getBoundingClientRect().top) / layer.getBoundingClientRect().height
  })).toBeGreaterThan(0.75)
  await treeItem('cited.md').click()
  await menuCommand('export-pdf')
  await dialog.getByRole('tab', { name: 'Text', exact: true }).click()
  await dialog.locator('input[name=endnotes]').check()
  await saveNextAs(path.join(workspace, 'endnotes.pdf'))
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await treeItem('endnotes.pdf').click()
  const first = page.locator('.pdf-panel[data-path="endnotes.pdf"] .textLayer').first()
  await expect(first).toContainText('First citation', { timeout: 15000 })
  await expect(first).not.toContainText('First source')
})

test('flows a long paragraph across pages without losing its citation or opening a blank page', async () => {
  const source = 'First paragraph[^a]. ' + 'This is a long sentence in the same paragraph. '.repeat(145) + 'Closing remark.'
  await fs.writeFile(path.join(workspace, 'flow.md'), source + '\n\n[^a]: Early source\n')
  await treeItem('flow.md').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText(/[2-6] pages/, { timeout: 30000 })
  await saveNextAs(path.join(workspace, 'flow.pdf'))
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await treeItem('flow.pdf').click()
  const text = page.locator('.pdf-panel[data-path="flow.pdf"] .textLayer').first()
  await expect(text).toContainText('Early source', { timeout: 15000 })
  await expect(text).toContainText('This is a long sentence')
  await expect(text).not.toContainText('Closing remark')
})

test('keeps a citation before a page break nested in a blockquote with its footnote', async () => {
  await fs.writeFile(path.join(workspace, 'quote.md'),
    '> Interview^[First source].\n>\n> \\newpage\n>\n> Transcript^[Second source].\n')
  await treeItem('quote.md').click()
  await menuCommand('export-pdf')
  const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
  await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('2 pages', { timeout: 30000 })
  await saveNextAs(path.join(workspace, 'quote.pdf'))
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await treeItem('quote.pdf').click()
  const first = page.locator('.pdf-panel[data-path="quote.pdf"] .textLayer').first()
  await expect(first).toContainText('First source', { timeout: 15000 })
  await expect(first).not.toContainText('Transcript')
})

test('the PDF can merge a matching title or print the file name as well', async () => {
  test.setTimeout(60_000)
  await fs.writeFile(path.join(workspace, 'Equations.md'), '# Equations\n\nKeep this heading.\n')
  for (const merge of [true, false]) {
    await treeItem('Equations.md').click()
    const file = merge ? 'one.pdf' : 'both.pdf'
    await saveNextAs(path.join(workspace, file))
    await menuCommand('export-pdf')
    const dialog = page.getByRole('dialog', { name: 'Export to PDF' })
    await dialog.getByRole('tab', { name: 'Text', exact: true }).click()
    const option = dialog.locator('input[name="mergeMatchingTitle"]')
    await expect(option).toBeChecked()
    if (!merge) await option.uncheck()
    await expect(dialog.locator('.pdf-export-preview-status')).toHaveText('1 page', { timeout: 30000 })
    await dialog.getByRole('button', { name: 'Export…' }).click()
    await expect(dialog).toBeHidden()
    await treeItem(file).click()
    const text = page.locator('.pdf-panel:visible .textLayer').first()
    await expect(text).toContainText('Keep this heading.', { timeout: 15000 })
    expect((await text.textContent())?.match(/Equations/g)).toHaveLength(merge ? 1 : 2)
  }
})

test('previews the light inks of the active theme and lets Word override the PDF choice', async () => {
  test.setTimeout(60000)
  await page.evaluate(() => window.stemma.settings.update({
    theme: 'dark', colorTheme: 'paper', darkColorTheme: 'glacier',
    styleColors: { light: { accent: '#ff0000' }, dark: { accent: '#0000ff' } }
  }))
  await fs.writeFile(path.join(workspace, 'colors.md'), '# Colors\n\n| Header text |\n| --- |\n| Body |')
  await treeItem('colors.md').click()
  await menuCommand('export-pdf')
  const dialog = page.locator('.pdf-export-dialog')
  await dialog.getByRole('tab', { name: 'Colors' }).click()
  const original = dialog.getByRole('radio', { name: 'Default' })
  await expect(original).toBeChecked()
  await dialog.getByRole('radio', { name: 'Orchard' }).check()
  await dialog.getByRole('button', { name: 'Reset' }).click()
  await expect(original).toBeChecked()
  await dialog.getByRole('radio', { name: 'Follow editor · Glacier' }).check()

  // The preview is a real PDF. Look for the table heading's 10% red tint.
  const canvas = dialog.locator('.pdf-export-preview[data-state=done] canvas').first()
  await expect(canvas).toBeVisible({ timeout: 30000 })
  const tinted = await canvas.evaluate((page: HTMLCanvasElement) => {
    const pixels = page.getContext('2d')!.getImageData(0, 0, page.width, page.height).data
    let count = 0
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i] === 255 && Math.abs(pixels[i + 1] - 230) <= 1 && Math.abs(pixels[i + 2] - 230) <= 1) count++
    }
    return count
  })
  expect(tinted).toBeGreaterThan(50)
  await saveNextAs(path.join(workspace, 'colors.pdf'))
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Exported colors.pdf.', { timeout: 30000 })

  await menuCommand('export-word')
  const word = page.locator('.word-dialog')
  const colors = word.getByRole('combobox', { name: 'Colors' })
  await expect(colors).toHaveValue('current')
  await colors.selectOption('orchard')
  await word.getByRole('button', { name: 'Cancel' }).click()
  await menuCommand('export-pdf')
  await expect(dialog.getByRole('radio', { name: 'Follow editor · Glacier' })).toBeChecked()
  await expect(page.locator('html')).toHaveAttribute('data-color-theme', 'glacier')
})

test('keeps dark paper across pages, reopening and hover previews, and still allows manual inversion', async () => {
  test.setTimeout(60_000)
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'glacier', pdfInvertDark: true }))
  await fs.writeFile(path.join(workspace, 'night.md'), '# Night\n\nFirst page.\n\n\\newpage\n\nSecond page.')
  await treeItem('night.md').click()
  await menuCommand('export-pdf')
  const dialog = page.locator('.pdf-export-dialog')
  await dialog.getByRole('tab', { name: 'Colors' }).click()
  await dialog.getByText('Dark', { exact: true }).click()
  await expect(dialog.getByRole('radio', { name: 'Follow editor · Nebula' })).toBeChecked()
  await expect(dialog.locator('input[name=paperPattern]')).toHaveCount(0)
  await dialog.getByRole('radio', { name: 'Blueprint' }).check()
  const pattern = dialog.locator('input[name=paperPattern]')
  await expect(pattern).not.toBeChecked()
  await pattern.check()
  const pages = dialog.locator('.pdf-export-preview[data-state=done] canvas')
  await expect(pages).toHaveCount(2, { timeout: 30000 })
  // Both the top margin and the blank area at the end of each page are navy.
  for (const sheet of await pages.all()) {
    const sample = await sheet.evaluate((canvas: HTMLCanvasElement) => {
      const ctx = canvas.getContext('2d')!
      const paper = [[6, 6], [canvas.width / 2, canvas.height * 0.8]].map(([x, y]) =>
        [...ctx.getImageData(x, y, 1, 1).data])
      // The left margin holds drawing ticks even on the second page.
      const strip = ctx.getImageData(0, 0, Math.floor(canvas.width * 0.08), canvas.height)
      const ticks = strip.data.some((value, i) => i % 4 === 2 && value > 98)
      return { paper, ticks }
    })
    expect(sample.paper).toEqual([[14, 53, 89, 255], [14, 53, 89, 255]])
    expect(sample.ticks).toBe(true)
  }
  await saveNextAs(path.join(workspace, 'night.pdf'))
  await dialog.getByRole('button', { name: 'Export…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Exported night.pdf.', { timeout: 30000 })

  // Word starts with the light partner of the PDF theme, leaving the PDF settings intact.
  await menuCommand('export-word')
  const word = page.locator('.word-dialog')
  await expect(word.locator('select[name=paperAppearance]')).toHaveValue('light')
  await expect(word.locator('option[value=dark]')).toHaveCount(0)
  await expect(word.locator('select[name=colorTheme] option:checked')).toHaveText('Tracing Paper')
  await word.locator('select[name=paperAppearance]').selectOption('white')
  await word.getByRole('button', { name: 'Cancel' }).click()
  await menuCommand('export-pdf')
  await expect(dialog.locator('input[name=paperAppearance][value=dark]')).toBeChecked()
  await expect(pattern).toBeChecked()
  await dialog.getByRole('button', { name: 'Cancel' }).click()

  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await fs.rename(path.join(workspace, 'night.pdf'), path.join(workspace, 'renamed.pdf'))
  await treeItem('renamed.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="renamed.pdf"]')
  const pageCanvas = viewer.locator('.canvasWrapper').first()
  await expect(pageCanvas).toBeVisible({ timeout: 15000 })
  await expect(pageCanvas).toHaveCSS('filter', 'none')
  const invert = viewer.getByRole('button', { name: 'Invert colors' })
  await expect(invert).toHaveAttribute('aria-pressed', 'false')
  await invert.click()
  await expect(pageCanvas).toHaveCSS('filter', /invert/)
  await page.locator('.dv-tab', { hasText: 'renamed.pdf' }).hover({ modifiers: [modifier] })
  const preview = page.locator('canvas.link-preview-page').first()
  await expect(preview).toBeInViewport({ timeout: 10000 })
  await expect(preview).toHaveCSS('filter', 'none')
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light' }))
  await expect(pageCanvas).toHaveCSS('filter', 'none')
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark' }))
  await expect(pageCanvas).toHaveCSS('filter', 'none')
})
