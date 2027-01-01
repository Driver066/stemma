import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  'above',
  '',
  '| 量 | 值 |',
  '| --- | --- |',
  '| 速度 | a $v^2$ b |',
  '| 时间 | 3 |',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('note.md')
const table = () => panel().locator('.cm-table-preview table')
const active = () => panel().locator('.cm-table-cell-active')
const mod = process.platform === 'darwin' ? 'Meta' : 'Control'

async function openNote(text = NOTE): Promise<void> {
  await fs.writeFile(path.join(workspace, 'note.md'), text)
  await treeItem('note.md').click()
  await panel().getByText('last line').click()
}

/** Presses a cell and waits until its editor has the focus, for the keys that follow. */
async function editCell(cell: ReturnType<typeof table>): Promise<void> {
  await cell.click()
  await expect(active().locator('.cm-content')).toBeFocused()
  // CellHost.open focuses first, then places the caret in requestMeasure.
  // Let that frame finish before a Home or End key moves the caret again.
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())))
}

test('selects a rectangle, aligns whole columns, copies, clears and undoes as one edit', async () => {
  await openNote('| A | B | C |\n| --- | --- | --- |\n| 1 | 2 | 3 |\n| 4 | 5 | 6 |\n| 7 | 8 | 9 |\n\nlast line\n')
  const cells = table().locator('td')
  await cells.nth(1).dragTo(cells.nth(5))
  const selected = table().locator('.grid-selected')
  await expect(selected).toHaveCount(4)
  await page.locator('.grid-align.right').click()
  await expect(table().locator('th').nth(1)).toHaveCSS('text-align', 'right')
  await expect(cells.last()).toHaveCSS('text-align', 'right')
  await expect(cells.first()).not.toHaveCSS('text-align', 'right')
  await page.keyboard.press(mod + '+c')
  await expect.poll(() => app.evaluate(async ({ clipboard }) => (await clipboard.readText()).replace(/\r/g, ''))).toBe('2\t3\n5\t6')
  await page.keyboard.press('Delete')
  await expect(selected).toHaveText(['', '', '', ''])
  await page.keyboard.press(mod + '+z')
  await expect(cells.nth(5)).toHaveText('6')
  await expect(cells.last()).toHaveCSS('text-align', 'right')
})

test('adds disjoint cells and selects entire rows or columns without selecting source marks', async () => {
  await openNote()
  await editCell(table().locator('th').first())
  await table().locator('td').last().click({ modifiers: [mod] })
  const selected = table().locator('.grid-selected')
  await expect(selected).toHaveText(['量', '3'])
  await page.locator('.grid-style-B').click()
  await expect(selected.locator('strong')).toHaveCount(2)
  await page.locator('.grid-column').nth(1).click()
  await expect(selected).toHaveCount(3)
  await page.locator('.grid-row').nth(1).click()
  await expect(selected).toHaveCount(2)
  await page.keyboard.press('Shift+ArrowDown')
  await expect(selected).toHaveCount(4)
  await page.keyboard.press('Escape')
  await expect(active().locator('.cm-content')).toBeFocused()
})

test('pastes a copied column including its final blank into a single cell', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x | |\n| y | |\n| | |\n\nlast line\n')
  const cells = table().locator('td')
  await cells.first().dragTo(cells.nth(4))
  await expect(table().locator('.grid-selected')).toHaveCount(3)
  await page.keyboard.press(mod + '+c')
  await editCell(cells.nth(1))
  await page.keyboard.press(mod + '+v')
  await expect(table().locator('.grid-selected')).toHaveText(['x', 'y', ''])
  await expect(cells.nth(3)).toHaveText('y')
})

test('keeps typing, deletion and clipboard actions in Find with a grid selected', async () => {
  await openNote()
  const cells = table().locator('td')
  await cells.first().dragTo(cells.nth(2))
  const selected = table().locator('.grid-selected')
  await expect(selected).toHaveText(['速度', '时间'])
  await page.keyboard.press(mod + '+f')
  const search = panel().locator('input[name=search]')
  await expect(search).toBeFocused()
  await page.keyboard.type('xyz')
  await page.keyboard.press('Backspace')
  await expect(search).toHaveValue('xy')
  await page.keyboard.press(mod + '+a')
  await page.keyboard.press(mod + '+x')
  await expect(search).toHaveValue('')
  await page.keyboard.press(mod + '+v')
  await expect(search).toHaveValue('xy')
  await expect(selected).toHaveText(['速度', '时间'])
})

test('enters the missing cell of a short row from a range without overwriting its neighbor', async () => {
  await openNote('| A | B |\n| --- | --- |\n| a | b |\n| x |\n\nlast line\n')
  const cells = table().locator('td')
  await cells.first().dragTo(cells.nth(1))
  await expect(table().locator('.grid-selected')).toHaveCount(2)
  await page.keyboard.press('ArrowDown')
  await expect(cells.last().locator('.cm-content')).toBeFocused()
  await page.keyboard.type('y')
  await expect.poll(() => readFile('note.md')).toMatch(/\| x +\| y +\|/)
})

test('pastes spreadsheet cells as a grid and expands the callout table', async () => {
  await openNote('> [!info] Data\n> | Key | Value |\n> | --- | --- |\n> | a | |\n\nlast line\n')
  await editCell(table().locator('td').last())
  await app.evaluate(({ clipboard }) => clipboard.writeText('1\t2\n3\t4\n'))
  await page.keyboard.press(mod + '+v')
  await expect(table().locator('tr')).toHaveCount(3)
  await expect(table().locator('.grid-selected')).toHaveText(['1', '2', '3', '4'])
  await expect.poll(() => readFile('note.md')).toMatch(/> \|\s+\|\s*3\s*\|\s*4\s*\|/)
})

test('table highlights match the surrounding note in both themes', async () => {
  await openNote('A ==key== idea\n\n| Term |\n| --- |\n| ==高亮== |\n\nlast line\n')
  const prose = panel().getByText('key', { exact: true })
  const cell = table().locator('td mark')
  const highlight = (element: Element) => {
    const { backgroundColor, color, borderRadius } = getComputedStyle(element)
    return { backgroundColor, color, borderRadius }
  }
  for (const theme of ['dark', 'light'] as const) {
    await page.evaluate((theme) => window.stemma.settings.update({ theme }), theme)
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    expect(await cell.evaluate(highlight)).toEqual(await prose.evaluate(highlight))
  }
})

test('edits a cell in place, with the rest of the table typeset', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  // The cell has its own small editor; the table stays a table.
  await expect(active().locator('.cm-editor')).toHaveCount(1)
  await expect(table()).toHaveCount(1)
  await expect(panel().locator('.cm-line', { hasText: '| 时间 |' })).toHaveCount(0)
  await expect(table().locator('.katex')).toHaveCount(1)
  // Target the nested editor and insert the suffix as one undoable edit.
  // Separate key events can straddle an editor refresh on a busy runner.
  const input = active().locator('.cm-content')
  await input.press('End')
  await expect(input).toBeFocused()
  await page.keyboard.insertText('.5 s')
  await expect(active()).toHaveText('3.5 s')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | 3.5 s |')
  // The formula in the other cell is still typeset.
  await expect(table().locator('td').nth(1).locator('.katex')).toHaveCount(1)

  // Undo is the note's.
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | 3 |')
  await expect(active()).toHaveText('3')

  // Escape leaves the table, for the line below it.
  await page.keyboard.press('Escape')
  await expect(active()).toHaveCount(0)
  await page.keyboard.type('next')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | 3 |\nnext\nlast line')
})

test('typesets formulas in the cell being edited, apart from where the cursor is', async () => {
  await openNote()
  await editCell(table().locator('td').nth(1))
  await page.keyboard.press('Home')
  await expect(active().locator('.katex')).toHaveCount(1)
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.press('ArrowRight')
  // In the formula: its source.
  await expect(active()).toContainText('$v^2$')
})

test('moves between cells with Tab and Enter, and adds a row after the last', async () => {
  await openNote()
  await editCell(table().locator('th').first())
  await page.keyboard.press('Tab')
  // Tab selects the next cell's text, as in Advanced Tables.
  await page.keyboard.type('数值')
  await page.keyboard.press('Enter')
  // The cell below, its formula typeset with the cursor after it.
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  // After the last row, a new one, in the same column.
  await page.keyboard.type('5')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('距离')
  // Tab lines the columns up again.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Escape')
  await expect
    .poll(() => readFile('note.md'), { timeout: 5000 })
    .toBe(
      [
        'above',
        '',
        '| 量   | 数值      |',
        '| ---- | --------- |',
        '| 速度 | a $v^2$ b |',
        '| 时间 | 3         |',
        '| 距离 | 5         |',
        '',
        'last line',
        ''
      ].join('\n')
    )
  await expect(table().locator('tr')).toHaveCount(4)
})

test('keeps a typed bar in its cell, and goes into the table with the arrow keys', async () => {
  await openNote()
  await panel().getByText('above').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  // Into the header's first cell.
  await expect(active()).toHaveText('量')
  await page.keyboard.press('End')
  await page.keyboard.type('|x')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 量\\|x | 值 |')
  await expect(table().locator('th')).toHaveCount(2)
  await page.keyboard.press('ArrowDown')
  await expect(active()).toHaveText('速度')
  // Right at a cell's end goes to the next cell.
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('c ')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 速度 | c a $v^2$ b |')
})

test('keeps editing a header while the Markdown parse catches up', async () => {
  await openNote()
  await editCell(table().locator('th').first())
  await page.keyboard.press('End')
  await page.keyboard.type('|')
  // Make CodeMirror yield after the first block, before the table.
  // Its synchronous parse budget is 20 ms. Restore the clock before polling.
  const restore = await page.evaluateHandle(() => {
    const now = Date.now
    let elapsed = 0
    Date.now = () => now() + (elapsed += 21)
    return () => { Date.now = now }
  })
  try {
    await page.keyboard.type('x')
  } finally {
    await restore.evaluate((reset) => reset())
    await restore.dispose()
  }
  await expect.poll(() => readFile('note.md')).toContain('| 量\\|x | 值 |')
  await expect(table().locator('th')).toHaveCount(2)
  await expect(active().locator('.cm-content')).toBeFocused()
  await page.keyboard.press('ArrowDown')
  await expect(active()).toHaveText('速度')
})

test('Right and Left enter opposite corners of a table and reverse at the edges', async () => {
  await openNote()
  await panel().getByText('above').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight') // onto the blank line
  await expect(active()).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(active()).toHaveText('量')
  await expect(active().locator('.cm-content')).toBeFocused()
  await page.keyboard.press('ArrowLeft')
  await expect(active()).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(active().locator('.cm-content')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(active()).toHaveCount(0)

  await page.keyboard.press('ArrowLeft')
  await expect(active()).toHaveText('3')
  await expect(active().locator('.cm-content')).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(active()).toHaveCount(0)
  await page.keyboard.press('ArrowUp')
  await expect(active()).toHaveText('时间')
})

test('Left enters the last visible cell even when the last row is short', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x |\n\nlast line\n')
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(table().locator('td').last()).toHaveClass(/cm-table-cell-active/)
  await expect(active().locator('.cm-content')).toBeFocused()
  await page.keyboard.type('y')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y |')
})

test('horizontal entry respects line boundaries and plain source mode', async () => {
  await openNote('above\n| A | B |\n| --- | --- |\n| x | y | z |\n\nlast line\n')
  await panel().getByText('above').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowRight')
  await expect(active()).toHaveCount(0)
  await page.keyboard.press('ArrowRight')
  await expect(active()).toHaveText('A')
  await expect(active().locator('.cm-content')).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(active()).toHaveCount(0)
  await page.keyboard.press('ArrowLeft')
  await expect(active()).toHaveText('y')
  await expect(active().locator('.cm-content')).toBeFocused()

  await page.keyboard.press('Escape')
  await expect(active()).toHaveCount(0)
  await chooseFromNextMenu('Plain Source')
  await page.locator('.mode-button').click()
  await expect(panel()).toHaveAttribute('data-mode', 'source')
  await panel().getByText('above').click()
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await page.keyboard.type('!')
  await expect(panel().locator('.cm-line').nth(1)).toHaveText('!| A | B |')
  // Let autosave replace the file before opening it for reading on Windows.
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('note.md')).toContain('above\n!| A | B |')
})

test('the format bar and the table menu act on the cell being edited', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+ArrowLeft')
  await panel().locator('.format-bar').getByRole('button', { name: 'Bold', exact: true }).click()
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | **3** |')
  // Still in the cell.
  await expect(active()).toContainText('3')

  // A column from the Markdown menu: the cell editor moves into it.
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:table:insert-column-right')
  })
  await expect(table().locator('tr').first().locator('th')).toHaveCount(3)
  await expect(table().locator('tr').nth(2).locator('td').nth(2)).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.type('s')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/\| 时间 \| \*\*3\*\* *\| s *\|/)
})

test('writes formulas in a cell with the math snippets, whose Tab comes first', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press('End')
  await page.keyboard.type(' mk')
  await page.keyboard.type('v/t')
  await expect(active()).toContainText('$\\frac{v}{t}$')
  // The first Tab goes behind the fraction, the second out of the formula.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.type(' s')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | 3 $\\frac{v}{t}$ s |')
  await expect(active().locator('.katex')).toHaveCount(1)
  // Tab in the last cell: a new row.
  await page.keyboard.press('Tab')
  await expect(table().locator('tr')).toHaveCount(4)
  await expect(table().locator('tr').nth(3).locator('td').nth(0)).toHaveClass(/cm-table-cell-active/)
})

test('shows the alignment chosen from the menu, and keeps a bar pasted into a formula', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'lang:table:align-right')
  })
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveAttribute('style', /right/)
  await expect(active()).toHaveAttribute('style', /right/)

  // Alignment and the first paste can refresh the nested editor. Resolve it
  // again for each End and paste so the keys go to the cell.
  const input = active().locator('.cm-content')
  // A formula, and |v| pasted into it: an absolute value, not a norm.
  await input.press('End')
  await expect(input).toBeFocused()
  // Insert the formula in one edit. A cell refresh between keystrokes can
  // leave the caret at the start, where Shift+Left selects a grid range.
  await page.keyboard.insertText(' $x$')
  await expect.poll(() => readFile('note.md')).toMatch(/\| *3 \$x\$ *\|/)
  await input.press('End')
  await input.press('ArrowLeft')
  await input.press('Shift+ArrowLeft')
  await expect.poll(() => page.evaluate(() => window.getSelection()?.toString())).toBe('x')
  await app.evaluate(({ clipboard }) => clipboard.writeText('|v|'))
  await input.press(`${mod}+v`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/\| *3 \$\|v\|\$ *\|/)
  // Outside math, a pasted bar stays in the cell.
  await input.press('End')
  await expect(input).toBeFocused()
  await input.press(`${mod}+v`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/\| *3 \$\|v\|\$\\\|v\\\| *\|/)
})

test('shows the source of a table without outer bars when a cell is pressed', async () => {
  await openNote('a | b\n--- | ---\n1 | 2\n\nlast line\n')
  await table().locator('td').first().click()
  await expect(panel().locator('.cm-line', { hasText: '1 | 2' })).toBeVisible()
  await expect(table()).toHaveCount(0)
})

test('adds the cells a short row lacks, and types a formula with bars letter by letter', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x |\n\nlast line\n')
  // The row shows an empty second cell; a press there edits it, not x.
  await editCell(table().locator('tr').nth(1).locator('td').nth(1))
  await page.keyboard.type('y ')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y  |')
  // An unfinished formula gets its closing dollar with the first bar, so the bar stays in the cell.
  for (const key of ['$', '|', 'x', '|']) await page.keyboard.type(key)
  await page.keyboard.press('End')
  await page.keyboard.type(' ok')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y $|x|$ ok |')
  await expect(table().locator('tr').nth(1).locator('td')).toHaveCount(2)
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)
})

test('opens the find bar from a cell, and edits linked snippet stops together', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press(`${mod}+f`)
  await expect(panel().locator('.find-bar')).toBeVisible()
  await page.keyboard.press('Escape')

  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press('End')
  await page.keyboard.type(' mk')
  await page.keyboard.type('outer')
  await page.keyboard.type('a')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('$\\ket{a} \\bra{a}')
})

test('keeps a cell whole when a deleted dollar would let its bars divide it', async () => {
  await openNote('| A | B |\n| --- | --- |\n| $|x|$ | z |\n|  | $w$ |\n\nlast line\n')
  await editCell(table().locator('tr').nth(1).locator('td').first())
  await page.keyboard.press('End')
  await page.keyboard.press('Backspace')
  // The bars of `$|x|` are escaped for now: still one cell, still being edited.
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| $\\|x\\| | z |')
  await expect(table().locator('tr').nth(1).locator('td')).toHaveCount(2)
  await expect(table().locator('tr').nth(1).locator('td').first()).toHaveClass(/cm-table-cell-active/)
  // The dollar typed back: the backslashes go again.
  await page.keyboard.type('$')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| $|x|$ | z |')
  await page.keyboard.type(' ok')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| $|x|$ ok | z |')
  await expect(table().locator('tr').nth(1).locator('td').first()).toHaveClass(/cm-table-cell-active/)
  // A dollar that would pair with the next cell's, across the bar: escaped until the formula closes.
  await editCell(table().locator('tr').nth(2).locator('td').first())
  await page.keyboard.type('a')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| a | $w$ |')
  await page.keyboard.press('Home')
  await page.keyboard.type('$')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| \\$a | $w$ |')
  await expect(table().locator('tr').nth(2).locator('td')).toHaveCount(2)
  await page.keyboard.press('End')
  await page.keyboard.type('$')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| $a$ | $w$ |')
})

const PNG = 'iVBORw0KGgoAAAANSUhEUgAAACgAAAAUCAIAAABwJOjsAAAAJElEQVR4nGO44OAwIIhh1OJRi0ctHrV41OJRi0ctHrV45FgMANJfGj0+Ce/eAAAAAElFTkSuQmCC'

test('pastes pictures into a cell, and completes links to the note\'s own headings', async () => {
  await openNote(`# Results\n\n${NOTE}`)
  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press('End')
  await page.evaluate(async (png) => {
    const bytes = Uint8Array.from(atob(png), (char) => char.charCodeAt(0))
    const data = new DataTransfer()
    data.items.add(new File([bytes], 'one.png', { type: 'image/png' }))
    data.items.add(new File([bytes], 'two.png', { type: 'image/png' }))
    document.querySelector('.cm-table-cell-active .cm-content')!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    )
  }, PNG)
  // Side by side: a cell is one line.
  await expect.poll(() => readFile('note.md'), { timeout: 8000 }).toContain('| 时间 | 3![[one.png]] ![[two.png]] |')
  await expect(table().locator('tbody tr')).toHaveCount(2)

  await page.keyboard.type(' [[#Res')
  const list = panel().locator('.cm-tooltip-autocomplete')
  await expect(list.getByRole('option').first()).toContainText('Results')
  await page.waitForTimeout(150)
  await page.keyboard.press('Enter')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('![[two.png]] [[#Results]] |')

  // A web address pasted over a word makes it a link, as in the note.
  await page.keyboard.type(' book')
  for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowLeft')
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'https://example.org/b')
    document.querySelector('.cm-table-cell-active .cm-content')!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    )
  })
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('[[#Results]] [book](https://example.org/b) |')
})

test('centers the whole table from a cell, and drops snippet stops on undo', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '速度' }))
  await page.keyboard.press('End')
  await page.keyboard.type(' mk')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 速度 $')
  // Undone: the formula's stops go with it, and Tab is the table's again.
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).not.toContain('速度 $')
  await page.keyboard.press('Tab')
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)

  await page.keyboard.press(`${mod}+Shift+c`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/<div align="center">\n\n\| 量/)
  expect(await readFile('note.md')).not.toMatch(/<div align="center"> /)
  // Still the same cell, of the same table.
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('End')
  await page.keyboard.type('Z')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/\| a \$v\^2\$ bZ +\|/)
})

test('shows formatting marks in the cell being edited once the mode shows them', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x **b** | z |\n\nlast line\n')
  await editCell(table().locator('td').first())
  await page.keyboard.press('Home')
  await expect(active()).toHaveText('x b')
  await chooseFromNextMenu('Live Preview with Markers')
  await page.locator('.mode-button').click()
  await expect(active()).toHaveText('x **b**')
  await expect(active().locator('.cm-editor')).toHaveCount(1)
})

test('moves sideways only through the cells the table shows', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x | y | z |\n| p | q |\n\nlast line\n')
  await editCell(table().locator('td', { hasText: 'y' }))
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await expect(table().locator('tr').nth(2).locator('td').first()).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('ArrowLeft')
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.type('!')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y! | z |')
})

test('follows file and folder links without exposing the table source', async () => {
  await fs.mkdir(path.join(workspace, 'Files', 'Set 1'), { recursive: true })
  await fs.writeFile(path.join(workspace, 'Files', 'grader.py'), '# Grader\n')
  const note = '| Student | Staff | Grader |\n| --- | --- | --- |\n' +
    '| [**Folder**](Files/Set%201) | [Missing](Files/missing) | [Script](Files/grader.py) |\n\nlast line\n'
  await openNote(note)
  await table().locator('a strong').click()
  await expect(treeItem('Set 1')).toHaveAttribute('aria-expanded', 'true')
  await expect(active()).toHaveCount(0)
  await table().getByText('Missing').click()
  await expect(page.getByText('Cannot find Files/missing in this workspace.')).toBeVisible()
  await expect(active()).toHaveCount(0)
  await table().getByText('Script').click()
  await expect(editor('Files/grader.py')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(1)
  await page.locator('.nav-back').click()
  await expect(table()).toBeVisible()
  expect(await readFile('note.md')).toBe(note)
  // The padding beside the link still opens the cell editor.
  await table().locator('td').first().click({ position: { x: 3, y: 8 } })
  await expect(active().locator('.cm-content')).toBeFocused()
})

test('opens rendered table links in new tabs while editing another cell and in Reading View', async () => {
  await fs.writeFile(path.join(workspace, 'One.md'), 'Intro\n\n## Details\n')
  await fs.writeFile(path.join(workspace, 'Two.md'), 'Second note\n')
  await openNote('> [!info] Table\n> | A | B |\n> | --- | --- |\n> | [[One#Details\\|first]] [second](Two.md) | Other |\n\nlast line\n')
  await editCell(table().getByText('Other'))
  await table().getByText('first').click({ modifiers: [mod] })
  await expect(editor('One.md')).toBeVisible()
  await expect(page.locator('.status-bar')).toContainText('Ln 3, Col 1')
  await page.locator('.dv-tab', { hasText: 'note.md' }).click()
  await expect(table().locator('.grid-selected')).toHaveCount(0)
  await chooseFromNextMenu('Reading View')
  await page.locator('.mode-button').click()
  await table().getByText('second').click({ button: 'middle' })
  await expect(editor('Two.md')).toBeVisible()
  await expect(page.locator('.dv-tab')).toHaveCount(3)
})

test('previews an aliased link while the cursor is in another table cell', async () => {
  await openNote('| 链接 | 说明 |\n| --- | --- |\n| [[表格练习|练习表]] | 带别名 |\n\nlast line\n')
  await editCell(table().locator('th').first())
  const preview = page.locator('.link-preview')
  await table().getByText('练习表', { exact: true }).hover()
  // The target can appear on disk before the workspace index has caught up.
  await fs.writeFile(path.join(workspace, '表格练习.md'), '# 示例\n\n练习表的内容\n')
  await page.keyboard.down(mod)
  await expect(preview).toContainText('练习表的内容')
  await page.keyboard.up(mod)
  await expect(active().locator('.cm-content')).toBeFocused()
  await preview.locator('.link-preview-title').click()
  await expect(editor('表格练习.md')).toBeVisible()
})

test('distinguishes neighboring links in a rendered callout table on hover', async () => {
  await fs.writeFile(path.join(workspace, 'One.md'), '# Intro\n\nFirst part\n\n# Details\n\nDetails only\n')
  await fs.writeFile(path.join(workspace, 'Two.md'), 'Second note\n')
  await openNote('> [!info] Table\n> | A | B |\n> | --- | --- |\n> | [[One#Details\\|first]] [second](Two.md) | Other |\n\nlast line\n')
  await page.evaluate(() => window.stemma.settings.update({ linkPreview: 'hover' }))
  const preview = page.locator('.link-preview')
  await table().getByText('first', { exact: true }).hover()
  await expect(preview.locator('.link-preview-title')).toContainText('Details')
  await expect(preview).toContainText('Details only')
  await table().getByText('second', { exact: true }).hover()
  await expect(preview).toContainText('Second note')
  await page.mouse.move(0, 0)
  await expect(preview).toHaveCount(0)
  await expect(active()).toHaveCount(0)
})

test('numbers footnotes and previews links in the cell being edited, as in the note', async () => {
  await fs.writeFile(path.join(workspace, 'Other.md'), '# Other\n\nOther text here\n')
  await openNote('| A | B |\n| --- | --- |\n| v[^s] see [[Other]] | z |\n\nlast line\n\n[^s]: The source.\n')
  await editCell(table().locator('td').first())
  await page.keyboard.press('End')
  // The footnote's number, from its definition below the table.
  await expect(active().locator('.cm-footnote-widget-ref')).toHaveText('1')
  await expect(active().locator('.cm-footnote-missing')).toHaveCount(0)

  // The link's preview, with the key held over it.
  await active().locator('.cm-wikilink').hover()
  await page.keyboard.down(mod)
  await expect(page.locator('.link-preview')).toContainText('Other text here')
  await page.keyboard.up(mod)
  await page.mouse.move(0, 0)
  await page.keyboard.press('Escape')

  // A press on the number goes to the definition, in the note.
  await editCell(table().locator('td').first())
  await active().locator('.cm-footnote-widget-ref').click()
  await expect(active()).toHaveCount(0)
  await page.keyboard.type('Really: ')
  await expect(panel().locator('.cm-content')).toContainText('[^s]: Really: The source.')
  // Let autosave replace the file before opening it for reading on Windows.
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('note.md')).toContain('[^s]: Really: The source.')
})

test('scrolls a long table to the cell moved to', async () => {
  const rows = Array.from({ length: 60 }, (_, i) => `| r${i} | ${i} |`).join('\n')
  await openNote(`last line\n\n| A | B |\n| --- | --- |\n${rows}\n`)
  await editCell(table().locator('td', { hasText: /^r0$/ }))
  for (let i = 0; i < 55; i++) await page.keyboard.press('ArrowDown')
  await expect(table().locator('td', { hasText: /^r55$/ })).toHaveClass(/cm-table-cell-active/)
  await expect(active()).toBeInViewport()
})

test('goes sideways into the empty cells of a short row', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x |\n| a | b |\n\nlast line\n')
  await editCell(table().locator('td', { hasText: /^a$/ }))
  await page.keyboard.press('Home')
  await page.keyboard.press('ArrowLeft')
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.type('y')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y |\n| a | b |')
})

test('edits a table with a line lacking its outer bars as its source', async () => {
  await openNote('| A | B |\n--- | ---\n| x | y |\n\nlast line\n')
  await table().locator('td', { hasText: /^x$/ }).click()
  await expect(active()).toHaveCount(0)
  await expect(panel().locator('.cm-line', { hasText: '| x | y |' })).toBeVisible()
})

test('tabs through the empty cells of a short row, and takes changed settings in the cell being edited', async () => {
  await page.evaluate(() => window.stemma.settings.update({ tableFormat: false }))
  await openNote('| A | B |\n| --- | --- |\n| x |\n| a | b |\n\nlast line\n')
  await editCell(table().locator('td', { hasText: /^x$/ }))
  await page.keyboard.press('Tab')
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.type('y')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y |\n| a | b |')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(table().locator('tr').nth(1).locator('td').nth(1)).toHaveClass(/cm-table-cell-active/)

  // Math snippets turned off: `mk` stays as typed in the cell.
  await page.evaluate(() => window.stemma.settings.update({ mathSnippets: false, tableFormat: true }))
  await page.waitForTimeout(300)
  await expect(active()).toHaveCount(1)
  await page.keyboard.press('End')
  await page.keyboard.type(' mk')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| x | y mk |')
  await page.evaluate(() => window.stemma.settings.update({ mathSnippets: true }))
})

test('a snippet in a cell is an undo step of its own, and a search onto the delimiter row shows the source', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press('End')
  await page.keyboard.type(' mk')
  await page.keyboard.type('xsr')
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | 3 $x^{2}$ |')
  // Undone: the trigger as typed, not the typing before it.
  await page.keyboard.press(`${mod}+z`)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toContain('| 时间 | 3 $xsr$ |')

  await page.keyboard.press(`${mod}+f`)
  await page.keyboard.type('---')
  await page.keyboard.press('Enter')
  await expect(active()).toHaveCount(0)
  await expect(panel().locator('.cm-line', { hasText: '| --- | --- |' })).toBeVisible()
})

test('tabbing through a table aligns it without displacing the last edit', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x | y | z |\n\nlast line\n')
  await page.keyboard.press('End')
  await page.keyboard.type('!')
  await editCell(table().locator('td', { hasText: /^y$/ }))
  await page.keyboard.press('Tab')
  await expect(table().locator('th')).toHaveCount(3)
  await page.keyboard.press(`${mod}+Shift+Backspace`)
  await expect(panel().locator('.cm-edit-destination')).toHaveText('last line!')
})

test('shows the column that lining up adds to the header, and steps over the dollar put in for a bar without snippets', async () => {
  // Off from the start: a change of settings remakes the cell's editor, which would race the keys below.
  await page.evaluate(() => window.stemma.settings.update({ mathSnippets: false }))
  await openNote('| A | B |\n| --- | --- |\n| x | y | z |\n| p | q |\n\nlast line\n')
  await editCell(table().locator('td', { hasText: /^y$/ }))
  await page.keyboard.press('Tab')
  // Lined up, the header has a third column, which the table shows; Tab went on into it.
  await expect(table().locator('th')).toHaveCount(3)
  await expect(active()).toHaveText('z')

  await editCell(table().locator('tr').nth(2).locator('td').first())
  await page.keyboard.press('End')
  for (const key of [' ', '$', '|', 'x', '|', '$', ' ', 'k']) await page.keyboard.type(key)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/\| p \$\|x\|\$ k +\|/)
  // Display math too: its bars stay unescaped, and the closing dollars are stepped over.
  for (const key of [' ', '$', '$', '|', 'y', '|', '$', '$', ' ', 'm']) await page.keyboard.type(key)
  await expect.poll(() => readFile('note.md'), { timeout: 5000 }).toMatch(/\| p \$\|x\|\$ k \$\$\|y\|\$\$ m +\|/)
  await page.evaluate(() => window.stemma.settings.update({ mathSnippets: true }))
})

test('shows the note\'s spelling and step-check marks in the cell being edited', async () => {
  await openNote('| A | B |\n| --- | --- |\n| exmaple | $p = mv = 2mv$ |\n\nlast line\n')
  await editCell(table().locator('td', { hasText: 'exmaple' }))
  await expect(active().locator('.cm-spell-mark')).toHaveText('exmaple', { timeout: 20_000 })
  // The note's step check too, on the formula in the next cell.
  await page.keyboard.press('Tab')
  await page.keyboard.press('End')
  await expect(active().locator('.cm-lintRange-error, .cm-lintRange-warning')).not.toHaveCount(0)
})

test('shows the source of a row ending in an escaped bar', async () => {
  await openNote('| A | B |\n| --- | --- |\n| x | y\\| |\n| p | q\\|\n\nlast line\n')
  await table().locator('td', { hasText: /^p$/ }).click()
  await expect(active()).toHaveCount(0)
  await expect(panel().locator('.cm-line', { hasText: '| p | q\\|' })).toBeVisible()
  expect(await readFile('note.md')).toContain('| p | q\\|\n')
})

test('keeps the table being edited bright in focus mode, and offers the note\'s symbols in a cell', async () => {
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true, focusUnit: 'line' }))
  await openNote('Given $v_{max}$ above.\n\n| A | B |\n| --- | --- |\n| x | y |\n\nlast line\n')
  await editCell(table().locator('td', { hasText: /^y$/ }))
  await expect(panel().locator('.cm-content > [data-focus-dim] .cm-table-cell-active')).toHaveCount(0)
  await expect(active()).toHaveCount(1)

  await page.keyboard.press('End')
  await page.keyboard.type(' mkv_')
  await expect(page.locator('.cm-tooltip-autocomplete').getByRole('option', { name: /v_\{max\}/ })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.evaluate(() => window.stemma.settings.update({ focusMode: false }))
})

test('stops editing cells when the table is gone from the note on disk', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await fs.writeFile(path.join(workspace, 'note.md'), NOTE.replace('| --- | --- |', '| x | --- |'))
  await expect(table()).toHaveCount(0)
  await expect(panel().locator('.cm-editor.cm-table-cells-editing')).toHaveCount(0)
})

test('reads a cell starting with a fence as text in the table, with its formula still math', async () => {
  await openNote('| A | B |\n| --- | --- |\n| ``` $x$ | y |\n\nlast line\n')
  await editCell(table().locator('td').first())
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowLeft')
  // Inside the formula: the commands of math are offered, as in a formula of the note.
  await page.keyboard.type(' + \\alp')
  await expect(page.locator('.cm-tooltip-autocomplete').getByRole('option').first()).toHaveText(/^\\alpha/)
  await page.keyboard.press('Escape')
})

test('pairs quotes in a cell as in the rest of the note', async () => {
  await openNote()
  await editCell(table().locator('td', { hasText: '3' }))
  await page.keyboard.press('End')
  // In text, a quote comes alone unless the setting asks for its pair.
  await page.keyboard.type(' "s')
  await expect(active()).toHaveText('3 "s')
  await page.evaluate(() => window.stemma.settings.update({ pairQuotes: true }))
  await page.keyboard.type(' "')
  await expect(active()).toHaveText('3 "s ""')
  // In math, never: a prime is typed as it reads.
  await page.keyboard.press('End')
  await page.keyboard.type(' $f$')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.type("''")
  await expect(active().locator('.cm-content')).toHaveText(`3 "s "" $f''$`)
  // On Windows, opening the old file repeatedly can overlap autosave's replacement.
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('note.md')).toContain(`| 时间 | 3 "s "" $f''$ |`)
  await page.evaluate(() => window.stemma.settings.update({ pairQuotes: false }))
  await page.keyboard.press('Escape')
})

test('arrows cross the empty quote line between two callout tables in both directions', async () => {
  const grid = '> | A | B |\n> | --- | --- |\n> | x | y |'
  const note = `> [!info] Values\n${grid}\n> \n${grid}\n\nlast line\n`
  await openNote(note)
  const first = table().first()
  const second = table().last()
  await expect(table()).toHaveCount(2)
  await editCell(first.locator('td').last())
  await page.keyboard.press('End')
  await page.keyboard.press('ArrowRight')
  await expect(second.locator('th').first()).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('ArrowLeft')
  await expect(first.locator('td').last()).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('ArrowDown')
  await expect(second.locator('th').first()).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('ArrowUp')
  await expect(first.locator('td').first()).toHaveClass(/cm-table-cell-active/)
  await page.keyboard.press('Escape')
  await expect(active()).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect(second.locator('th').first().locator('.cm-content')).toBeFocused()
  expect(await readFile('note.md')).toBe(note)
})

test('previews and follows a custom anchor in the same note from a rendered table', async () => {
  const source = '| Practice |\n| --- |\n| [Try H8](#trial) |\n\n<a id="trial"></a>\n\nTry the refactor.\n\n## End\nlast line\n'
  await openNote(source)
  const link = table().getByText('Try H8')
  await link.hover()
  await page.keyboard.down(mod)
  const preview = page.locator('.link-preview')
  await expect(preview).toContainText('Try the refactor.')
  await expect(preview).not.toContainText('last line')
  await page.keyboard.up(mod)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await link.click()
  await expect(page.locator('.status-bar')).toContainText('Ln 7, Col 1')
  await expect(table()).toBeVisible()
  expect(await readFile('note.md')).toBe(source)
})
