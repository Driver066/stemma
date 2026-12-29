import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A red picture, 40 by 20 pixels. */
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

async function write(relPath: string, content: string | Buffer): Promise<void> {
  await fs.mkdir(path.dirname(path.join(workspace, relPath)), { recursive: true })
  await fs.writeFile(path.join(workspace, relPath), content)
}

async function open(file: string): Promise<void> {
  await treeItem(path.basename(file)).click()
  await expect(editor(file).locator('.cm-content')).toBeVisible()
}

/** The width at which each picture in the note is shown, once it has loaded. */
async function shownWidths(file: string): Promise<number[]> {
  return editor(file)
    .locator('.cm-embed-image img')
    .evaluateAll((images) => images.map((image) => ((image as HTMLImageElement).complete ? (image as HTMLImageElement).naturalWidth && Math.round(image.getBoundingClientRect().width) : -1)))
}

test('shows embedded pictures in the note, in place of their source', async () => {
  await write('attachments/graph.png', Buffer.from(PNG, 'base64'))
  await write('Index.md', 'A graph: ![[graph.png]]\n\nSmaller: ![[graph.png|20]]\n\nMarkdown: ![a graph](attachments/graph.png)\n\nEnd\n')
  await open('Index.md')
  const index = editor('Index.md')
  await index.locator('.cm-line').last().click()

  await expect.poll(() => shownWidths('Index.md')).toEqual([40, 20, 40])
  await expect(index.locator('.cm-line').first()).toHaveText('A graph: ')

  // Moving into and out of the source keeps the loaded picture.
  const picture = await index.locator('.cm-embed-image img').first().elementHandle()
  await index.locator('.cm-line').first().click({ position: { x: 5, y: 5 } })
  await page.keyboard.press('End')
  await expect(index.locator('.cm-line').first()).toContainText('![[graph.png]]')
  await expect(index.locator('.cm-embed-image-below')).toHaveCount(1)
  expect(await picture.evaluate((image) => image.closest('.cm-embed-image-below')?.isConnected)).toBe(true)
  await index.getByText('End', { exact: true }).click()
  await expect(index.locator('.cm-embed-image-below')).toHaveCount(0)
  expect(await picture.evaluate((image) => image.isConnected)).toBe(true)
})

test('keeps the line being edited in place while embedded pictures refresh', async () => {
  const graph = (width: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${width / 2}"/>`
  await write('graph.svg', graph(40))
  await write('Index.md', 'Intro\n\n![[graph.svg|240]]\n\n![graph|300](graph.svg)\n\nEditing')
  await open('Index.md')
  const note = editor('Index.md')
  await expect.poll(() => shownWidths('Index.md')).toEqual([240, 300])
  await note.getByText('Editing').click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' here')

  // Measure during the refresh. Once both pictures have loaded, the text
  // is back where it started even if their lines collapsed in between.
  const measurements = await note.locator('.cm-content').evaluateHandle((content) => {
    const top = () => content.lastElementChild!.getBoundingClientRect().top
    const start = top()
    let shift = 0
    const observer = new MutationObserver(() => {
      shift = Math.max(shift, Math.abs(top() - start))
    })
    observer.observe(content, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] })
    return () => {
      observer.disconnect()
      return shift
    }
  })
  await write('graph.svg', graph(80))
  await expect.poll(() => note.locator('.cm-embed-image img').evaluateAll((images) =>
    images.map((image) => (image as HTMLImageElement).naturalWidth)
  )).toEqual([80, 80])
  expect(await measurements.evaluate((stop) => stop())).toBeLessThan(1)
})

test('saves a pasted picture in the attachment folder and links it', async () => {
  await write('.obsidian/app.json', JSON.stringify({ attachmentFolderPath: './assets' }))
  await write('notes/Paste.md', 'Before\n')
  await treeItem('notes').click()
  await open('notes/Paste.md')
  await editor('notes/Paste.md').locator('.cm-line').last().click()

  await page.evaluate(async (png) => {
    const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], 'image.png', { type: 'image/png' }))
    document.querySelector('.editor-panel[data-path="notes/Paste.md"] .cm-content')!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    )
  }, PNG)

  await expect.poll(() => readFile('notes/Paste.md'), { timeout: 8000 }).toMatch(/^Before\n!\[\[Pasted image \d{14}\.png\]\]$/)
  const name = (await readFile('notes/Paste.md'))!.match(/Pasted image \d{14}\.png/)![0]
  const saved = await fs.readFile(path.join(workspace, 'notes', 'assets', name))
  expect(saved.equals(Buffer.from(PNG, 'base64'))).toBe(true)
  await expect.poll(() => shownWidths('notes/Paste.md')).toEqual([40])
})

test('a picture dragged from the tree opens in its viewer and can be moved beside a note', async () => {
  await write('graph.png', Buffer.from(PNG, 'base64'))
  await open('README.md')
  const note = editor('README.md')
  await treeItem('graph.png').dragTo(note.locator('.cm-content'))
  const picture = page.locator('.image-panel[data-path="graph.png"]')
  await expect(picture).toBeVisible()
  await page.locator('.dv-tab', { hasText: 'README.md' }).click()
  const box = (await note.boundingBox())!
  await treeItem('graph.png').dragTo(note, { targetPosition: { x: box.width - 8, y: box.height / 2 } })
  await expect(picture).toBeVisible()
  await expect(note).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(2)
  expect(await readFile('README.md')).toBe('Coursework\n')
})

test('copies a dropped file into the vault and links it', async () => {
  await write('Drop.md', 'Here: \n')
  await open('Drop.md')
  const line = editor('Drop.md').locator('.cm-line').first()
  const box = (await line.boundingBox())!

  await page.evaluate(
    async ({ png, x, y }) => {
      const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0))
      const data = new DataTransfer()
      data.items.add(new File([bytes], 'plot#1.png', { type: 'image/png' }))
      const target = document.querySelector('.editor-panel[data-path="Drop.md"] .cm-content')!
      for (const type of ['dragover', 'drop']) {
        target.dispatchEvent(new DragEvent(type, { dataTransfer: data, clientX: x, clientY: y, bubbles: true, cancelable: true }))
      }
    },
    { png: PNG, x: box.x + box.width - 4, y: box.y + box.height / 2 }
  )

  await expect.poll(() => readFile('Drop.md'), { timeout: 8000 }).toBe('Here: ![[plot-1.png]]\n')
  expect(await readFile('plot-1.png')).not.toBeNull()
})

test('shows a picture from the web at the width written with it', async () => {
  const url = 'https://pictures.example.com/fig/shell_command_syntax.png'
  await page.route(url, (route) => route.fulfill({ contentType: 'image/png', body: Buffer.from(PNG, 'base64') }))
  await write('Web.md', `![General syntax of a shell command|30](${url})\n\nEnd\n`)
  await open('Web.md')
  await editor('Web.md').locator('.cm-line').last().click()
  await expect.poll(() => shownWidths('Web.md')).toEqual([30])
  await expect(editor('Web.md').locator('.cm-embed-image img')).toHaveAttribute('alt', 'General syntax of a shell command')
})

test('leaves a time such as 10:56:06 as plain text', async () => {
  await write('Times.md', '10:56:06 的照片；新的出现在 11:02:39 的照片中。\n')
  await open('Times.md')
  const line = editor('Times.md').locator('.cm-line').first()
  await expect(line).toHaveText('10:56:06 的照片；新的出现在 11:02:39 的照片中。')
  // Plain text has no span of its own for a highlighting style.
  expect(await line.locator('span').count()).toBe(0)
})

test('crops, turns and scans one occurrence, preserving its caption and undoing just the link', async () => {
  const bytes = Buffer.from(PNG, 'base64')
  await write('.obsidian/app.json', JSON.stringify({ attachmentFolderPath: './my assets' }))
  await write('graph.png', bytes)
  await write('my assets/graph-edited.png', bytes)
  const first = 'Before\n\n![[graph.png|100]]\n\n'
  const original = first + '![Chart|120](graph.png "Figure")\n\nEnd\n'
  await write('Lab.md', original)
  await open('Lab.md')
  const note = editor('Lab.md')
  await note.locator('.cm-line').last().click()
  await chooseFromNextMenu('Edit Image…')
  await note.locator('.cm-embed-image img').last().click({ button: 'right' })
  const dialog = page.getByRole('dialog', { name: 'Edit image' })
  const area = dialog.locator('.image-edit-source')
  await expect(area).toBeVisible()
  const save = dialog.getByRole('button', { name: 'Save copy and replace here' })
  await expect(save).toBeDisabled()
  const box = (await area.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.75, box.y + box.height * 0.8, { steps: 4 })
  await page.mouse.up()
  await expect(dialog.locator('output')).toHaveText('20 × 12 px')
  await dialog.getByRole('button', { name: 'Turn right' }).click()
  await expect(dialog.locator('output')).toHaveText('12 × 20 px')
  await dialog.getByRole('checkbox', { name: 'Scan look' }).check()
  await save.click()
  await expect(dialog).toBeHidden()
  await expect.poll(() => readFile('Lab.md')).toBe(first + '![Chart|120](my%20assets/graph-edited%201.png "Figure")\n\nEnd\n')
  await expect.poll(() => shownWidths('Lab.md')).toEqual([100, 120])
  const copy = await fs.readFile(path.join(workspace, 'my assets/graph-edited 1.png'))
  expect([copy.readUInt32BE(16), copy.readUInt32BE(20)]).toEqual([12, 20])
  const [r, g, b] = await page.evaluate(async (encoded) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + encoded
    await img.decode()
    const ctx = document.createElement('canvas').getContext('2d')!
    ctx.drawImage(img, 0, 0)
    return Array.from(ctx.getImageData(5, 5, 1, 1).data)
  }, copy.toString('base64'))
  expect([r, g]).toEqual([g, b])
  expect(await fs.readFile(path.join(workspace, 'graph.png'))).toEqual(bytes)
  expect(await fs.readFile(path.join(workspace, 'my assets/graph-edited.png'))).toEqual(bytes)
  await page.keyboard.press(modifier + '+z')
  await expect.poll(() => readFile('Lab.md')).toBe(original)
  expect(await fs.readFile(path.join(workspace, 'my assets/graph-edited 1.png'))).toEqual(copy)
})

test('edits a wiki image with the keyboard, cancels cleanly and keeps the wiki width', async () => {
  const source = 'Original\n\n![[graph.png|160]]\n\nLast\n'
  await write('graph.png', Buffer.from(PNG, 'base64'))
  await write('Wiki.md', source)
  await open('Wiki.md')
  const dialog = page.getByRole('dialog', { name: 'Edit image' })
  for (const cancel of [true, false]) {
    await chooseFromNextMenu('Edit Image…')
    await editor('Wiki.md').locator('.cm-embed-image img').click({ button: 'right' })
    await dialog.locator('.image-edit-source').press('Shift+ArrowLeft')
    await expect(dialog.locator('output')).toHaveText('39 × 20 px')
    if (cancel) {
      await page.keyboard.press('Escape')
      await expect(dialog).toBeHidden()
      expect(await readFile('Wiki.md')).toBe(source)
      expect(await readFile('graph-edited.png')).toBeNull()
    } else {
      await dialog.getByRole('button', { name: 'Save copy and replace here' }).click()
      await expect.poll(() => readFile('Wiki.md')).toBe(source.replace('graph.png', 'graph-edited.png'))
    }
  }
})

test('does not apply a pending crop to a reloaded note', async () => {
  await write('graph.png', Buffer.from(PNG, 'base64'))
  await write('Reload.md', 'Picture\n\n![[graph.png]]\n')
  await open('Reload.md')
  const note = editor('Reload.md')
  await chooseFromNextMenu('Edit Image…')
  await note.locator('.cm-embed-image img').click({ button: 'right' })
  const dialog = page.getByRole('dialog', { name: 'Edit image' })
  await dialog.getByRole('button', { name: 'Turn left' }).click()
  const replacement = 'New paragraph\n\n![[graph.png]]\n'
  await write('Reload.md', replacement)
  await expect(note.locator('.cm-content')).toContainText('New paragraph')
  await dialog.getByRole('button', { name: 'Save copy and replace here' }).click()
  await expect(dialog.getByRole('alert')).toContainText('The note changed')
  expect(await readFile('Reload.md')).toBe(replacement)
  expect(await readFile('graph-edited.png')).toBeNull()
})

test('resizes a picture with the handle at its corner, writing the width into its source', async () => {
  await write('attachments/graph.png', Buffer.from(PNG, 'base64'))
  await write('Sizes.md', 'Wiki: ![[graph.png|40]]\n\nMarkdown: ![a graph](attachments/graph.png)\n\nEnd\n')
  await open('Sizes.md')
  const note = editor('Sizes.md')
  await note.locator('.cm-line').last().click()
  await expect.poll(() => shownWidths('Sizes.md')).toEqual([40, 40])

  const drag = async (index: number, by: number): Promise<void> => {
    const frame = note.locator('.cm-image-frame').nth(index)
    await frame.hover()
    const handle = frame.locator('.cm-image-resize')
    await expect(handle).toBeVisible()
    const box = (await handle.boundingBox())!
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width / 2 + by / 2, box.y + box.height / 2, { steps: 3 })
    await page.mouse.move(box.x + box.width / 2 + by, box.y + box.height / 2, { steps: 3 })
    await expect(note.locator('.cm-image-size')).toHaveText(/^\d+ px$/)
    await page.mouse.up()
  }

  await drag(0, 60)
  await expect.poll(() => readFile('Sizes.md')).toContain('![[graph.png|100]]')
  await drag(1, 30)
  await expect.poll(() => readFile('Sizes.md')).toContain('![a graph|70](attachments/graph.png)')
  await expect.poll(() => shownWidths('Sizes.md')).toEqual([100, 70])
  // The source stays hidden: the cursor did not move into it.
  await expect(note.locator('.cm-line').first()).toHaveText('Wiki: ')
  await page.keyboard.press(`${modifier}+Shift+Backspace`)
  await expect(note.locator('.cm-edit-destination')).toContainText('Markdown:')
  await page.keyboard.press(`${modifier}+Shift+Backspace`)
  await expect(note.locator('.cm-edit-destination')).toContainText('Wiki:')
})
