import { expect, test } from '@playwright/test'
import { PDFDocument } from 'pdf-lib'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, page, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

async function menuCommand(command: string): Promise<void> {
  await app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('menu:command', name)
  }, command)
}

/** Makes the next save dialog answer with `file`, since native dialogs cannot be clicked from a test. */
async function saveNextAs(file: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async () => {
      dialog.showSaveDialog = original
      return { canceled: false, filePath: chosen }
    }) as typeof dialog.showSaveDialog
  }, file)
}

/** Makes the next folder dialog answer with `folder`. */
async function chooseFolderNext(folder: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showOpenDialog
    dialog.showOpenDialog = (async () => {
      dialog.showOpenDialog = original
      return { canceled: false, filePaths: [chosen] }
    }) as typeof dialog.showOpenDialog
  }, folder)
}

/** The text on each page of a PDF the test wrote, read back. */
async function pageTexts(file: string): Promise<string[]> {
  const document = await PDFDocument.load(await fs.readFile(file))
  const texts: string[] = []
  for (const each of document.getPages()) {
    const contents = each.node.Contents()
    const raw = contents ? document.context.lookup(contents)?.toString() : ''
    texts.push(/\((.*?)\) Tj/.exec(raw ?? '')?.[1] ?? '')
  }
  return texts
}

const toolbox = () => page.locator('.pdf-toolbox')
const card = (number: number) => toolbox().getByRole('option', { name: `Page ${number}`, exact: true })

test('reorders, turns, deletes and adds pages of a PDF, then saves it', async () => {
  await fs.writeFile(path.join(workspace, 'hw.pdf'), pdf(['one', 'two', 'three', 'four']))
  await treeItem('hw.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="hw.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('one', { timeout: 15000 })
  await viewer.getByRole('button', { name: 'Edit pages' }).click()

  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(4, { timeout: 15000 })
  await expect(toolbox().locator('.pdf-toolbox-status')).toHaveText('4 pages')
  await expect(page.locator('.dv-tab', { hasText: 'PDF toolbox · hw.pdf' })).toBeVisible()

  // Page 4 dragged before page 1.
  await card(4).dragTo(card(1), { targetPosition: { x: 5, y: 60 } })
  // Page 2 (now "one") turned right; page 3 ("two") deleted.
  await card(2).click()
  await toolbox().getByRole('button', { name: 'Turn right' }).click()
  await card(3).click()
  await page.keyboard.press('Delete')
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(3)
  // A blank page after the last one, then undone and done again.
  await card(3).click()
  await toolbox().getByRole('button', { name: 'Blank page' }).click()
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(4)
  await toolbox().getByRole('button', { name: 'Undo' }).click()
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(3)
  await toolbox().getByRole('button', { name: 'Blank page' }).click()
  await expect(toolbox().locator('.pdf-toolbox-status')).toHaveText('4 pages, 1 chosen')

  const target = path.join(workspace, 'hw-edited.pdf')
  await saveNextAs(target)
  await toolbox().getByRole('button', { name: 'Save as PDF…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Saved hw-edited.pdf.', { timeout: 15000 })
  expect(await pageTexts(target)).toEqual(['four', 'one', 'three', ''])
  const out = await PDFDocument.load(await fs.readFile(target))
  expect(out.getPages().map((each) => each.getRotation().angle)).toEqual([0, 90, 0, 0])
  // The original is as it was.
  expect(await pageTexts(path.join(workspace, 'hw.pdf'))).toEqual(['one', 'two', 'three', 'four'])
})

test('merges a PDF and a picture and splits them into files', async () => {
  await fs.writeFile(path.join(workspace, 'a.pdf'), pdf(['a1', 'a2', 'a3']))
  await fs.writeFile(path.join(workspace, 'photo.png'), Buffer.from(PNG, 'base64'))
  await menuCommand('open-pdf-tools')
  await expect(toolbox().locator('.pdf-toolbox-empty')).toBeVisible()

  // Dragged in from the file tree, the picture before the PDF's pages.
  await treeItem('a.pdf').dragTo(toolbox().locator('.pdf-toolbox-pages'))
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(3, { timeout: 15000 })
  await treeItem('photo.png').dragTo(card(1), { targetPosition: { x: 5, y: 60 } })
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(4, { timeout: 15000 })
  await expect(card(1).locator('.pdf-toolbox-source')).toHaveText('photo.png')
  // Pictures go on Letter by default; the choice shows once there is a picture.
  await expect(toolbox().locator('select[name="paper"]')).toHaveValue('letter')

  await toolbox().getByRole('button', { name: 'Split…' }).click()
  await toolbox().getByLabel('Ranges').check()
  await toolbox().locator('input[name="ranges"]').fill('1-2, 9')
  await expect(toolbox().locator('.pdf-toolbox-split')).toContainText('Ranges are like')
  await toolbox().locator('input[name="ranges"]').fill('1-2, 3-')
  await expect(toolbox().locator('.pdf-toolbox-split')).toContainText('Makes 2 files')
  const folder = path.join(workspace, 'parts')
  await fs.mkdir(folder)
  await fs.writeFile(path.join(folder, 'Split 1-2.pdf'), 'taken')
  await answer(0, 1)
  await chooseFolderNext(folder)
  await toolbox().getByRole('button', { name: 'Split and save…' }).click()
  await expect.poll(() => app.evaluate(() => (globalThis as { toolboxAsked?: string[] }).toolboxAsked?.length)).toBe(1)
  expect(await fs.readdir(folder)).toEqual(['Split 1-2.pdf'])
  await chooseFolderNext(folder)
  await toolbox().getByRole('button', { name: 'Split and save…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Saved 2 files.', { timeout: 15000 })
  // A name that is taken gets a number; nothing is replaced.
  expect(await fs.readFile(path.join(folder, 'Split 1-2.pdf'), 'utf8')).toBe('taken')
  const first = await PDFDocument.load(await fs.readFile(path.join(folder, 'Split 1-2 (2).pdf')))
  expect(first.getTitle()).toBe('Split 1-2 (2)')
  expect(first.getPages().map((each) => [Math.round(each.getWidth()), Math.round(each.getHeight())])).toEqual([
    [792, 612],
    [612, 792]
  ])
  expect(await pageTexts(path.join(folder, 'Split 3-4.pdf'))).toEqual(['a2', 'a3'])
})

/** Answers the next questions with these buttons, in order; then with the first. `asked` gives the messages. */
async function answer(...responses: number[]): Promise<void> {
  await app.evaluate(({ dialog }, answers) => {
    const asked: string[] = []
    ;(globalThis as { toolboxAsked?: string[] }).toolboxAsked = asked
    dialog.showMessageBox = (async (...args: unknown[]) => {
      const options = args[args.length - 1] as { message: string }
      asked.push(options.message)
      return { response: answers.shift() ?? 0, checkboxChecked: false }
    }) as typeof dialog.showMessageBox
  }, responses)
}

test('asks before closing a toolbox whose pages are not saved', async () => {
  await fs.writeFile(path.join(workspace, 'hw.pdf'), pdf(['one', 'two']))
  await treeItem('hw.pdf').click()
  await page.locator('.pdf-panel[data-path="hw.pdf"]').getByRole('button', { name: 'Edit pages' }).click()
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(2, { timeout: 15000 })
  const tab = page.locator('.dv-tab', { hasText: 'PDF toolbox' })
  await answer(0, 1)

  // Opened and not changed: it closes without asking.
  await tab.locator('.editor-tab-close').click()
  await expect(tab).toHaveCount(0)
  expect(await app.evaluate(() => (globalThis as { toolboxAsked?: string[] }).toolboxAsked)).toEqual([])

  await page.locator('.pdf-panel[data-path="hw.pdf"]').getByRole('button', { name: 'Edit pages' }).click()
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(2, { timeout: 15000 })
  await card(1).click()
  await page.keyboard.press('Delete')
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(1)
  // Cancelled, the tab stays; told to throw the pages away, it closes.
  await tab.locator('.editor-tab-close').click()
  await expect.poll(() => app.evaluate(() => (globalThis as { toolboxAsked?: string[] }).toolboxAsked?.length)).toBe(1)
  await expect(tab).toHaveCount(1)
  await tab.locator('.editor-tab-close').click()
  await expect(tab).toHaveCount(0)
  expect(await app.evaluate(() => (globalThis as { toolboxAsked?: string[] }).toolboxAsked)).toEqual([
    'The PDF toolbox has pages that are not saved.',
    'The PDF toolbox has pages that are not saved.'
  ])
})

test('takes in the marks just made on a PDF', async () => {
  await fs.writeFile(path.join(workspace, 'marked.pdf'), pdf(['one']))
  await treeItem('marked.pdf').click()
  const viewer = page.locator('.pdf-panel[data-path="marked.pdf"]')
  await expect(viewer.locator('.textLayer').first()).toContainText('one', { timeout: 15000 })
  await viewer.getByRole('button', { name: 'Pen' }).click()
  const layer = viewer.locator('.annotationEditorLayer').first()
  const box = await layer.boundingBox()
  if (!box) throw new Error('no page')
  await page.mouse.move(box.x + 100, box.y + 100)
  await page.mouse.down()
  await page.mouse.move(box.x + 160, box.y + 140, { steps: 6 })
  await page.mouse.up()
  // At once, before the marks would be saved by themselves.
  await viewer.getByRole('button', { name: 'Edit pages' }).click()
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(1, { timeout: 15000 })
  const target = path.join(workspace, 'copy.pdf')
  await saveNextAs(target)
  await toolbox().getByRole('button', { name: 'Save as PDF…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Saved copy.pdf.', { timeout: 15000 })
  const copy = await PDFDocument.load(await fs.readFile(target))
  expect(copy.getPage(0).node.Annots()?.size() ?? 0).toBeGreaterThan(0)
})

test('previews, validates and saves names tied to page groups', async () => {
  await toolboxFromPdf()
  const ranges = toolbox().locator('input[name="ranges"]')
  await ranges.fill('1-2, 3')
  const inputs = toolbox().locator('.split-row input')
  await inputs.first().fill('Intro.pdf')
  await inputs.first().press('Enter')
  await expect(inputs.last()).toBeFocused()
  await inputs.last().fill('inTro')
  const save = toolbox().getByRole('button', { name: 'Split and save…' })
  await expect(save).toBeDisabled()
  await toolbox().getByRole('button', { name: 'Number duplicates' }).click()
  await expect(inputs.last()).toHaveValue('inTro (2)')
  await ranges.fill('3, 1-')
  await expect(inputs.first()).toHaveValue('inTro (2)')
  await ranges.fill('1-2, 3')
  await expect(inputs.first()).toHaveValue('Intro')
  await toolbox().getByRole('button', { name: 'Preview pages 1-2' }).click()
  await toolbox().getByRole('button', { name: 'Next page' }).click()
  await expect(toolbox().getByRole('dialog')).toContainText('Page 2')
  await page.keyboard.press('Escape')
  await inputs.last().fill('a/b')
  await expect(save).toBeDisabled()
  await inputs.last().fill('Appendix')
  const close = page.locator('.dv-tab', { hasText: 'PDF toolbox' }).locator('.editor-tab-close')
  await answer(0)
  await close.click()
  await expect.poll(() => app.evaluate(() => (globalThis as { toolboxAsked?: string[] }).toolboxAsked?.length)).toBe(1)
  await expect(inputs.last()).toHaveValue('Appendix')
  await chooseFolderNext(workspace)
  await save.click()
  await expect(page.locator('.app-toast')).toHaveText('Saved 2 files.', { timeout: 15000 })
  const first = path.join(workspace, 'Intro.pdf')
  expect(await pageTexts(first)).toEqual(['one', 'two'])
  expect((await PDFDocument.load(await fs.readFile(first))).getTitle()).toBe('Intro')
  expect(await pageTexts(path.join(workspace, 'Appendix.pdf'))).toEqual(['three'])
  await close.click()
  await expect(close).toHaveCount(0)
})

async function toolboxFromPdf(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'notes.pdf'), pdf(['one', 'two', 'three']))
  await treeItem('notes.pdf').click()
  await page.locator('.pdf-panel[data-path="notes.pdf"]').getByRole('button', { name: 'Edit pages' }).click()
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(3, { timeout: 15000 })
  await toolbox().getByRole('button', { name: 'Split…' }).click()
}

test('applies numbering around manual edits and pastes one name per line', async () => {
  await toolboxFromPdf()
  const inputs = toolbox().locator('.split-row input')
  await inputs.first().fill('Introduction')
  await toolbox().getByRole('button', { name: 'Naming rule' }).click()
  await toolbox().getByRole('combobox', { name: 'Naming rule' }).selectOption('prefixNumber')
  await toolbox().getByLabel('Prefix', { exact: true }).fill('Chapter')
  await toolbox().getByLabel('Start at').fill('9')
  await toolbox().getByLabel('Min. digits').fill('3')
  await toolbox().getByLabel('Separator').fill('-')
  await toolbox().getByRole('button', { name: 'Apply' }).click()
  await expect(inputs.first()).toHaveValue('Introduction')
  await expect(inputs.nth(1)).toHaveValue('Chapter-010')
  await toolbox().getByRole('button', { name: 'Paste names' }).click()
  const dialog = toolbox().getByRole('dialog')
  const text = dialog.getByRole('textbox')
  await text.fill('one\ntwo\nthree\nfour')
  await expect(dialog.getByRole('button', { name: 'Apply' })).toBeDisabled()
  await text.fill('Intro.pdf\n\nAppendix\n')
  await expect(dialog).toContainText('2 names for 3 files')
  await dialog.getByRole('button', { name: 'Apply' }).click()
  await expect(inputs.first()).toHaveValue('Intro')
  await expect(inputs.nth(1)).toHaveValue('Chapter-010')
  await expect(inputs.last()).toHaveValue('Appendix')
  await toolbox().getByRole('button', { name: 'Reset names' }).click()
  await expect(inputs.first()).toHaveValue('notes 1')
})

test('offers local PDF names by source page and applies only checked suggestions', async () => {
  const file = path.join(workspace, 'book.pdf')
  await fs.writeFile(file, pdf(['Cover', 'Heading', 'Details', 'End'], [], [
    { title: 'First: chapter', page: 1 }, { title: 'Last', page: 3 }
  ]))
  await menuCommand('open-pdf-tools')
  await toolbox().getByTestId('pdf-toolbox-picker').setInputFiles(file)
  await expect(toolbox().locator('.pdf-toolbox-page')).toHaveCount(4, { timeout: 15000 })
  await toolbox().getByRole('button', { name: 'Split…' }).click()
  await toolbox().locator('input[name="ranges"]').fill('3, 1, 2, 4')
  const inputs = toolbox().locator('.split-row input')
  await inputs.nth(1).fill('My cover')
  await toolbox().getByRole('button', { name: 'Suggest from PDF' }).click()
  const dialog = toolbox().getByRole('dialog')
  await expect(dialog).toContainText('First chapter.pdf')
  await expect(dialog).toContainText('Details.pdf')
  await expect(dialog.getByRole('checkbox').nth(1)).toBeDisabled()
  await dialog.getByRole('checkbox').last().uncheck()
  await dialog.getByRole('button', { name: 'Apply selected (2)' }).click()
  await expect(inputs.nth(0)).toHaveValue('Details')
  await expect(inputs.nth(1)).toHaveValue('My cover')
  await expect(inputs.nth(2)).toHaveValue('First chapter')
  await expect(inputs.nth(3)).toHaveValue('book 4')
  await chooseFolderNext(workspace)
  await toolbox().getByRole('button', { name: 'Split and save…' }).click()
  await expect(page.locator('.app-toast')).toHaveText('Saved 4 files.', { timeout: 15000 })
  expect(await pageTexts(path.join(workspace, 'First chapter.pdf'))).toEqual(['Heading'])
  expect(await pageTexts(path.join(workspace, 'My cover.pdf'))).toEqual(['Cover'])
})

test('removing a saved manual name needs confirmation until saved again', async () => {
  await toolboxFromPdf()
  const first = toolbox().locator('.split-row input').first()
  await first.fill('Custom')
  const save = toolbox().getByRole('button', { name: 'Split and save…' })
  await chooseFolderNext(workspace)
  await save.click()
  await expect(save).toHaveCount(0)
  await toolbox().getByRole('button', { name: 'Split…' }).click()
  await toolbox().getByRole('button', { name: 'Naming rule' }).click()
  await toolbox().getByLabel('Keep manual names').uncheck()
  await toolbox().getByRole('button', { name: 'Apply' }).click()
  await expect(first).toHaveValue('notes 1')
  const close = page.locator('.dv-tab', { hasText: 'PDF toolbox' }).locator('.editor-tab-close')
  await answer(0)
  await close.click()
  await expect.poll(() => app.evaluate(() => (globalThis as { toolboxAsked?: string[] }).toolboxAsked?.length)).toBe(1)
  await chooseFolderNext(path.join(workspace, 'notes'))
  await save.click()
  await expect(save).toHaveCount(0)
  await close.click()
  await expect(close).toHaveCount(0)
})
