import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, modifier, page, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

/** Chooses an item of the View menu, or of a submenu of it, as its keys would: keys pressed in a test do not reach the menu bar. */
async function viewMenu(...labels: string[]): Promise<void> {
  await app.evaluate(({ Menu }, path) => {
    let items = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View')?.submenu?.items ?? []
    for (const [index, label] of path.entries()) {
      const item = items.find((candidate) => candidate.label === label)
      if (!item) throw new Error(`No menu item ${label}`)
      if (index === path.length - 1) item.click()
      else items = item.submenu?.items ?? []
    }
  }, labels)
}

/** Whether a View menu item is checked. */
async function checked(label: string): Promise<boolean> {
  return app.evaluate(({ Menu }, wanted) => {
    const view = Menu.getApplicationMenu()?.items.find((item) => item.label === 'View')
    return view?.submenu?.items.find((item) => item.label === wanted)?.checked ?? false
  }, label)
}

/** The text of the lines of an editor that focus mode leaves bright. */
async function brightLines(file: string): Promise<string[]> {
  return editor(file)
    .locator('.cm-content')
    .evaluate((content) =>
      [...content.querySelectorAll('.cm-line')].filter((line) => !line.classList.contains('cm-focus-dim')).map((line) => line.textContent ?? '')
    )
}

const NOTE = [
  '# Forces',
  '',
  'Newton said a thing.',
  'It goes on here.',
  '',
  '$$',
  'F = ma',
  '$$',
  '',
  '- first item',
  '  - inner one',
  '- second item',
  '',
  '# Energy',
  '',
  'Kinetic.'
].join('\n')

test('dims the text away from the block of the cursor, and goes through line, block and section', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'focus.md'), NOTE)
  await treeItem('notes').click()
  await treeItem('focus.md').click()
  const note = editor('notes/focus.md')
  await note.locator('.cm-line', { hasText: 'It goes on' }).click()
  await expect(note.locator('.cm-focus-dim')).toHaveCount(0)

  await viewMenu('Focus Mode')
  await expect(note.locator('.cm-focus-dim').first()).toBeVisible()
  await expect.poll(() => brightLines('notes/focus.md')).toEqual(['Newton said a thing.', 'It goes on here.'])
  // The typeset math below is dimmed with the lines around it.
  await expect(note.locator('[data-focus-dim] .katex-display')).toHaveCount(1)
  await expect.poll(() => checked('Focus Mode')).toBe(true)
  const status = page.locator('.status-focus')
  await expect(status).toHaveText('Focus: Block')

  // A click on the status bar goes on to the next unit.
  await status.click()
  await expect(status).toHaveText('Focus: Section')
  // Everything under the first heading: its own lines and the math, and none of the next section.
  await expect.poll(async () => (await brightLines('notes/focus.md')).filter((line) => line !== '')).toEqual([
    'Forces',
    'Newton said a thing.',
    'It goes on here.',
    '• first item',
    '  • inner one',
    '• second item'
  ])
  await expect(note.locator('[data-focus-dim] .katex-display')).toHaveCount(0)
  await viewMenu('Next Focus Unit')
  await expect(status).toHaveText('Focus: Line')
  await expect.poll(() => brightLines('notes/focus.md')).toEqual(['It goes on here.'])
  await expect.poll(async () => (await storedSettings()).focusUnit).toBe('line')

  // Choosing a unit from the menu; then an item of a list is bright with the items under it.
  await viewMenu('Focus On', 'Block')
  await expect(status).toHaveText('Focus: Block')
  await note.locator('.cm-line', { hasText: 'first item' }).click()
  await expect.poll(() => brightLines('notes/focus.md')).toEqual(['• first item', '  • inner one'])

  await viewMenu('Focus Mode')
  await expect(note.locator('.cm-focus-dim, [data-focus-dim]')).toHaveCount(0)
  await expect(status).toHaveCount(0)
})

test('selects a unit directly and holds to see the note without moving the selection or switching units', async () => {
  await fs.writeFile(path.join(workspace, 'notes', 'focus.md'), NOTE)
  await treeItem('notes').click()
  await treeItem('focus.md').click()
  const note = editor('notes/focus.md')
  const status = page.locator('.status-focus')
  await note.locator('.cm-line', { hasText: 'It goes on' }).click()
  await viewMenu('Focus Mode')
  await chooseFromNextMenu('Line')
  await status.click({ button: 'right' })
  await expect(status).toHaveText('Focus: Line')
  await expect(note.locator('.cm-content')).toBeFocused()
  await page.keyboard.press('Shift+ArrowUp')
  await expect.poll(() => brightLines('notes/focus.md')).toEqual(['Newton said a thing.', 'It goes on here.'])
  const formula = note.locator('[data-focus-dim]:has(.katex-display)')
  const dim = note.locator('.cm-focus-dim').first()
  const opacity = await dim.evaluate((el) => getComputedStyle(el).opacity)
  expect(Number(opacity)).toBeLessThan(1)
  await status.hover()
  await page.mouse.down()
  await expect(dim).toHaveCSS('opacity', '1')
  await expect(formula).toHaveCSS('opacity', '1')
  await page.mouse.up()
  await expect(dim).toHaveCSS('opacity', opacity)
  await expect(status).toHaveText('Focus: Line')
  await expect(note.locator('.cm-content')).toBeFocused()
  await expect.poll(() => brightLines('notes/focus.md')).toEqual(['Newton said a thing.', 'It goes on here.'])
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => brightLines('notes/focus.md')).toEqual(['Newton said a thing.'])
  await status.focus()
  await chooseFromNextMenu('Section')
  await page.keyboard.press('Shift+F10')
  await expect(status).toHaveText('Focus: Section')
  await page.keyboard.down('Space')
  await expect(dim).toHaveCSS('opacity', '1')
  await page.keyboard.up('Space')
  await expect(dim).toHaveCSS('opacity', opacity)
  await expect(status).toHaveText('Focus: Section')
  await page.keyboard.press('Space')
  await expect(status).toHaveText('Focus: Line')
})

test('reveals only the active pane and restores it on blur, pointer cancellation or release outside', async () => {
  await treeItem('notes').click()
  await treeItem('hw1.md').click()
  await chooseFromNextMenu('Open Another View on the Right')
  await page.locator('.dv-tab', { hasText: 'hw1.md' }).click({ button: 'right' })
  await expect(editor('notes/hw1.md')).toHaveCount(2)
  await viewMenu('Focus Mode')
  const status = page.locator('.status-focus')
  const dim = page.locator('.dv-active-group .cm-focus-dim').first()
  const other = page.locator('.dv-inactive-group .cm-focus-dim').first()
  await expect(dim).toBeVisible()
  const opacity = await dim.evaluate((el) => getComputedStyle(el).opacity)
  await status.hover()
  await page.mouse.down()
  await expect(dim).toHaveCSS('opacity', '1')
  await expect(other).toHaveCSS('opacity', opacity)
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await expect(dim).toHaveCSS('opacity', opacity)
  await page.mouse.up()
  await expect(status).toHaveText('Focus: Block')
  await status.hover()
  await page.mouse.down()
  await expect(dim).toHaveCSS('opacity', '1')
  await status.dispatchEvent('pointercancel', { pointerId: 1, pointerType: 'mouse', isPrimary: true })
  await expect(dim).toHaveCSS('opacity', opacity)
  await page.mouse.up()
  await expect(status).toHaveText('Focus: Block')
  await status.hover()
  await page.mouse.down()
  await expect(dim).toHaveCSS('opacity', '1')
  await page.mouse.move(20, 20)
  await page.mouse.up()
  await expect(dim).toHaveCSS('opacity', opacity)
  await expect(status).toHaveText('Focus: Block')
  await status.click()
  await expect(status).toHaveText('Focus: Section')
})

test('focuses a function or class in code', async () => {
  await fs.writeFile(
    path.join(workspace, 'code', 'shape.py'),
    'class Shape:\n    def __init__(self):\n        self.n = 0\n\n    def grow(self):\n        self.n += 1\n\n\nprint(Shape().grow())\n'
  )
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true }))
  await treeItem('code').click()
  await treeItem('shape.py').click()
  const code = editor('code/shape.py')
  await code.locator('.cm-line', { hasText: 'self.n += 1' }).click()
  await expect.poll(() => brightLines('code/shape.py')).toEqual(['    def grow(self):', '        self.n += 1'])
  await viewMenu('Next Focus Unit')
  await expect.poll(() => brightLines('code/shape.py')).toEqual([
    'class Shape:',
    '    def __init__(self):',
    '        self.n = 0',
    '',
    '    def grow(self):',
    '        self.n += 1'
  ])
})

async function openNotebook(): Promise<void> {
  const cells = [
    { id: 'intro', cell_type: 'markdown', source: '# Forces\n\nFirst law.' },
    { id: 'mass', cell_type: 'code', source: 'm = 2\nprint(m)', execution_count: 1, outputs: [{ output_type: 'stream', name: 'stdout', text: '2\n' }] },
    { id: 'next', cell_type: 'markdown', source: '# Energy' },
    { id: 'raw', cell_type: 'raw', source: 'units\njoules' }
  ]
  await fs.writeFile(path.join(workspace, 'focus.ipynb'), JSON.stringify({
    nbformat: 4, nbformat_minor: 5, metadata: {}, cells: cells.map((cell) => ({ ...cell, metadata: {} }))
  }))
  await treeItem('focus.ipynb').click()
  await expect(page.locator('.nb-cell')).toHaveCount(4)
}

test('follows notebook cells, their outputs and Markdown sections in edit and command mode', async () => {
  await openNotebook()
  const intro = page.locator('[data-cell="intro"] .nb-markdown')
  const mass = page.locator('[data-cell="mass"]')
  const raw = page.locator('[data-cell="raw"]')
  const status = page.locator('.status-focus')
  const bright = () => page.locator('.nb-cell:not([data-focus-dim])').evaluateAll((cells) => cells.map((cell) => cell.getAttribute('data-cell')))
  await mass.locator('.cm-line').last().click()
  await viewMenu('Focus Mode')
  await expect(status).toHaveText('Focus: Block')
  await expect.poll(bright).toEqual(['mass'])
  const dim = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--focus-dim').trim())
  await expect(intro).toHaveCSS('opacity', dim)
  await status.hover()
  await page.mouse.down()
  await expect(intro).toHaveCSS('opacity', '1')
  await page.mouse.up()
  await expect(intro).toHaveCSS('opacity', dim)
  await expect(status).toHaveText('Focus: Block')
  await expect(mass.locator('.nb-outputs')).toHaveCSS('opacity', '1')
  await status.click()
  await expect(status).toHaveText('Focus: Section')
  await expect.poll(bright).toEqual(['intro', 'mass'])
  await status.click()
  await expect(status).toHaveText('Focus: Line')
  await expect(mass.locator('.cm-content')).toBeFocused()
  await expect(mass.locator('.cm-focus-dim')).toHaveText('m = 2')
  await page.keyboard.press('Shift+ArrowUp')
  await expect(mass.locator('.cm-focus-dim')).toHaveCount(0)
  await page.keyboard.press('ArrowLeft')
  await expect(mass.locator('.cm-focus-dim')).toHaveText('print(m)')
  await page.keyboard.press('Escape')
  await expect(page.locator('.cm-focus-dim')).toHaveCount(0)
  await page.keyboard.press('ArrowDown')
  await expect.poll(bright).toEqual(['next'])
  await expect(mass.locator('.nb-outputs')).toHaveCSS('opacity', dim)
  await expect(mass.locator('.nb-body')).toHaveCSS('opacity', '1')
  await page.keyboard.press('Enter')
  const markdown = page.locator('[data-cell="next"] .cm-content')
  await expect(markdown).toBeFocused()
  await viewMenu('Focus On', 'Section')
  await expect.poll(bright).toEqual(['next', 'raw'])
  // Removing the heading joins the preceding section immediately. Undo still belongs to the cell.
  await page.keyboard.press(modifier + '+a')
  await page.keyboard.insertText('Energy')
  await expect.poll(bright).toEqual(['intro', 'mass', 'next', 'raw'])
  await viewMenu('Focus On', 'Line')
  await page.keyboard.press(modifier + '+z')
  await expect(markdown).toHaveText('# Energy')
  await raw.locator('.cm-line').first().click()
  await expect(raw.locator('.cm-focus-dim')).toHaveText('joules')
  await viewMenu('Focus Mode')
  await expect(page.locator('[data-focus-dim], .cm-focus-dim, .status-focus')).toHaveCount(0)
  await expect(mass.locator('.nb-outputs')).toHaveCSS('opacity', '1')
})

test('typewriter scrolling centers the last notebook line in the shared scroller without stretching cells', async () => {
  await openNotebook()
  const scroller = page.locator('.notebook-panel .nb-cells')
  const raw = scroller.locator('[data-cell="raw"]')
  const last = raw.locator('.cm-line').last()
  await expect(last).toHaveText('joules')
  const height = await raw.evaluate((cell) => cell.clientHeight)
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true, typewriterScroll: true }))
  await expect(page.locator('.status-focus')).toBeVisible()
  await last.click()
  await expect.poll(() => raw.evaluate((cell) => cell.clientHeight)).toBe(height)
  await page.keyboard.press('End')
  await page.keyboard.insertText('\n' + 'more\n'.repeat(50) + 'end')
  await expect(last).toHaveText('end')
  await expect.poll(() => last.evaluate((line) => {
    const rect = line.getBoundingClientRect()
    const box = line.closest('.nb-cells')!.getBoundingClientRect()
    return Math.abs(rect.top + rect.height / 2 - box.top - box.height / 2) / box.height
  })).toBeLessThan(0.05)
})

test('keeps the line being typed in the middle with typewriter scrolling', async () => {
  const filler = Array.from({ length: 120 }, (_, index) => `Line ${index + 1}.`).join('\n\n')
  await fs.writeFile(path.join(workspace, 'notes', 'long.md'), filler)
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true, typewriterScroll: true }))
  await treeItem('notes').click()
  await treeItem('long.md').click()
  const note = editor('notes/long.md')
  await note.locator('.cm-line', { hasText: 'Line 3.' }).click()
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+ArrowDown' : 'Control+End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('More.')
  // The line of the cursor sits about halfway down the editor, even at the end of the note.
  await expect
    .poll(() =>
      note.locator('.cm-scroller').evaluate((scroller) => {
        const line = [...scroller.querySelectorAll('.cm-line')].find((each) => each.textContent === 'More.')
        if (!line) return -1
        const box = scroller.getBoundingClientRect()
        const at = line.getBoundingClientRect()
        return Math.abs(at.top + at.height / 2 - (box.top + box.height / 2)) / box.height
      })
    )
    .toBeLessThan(0.1)
})

test('leaves the text where it is when a formula is clicked with typewriter scrolling', async () => {
  const filler = (from: number) => Array.from({ length: 30 }, (_, index) => `Line ${from + index}.`).join('\n\n')
  await fs.writeFile(path.join(workspace, 'notes', 'math.md'), `${filler(1)}\n\n$$\nE = mc^2\n$$\n\n${filler(31)}\n`)
  await page.evaluate(() => window.stemma.settings.update({ focusMode: true, typewriterScroll: true }))
  await treeItem('notes').click()
  await treeItem('math.md').click()
  const note = editor('notes/math.md')
  await note.locator('.cm-line', { hasText: 'Line 1.' }).click()
  const scroller = note.locator('.cm-scroller')
  const formula = note.locator('.cm-math-display')
  await scroller.evaluate((element) => {
    element.scrollTop = element.scrollHeight * 0.3
  })
  await expect(formula).toBeVisible()
  await page.waitForTimeout(300)
  const before = await scroller.evaluate((element) => element.scrollTop)
  await formula.click()
  // The source of the formula opens where it was clicked, without the text being moved to center it.
  await expect(note.locator('.cm-line', { hasText: 'E = mc^2' })).toBeVisible()
  await page.waitForTimeout(400)
  expect(Math.abs((await scroller.evaluate((element) => element.scrollTop)) - before)).toBeLessThan(40)
})
