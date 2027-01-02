import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import type { Locator } from '@playwright/test'
import { app, chooseFromNextMenu, editor, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** A native menu as a test sees it: each item's label, and those of its submenu. */
interface Shown {
  label: string
  checked?: boolean
  enabled: boolean
  items?: Shown[]
}

/**
 * Right-clicks `target` and returns the menu that comes up. With `choose`,
 * the item at that path of labels is clicked, such as ['Paragraph', 'Heading 1'];
 * without, the menu is closed.
 */
async function rightClick(target: Locator, choose: string[] = [], position?: { x: number; y: number }): Promise<Shown[]> {
  await app.evaluate(({ Menu }, path) => {
    const original = Menu.prototype.popup
    const describe = (menu: Electron.Menu): unknown[] =>
      menu.items
        .filter((item) => item.type !== 'separator')
        .map((item) => ({
          label: item.label,
          enabled: item.enabled,
          ...(item.type === 'checkbox' || item.type === 'radio' ? { checked: item.checked } : {}),
          ...(item.submenu ? { items: describe(item.submenu) } : {})
        }))
    Menu.prototype.popup = function (options) {
      Menu.prototype.popup = original
      ;(globalThis as { shownMenu?: unknown }).shownMenu = describe(this)
      let items = this.items
      let item: Electron.MenuItem | undefined
      for (const label of path) {
        item = items.find((candidate) => candidate.label === label)
        items = item?.submenu?.items ?? []
      }
      if (item && path.length > 0) item.click()
      else options?.callback?.()
    }
    ;(globalThis as { shownMenu?: unknown }).shownMenu = undefined
  }, choose)
  await target.click({ button: 'right', position })
  let shown: Shown[] | undefined
  await expect
    .poll(async () => {
      shown = await app.evaluate(() => (globalThis as { shownMenu?: Shown[] }).shownMenu)
      return shown !== undefined
    })
    .toBe(true)
  return shown ?? []
}

const labels = (menu: Shown[]): string[] => menu.map((item) => item.label)

/** Languages appear beside the document menu, in nesting order. */
const languages = () => app.evaluate(({ Menu }) => (Menu.getApplicationMenu()?.items ?? [])
  .filter((item) => ['Markdown', 'Jupyter', 'Python', 'Java', 'C++', 'C'].includes(item.label))
  .map((item) => item.label))

async function chooseLanguage(...labels: string[]): Promise<void> {
  await app.evaluate(({ Menu }, labels) => {
    let list = Menu.getApplicationMenu()?.items ?? []
    for (const [index, label] of labels.entries()) {
      const item = list.find((entry) => entry.label === label)
      if (!item || !item.enabled) throw new Error('Missing or disabled: ' + label)
      if (index === labels.length - 1) item.click()
      else list = item.submenu?.items ?? []
    }
  }, labels)
}

const example = ['Details', '', '```py', 'print(42)', '```', '', 'End'].join('\n')
const notebookFixture = (language = 'python') => JSON.stringify({
  cells: [
    { cell_type: 'markdown', id: 'prose', metadata: {}, source: [example] },
    { cell_type: 'code', execution_count: null, id: 'first', metadata: {}, outputs: [], source: ['answer=42'] },
    { cell_type: 'code', execution_count: null, id: 'second', metadata: {}, outputs: [], source: ['print(answer)'] }
  ],
  metadata: { kernelspec: { language, name: language, display_name: language } },
  nbformat: 4, nbformat_minor: 5
})

test('embedded menu follows a note fence, filters mixed selections and comments only code', async () => {
  await open('block.md', example)
  const panel = editor('block.md')
  const line = panel.locator('.cm-line', { hasText: 'print(42)' })
  await line.click({ position: await pointAt(line, 'print') })
  await expect.poll(languages).toEqual(['Markdown', 'Python'])
  const popup = await rightClick(line, [], await pointAt(line, 'print'))
  expect(labels(popup)).toEqual(expect.arrayContaining(['Look Up “print”', 'Run Code Block', 'Check Code Block', 'Copy Code Block', 'View']))
  expect(labels(popup)).not.toContain('Paragraph')
  expect(labels(popup)).not.toContain('Run File')
  const entries = await page.evaluate(() => window.stemma.menu.entries())
  expect(entries.filter((item) => item.label === 'Run Code Block')).toHaveLength(1)
  await chooseLanguage('Python', 'Toggle Comment')
  await expect(line).toContainText('# print(42)')
  // Let autosave replace the file before opening it for reading on Windows.
  await expect(panel).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('block.md')).toBe(example.replace('print', '# print'))
  await page.keyboard.press('Shift+ArrowUp')
  await expect.poll(languages).toEqual(['Markdown'])
  const mixed = await page.evaluate(() => window.stemma.menu.entries())
  expect(mixed.filter((item) => /^(Run|Check) Code Block$/.test(item.label))).toHaveLength(0)
  await panel.locator('.cm-line', { hasText: 'print(42)' }).click()
  await expect.poll(languages).toEqual(['Markdown', 'Python'])
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'show-draft-markdown'))
  const draft = page.locator('.draft-markdown .cm-content')
  await draft.click()
  await expect.poll(languages).toEqual(['Markdown'])
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:code:comment'))
  await page.keyboard.insertText('Draft')
  await expect(draft).toHaveText('Draft')
  await expect(panel.locator('.cm-content')).toContainText('# print(42)')
  await panel.locator('.cm-line', { hasText: 'End' }).click()
  await expect.poll(languages).toEqual(['Markdown'])
})

test('embedded menu keeps Jupyter and Markdown while copying an example into a new cell without running it', async () => {
  await open('example.ipynb', notebookFixture())
  const panel = editor('example.ipynb')
  const first = panel.locator('.nb-cell').first()
  const preview = first.locator('.nb-markdown p').first()
  const rendered = await rightClick(preview, ['Edit This Cell'])
  expect(labels(rendered)).toEqual(expect.arrayContaining(['Copy Cell Markdown', 'Jupyter Cell Actions']))
  await expect.poll(languages).toEqual(['Jupyter', 'Markdown'])
  const line = first.locator('.cm-line', { hasText: 'print(42)' })
  await line.click({ position: await pointAt(line, 'print') })
  await expect.poll(languages).toEqual(['Jupyter', 'Markdown', 'Python'])
  const popup = await rightClick(line, [], await pointAt(line, 'print'))
  expect(labels(popup)).toContain('Render Current Cell')
  expect(labels(popup)).not.toContain('Run Code Block')
  expect(labels(popup)).not.toContain('Paragraph')
  await chooseLanguage('Python', 'Copy to New Code Cell Below')
  await expect(panel.locator('.nb-cell')).toHaveCount(4)
  await expect(panel.locator('.nb-cell').nth(1).locator('.cm-content')).toHaveText('print(42)')
  await expect.poll(languages).toEqual(['Jupyter', 'Python'])
  await expect(panel).toHaveAttribute('data-kernel', 'off')
  await expect.poll(async () => JSON.parse((await readFile('example.ipynb'))!).cells[0].source.join('')).toBe(example)
})

test('embedded menu acts on the clicked code cell and keeps read-only notebooks safe', async () => {
  await page.evaluate(() => window.stemma.settings.update({ languageServices: false }))
  await open('code.ipynb', notebookFixture())
  const panel = editor('code.ipynb')
  const first = panel.locator('.nb-cell[data-cell=first] .cm-line').first()
  const second = panel.locator('.nb-cell[data-cell=second] .cm-line').first()
  await first.click()
  const popup = await rightClick(second, ['Toggle Comment'], await pointAt(second, 'print'))
  expect(labels(popup)).toEqual(expect.arrayContaining(['Look Up “print”', 'Run Cell', 'Jupyter Cell Actions']))
  expect(popup.find((item) => item.label.startsWith('Find references'))?.enabled).toBe(false)
  await expect(second).toHaveText('# print(answer)')
  await expect(first).toHaveText('answer=42')
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await expect(second).toHaveText('print(answer)')
  await chooseLanguage('Jupyter', 'Notebook View', 'Reading View')
  await expect(panel).toHaveAttribute('data-read-only', 'true')
  const reading = await rightClick(second, ['Find in this cell'], await pointAt(second, 'print'))
  expect(labels(reading)).toContain('Look Up “print”')
  expect(labels(reading)).not.toContain('Toggle Comment')
  expect(labels(reading)).not.toContain('Run Cell')
  expect(labels(reading)).not.toContain('Jupyter Cell Actions')
  const bar = panel.getByRole('search')
  await bar.getByRole('textbox').first().fill('answer')
  await expect(bar.locator('.find-count')).toHaveText('1/1')
  await expect(bar.locator('.nb-find-place')).toHaveText('Cell 3 · Line 1')
  await expect(panel).toHaveAttribute('data-kernel', 'off')
})

test('embedded menu formats one code cell in one undo step and skips kernel commands', async () => {
  // Every test has its own Electron process. Keep this independent of what is installed on PATH.
  await app.evaluate(({ ipcMain }) => {
    ipcMain.removeHandler('code:formatterAvailable')
    ipcMain.handle('code:formatterAvailable', () => true)
    ipcMain.removeHandler('code:format')
    ipcMain.handle('code:format', (_event, language, text) => {
      if (language !== 'python' || text !== 'answer=42') throw new Error('Wrong formatter input')
      return { ok: true, text: 'answer = 42\n', tool: 'ruff' }
    })
  })
  await open('format.ipynb', notebookFixture().replace('print(answer)', '%time print(answer)'))
  const panel = editor('format.ipynb')
  const first = panel.locator('.nb-cell[data-cell=first] .cm-line').first()
  const second = panel.locator('.nb-cell[data-cell=second] .cm-line').first()
  await first.click()
  await expect.poll(async () => page.evaluate(async () =>
    (await window.stemma.menu.entries()).filter((item) => item.label === 'Format Current Cell').length
  )).toBe(1)
  await chooseLanguage('Python', 'Format Current Cell')
  await expect(first).toHaveText('answer = 42')
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await expect(first).toHaveText('answer=42')
  const menu = await rightClick(second, [], await pointAt(second, 'print'))
  expect(menu.find((item) => item.label === 'Format Current Cell (contains kernel commands)')?.enabled).toBe(false)
  await expect(second).toHaveText('%time print(answer)')
  await expect(panel).toHaveAttribute('data-kernel', 'off')
})

test('embedded menu does not assume Python when the kernel is unknown', async () => {
  await open('other.ipynb', notebookFixture('julia'))
  const panel = editor('other.ipynb')
  await panel.locator('.nb-cell[data-cell=first] .cm-line').first().click()
  await expect.poll(languages).toEqual(['Jupyter'])
  await panel.locator('.nb-markdown p').first().dblclick()
  const line = panel.locator('.cm-line', { hasText: 'print(42)' })
  await line.click()
  await expect.poll(languages).toEqual(['Jupyter', 'Markdown', 'Python'])
  const popup = await rightClick(line)
  expect(labels(popup)).not.toContain('Copy to New Code Cell Below')
  expect(labels(popup)).not.toContain('Run Code Block')
})

async function open(name: string, content: string): Promise<void> {
  await fs.writeFile(path.join(workspace, name), content)
  await treeItem(name).click()
  await expect(editor(name).locator('.cm-content').first()).toBeVisible()
}

/** Where the `index`th character of `text` is in `line`, relative to the line. */
async function pointAt(line: Locator, text: string, index = 1): Promise<{ x: number; y: number }> {
  const point = await line.evaluate(
    (node, { wanted, at }) => {
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT)
      for (let current = walker.nextNode(); current; current = walker.nextNode()) {
        const found = current.textContent?.indexOf(wanted) ?? -1
        if (found < 0) continue
        const range = document.createRange()
        range.setStart(current, found + at)
        range.setEnd(current, found + at + 1)
        const rect = range.getBoundingClientRect()
        const own = node.getBoundingClientRect()
        return { x: rect.x - own.x + rect.width / 2, y: rect.y - own.y + rect.height / 2 }
      }
      return null
    },
    { wanted: text, at: index }
  )
  if (!point) throw new Error(`No ${text} in the line`)
  return point
}

test('a selection in a note is made bold and back from the context menu', async () => {
  await open('note.md', 'one word two\n')
  const line = editor('note.md').locator('.cm-line', { hasText: 'two' })
  await line.click()
  await page.keyboard.press('Home')
  for (let index = 0; index < 4; index++) await page.keyboard.press('ArrowRight')
  for (let index = 0; index < 4; index++) await page.keyboard.press('Shift+ArrowRight')
  const inWord = await pointAt(line, 'word')

  const first = await rightClick(line, ['Bold'], inWord)
  expect(labels(first)).toEqual(expect.arrayContaining(['Bold', 'Italic', 'Clear Formatting', 'Paragraph', 'Insert', 'Cut', 'Copy', 'Paste']))
  await expect.poll(() => readFile('note.md')).toBe('one **word** two\n')

  // The selection stays on the word, which is now bold.
  const second = await rightClick(line, ['Remove Bold'], await pointAt(line, 'word'))
  expect(labels(second)).toContain('Remove Bold')
  await expect.poll(() => readFile('note.md')).toBe('one word two\n')
})

test('the context menu of a note makes a heading and works out math', async () => {
  await open('note.md', 'Title line\n\n$1+2$ is three\n')
  const title = editor('note.md').locator('.cm-line', { hasText: 'Title line' })
  await rightClick(title, ['Paragraph', 'Heading 2'])
  await expect.poll(() => readFile('note.md')).toBe('## Title line\n\n$1+2$ is three\n')

  // A right-click on a formula offers to work it out.
  const math = editor('note.md').locator('.cm-line', { hasText: 'is three' }).locator('.katex-html').first()
  const menu = await rightClick(math)
  expect(labels(menu)).toEqual(expect.arrayContaining(['Work Out Result', 'Symbolic Math', 'Plot Math', 'Copy LaTeX', 'Copy Formula as Image', 'Send to Calculator']))
})

test('a right-click on a name in Python offers its documentation', async () => {
  await open('plot.py', 'import numpy as np\nxs = np.linspace(0, 1, 5)\n')
  const line = editor('plot.py').locator('.cm-line', { hasText: 'linspace' })
  const text = await pointAt(line, 'linspace', 2)
  const menu = await rightClick(line, [], text)
  expect(labels(menu)).toEqual(
    expect.arrayContaining(['Look Up “np.linspace”', 'Run Line in Python', 'Run File', 'Toggle Comment', 'Cut', 'Copy', 'Paste'])
  )
})

test('a right-click beside the text of a note switches between readable and full width', async () => {
  await open('note.md', 'Some text\n')
  // Room beside the readable text, also on a small CI screen: a wide window without the sidebar.
  await app.evaluate(({ BrowserWindow }) => {
    const window = BrowserWindow.getAllWindows()[0]
    window.setSize(1400, 800)
    window.webContents.send('menu:command', 'toggle-sidebar')
  })
  const scroller = editor('note.md').locator('.cm-scroller')
  await expect
    .poll(async () => {
      const content = await editor('note.md').locator('.cm-content').boundingBox()
      const outer = await scroller.boundingBox()
      return content && outer ? content.x - outer.x : 0
    })
    .toBeGreaterThan(40)

  const beside = { x: 10, y: 40 }
  const menu = await rightClick(scroller, ['Full Width'], beside)
  expect(menu.find((item) => item.label === 'Readable Line Length')?.checked).toBe(true)
  expect(labels(menu)).not.toContain('Cut')
  await expect.poll(async () => (await storedSettings()).noteWidth).toBe(100)

  // At full width there is nothing beside the text, so the View submenu of the text's menu has the same choices.
  const again = await rightClick(editor('note.md').locator('.cm-line', { hasText: 'Some text' }), ['View', 'Readable Line Length'])
  const view = again.find((item) => item.label === 'View')?.items ?? []
  expect(view.find((item) => item.label === 'Full Width')?.checked).toBe(true)
  await expect.poll(async () => (await storedSettings()).noteWidth).toBe('readable')
})

test("the note's title keeps the system's editing menu", async () => {
  await open('note.md', 'Some text\n')
  const title = editor('note.md').locator('.cm-inline-title')
  await title.click()
  await page.keyboard.press(`${process.platform === 'darwin' ? 'Meta' : 'Control'}+A`)
  const menu = await rightClick(title)
  expect(labels(menu)).toContain('Copy')
  expect(labels(menu)).not.toContain('Paragraph')
  expect(menu.find((item) => item.label === 'Copy')?.enabled).toBe(true)
})

test('colored text loses its color from the context menu in one click', async () => {
  await open('note.md', 'one <span style="color: var(--color-red)">red word</span> two\n\nlast\n')
  const note = editor('note.md')
  await note.locator('.cm-line', { hasText: 'last' }).click()
  const line = note.locator('.cm-line', { hasText: 'two' })
  // Plain text has no color to take away.
  const plain = await rightClick(line, [], await pointAt(line, 'one'))
  expect(plain.find((item) => item.label === 'Format')?.items?.map((item) => item.label)).toContain('Text Color')
  expect(labels(plain)).not.toContain('Remove Text Color')
  await note.locator('.cm-line', { hasText: 'last' }).click()
  // A right-click on the colored words, nothing selected, takes the color of all of them away.
  const red = line.locator('span[style*="--color-red"]')
  await expect(red).toHaveText('red word')
  const colored = await rightClick(line, ['Remove Text Color'], await pointAt(line, 'word'))
  const format = colored.find((item) => item.label === 'Format')?.items ?? []
  expect(format.find((item) => item.label === 'Text Color')?.items?.map((item) => item.label)).toContain('Remove Color')
  await expect(red).toHaveCount(0)
  await expect(line).toHaveText('one red word two')
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('note.md')).toBe('one red word two\n\nlast\n')
})

test('the docstring editor fills in the signature, previews math and updates a single literal', async () => {
  const original = 'def area(radius):\n    return 3.14 * radius**2\n'
  await open('area.py', original)
  const line = editor('area.py').locator('.cm-line', { hasText: 'def area' })
  const edit = async (): Promise<void> => {
    await rightClick(line, ['Edit Docstring…'], await pointAt(line, 'area'))
  }
  await edit()
  const box = page.getByRole('dialog', { name: 'Edit Docstring…' })
  await box.getByRole('textbox', { name: 'Description' }).pressSequentially('mk dm $@a rsr$')
  await box.getByRole('textbox', { name: 'radius', exact: true }).pressSequentially('Radius')
  await expect(box.locator('.katex-html')).toHaveCount(1)
  await box.getByRole('button', { name: 'Apply' }).click()
  await expect.poll(() => readFile('area.py')).toBe('def area(radius):\n    r"""mk dm $\\alpha r^{2}$\n\n    Args:\n        radius: Radius\n    """\n    return 3.14 * radius**2\n')
  await edit()
  await box.getByRole('combobox').selectOption('NumPy')
  await box.getByRole('button', { name: 'Apply' }).click()
  await expect.poll(() => readFile('area.py')).toContain('Parameters\n    ----------\n    radius\n        Radius')
  await edit()
  await box.getByRole('button', { name: 'Cancel' }).click()
  await expect(editor('area.py').locator('.cm-content')).toBeFocused()
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z')
  await expect.poll(() => readFile('area.py')).toContain('Args:')
})

test('a notebook code cell edits its docstring and expands math only in it', async () => {
  const notebook = {
    cells: [{
      cell_type: 'code', execution_count: null, id: 'square', metadata: {}, outputs: [],
      source: ['def square(x):\n', '    """Square."""\n', '    return x*x']
    }],
    metadata: {}, nbformat: 4, nbformat_minor: 5
  }
  await open('square.ipynb', JSON.stringify(notebook))
  const cell = editor('square.ipynb')
  const line = cell.locator('.cm-line', { hasText: 'def square' })
  await rightClick(line, ['Edit Docstring…'], await pointAt(line, 'square'))
  const box = page.getByRole('dialog', { name: 'Edit Docstring…' })
  await box.getByRole('textbox', { name: 'x', exact: true }).pressSequentially('Number')
  await box.getByRole('button', { name: 'Apply' }).click()
  const summary = cell.locator('.cm-line', { hasText: 'Square.' })
  await summary.click()
  await page.keyboard.press('End')
  await page.keyboard.type(' mk dm $xsr$')
  await expect(summary).toContainText('Square. mk dm $x^{2}$')
  await expect(cell).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  const saved = await readFile('square.ipynb')
  expect(saved).toContain('x: Number')
  expect(saved).toContain('Square. mk dm $x^{2}$')
})

test('a cell menu operates on the clicked cell and disables impossible moves', async () => {
  await open('two.ipynb', JSON.stringify({
    cells: ['first', 'second'].map((id) => ({
      cell_type: 'code', execution_count: null, id, metadata: {}, outputs: [], source: [id]
    })), metadata: {}, nbformat: 4, nbformat_minor: 5
  }))
  const cells = editor('two.ipynb').locator('.nb-cell')
  await cells.first().locator('.cm-line').click()
  const menu = await rightClick(cells.last().locator('.nb-gutter'), ['Move Cell Up'])
  expect(menu.find((item) => item.label === 'Move Cell Down')?.enabled).toBe(false)
  await expect(cells.first()).toHaveAttribute('data-cell', 'second')
})

test('math goes to the calculator without rewriting the note', async () => {
  await open('calc.md', 'Start here\n\n$1+2$ is three\n')
  const math = editor('calc.md').locator('.cm-line', { hasText: 'is three' }).locator('.katex-html').first()
  await rightClick(math, ['Send to Calculator'])
  await expect(page.locator('.calc-input')).toHaveValue('1+2')
  expect(await readFile('calc.md')).toBe('Start here\n\n$1+2$ is three\n')
})

test('a local picture in a note has image actions and opens in its own tab', async () => {
  await fs.writeFile(path.join(workspace, 'figure.svg'), '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="60"><rect width="80" height="60"/></svg>')
  await open('pic.md', 'Picture\n\n![[figure.svg]]\n')
  const img = editor('pic.md').locator('.cm-embed-image img')
  const menu = await rightClick(img, ['Open in New Tab'])
  expect(labels(menu)).toContain('Copy Image')
  expect(labels(menu)).not.toContain('Edit Image…')
  await expect(page.locator('.image-panel[data-path="figure.svg"]')).toBeVisible()
})

test('reading view offers copying a PNG but not replacing it', async () => {
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL().split(',')[1])
  await fs.writeFile(path.join(workspace, 'figure.png'), Buffer.from(data, 'base64'))
  await open('pic.md', 'Picture\n\n![[figure.png]]\n')
  await chooseFromNextMenu('Reading View')
  await page.locator('.mode-button').click()
  await expect(editor('pic.md')).toHaveAttribute('data-mode', 'read')
  const menu = labels(await rightClick(editor('pic.md').locator('.cm-embed-image img')))
  expect(menu).toContain('Copy Image')
  expect(menu).not.toContain('Edit Image…')
})

test('right-clicking a rendered block targets its own language, math or table menu', async () => {
  const body = ['Start', '', '$x^2$', '', '| a |', '| --- |', '| value |', '', example].join('\n')
  const fixture = JSON.parse(notebookFixture())
  fixture.cells[0].source = [body]
  await open('blocks.ipynb', JSON.stringify(fixture))
  const cell = editor('blocks.ipynb').locator('.nb-cell').first()
  const preview = cell.locator('.nb-markdown')
  const line = preview.locator('pre code')
  const block = await rightClick(line, [], await pointAt(line, 'print'))
  expect(labels(block)).toEqual(expect.arrayContaining(['Copy Code Block', 'Jupyter Cell Actions']))
  expect(labels(block)).not.toContain('Run Code Block')
  await expect.poll(languages).toEqual(['Jupyter', 'Markdown', 'Python'])
  await cell.locator('.nb-gutter').click()
  const formula = await rightClick(preview.locator('[data-cell-latex]'))
  expect(labels(formula)).toEqual(expect.arrayContaining(['Copy LaTeX', 'Jupyter Cell Actions']))
  await cell.locator('.nb-gutter').click()
  const table = await rightClick(preview.locator('td'))
  expect(labels(table)).toEqual(expect.arrayContaining(['Table', 'Jupyter Cell Actions']))
  await expect(page.locator('.notebook-panel')).toHaveAttribute('data-kernel', 'off')
  expect(await readFile('blocks.ipynb')).toBe(JSON.stringify(fixture))
})

test('Remove Link keeps the Markdown label and the wiki alias', async () => {
  await open('note.md', 'Intro\n\nSee [**paper**](papers/__draft__.pdf) and [[Note#Results|findings]].\n')
  const line = editor('note.md').locator('.cm-line', { hasText: 'See' })
  const popup = await rightClick(line, ['Remove Link'], await pointAt(line, 'paper'))
  expect(labels(popup)).toContain('Remove Link')
  await expect.poll(() => readFile('note.md')).toBe('Intro\n\nSee **paper** and [[Note#Results|findings]].\n')
  await rightClick(line, ['Remove Link'], await pointAt(line, 'findings'))
  await expect.poll(() => readFile('note.md')).toBe('Intro\n\nSee **paper** and findings.\n')
})
