import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, treeItem, useWorkspace, workspace } from './harness'
import { pdf } from './pdfs'

useWorkspace()

const status = () => page.locator('.status-bar')
const prompt = () => page.locator('.command-prompt')

async function open(name: string, content: string | Buffer): Promise<void> {
  await fs.writeFile(path.join(workspace, name), content)
  await treeItem(name).click()
}

test('says what is selected, goes to a typed line, and shows line endings', async () => {
  await open('calc.py', 'a = 1\nb = 2\nc = a + b\nprint(c)\n')
  const view = editor('calc.py')
  await view.locator('.cm-line').first().click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Shift+End')
  await expect(status()).toContainText('Ln 1, Col 6(5 selected)')
  await page.keyboard.press('Shift+ArrowDown')
  await expect(status()).toContainText('(11 selected, 2 lines)')
  await expect(page.locator('.status-line-break')).toHaveText('LF')

  // A click on the position asks for a line, or line:column, to go to.
  await page.locator('.status-position').click()
  await expect(prompt()).toContainText('Go to Line')
  await page.keyboard.type('3:5')
  await page.keyboard.press('Enter')
  await expect(prompt()).toHaveCount(0)
  await expect(status()).toContainText('Ln 3, Col 5')
  await expect(page.locator('.status-position')).toHaveAttribute('title', /5 lines/)

  // A file from Windows says so.
  await open('windows.txt', 'one\r\ntwo\r\n')
  await expect(page.locator('.status-line-break')).toHaveText('CRLF')
})

test('shows several cursors, and the engine a LaTeX file is built with', async () => {
  await open('paper.tex', '\\documentclass{article}\n\\begin{document}\nHi\n\\end{document}\n')
  await expect(page.locator('.status-tex')).toHaveText('pdfLaTeX')
  const view = editor('paper.tex')
  await view.locator('.cm-line').first().click()
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowUp' : 'Control+Home')
  await page.keyboard.type('% !TeX program = xelatex')
  await page.keyboard.press('Escape')
  await page.keyboard.press('Enter')
  await expect(page.locator('.status-tex')).toHaveText('XeLaTeX')

  await open('part.tex', '% !TeX root = main.tex\n\\section{Part}\n')
  await expect(page.locator('.status-tex')).toHaveText('Main file: main.tex')

  await open('list.md', 'one\ntwo\nthree\n')
  await editor('list.md').locator('.cm-line').first().click()
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+Alt+ArrowDown' : 'Control+Alt+ArrowDown')
  await expect(page.locator('.status-cursors')).toHaveText('2 cursors')
})

const NOTEBOOK = {
  cells: [
    { cell_type: 'markdown', id: 'intro', metadata: {}, source: ['# Falling'] },
    { cell_type: 'code', execution_count: 7, id: 'old', metadata: {}, outputs: [], source: ['g = 9.8'] },
    { cell_type: 'code', execution_count: null, id: 'calc', metadata: {}, outputs: [], source: ['t = 2\n', 'g * t'] }
  ],
  metadata: { kernelspec: { display_name: 'Python 3 (ipykernel)', language: 'python', name: 'python3' } },
  nbformat: 4,
  nbformat_minor: 5
}

test('shows the cell of a notebook, how it is worked on, and the kernel', async () => {
  await open('falling.ipynb', JSON.stringify(NOTEBOOK))
  await expect(page.locator('.notebook-panel')).toBeVisible()
  await expect(page.locator('.status-nb-mode')).toHaveText('Command')
  await expect(page.locator('.status-nb-cell')).toHaveText('Cell 1 of 3Markdown')
  await expect(page.locator('.status-kernel')).toContainText('Python 3 (ipykernel)')
  await expect(page.locator('.status-kernel')).toContainText('Starts when a cell runs')

  // Typing in a cell: edit mode, with the cursor in it.
  await page.locator('.nb-cell[data-cell="calc"] .cm-line').nth(1).click()
  await page.keyboard.press('End')
  await expect(page.locator('.status-nb-mode')).toHaveText('Edit')
  await expect(page.locator('.status-nb-cell')).toHaveText('Cell 3 of 3Code')
  await expect(status()).toContainText('Ln 2, Col 6')
  await page.keyboard.press('Escape')
  await expect(page.locator('.status-nb-mode')).toHaveText('Command')
  await expect(status()).not.toContainText('Ln 2')

  // A click on the cell asks for one to go to.
  await page.locator('.status-nb-cell').click()
  await expect(prompt()).toContainText('Go to Cell')
  await page.keyboard.type('2')
  await page.keyboard.press('Enter')
  await expect(page.locator('.nb-cell[data-cell="old"]')).toHaveAttribute('data-selected', 'true')
  await expect(page.locator('.status-nb-cell')).toHaveText('Cell 2 of 3Code[7]')
})

test('shows the page and zoom of a PDF, and the size of a picture', async () => {
  await open('book.pdf', pdf(['One', 'Two', 'Three']))
  const viewer = page.locator('.pdf-panel[data-path="book.pdf"]')
  await expect(viewer.locator('.page')).toHaveCount(3)
  await expect(page.locator('.status-page')).toHaveText('Page 1 of 3')
  await expect(page.locator('.status-zoom')).toHaveText(/^Zoom: \d+%$/)
  await expect(page.locator('.status-kind')).toHaveText('PDF')
  await page.locator('.status-page').click()
  await page.keyboard.type('3')
  await page.keyboard.press('Enter')
  await expect(page.locator('.status-page')).toHaveText('Page 3 of 3')
  await expect(viewer.locator('.pdf-page-input')).toHaveValue('3')
  // The PDF has the keyboard again, for its own keys.
  await expect(viewer).toBeFocused()

  // A red picture, 40 by 20 pixels.
  await open(
    'graph.png',
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC', 'base64')
  )
  await expect(page.locator('.status-image-size')).toHaveText('40 × 20')
  await expect(page.locator('.status-kind')).toHaveText('Image')
})
