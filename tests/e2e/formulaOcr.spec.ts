import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'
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
      'def load_latexdet_model(): return "formulas"',
      'def load_textdet_model(): return "lines"',
      'def load_textrec_model(): return "words"',
      'def paragraph2md(path, formulas, lines, words, model, tokenizer):',
      '    assert os.path.isfile(path)',
      '    assert (formulas, lines, words, model, tokenizer) == ("formulas", "lines", "words", "model", "tokenizer")',
      '    return "Given $x=3$, we have\\n\\n$$x^2=9$$"',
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

test('credits screenshot recognition only for a successful read of the captured image', async () => {
  test.setTimeout(60000)
  await fs.writeFile(
    path.join(workspace, 'work.md'),
    'Work\n\n> [!exercise] Picture %%event formula-ocr%%\n\n> [!exercise] Screenshot %%event formula-ocr-screenshot%%\n'
  )
  await treeItem('work.md').click()
  const badges = editor('work.md').locator('.cm-exercise-badge')
  const png = await picture()
  await app.evaluate(({ ipcMain }, bytes) => {
    let cancel = true
    ipcMain.removeHandler('formulas:screenshot')
    ipcMain.handle('formulas:screenshot', () => {
      if (!cancel) return { ok: true, data: Uint8Array.from(bytes) }
      cancel = false
      return { ok: false, reason: 'cancelled' }
    })
  }, [...png])
  await command('ocr-open')
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'formula.png', mimeType: 'image/png', buffer: png })
  await expect(badges).toHaveText(['✓ Done', '○ To do'], { timeout: 30000 })
  const capture = dialog.getByRole('button', { name: 'Screenshot' })
  await capture.click()
  await expect(dialog.getByRole('textbox')).toHaveCount(0)
  await expect(badges).toHaveText(['✓ Done', '○ To do'])
  await capture.click()
  await expect(badges).toHaveText(['✓ Done', '✓ Done'], { timeout: 30000 })
})

test('reads the math of a picture, shows it to be changed, and puts it into the note', async () => {
  await fs.writeFile(path.join(workspace, 'work.md'), 'Work\n\n')
  await treeItem('work.md').click()
  await editor('work.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)

  await command('ocr-open')
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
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

test('sends just the selected pixels to math recognition without making an attachment', async () => {
  test.setTimeout(60000)
  await page.evaluate(() => window.stemma.settings.update({ formulaOcrMode: 'text' }))
  await expect.poll(async () => (await storedSettings()).formulaOcrMode).toBe('text')
  const source = 'Example\n\n![[math.png|220]]\n\n'
  const bytes = await picture()
  await fs.writeFile(path.join(workspace, 'math.png'), bytes)
  await fs.writeFile(path.join(workspace, 'work.md'), source)
  await treeItem('work.md').click()
  await editor('work.md').locator('.cm-line').last().click()
  await chooseFromNextMenu('Edit Image…')
  await editor('work.md').locator('.cm-embed-image img').click({ button: 'right' })
  const edit = page.getByRole('dialog', { name: 'Edit image' })
  const crop = edit.locator('.image-edit-source')
  await crop.press('Shift+Alt+ArrowLeft')
  await crop.press('Shift+Alt+ArrowLeft')
  await expect(edit.locator('output')).toHaveText('200 × 60 px')
  await edit.getByRole('button', { name: 'Recognize math in selection' }).click()
  await expect(edit).toBeHidden()
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  await expect(dialog.getByRole('button', { name: 'Math only' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dialog.getByRole('textbox')).toHaveValue('x^{2}+ \\frac{a}{b}', { timeout: 30000 })
  // The recognizer pads the selection with 12 white pixels on all four sides.
  await expect(dialog.locator('.ocr-picture img')).toHaveJSProperty('naturalWidth', 224)
  await expect(dialog.locator('.ocr-picture img')).toHaveJSProperty('naturalHeight', 84)
  expect(await readFile('work.md')).toBe(source)
  await dialog.getByRole('button', { name: 'Insert' }).click()
  await expect.poll(() => readFile('work.md')).toContain('x^{2}')
  expect(await readFile('work.md')).toContain('![[math.png|220]]')
  expect((await storedSettings()).formulaOcrMode).toBe('text')
  expect(await fs.readFile(path.join(workspace, 'math.png'))).toEqual(bytes)
  expect((await fs.readdir(workspace)).filter((name) => name.endsWith('.png'))).toEqual(['math.png'])
})

test('says how to install a model when the Python has none', async () => {
  await page.evaluate(() => window.stemma.settings.update({ formulaOcrEngine: 'pix2tex' }))
  await expect.poll(async () => (await storedSettings()).formulaOcrEngine).toBe('pix2tex')
  await command('ocr-open')
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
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

  await viewer.getByRole('button', { name: 'Read selection' }).click()
  const picker = viewer.locator('.pdf-region-picker')
  await expect(picker).toBeVisible()
  const text = (await viewer.locator('.textLayer span', { hasText: 'E = m c 2' }).first().boundingBox())!
  await page.mouse.move(text.x - 6, text.y - 6)
  await page.mouse.down()
  await page.mouse.move(text.x + text.width + 6, text.y + text.height + 6, { steps: 5 })
  await page.mouse.up()
  await expect(picker).toBeHidden()

  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  await expect(dialog.locator('.ocr-picture img')).toBeVisible()
  await expect(dialog.getByRole('textbox')).toHaveValue('x^{2}+ \\frac{a}{b}', { timeout: 30_000 })
  // The math goes into the note that was in front before the PDF.
  await expect(dialog).toContainText('hw1.md')
  // The box was drawn again sharply: wider than it was on the screen.
  const width = await dialog.locator('.ocr-picture img').evaluate((image) => (image as HTMLImageElement).naturalWidth)
  expect(width).toBeGreaterThan(text.width)

  const link = dialog.getByRole('checkbox', { name: 'Include source link on insert · formulas.pdf, page 1' })
  await expect(link).not.toBeChecked()
  await link.check()
  await dialog.getByRole('button', { name: 'Text and math', exact: true }).click()
  await expect(link).toBeChecked()
  await dialog.getByRole('button', { name: 'Copy', exact: true }).click()
  await expect.poll(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).replace(/\r\n/g, '\n'))).toBe('Given $x=3$, we have\n\n$$x^2=9$$')
  // Replacing the PDF crop with an unrelated image removes the source.
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'other.png', mimeType: 'image/png', buffer: await picture() })
  await expect(link).toHaveCount(0)
  await expect(dialog.getByRole('textbox')).toHaveValue(/Given/)
  await expect(dialog.getByRole('checkbox', { name: /Include source link/ })).toHaveCount(0)
})

test('reads the same picture as text and math and inserts edited Markdown without extra dollars', async () => {
  await fs.writeFile(path.join(workspace, 'mixed.md'), 'Work\n\n')
  await treeItem('mixed.md').click()
  await editor('mixed.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await command('ocr-open')
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  await dialog.locator('input[type="file"]').setInputFiles({ name: 'mixed.png', mimeType: 'image/png', buffer: await picture() })
  await expect(dialog.getByRole('textbox')).toHaveValue(/frac/, { timeout: 30_000 })
  await dialog.getByRole('button', { name: 'Text and math' }).click()
  const result = dialog.getByRole('textbox', { name: /Markdown/ })
  await expect(result).toHaveValue('Given $x=3$, we have\n\n$$x^2=9$$')
  await expect(dialog.locator('.ocr-preview .katex')).toHaveCount(2)
  await expect(dialog.locator('.ocr-preview .katex-display')).toHaveCount(1)
  const edited = '已知 $x=3$，则\n\n$$x^2=9$$'
  await result.fill(edited)
  await expect(dialog.locator('.ocr-preview')).toContainText('已知')
  await dialog.getByRole('button', { name: 'Copy' }).click()
  await expect.poll(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).replace(/\r\n/g, '\n'))).toBe(edited)
  await result.press(`${modifier}+Enter`)
  await expect.poll(() => readFile('mixed.md')).toBe('Work\n\n' + edited)
})

test('uses the selected formula reader for mixed paragraphs, including pix2tex with Pix2Text detection', async () => {
  const pix2tex = path.join(fakes, 'pix2tex')
  const pix2text = path.join(fakes, 'pix2text.py')
  await fs.mkdir(pix2tex)
  try {
    await fs.writeFile(path.join(pix2tex, '__init__.py'), '')
    await fs.writeFile(path.join(pix2tex, 'cli.py'), `
class LatexOCR:
    def __call__(self, image):
        return "y_" + image
`)
    await page.evaluate(() => window.stemma.settings.update({ formulaOcrEngine: 'pix2tex', formulaOcrMode: 'mixed' }))
    await command('ocr-open')
    const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
    await expect(dialog.getByRole('button', { name: 'Text and math' })).toHaveAttribute('aria-pressed', 'true')
    await dialog.locator('input[type="file"]').setInputFiles({ name: 'mixed.png', mimeType: 'image/png', buffer: await picture() })
    await expect(dialog.locator('.ocr-missing code')).toHaveText(/-m pip install pix2text$/, { timeout: 30_000 })
    await fs.writeFile(pix2text, `
class Crop:
    def __init__(self, number):
        self.number = number
    def convert(self, mode):
        assert mode == "RGB"
        return self.number
class LatexOCR:
    def recognize(self, images, batch_size):
        return [{"text": "x_" + image.number, "score": 0.8} for image in images]
class MathFormulaDetector:
    pass
class TextFormulaOCR:
    def __init__(self, *, mfd, latex_ocr):
        assert isinstance(mfd, MathFormulaDetector)
        self.latex_ocr = latex_ocr
    def recognize(self, path, return_text):
        assert return_text
        parts = self.latex_ocr.recognize([Crop("1"), Crop("2")], batch_size=1)
        return " and ".join("$" + part["text"] + "$" for part in parts)
`)
    await dialog.locator('.ocr-missing-actions button').first().click()
    await expect(dialog.getByRole('textbox')).toHaveValue('$y_1$ and $y_2$')
    // The result receives focus on the next frame. Close independently of keyboard focus.
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(dialog).toBeHidden()
    await command('settings')
    await page.getByRole('tab', { name: 'Math' }).click()
    const choice = page.getByRole('combobox', { name: 'Default recognition model' })
    await expect(choice).toHaveValue('pix2tex')
    await choice.selectOption('pix2text')
    await expect.poll(async () => (await storedSettings()).formulaOcrEngine).toBe('pix2text')
    await page.getByRole('button', { name: 'Try it…' }).click()
    await dialog.locator('input[type="file"]').setInputFiles({ name: 'mixed.png', mimeType: 'image/png', buffer: await picture() })
    await expect(dialog.getByRole('textbox')).toHaveValue('$x_1$ and $x_2$')
    // Automatic prefers Pix2Text for paragraphs and still starts with TexTeller for a formula.
    await page.evaluate(() => window.stemma.settings.update({ formulaOcrEngine: 'auto' }))
    await expect.poll(async () => (await storedSettings()).formulaOcrEngine).toBe('auto')
    await dialog.getByRole('button', { name: 'Math only' }).click()
    await expect(dialog.getByRole('textbox')).toHaveValue(/frac/)
    await dialog.getByRole('button', { name: 'Text and math' }).click()
    await expect(dialog.getByRole('textbox')).toHaveValue('$x_1$ and $x_2$')
  } finally {
    await fs.rm(pix2tex, { recursive: true, force: true })
    await fs.rm(pix2text, { force: true })
  }
})

test('reads printed text from a native PDF image even when its text layer and formula preference disagree', async () => {
  const rapid = path.join(fakes, 'rapidocr_onnxruntime.py')
  await fs.writeFile(rapid, String.raw`
class RapidOCR:
    def __init__(self, **options): pass
    def __call__(self, path):
        with open(path, "rb") as picture:
            assert picture.read(8) == b"\x89PNG\r\n\x1a\n"
        return [([[0,0],[20,0],[20,10],[0,10]], "样品 $5", .99)], None
`)
  try {
    await fs.writeFile(path.join(workspace, 'text.md'), 'Notes\n\n')
    await fs.writeFile(path.join(workspace, 'sheet.pdf'), pdf(['Do not extract this text']))
    await treeItem('text.md').click()
    await editor('text.md').locator('.cm-content').click()
    await page.keyboard.press(`${modifier}+End`)
    await treeItem('sheet.pdf').click({ modifiers: [modifier] })
    const viewer = page.locator('.pdf-panel[data-path="sheet.pdf"]')
    const span = viewer.locator('.textLayer span', { hasText: 'Do not extract' }).first()
    await expect(span).toBeVisible({ timeout: 10000 })
    await page.evaluate(() => window.stemma.settings.update({ formulaOcrEngine: 'pix2tex' }))
    await chooseFromNextMenu('Text only')
    await viewer.getByRole('button', { name: 'Choose mode for this selection' }).click()
    await expect(viewer.locator('.pdf-region-picker')).toBeVisible()
    const box = (await span.boundingBox())!
    await page.mouse.move(box.x - 4, box.y - 4)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width + 4, box.y + box.height + 4)
    await page.mouse.up()

    const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
    const result = dialog.getByRole('textbox', { name: /Plain text/ })
    await expect(result).toHaveValue('样品 $5', { timeout: 30000 })
    await expect(dialog).toContainText('RapidOCR')
    await expect(dialog.locator('.katex')).toHaveCount(0)
    await result.fill('Sample\n$5 + $2')
    const join = dialog.getByRole('checkbox', { name: /Join wrapped lines/ })
    await expect(join).toBeChecked()
    await expect(dialog.locator('.ocr-preview')).toHaveText('Sample $5 + $2')
    await join.uncheck()
    await dialog.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect.poll(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).replace(/\r\n/g, '\n'))).toBe('Sample\n$5 + $2')
    await join.check()
    await expect(result).toHaveValue('Sample\n$5 + $2')
    await dialog.getByRole('button', { name: 'Copy', exact: true }).click()
    await expect.poll(() => app.evaluate(({ clipboard }) => clipboard.readText())).toBe('Sample $5 + $2')
    await dialog.getByRole('button', { name: 'Insert', exact: true }).click()
    await expect.poll(() => readFile('text.md')).toBe('Notes\n\nSample \\$5 + \\$2')
  } finally {
    await fs.rm(rapid, { force: true })
  }
})

test('never falls back to a text reader when mixed recognition fails', async () => {
  const tex = path.join(fakes, 'texteller', '__init__.py')
  const pix = path.join(fakes, 'pix2text.py')
  const rapid = path.join(fakes, 'rapidocr_onnxruntime.py')
  const original = await fs.readFile(tex)
  try {
    for (const reader of [tex, pix]) await fs.writeFile(reader, 'raise RuntimeError("math reader failed")\n')
    await fs.writeFile(rapid, 'raise RuntimeError("text reader was tried")\n')
    const answer = await page.evaluate(
      bytes => window.stemma.formulas.recognize(Uint8Array.from(bytes), 'mixed'),
      [...await picture()]
    )
    expect(answer).toMatchObject({ ok: false, reason: 'failed', error: expect.stringContaining('math reader failed') })
  } finally {
    await fs.writeFile(tex, original)
    await fs.rm(pix, { force: true })
    await fs.rm(rapid, { force: true })
  }
})

test('inserts the captured PDF page link outside the formula in one edit', async () => {
  await fs.writeFile(path.join(workspace, 'citation.md'), 'Notes\n\n')
  await fs.writeFile(path.join(workspace, 'lab.pdf'), pdf(['First page', 'Second page']))
  await treeItem('citation.md').click()
  await editor('citation.md').locator('.cm-content').click()
  await page.keyboard.press(modifier + '+End')
  await treeItem('lab.pdf').click({ modifiers: [modifier] })
  const viewer = page.locator('.pdf-panel[data-path="lab.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('First page', { timeout: 10000 })
  const field = viewer.locator('.pdf-page-input')
  await field.fill('2')
  await field.press('Enter')
  const part = viewer.locator('.textLayer span', { hasText: 'Second page' }).first()
  await expect(part).toBeInViewport()
  await viewer.getByRole('button', { name: 'Read selection' }).click()
  const box = (await part.boundingBox())!
  await page.mouse.move(box.x - 4, box.y - 4)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width + 4, box.y + box.height + 4)
  await page.mouse.up()
  const dialog = page.getByRole('dialog', { name: 'Recognize text and math' })
  const link = dialog.getByRole('checkbox', { name: 'Include source link on insert · lab.pdf, page 2' })
  await expect(link).toBeVisible({ timeout: 30000 })
  await link.check()
  await dialog.getByRole('textbox').fill('x=2')
  await dialog.getByRole('button', { name: 'Insert' }).click()
  await expect.poll(() => readFile('citation.md')).toBe('Notes\n\n$$\nx=2\n$$\n[[lab.pdf#page=2]]')
})
