import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'
const savedImage = { 'image/svg+xml': '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="8"/>' }
const old = {
  cell_type: 'markdown', id: 'note', metadata: { tags: ['report'] },
  source: ['![old](attachment:plot.png)\n', '\n', 'Paste here '], attachments: { 'plot.png': savedImage }
}
const code = {
  cell_type: 'code', id: 'code', metadata: {}, source: ['print(7)'], execution_count: 2,
  outputs: [{ name: 'stdout', output_type: 'stream', text: ['7\n'] }]
}
const file = 'pictures.ipynb'
const note = () => page.locator('.nb-cell[data-cell="note"]')
const read = async () => JSON.parse(await fs.readFile(path.join(workspace, file), 'utf8'))

async function paste(name: string): Promise<void> {
  await page.evaluate(({ name, png }) => {
    const data = new DataTransfer()
    data.items.add(new File([Uint8Array.from(atob(png), (ch) => ch.charCodeAt(0))], name, { type: 'image/png' }))
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
  }, { name, png: PNG })
}

test('a pasted image travels with its Markdown cell through undo, split, merge and reopening', async () => {
  test.setTimeout(60_000)
  await fs.writeFile(path.join(workspace, file), JSON.stringify({ cells: [old, code], metadata: {}, nbformat: 4, nbformat_minor: 5 }))
  await treeItem(file).click()
  await note().getByText('Paste here').dblclick()
  await expect(note().locator('.cm-embed-image img')).toHaveJSProperty('naturalWidth', 16)
  await page.keyboard.press('End')
  await paste('plot.png')
  const added = { 'image/png': PNG }
  const all = { ...old.attachments, 'plot-2.png': added }
  await expect(note().locator('.cm-embed-image img').nth(1)).toHaveJSProperty('naturalWidth', 40)
  await expect.poll(async () => (await read()).cells[0].attachments).toEqual(all)
  await page.keyboard.press('Escape')
  await expect(note().locator('.nb-markdown img')).toHaveCount(2)
  await page.keyboard.press('Enter')
  await expect(note().locator('.cm-embed-image img')).toHaveCount(2)
  await page.keyboard.press(`${modifier}+z`)
  await expect.poll(async () => (await read()).cells).toEqual([old, code])
  // Redo inside CodeMirror follows the platform's text editing shortcut.
  await page.keyboard.press(process.platform === 'win32' ? 'Control+y' : `${modifier}+Shift+z`)
  await expect.poll(async () => (await read()).cells[0].attachments).toEqual(all)
  await page.keyboard.press('Home')
  await page.keyboard.press('Control+Shift+Minus')
  await expect.poll(async () => (await read()).cells.map((cell: typeof old) => cell.attachments))
    .toEqual([old.attachments, { 'plot-2.png': added }, undefined])
  // The newly split cell owns the editor. Select the rendered upper half to merge it.
  await expect(note().locator('.nb-markdown img')).toHaveCount(1)
  await note().locator('.nb-gutter').click()
  await expect(note()).toBeFocused()
  await page.keyboard.press('Shift+M')
  await expect.poll(async () => (await read()).cells).toEqual([
    { ...old, source: [...old.source.slice(0, 2), 'Paste here ![plot-2.png](attachment:plot-2.png)'], attachments: all },
    code
  ])
  await page.locator('.dv-tab', { hasText: file }).locator('.editor-tab-close').click()
  await expect(page.locator('.notebook-panel')).toHaveCount(0)
  await treeItem(file).click()
  await expect(note().locator('.nb-markdown img').nth(1)).toHaveJSProperty('naturalWidth', 40)
  await expect(page.locator('.nb-stream')).toHaveText('7')
  expect(await fs.readdir(workspace)).not.toContain('plot.png')
})

test('typing over a selection while a pasted image loads keeps the new text', async () => {
  const cell = { cell_type: 'markdown', id: 'note', metadata: {}, source: ['Placeholder'] }
  await fs.writeFile(path.join(workspace, file), JSON.stringify({ cells: [cell], metadata: {}, nbformat: 4, nbformat_minor: 5 }))
  await treeItem(file).click()
  await note().getByText('Placeholder').dblclick()
  const content = note().locator('.cm-content')
  await expect(content).toBeFocused()
  await page.keyboard.press(`${modifier}+a`)
  // Start the read only after the keystrokes, regardless of disk speed.
  const resume = await page.evaluateHandle(() => {
    const read = FileReader.prototype.readAsDataURL
    let start: () => void
    FileReader.prototype.readAsDataURL = function (file) {
      FileReader.prototype.readAsDataURL = read
      start = () => read.call(this, file)
    }
    return () => start()
  })
  await paste('plot.png')
  await page.keyboard.insertText('Cap')
  await expect(content).toHaveText('Cap')
  await resume.evaluate((start) => start())
  await resume.dispose()
  await expect(content.locator('.cm-embed-image img')).toHaveJSProperty('naturalWidth', 40)
  await page.keyboard.insertText('tion')
  await expect.poll(async () => (await read()).cells[0]).toEqual({
    ...cell, source: ['![plot.png](attachment:plot.png)Caption'], attachments: { 'plot.png': { 'image/png': PNG } }
  })
  await page.keyboard.press(`${modifier}+z`)
  await page.keyboard.press(`${modifier}+z`)
  await expect.poll(async () => (await read()).cells[0]).toEqual({ ...cell, source: ['Cap'] })
})

test('pastes a screenshot in a table and keeps new drawing boards as workspace files', async () => {
  test.setTimeout(60_000)
  const cell = { cell_type: 'markdown', id: 'note', metadata: {}, source: '| Plot |\n| --- |\n| here |\n\nDrawing' }
  await fs.writeFile(path.join(workspace, file), JSON.stringify({ cells: [cell], metadata: {}, nbformat: 4, nbformat_minor: 5 }))
  await treeItem(file).click()
  await note().locator('.nb-markdown td').click()
  await expect(note().locator('.cm-table-cell-active .cm-content')).toBeFocused()
  await paste('image.png')
  await expect.poll(async () => Object.keys((await read()).cells[0].attachments ?? {})).toEqual([expect.stringMatching(/^Pasted-image-\d{14}\.png$/)])
  await page.keyboard.press('Escape')
  await expect(note().locator('.cm-table-preview td img')).toHaveJSProperty('naturalWidth', 40)
  await page.keyboard.press('Escape')
  await expect(note().locator('.nb-markdown td img')).toHaveJSProperty('naturalWidth', 40)
  await note().getByText('Drawing').dblclick()
  await page.keyboard.press('End')
  await chooseFromNextMenu('New Drawing…    ![[….excalidraw]]')
  await page.locator('.notebook-panel .format-bar').getByRole('button', { name: 'Insert', exact: true }).click()
  await expect.poll(async () => (await read()).cells[0].source.join(''), { timeout: 10_000 }).toMatch(/!\[\[Drawing \d{14}\.excalidraw\]\]/)
  expect(await fs.readdir(workspace)).toContainEqual(expect.stringMatching(/^Drawing \d{14}\.excalidraw$/))
  expect(Object.keys((await read()).cells[0].attachments)).toHaveLength(1)
})
