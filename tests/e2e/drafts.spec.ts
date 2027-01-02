import { expect, test } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, base, chooseFromNextMenu, editor, launch, modifier, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()
// The chemistry engine and the editor take a while to load the first time.
test.setTimeout(90_000)

/** A Python that can start Jupyter kernels, or null. */
function jupyterPython(): string | null {
  for (const command of process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python']) {
    try {
      return execFileSync(command, ['-c', 'import ipykernel, jupyter_client, sys; print(sys.executable)'], { encoding: 'utf8', timeout: 30000 }).trim()
    } catch {
      // Not this one.
    }
  }
  return null
}

const bar = () => page.locator('.drafts')
const clear = () => bar().locator('.draft-clear')

/** Chooses a View menu item, as its keys would: keys pressed in a test do not reach the menu bar. */
async function menu(label: string): Promise<void> {
  await app.evaluate(({ Menu }, wanted) => {
    const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View')
    const item = view?.submenu?.items.find((candidate) => candidate.label === wanted)
    if (!item) throw new Error(`No menu item ${wanted}`)
    item.click()
  }, label)
}

/** Makes the next save dialog answer with `file`, since native dialogs cannot be used from a test. */
async function answerSaveDialog(file: string): Promise<void> {
  await app.evaluate(({ dialog }, chosen) => {
    const original = dialog.showSaveDialog
    dialog.showSaveDialog = (async () => {
      dialog.showSaveDialog = original
      return { canceled: false, filePath: chosen }
    }) as typeof dialog.showSaveDialog
  }, file)
}

test('keeps a code draft through a restart, saves it as a file and clears it with two clicks', async () => {
  // Hidden at first; the title bar's button shows it.
  await expect(bar()).toHaveCount(0)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await expect(bar()).toBeVisible()
  await bar().getByRole('tab', { name: 'Code Draft' }).click()
  await expect(clear()).toBeDisabled()

  await bar().getByRole('radio', { name: 'Program' }).click()
  await bar().locator('.draft-code-editor .cm-content').click()
  await page.keyboard.type('print(6 * 7)')
  // Something to lose: the bin is red and the tab has a dot.
  await expect(clear()).toHaveAttribute('data-filled', 'true')
  await expect(bar().getByRole('tab', { name: 'Code Draft' })).toHaveAttribute('data-filled', 'true')
  await page.keyboard.press(`${modifier}+Enter`)
  await expect(page.locator('.output-panel .output-body')).toContainText('42', { timeout: 20_000 })
  // Run again, after the output panel has drawn the page again, runs the whole code still.
  await expect(bar().locator('.draft-text-button[data-primary]')).toBeEnabled({ timeout: 20_000 })
  await bar().locator('.draft-text-button[data-primary]').click()
  await expect(page.locator('.output-panel .output-body')).toContainText('42', { timeout: 20_000 })
  await expect(page.locator('.output-panel .output-body')).not.toContainText('Error')

  // After a restart the bar is open on the draft, as it was.
  await page.waitForTimeout(800)
  await app.close()
  await launch()
  await expect(bar()).toBeVisible()
  await expect(bar().locator('.draft-code-editor .cm-content')).toHaveText('print(6 * 7)')

  // Saved as a file of its own in the folder, it opens in a tab.
  await answerSaveDialog(path.join(workspace, 'Code draft.py'))
  await bar().getByRole('button', { name: 'Save as a document…' }).click()
  await expect.poll(() => fs.readFile(path.join(workspace, 'Code draft.py'), 'utf8').catch(() => '')).toBe('print(6 * 7)\n')
  await expect(editor('Code draft.py')).toBeVisible()

  // One click only asks for the second; the draft stays.
  await clear().click()
  await expect(clear()).toHaveAttribute('data-armed', 'true')
  await expect(clear()).toHaveAttribute('aria-label', 'Click again to clear')
  await expect(clear()).not.toHaveAttribute('data-armed', 'true', { timeout: 3000 })
  await expect(bar().locator('.draft-code-editor .cm-content')).toHaveText('print(6 * 7)')
  // Two in a row clear it, and forget it on disk too.
  await clear().dblclick()
  await expect(bar().locator('.draft-program .panel-empty')).toHaveText('No code yet.')
  await expect(clear()).toBeDisabled()
  await expect.poll(() => fs.readdir(path.join(base, 'user-data', 'drafts')).catch(() => [])).toEqual([])

  // Its menu item, and its key, hides the bar when its tab is in front, and shows it again.
  await menu('Code Draft')
  await expect(bar()).toBeHidden()
  await menu('Code Draft')
  await expect(bar()).toBeVisible()
  await menu('Toggle Right Sidebar')
  await expect(bar()).toBeHidden()
})

test('keeps the code draft controls together and reachable at the narrowest sidebar width', async () => {
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await bar().getByRole('tab', { name: 'Code Draft' }).click()
  const toolbar = bar().locator('.draft-code .draft-toolbar')
  const actions = toolbar.getByRole('button')
  await expect(actions).toHaveCount(3)
  await expect(toolbar.getByRole('button', { name: 'Interrupt' })).toBeDisabled()
  await expect(toolbar.getByRole('button', { name: 'Restart' })).toBeDisabled()

  await page.getByRole('separator', { name: 'Resize the scratchpad' }).press('Home')
  const fits = () => toolbar.evaluate((row) => row.scrollWidth <= row.clientWidth)
  await expect.poll(fits).toBe(true)
  const boxes = await actions.evaluateAll((buttons) => buttons.map((button) => {
    const { width, height, y } = button.getBoundingClientRect()
    return { width, height, y }
  }))
  for (const box of boxes) {
    expect(box.width).toBeGreaterThanOrEqual(24)
    expect(box.height).toBeGreaterThanOrEqual(24)
    expect(box.y).toBe(boxes[0].y)
  }
  await expect(actions.locator('svg')).toHaveCount(3)

  await toolbar.getByRole('radio', { name: 'Program' }).click()
  await toolbar.getByRole('combobox').selectOption('java')
  await expect(toolbar.getByRole('button', { name: 'Run', exact: true })).toBeVisible()
  await expect.poll(fits).toBe(true)
})

test('runs Python cells in a kernel started in the open folder', async () => {
  const python = jupyterPython()
  test.skip(!python, 'no Python with Jupyter is installed')
  test.setTimeout(120_000)
  // The Python found on PATH may not have Jupyter (it doesn't on the macOS runner), so use the one that does.
  await page.evaluate((pythonPath) => window.stemma.settings.update({ pythonPath }), python ?? undefined)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(python)
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await bar().getByRole('tab', { name: 'Code Draft' }).click()
  const cell = bar().locator('.nb-cell').first()
  await cell.locator('.cm-content').click()
  await page.keyboard.type('import os; x = 6 * 7; print(sorted(os.listdir(".")))')
  await page.keyboard.press('Shift+Enter')
  await expect(cell.locator('.nb-outputs')).toContainText("'README.md'", { timeout: 60_000 })
  // Shift+Enter on the last cell adds one, and the kernel remembers.
  await page.keyboard.type('x')
  await page.keyboard.press('Shift+Enter')
  await expect(bar().locator('.nb-cell').nth(1).locator('.nb-outputs')).toContainText('42', { timeout: 30_000 })
  // Hiding the bar keeps the kernel and what it holds.
  await page.getByRole('banner').getByRole('button', { name: 'Hide right sidebar' }).click()
  await expect(bar()).toBeHidden()
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  const third = bar().locator('.nb-cell').nth(2)
  await third.locator('.cm-content').click()
  await page.keyboard.type('x + 1')
  await page.keyboard.press('Shift+Enter')
  await expect(third.locator('.nb-outputs')).toContainText('43', { timeout: 30_000 })
})

test('draws a structure that stays as a draft and goes into a note', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md')).toBeVisible()
  await menu('Structure Draft')
  const panel = bar().locator('.draft-structure')
  await expect(panel.locator('[data-canvasmode="molecules-mode"]')).toBeVisible({ timeout: 40_000 })
  await expect(clear()).toBeDisabled()

  // An atom placed on the canvas is kept as the draft.
  await expect(async () => {
    await panel.getByTestId('right-toolbar').getByText('N', { exact: true }).click()
    const canvas = await panel.locator('[data-canvasmode="molecules-mode"]').boundingBox()
    if (!canvas) throw new Error('no canvas')
    await page.mouse.click(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.4)
    await expect(clear()).toBeEnabled({ timeout: 3_000 })
  }).toPass({ timeout: 40_000 })
  await expect.poll(() => fs.readFile(path.join(base, 'user-data', 'drafts', 'chemistry.json'), 'utf8').catch(() => '')).toContain('"N"')

  // Saved as a file right after a change, the file has that change too.
  await panel.getByTestId('right-toolbar').getByText('O', { exact: true }).click()
  const canvas = await panel.locator('[data-canvasmode="molecules-mode"]').boundingBox()
  if (!canvas) throw new Error('no canvas')
  await page.mouse.click(canvas.x + canvas.width * 0.2, canvas.y + canvas.height * 0.7)
  await answerSaveDialog(path.join(workspace, 'Structure draft.ket'))
  await bar().getByRole('button', { name: 'Save as a document…' }).click()
  await expect.poll(() => fs.readFile(path.join(workspace, 'Structure draft.ket'), 'utf8').catch(() => '')).toContain('"O"')

  // Into the note at the cursor, as a SMILES block.
  await treeItem('hw1.md').click()
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await bar().getByRole('button', { name: 'Insert into note' }).click()
  await expect.poll(() => fs.readFile(path.join(workspace, 'notes', 'hw1.md'), 'utf8')).toMatch(/```smiles\nN\.O\n```/)

  // Two clicks clear the canvas at once, with no loading dots left over the drawing.
  await clear().dblclick()
  await expect(clear()).toBeDisabled()
  await expect(panel.locator('[data-canvasmode="molecules-mode"] text').filter({ hasText: /^[NO]$/, visible: true })).toHaveCount(0)
  await expect(panel.locator('[class*="loadingCircles"]')).toHaveCount(0)
  await expect.poll(() => fs.readFile(path.join(base, 'user-data', 'drafts', 'chemistry.json'), 'utf8').catch(() => '')).toBe('')
})

test('keeps element buttons and electron tools reachable in narrow, zoomed and expanded structure drafts', async () => {
  await treeItem('README.md').click()
  await menu('Structure Draft')
  const panel = bar().locator('.draft-structure')
  const elements = panel.getByTestId('right-toolbar')
  const tools = panel.getByRole('toolbar', { name: 'Electrons and arrows' })
  const pairs = tools.getByRole('button', { name: 'Lone pairs', exact: true })
  await expect(tools).toBeVisible({ timeout: 40_000 })
  const checkTools = async () => {
    await expect.poll(async () => {
      const atoms = await elements.boundingBox()
      const strip = await tools.boundingBox()
      return !!atoms && !!strip && atoms.y + atoms.height <= strip.y
    }).toBe(true)
    await pairs.click()
    await expect(pairs).toHaveAttribute('aria-pressed', 'true')
    await pairs.click()
    await elements.getByText('N', { exact: true }).click()
    await elements.getByText('O', { exact: true }).click()
  }
  for (const [width, height, zoom] of [[960, 720, 1], [720, 600, 1], [1280, 720, 1.25]]) {
    await app.evaluate(({ BrowserWindow }, [w, h, factor]) => {
      const win = BrowserWindow.getAllWindows()[0]
      win.setContentSize(w, h)
      win.webContents.setZoomFactor(factor)
    }, [width, height, zoom])
    await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(width / zoom)
    await expect.poll(async () => (await page.locator('.main').boundingBox())!.width).toBeGreaterThanOrEqual(359)
    await checkTools()
  }
  const left = page.locator('.sidebar')
  const before = (await left.boundingBox())!.width
  await bar().locator('.side-bar-expand').click()
  await expect(bar()).toHaveAttribute('data-expanded', 'true')
  expect((await left.boundingBox())!.width).toBe(before)
  await checkTools()
})

test('works out calculations that stay as a draft and go into a note', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md')).toBeVisible()
  // The note takes the focus once it has loaded: wait for that, or it takes it from the draft later.
  await expect(editor('notes/hw1.md').locator('.cm-content')).toBeFocused()
  await menu('Calculator')
  const input = bar().locator('.calc-input')
  await expect(input).toBeFocused()
  await expect(clear()).toBeDisabled()

  // Worked out as typed, with its fraction.
  await page.keyboard.type('1 + 1/3')
  await page.keyboard.press('Enter')
  const entries = bar().locator('.calc-entry')
  await expect(entries).toHaveCount(1)
  await expect(entries.first().locator('.calc-entry-value')).toContainText('1.333333333')
  await expect(entries.first().locator('.calc-entry-exact annotation')).toHaveText('\\frac{4}{3}')
  await expect(input).toHaveValue('')
  await expect(clear()).toHaveAttribute('data-filled', 'true')
  // A line that starts with an operator goes on from the last result.
  await page.keyboard.type('*3')
  await page.keyboard.press('Enter')
  await expect(entries).toHaveCount(2)
  await expect(entries.last().locator('.calc-entry-value')).toContainText('4')

  // Into the note at the cursor, as math.
  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await entries.first().hover()
  await entries.first().getByRole('button', { name: 'Insert into Note' }).click()
  await expect.poll(() => fs.readFile(path.join(workspace, 'notes', 'hw1.md'), 'utf8')).toContain('= \\frac{4}{3}')

  // Kept through a restart.
  await page.waitForTimeout(300)
  await app.close()
  await launch()
  await expect(bar()).toBeVisible()
  await expect(bar().locator('.calc-entry')).toHaveCount(2)
  await expect(bar().locator('.calc-entry-input').last().locator('annotation')).toHaveText('\\left(\\frac{4}{3}\\right) \\cdot 3')

  // Saved as a note, each calculation as display math.
  await answerSaveDialog(path.join(workspace, 'Calculations.md'))
  await bar().getByRole('button', { name: 'Save as a document…' }).click()
  await expect.poll(() => fs.readFile(path.join(workspace, 'Calculations.md'), 'utf8').catch(() => '')).toMatch(/^\$\$\n.*\\frac\{4\}\{3\}\n\$\$\n/)

  // Two clicks in a row clear it.
  await clear().dblclick()
  await expect(bar().locator('.calc-entry')).toHaveCount(0)
  await expect(clear()).toBeDisabled()
})

test('draws a plot draft below its lines, with sliders, and puts it into a note', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await expect(editor('notes/hw1.md')).toBeVisible()
  // The note takes the focus once it has loaded: wait for that, or it takes it from the draft later.
  await expect(editor('notes/hw1.md').locator('.cm-content')).toBeFocused()
  await menu('Plot Draft')
  const page_ = bar().locator('.draft-plot')
  const prompt = () => page_.locator('.cm-content').evaluate((line) => getComputedStyle(line, '::before').content)
  await expect.poll(prompt).toContain('Type an equation here')
  await expect(page_.locator('.cm-plot-hint')).toBeHidden()
  await expect(page_.locator('.panel-empty')).toHaveCount(0)
  await expect(clear()).toBeDisabled()
  // Click the line, not the middle of the editor: that can be the picture, which keeps the focus where it was.
  await page_.locator('.cm-line').first().click()
  await expect(page_.locator('.cm-content')).toBeFocused()
  // Plot drafts inherit the note's math snippets, including sin → \sin.
  await page.keyboard.type('y = a sin x')
  await page.keyboard.press('Enter')
  await page.keyboard.type('a = 2')
  // The fences are hidden: only the lines show, and the picture below them.
  await expect(page_.locator('.cm-line')).toHaveText(['y = a \\sin x', 'a = 2'])
  await expect(page_.locator('.cm-plot svg path[stroke="#2f7fe0"]')).toHaveCount(1)
  await expect(page_.locator('.cm-plot input[type=range]')).toHaveValue('2')
  expect(await prompt()).toBe('none')
  await expect(clear()).toHaveAttribute('data-filled', 'true')
  // Moved, the picture shows its reset button, on one line with the buttons beside it.
  const figure = page_.locator('.cm-plot-figure')
  const box = (await figure.boundingBox())!
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width / 2 + 30, box.y + box.height / 2 + 20, { steps: 5 })
  await page.mouse.up()
  await expect(page_.locator('.cm-plot-reset')).toBeVisible()
  const reset = (await page_.locator('.cm-plot-reset').boundingBox())!
  const copy = (await page_.locator('.cm-plot-copy').boundingBox())!
  expect(Math.abs(copy.y - reset.y)).toBeLessThan(1)
  expect(copy.x + copy.width).toBeLessThan(reset.x)
  // Select all and delete: the fences stay.
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.press('Backspace')
  await expect(page_.locator('.cm-line')).toHaveText([''])
  await page.keyboard.type('y = x^2')
  await expect(page_.locator('.cm-plot svg path[stroke="#2f7fe0"]')).toHaveCount(1)
  // Backspace at the start and Delete at the end leave the line breaks by the fences.
  await page.keyboard.press('Home')
  await page.keyboard.press('Backspace')
  await page.keyboard.press('End')
  await page.keyboard.press('Delete')
  await expect(page_.locator('.cm-line')).toHaveText(['y = x^2'])
  await expect(page_.locator('.cm-plot svg path[stroke="#2f7fe0"]')).toHaveCount(1)

  await editor('notes/hw1.md').locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await bar().getByRole('button', { name: 'Insert into note' }).click()
  await expect.poll(() => fs.readFile(path.join(workspace, 'notes', 'hw1.md'), 'utf8')).toMatch(/```plot\ny = x\^2\n```/)

  // Two clicks clear it.
  await clear().click()
  await clear().click()
  await expect(page_.locator('.cm-line')).toHaveText([''])
  await expect.poll(prompt).toContain('Type an equation here')
  await expect(page_.locator('.cm-plot-hint')).toBeHidden()
  await expect(page_.locator('.panel-empty')).toHaveCount(0)
})

test('keeps a problem copied from a note in the Markdown draft, works out its math and puts it back', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'figure.txt'), 'a block on a string')
  await fs.writeFile(path.join(workspace, 'notes', 'hw1.md'), '# Homework 1\n\nA block of mass $m = 2$ hangs from [[README]], as in [the figure](figure.txt).\n')
  await treeItem('notes').click()
  // The link to the figure is carried over only once the app knows the file, written just now.
  await expect(treeItem('figure.txt')).toBeVisible()
  await treeItem('hw1.md').click()
  const note = editor('notes/hw1.md')
  await expect(note.locator('.cm-content')).toBeFocused()
  // The list of files has caught up with figure.txt, written just now, once its link shows as one:
  // the draft reads links against that list.
  await expect(note.locator('.cm-filelink')).toHaveText('the figure')

  // The problem, selected in the note, goes to the end of the draft from the editor's menu.
  // From the start of the line to its end, away from the link in it, which a click would follow.
  const problem = note.locator('.cm-line', { hasText: 'A block' })
  await problem.click({ position: { x: 2, y: 8 } })
  const box = (await problem.boundingBox())!
  await problem.click({ modifiers: ['Shift'], position: { x: box.width - 2, y: box.height - 8 } })
  await chooseFromNextMenu('Copy to Markdown Draft')
  await problem.click({ button: 'right', position: { x: 2, y: 8 } })
  const draft = bar().locator('.draft-markdown')
  await expect(draft).toBeVisible()
  // The expand button can leave the selected draft in the overflow menu.
  const selected = bar().locator('.side-tab[aria-selected=true], .side-tab-more[data-active=true]')
  await expect(selected).toHaveAccessibleName(/^(More sidebar tabs · )?Markdown Draft$/)
  await expect(draft.locator('.cm-content')).toContainText('A block of mass')
  await expect(clear()).toHaveAttribute('data-filled', 'true')

  // Worked out in the draft: Work Out Result acts on the draft while it has the focus, with the values above.
  await draft.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('$W = 3m =$')
  await page.keyboard.press('ArrowLeft')
  await expect(draft.locator('.cm-content')).toBeFocused()
  await app.evaluate(({ BrowserWindow }) => {
    BrowserWindow.getAllWindows()[0].webContents.send('menu:command', 'evaluate-math')
  })
  await expect.poll(() => bar().locator('.draft-markdown .cm-content').textContent()).toContain('W = 3m = 6')
  // The note is as it was.
  expect(await fs.readFile(path.join(workspace, 'notes', 'hw1.md'), 'utf8')).toBe(
    '# Homework 1\n\nA block of mass $m = 2$ hangs from [[README]], as in [the figure](figure.txt).\n'
  )
  // Its link is read from the top of the folder in the draft.
  await expect
    .poll(() => fs.readFile(path.join(base, 'user-data', 'drafts', 'markdown.json'), 'utf8').catch(() => ''))
    .toContain('[the figure](notes/figure.txt)')

  // Into the note at its cursor.
  await note.locator('.cm-content').click()
  await page.keyboard.press(`${modifier}+End`)
  await bar().getByRole('button', { name: 'Insert into note' }).click()
  await expect
    .poll(() => fs.readFile(path.join(workspace, 'notes', 'hw1.md'), 'utf8'))
    .toMatch(/\(figure\.txt\)\.\nA block of mass \$m = 2\$ hangs from \[\[README\]\], as in \[the figure\]\(figure\.txt\)\.\n+\$W = 3m = 6\$\n?$/)

  // Kept through a restart.
  await page.waitForTimeout(800)
  await app.close()
  await launch()
  await expect(bar().locator('.draft-markdown .cm-content')).toContainText('W = 3m = 6')

  // Saved as a note in a folder, its links lead from there.
  await answerSaveDialog(path.join(workspace, 'notes', 'Solution.md'))
  await bar().getByRole('button', { name: 'Save as a document…' }).click()
  await expect
    .poll(() => fs.readFile(path.join(workspace, 'notes', 'Solution.md'), 'utf8').catch(() => ''))
    .toMatch(/^A block of mass \$m = 2\$ hangs from \[\[README\]\], as in \[the figure\]\(figure\.txt\)\.\n/)

  // Two clicks clear it.
  await clear().click()
  await clear().click()
  await expect(bar().locator('.draft-markdown .panel-empty')).toHaveText('This draft is empty.')
})

test('a table cell being edited in the Markdown draft has the draft\'s menu and takes changed settings', async () => {
  await page.getByRole('button', { name: 'Show right sidebar' }).click()
  await bar().getByRole('button', { name: 'More sidebar tabs' }).click()
  await bar().getByRole('menuitemradio', { name: 'Markdown Draft' }).click()
  const draft = bar().locator('.draft-markdown')
  await draft.locator('.cm-content').click()
  // In one piece, past the keys that line up a table being typed.
  await page.keyboard.insertText('| A | B |\n| --- | --- |\n| word | y |\n\nend')
  const cell = draft.locator('.cm-table-preview td', { hasText: 'word' })
  await cell.click()
  const active = draft.locator('.cm-table-cell-active .cm-content')
  await expect(active).toBeFocused()
  await page.keyboard.press(`${modifier}+a`)
  await chooseFromNextMenu('Bold')
  await active.click({ button: 'right' })
  await expect(active).toHaveText('**word**')
  await expect
    .poll(() => fs.readFile(path.join(base, 'user-data', 'drafts', 'markdown.json'), 'utf8').catch(() => ''))
    .toContain('| **word** | y |')

  // Math snippets turned off: `mk` stays as typed in the cell.
  const before = await active.elementHandle()
  await page.evaluate(() => window.stemma.settings.update({ mathSnippets: false }))
  // The cell's editor is made again with the new settings, and has the focus again.
  await expect.poll(() => before!.evaluate((element) => element.isConnected)).toBe(false)
  await expect(active).toBeFocused()
  await page.keyboard.press('End')
  await page.keyboard.type(' mk')
  await expect
    .poll(() => fs.readFile(path.join(base, 'user-data', 'drafts', 'markdown.json'), 'utf8').catch(() => ''))
    .toContain('| **word** mk | y |')
  await page.evaluate(() => window.stemma.settings.update({ mathSnippets: true }))
})

test('draft notifications restart on repeat and count each visible run separately from history', async () => {
  await menu('Calculator')
  const input = bar().locator('.calc-input')
  await expect(input).toBeVisible()
  await page.clock.install()
  const clearOnce = async () => {
    await input.fill('42')
    await input.press('Enter')
    await clear().dblclick()
    await expect(clear()).toBeDisabled()
  }
  const card = page.locator('.notification-stack .app-toast')
  await clearOnce()
  await expect(card).toHaveText('Draft cleared.')
  await page.clock.fastForward(1700)
  await clearOnce()
  await expect(card).toContainText('(×2)')
  await page.clock.fastForward(1700)
  await expect(card).toHaveAttribute('data-leaving', 'false')
  await page.clock.fastForward(1500)
  await expect(card).toHaveAttribute('data-leaving', 'true')
  await page.clock.fastForward(400)
  await expect(card).toHaveCount(0)

  await clearOnce()
  await expect(card).toHaveText('Draft cleared.')
  for (let i = 0; i < 4; i++) await clearOnce()
  await expect(card).toContainText('(×5)')
  await page.locator('.status-bell').click()
  const row = page.locator('.notification-history > div')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Draft cleared. (×7)')
  await expect(row.locator('time')).toHaveText(/\d\d:\d\d:\d\d/)
  await row.getByRole('button', { name: /Remove notification/ }).click()
  await expect(row).toHaveCount(0)
})

test('formats Python and C++ programs in drafts with one-step undo', async () => {
  await menu('Code Draft')
  await bar().getByRole('radio', { name: 'Program' }).click()
  const content = bar().locator('.draft-code-editor .cm-content')
  for (const [language, source, expected] of [['python', 'x=6*7', 'x = 6 * 7'], ['cpp', 'int x=6*7;', 'int x = 6 * 7;']]) {
    await bar().locator('.draft-language').selectOption(language)
    await content.click()
    await page.keyboard.press(modifier + '+a')
    await page.keyboard.insertText(source)
    await bar().locator('.draft-format').click()
    await expect(content).toContainText(expected)
    await page.keyboard.press(modifier + '+z')
    await expect(content).toHaveText(source)
  }
})
