import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

/**
 * Recognizing math in pictures: the dialog, a box drawn on a PDF page, and
 * what it says without a model. The model is a stand-in TexTeller, a
 * package on PYTHONPATH that answers the same LaTeX for every picture, as
 * the real models need PyTorch and a download.
 */

let fakes: string
let log: string

test.beforeAll(async () => {
  fakes = await fs.mkdtemp(path.join(os.tmpdir(), 'stemma-fake-ocr-'))
  log = path.join(fakes, 'log.txt')
  await fs.mkdir(path.join(fakes, 'texteller'))
  await fs.writeFile(
    path.join(fakes, 'texteller', '__init__.py'),
    [
      'import os',
      'def load_model(**options): return "model"',
      'def load_tokenizer(**options): return "tokenizer"',
      'def img2latex(model, tokenizer, images, **options):',
      '    with open(os.environ["STEMMA_FAKE_OCR_LOG"], "a") as log: log.write("read %d\\n" % len(images))',
      '    return ["x ^ { 2 } + \\\\frac {a} {b}"]',
      ''
    ].join('\n')
  )
  process.env.PYTHONPATH = fakes
  process.env.STEMMA_FAKE_OCR_LOG = log
})

test.afterAll(async () => {
  delete process.env.PYTHONPATH
  delete process.env.STEMMA_FAKE_OCR_LOG
  await fs.rm(fakes, { recursive: true, force: true })
})

useWorkspace()

function command(name: string): Promise<void> {
  return app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', name)
  }, name)
}

/** A PNG with some writing on it, made in the page. */
async function picture(): Promise<Buffer> {
  const data = await page.evaluate(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 220
    canvas.height = 60
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, 220, 60)
    context.fillStyle = '#000'
    context.font = '32px serif'
    context.fillText('x² + a/b', 10, 42)
    return canvas.toDataURL('image/png').split(',')[1]
  })
  return Buffer.from(data, 'base64')
}

test('reads the math of a picture, shows it to be changed, and puts it into the note', async () => {
  await fs.writeFile(path.join(workspace, 'work.md'), 'Work\n\n')
  await treeItem('work.md').click()
  await editor('work.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)

  await command('ocr-open')
  const dialog = page.getByRole('dialog', { name: 'Recognize math' })
  await expect(dialog).toBeVisible()
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'formula.png', mimeType: 'image/png', buffer: await picture() })

  // Read by the stand-in model, with its spaces tidied away.
  const latex = dialog.getByRole('textbox')
  await expect(latex).toHaveValue('x^{2}+ \\frac{a}{b}', { timeout: 30_000 })
  await expect(dialog.locator('.ocr-preview .katex')).toBeVisible()
  await expect(dialog).toContainText('TexTeller')
  await expect(dialog).toContainText('work.md')
  expect(await fs.readFile(log, 'utf8')).toContain('read 1')

  // Changed before it goes in.
  await latex.fill('x^2 + \\frac{a}{b}')
  await dialog.getByRole('button', { name: 'Insert' }).click()
  await expect(dialog).toBeHidden()
  // On an empty line, math goes in as a block, as the formula library puts it.
  await expect.poll(() => readFile('work.md')).toBe('Work\n\n$$\nx^2 + \\frac{a}{b}\n$$')
})

test('says how to install a model when the Python has none', async () => {
  await page.evaluate(() => window.stemma.settings.update({ formulaOcrEngine: 'pix2tex' }))
  await expect.poll(async () => (await storedSettings()).formulaOcrEngine).toBe('pix2tex')
  await command('ocr-open')
  const dialog = page.getByRole('dialog', { name: 'Recognize math' })
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'formula.png', mimeType: 'image/png', buffer: await picture() })
  const missing = dialog.locator('.ocr-missing')
  await expect(missing).toBeVisible({ timeout: 30_000 })
  // The stand-in TexTeller is there; the pix2tex the settings ask for is not.
  await expect(missing).toContainText('TexTeller')
  await expect(missing.locator('code').filter({ hasText: /-m pip install pix2tex$/ })).toBeVisible()
  await expect(missing.locator('code').filter({ hasText: /-m pip install texteller$/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()

  // The settings' check finds the stand-in.
  await page.evaluate(() => window.stemma.settings.update({ formulaOcrEngine: 'auto' }))
  await command('settings')
  await page.getByRole('tab', { name: 'Math' }).click()
  await page.getByRole('button', { name: 'Check', exact: true }).click()
  await expect(page.locator('.settings-page')).toContainText('has TexTeller', { timeout: 30_000 })
})

test('reads the math in a box drawn on a PDF page', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'formulas.pdf'), pdf(['E = m c 2', 'F = m a']))
  await treeItem('notes').click({ modifiers: [modifier] })
  await treeItem('hw1.md').click()
  await treeItem('formulas.pdf').click({ modifiers: [modifier] })
  const viewer = page.locator('.pdf-panel[data-path="notes/formulas.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('E = m c 2', { timeout: 10_000 })

  await viewer.getByRole('button', { name: 'Read math' }).click()
  const picker = viewer.locator('.pdf-region-picker')
  await expect(picker).toBeVisible()
  const text = (await viewer.locator('.textLayer span', { hasText: 'E = m c 2' }).first().boundingBox())!
  await page.mouse.move(text.x - 6, text.y - 6)
  await page.mouse.down()
  await page.mouse.move(text.x + text.width + 6, text.y + text.height + 6, { steps: 5 })
  await page.mouse.up()
  await expect(picker).toBeHidden()

  const dialog = page.getByRole('dialog', { name: 'Recognize math' })
  await expect(dialog.locator('.ocr-picture img')).toBeVisible()
  await expect(dialog.getByRole('textbox')).toHaveValue('x^{2}+ \\frac{a}{b}', { timeout: 30_000 })
  // The math goes into the note that was in front before the PDF.
  await expect(dialog).toContainText('hw1.md')
  // The box was drawn again sharply: wider than it was on the screen.
  const width = await dialog.locator('.ocr-picture img').evaluate((image) => (image as HTMLImageElement).naturalWidth)
  expect(width).toBeGreaterThan(text.width)
})
