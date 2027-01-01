import { expect, test } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const sandbox = path.join(__dirname, '..', '..', 'sandbox', 'en')

async function write(relPath: string, text: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), text)
}

async function copy(from: string, relPath: string): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.copyFile(path.join(sandbox, from), path.join(workspace, relPath))
}

/** Opens a note with `links`, one per line, with previews on hover. */
async function openLinks(links: string[]): Promise<ReturnType<typeof editor>> {
  await write('Index.md', `${links.join('\n\n')}\n\nLast line\n`)
  await treeItem('Index.md').click()
  const index = editor('Index.md')
  await expect(index.locator('.cm-content')).toBeVisible()
  await index.locator('.cm-line').last().click()
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  return index
}

async function hover(index: ReturnType<typeof editor>, nth: number): Promise<void> {
  await page.mouse.move(5, 5)
  await expect(page.locator('.link-preview')).toHaveCount(0)
  await index.locator('.cm-wikilink').nth(nth).hover()
}

test('previews a code file, or the function or lines a link names, and edits it', async () => {
  const code = [
    'import math',
    '',
    'def area(r):',
    '    """Area of a circle."""',
    '    return math.pi * r ** 2',
    '',
    '',
    'def volume(r):',
    '    return 4 / 3 * math.pi * r ** 3',
    ''
  ].join('\n')
  await write('geometry.py', code)
  const index = await openLinks(['[[geometry.py]]', '[[geometry.py#area]]', '[[geometry.py#L8-L9]]', '[[geometry.py#nothing]]'])
  const preview = page.locator('.link-preview')

  await hover(index, 0)
  await expect(preview.locator('.link-preview-title')).toHaveText('geometry.py')
  await expect(preview.locator('.cm-line')).toHaveCount(9)
  // Highlighted as in its tab, with line numbers.
  await expect(preview.locator('.cm-gutters')).toBeVisible()
  await expect(preview.locator('.cm-line').first().locator('span').first()).toHaveText('import')

  await hover(index, 1)
  await expect(preview.locator('.link-preview-title')).toHaveText('geometry.py › area')
  await expect(preview).toContainText('Area of a circle.')
  await expect(preview).not.toContainText('volume')
  await expect(preview).not.toContainText('import math')

  await hover(index, 2)
  await expect(preview).toContainText('def volume(r):')
  await expect(preview).not.toContainText('def area')

  await hover(index, 3)
  await expect(preview).toContainText('no function, cell or lines called "nothing"')

  // A click in the box edits the file, which is saved.
  await hover(index, 1)
  await preview.locator('.cm-line').filter({ hasText: 'return math.pi' }).click()
  await page.keyboard.press('End')
  await page.keyboard.type('  # m^2')
  await expect.poll(() => readFile('geometry.py'), { timeout: 5000 }).toContain('return math.pi * r ** 2  # m^2')
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)

  // The title opens the file at the function.
  await hover(index, 2)
  await preview.locator('.link-preview-title').click()
  await expect(editor('geometry.py')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 8')
})

test('previews a PDF tab and dismisses it with Escape without a note open', async () => {
  await copy('E Reading and writing/12 PDF/sample.pdf', 'slides.pdf')
  await treeItem('slides.pdf').click()
  await expect(page.locator('.pdf-page-input')).toBeVisible()
  await page.locator('.dv-tab', { hasText: 'slides.pdf' }).hover({ modifiers: [modifier] })
  const body = page.locator('.link-preview-body')
  const first = body.locator('[data-page="1"] canvas')
  await expect(first).toBeInViewport({ timeout: 10_000 })
  await page.evaluate(() => window.stemma.settings.update({ theme: 'dark', pdfInvertDark: true }))
  await expect(first).toHaveCSS('filter', /invert/)
  await body.hover()
  await body.evaluate((el) => el.scrollTop = el.scrollHeight)
  await expect(body.locator('[data-page="4"] canvas')).toBeInViewport()
  await page.keyboard.press('Escape')
  await expect(page.locator('.link-preview')).toHaveCount(0)
})

test('previews the full PDF starting at the linked page, and opens it there', async () => {
  await copy('E Reading and writing/12 PDF/sample.pdf', 'slides.pdf')
  const index = await openLinks(['[[slides.pdf]]', '[[slides.pdf#page=2]]', '[[slides.pdf#page=99]]'])
  const preview = page.locator('.link-preview')

  const body = preview.locator('.link-preview-body')
  const drawn = (number: number) => body.locator(`[data-page="${number}"] canvas.link-preview-page`)

  await hover(index, 0)
  await expect(preview.locator('.link-preview-title')).toHaveText('slides.pdf')
  await expect(drawn(1)).toBeInViewport({ timeout: 10_000 })
  await expect(drawn(4)).toHaveCount(0)
  await body.evaluate((el) => el.scrollTop = el.scrollHeight)
  await expect(drawn(4)).toBeInViewport()
  await expect(drawn(1)).toHaveCount(0)

  await hover(index, 1)
  await expect(preview.locator('.link-preview-title')).toHaveText('slides.pdf › page 2')
  await expect(drawn(2)).toBeInViewport()
  // Something is drawn on the page.
  const inked = await drawn(2).evaluate((canvas: HTMLCanvasElement) => {
    const data = canvas.getContext('2d')?.getImageData(0, 0, canvas.width, canvas.height).data ?? []
    let dark = 0
    for (let i = 0; i < data.length; i += 4) if (data[i] < 128) dark++
    return dark
  })
  expect(inked).toBeGreaterThan(50)

  await hover(index, 2)
  await expect(preview).toContainText('there is no page 99')

  await hover(index, 1)
  await expect(drawn(2)).toBeInViewport()
  await body.evaluate((el) => el.scrollTop = 0)
  await expect(drawn(1)).toBeInViewport()
  await body.evaluate((el) => el.scrollTop = el.scrollHeight)
  await expect(drawn(4)).toBeInViewport()
  await preview.locator('.link-preview-title').click()
  await expect(page.locator('.pdf-page-input')).toHaveValue('2', { timeout: 10_000 })
})

test('keeps a late PDF destination aligned when the preceding page is landscape', async () => {
  const pdf = await PDFDocument.create()
  for (let i = 1; i <= 40; i++) pdf.addPage(i === 13 ? [792, 612] : [612, 792])
  await fs.writeFile(path.join(workspace, 'book.pdf'), await pdf.save())
  const index = await openLinks(['[[book.pdf#page=14]]'])
  await hover(index, 0)
  const body = page.locator('.link-preview-body')
  await expect(body.locator('[data-page="13"] canvas')).toBeAttached()
  await expect(body.locator('[data-page="14"] canvas')).toBeInViewport()
  const offset = await body.evaluate((el) => {
    const target = el.querySelector('[data-page="14"]')!
    return target.getBoundingClientRect().top - el.getBoundingClientRect().top - parseFloat(getComputedStyle(el).paddingTop)
  })
  expect(Math.abs(offset)).toBeLessThan(1.5)
  await expect(body.locator('[data-page="1"] canvas')).toHaveCount(0)
  await body.hover()
  await page.mouse.wheel(0, -350)
  await expect(body.locator('[data-page="13"] canvas')).toBeInViewport({ ratio: 0.5 })
})

test('limits PDF previews to explicit page ranges, including a single page', async () => {
  await copy('E Reading and writing/12 PDF/sample.pdf', 'slides.pdf')
  const index = await openLinks(['[[slides.pdf#page=2-3]]', '[[slides.pdf#pages=2-2]]', '[range](slides.pdf#pages=3-9)'])
  const preview = page.locator('.link-preview')
  const sheets = preview.locator('.link-preview-sheet')

  await hover(index, 0)
  await expect(preview.locator('.link-preview-title')).toHaveText('slides.pdf › pages 2–3')
  await expect(sheets).toHaveCount(2)
  await expect(sheets.first()).toHaveAttribute('data-page', '2')
  await expect(sheets.first().locator('canvas')).toBeInViewport()
  await preview.locator('.link-preview-body').evaluate((el) => el.scrollTop = el.scrollHeight)
  await expect(sheets.last()).toHaveAttribute('data-page', '3')
  await expect(sheets.last().locator('canvas')).toBeInViewport()

  await hover(index, 1)
  await expect(sheets).toHaveCount(1)
  await expect(sheets).toHaveAttribute('data-page', '2')
  await expect(sheets.locator('canvas')).toBeInViewport()

  await page.mouse.move(5, 5)
  await expect(preview).toHaveCount(0)
  await index.locator('.cm-filelink').first().hover()
  await expect(sheets).toHaveCount(2)
  await expect(sheets.first()).toHaveAttribute('data-page', '3')
  await expect(sheets.last()).toHaveAttribute('data-page', '4')
  await preview.locator('.link-preview-title').click()
  await expect(page.locator('.pdf-page-input')).toHaveValue('3', { timeout: 10_000 })
})

test('previews a structure file as a picture, and a notebook as its cells', async () => {
  await copy('C Chemistry and labs/19 Chemistry/Caffeine.cdxml', 'Caffeine.cdxml')
  await copy('D Code and notebooks/09 Notebooks/sample.ipynb', 'sample.ipynb')
  const index = await openLinks(['[[Caffeine.cdxml]]', '[[sample.ipynb]]', '[[sample.ipynb#cell=2]]'])
  const preview = page.locator('.link-preview')

  await hover(index, 0)
  await expect(preview.locator('.link-preview-title')).toHaveText('Caffeine.cdxml')
  await expect(preview.locator('img.structure-picture')).toHaveAttribute('src', /^(data|blob):/, { timeout: 20_000 })

  await hover(index, 1)
  await expect(preview.locator('.link-preview-title')).toHaveText('sample.ipynb')
  await expect(preview.locator('.link-preview-notebook')).toBeVisible()
  await expect(preview.locator('.link-preview-code').first()).toBeVisible()
  await expect(preview.locator('.link-preview-code .hl-keyword').first()).toBeVisible()

  await hover(index, 2)
  await expect(preview.locator('.link-preview-title')).toHaveText('sample.ipynb › cell=2')
  await expect(preview.locator('.link-preview-notebook > *')).toHaveCount(1)
})
