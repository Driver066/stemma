import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, launch, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  '> [!theorem] Work and energy',
  '> The work done equals the change in kinetic energy, $W = \\Delta K$.',
  '',
  '> [!tip]',
  '> Draw the forces first.',
  '',
  '> [!lab-note]',
  '> A kind of my own.',
  '',
  '> An ordinary quote.',
  '',
  '> [!proof]',
  '> $$',
  '> a = b',
  '> $$',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('callouts.md')
const lines = (selector: string) => panel().locator(`.cm-line${selector}`)

async function openNote(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'callouts.md'), NOTE)
  await treeItem('callouts.md').click()
  await panel().getByText('last line').click()
}

test('shows callouts as boxes with an icon and a title', async () => {
  await openNote()

  await expect(lines('.cm-callout-title')).toHaveCount(4)
  // The marks give way to an icon; a callout without a title is named after its kind.
  await expect(lines('.cm-callout-title')).toHaveText([
    'Work and energy',
    'Tip',
    'Lab-note',
    'Proof'
  ])
  await expect(panel().locator('.cm-callout-mark svg')).toHaveCount(4)
  await expect(panel().locator('.cm-content')).not.toContainText('[!')

  // Each kind has its color, and the text inside is not muted like a quote's.
  const bar = (line: ReturnType<typeof lines>) =>
    line.evaluate((node) => {
      const style = getComputedStyle(node, '::before')
      return style.content === 'none' ? null : style.backgroundColor
    })
  const color = (text: string) =>
    panel()
      .getByText(text)
      .evaluate((node) => getComputedStyle(node).color)
  const theorem = await bar(lines('.cm-callout-purple').nth(1))
  expect(theorem).not.toBeNull()
  expect(await bar(lines('.cm-callout-teal').nth(1))).not.toBe(theorem)
  expect(await bar(panel().locator('.cm-line', { hasText: 'An ordinary quote' }))).toBeNull()
  expect(await color('The work done equals')).not.toBe(await color('An ordinary quote'))
  expect(await color('The work done equals')).toBe(await color('last line'))

  // Math inside a callout is typeset, and a block formula at the end closes the box.
  await expect(lines('.cm-callout-purple').nth(1).locator('.cm-math-inline')).toHaveCount(1)
  await expect(lines('.cm-callout-gray.cm-callout-last').locator('.cm-math-display')).toHaveCount(1)
  await expect(panel().locator('.cm-line', { hasText: 'An ordinary quote' })).not.toHaveClass(
    /cm-callout/
  )
  expect(await readFile('callouts.md')).toBe(NOTE)
})

test('shows the source of a callout title under the cursor', async () => {
  await openNote()

  await panel().getByText('Work and energy').click()
  await expect(lines('.cm-callout-title').first()).toHaveText('> [!theorem] Work and energy')
  await expect(panel().locator('.cm-callout-mark')).toHaveCount(3)

  // Changing the kind changes the box.
  await page.keyboard.press('Home')
  for (let count = 0; count < 4; count++) await page.keyboard.press('ArrowRight')
  for (let count = 0; count < 7; count++) await page.keyboard.press('Delete')
  await page.keyboard.type('warning')
  await panel().getByText('last line').click()
  await expect(lines('.cm-callout-title').first()).toHaveText('Work and energy')
  await expect(lines('.cm-callout-title').first()).toHaveClass(/cm-callout-orange/)
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('callouts.md')).toBe(NOTE.replace('[!theorem]', '[!warning]'))
})

test('keeps the marks in the mode that shows them, and shows plain quotes in the source modes', async () => {
  await openNote()
  const switchMode = async (label: string): Promise<void> => {
    await chooseFromNextMenu(label)
    await page.locator('.mode-button').click()
  }

  await switchMode('Live Preview with Markers')
  await expect(panel()).toHaveAttribute('data-mode', 'live-marks')
  await expect(lines('.cm-callout-title')).toHaveCount(4)
  await expect(lines('.cm-callout-title').first()).toHaveText('> [!theorem] Work and energy')
  await expect(panel().locator('.cm-callout-mark')).toHaveCount(0)

  await switchMode('Source with Highlighting')
  await expect(panel()).toHaveAttribute('data-mode', 'source-highlight')
  await expect(panel().locator('.cm-callout')).toHaveCount(0)
  await expect(panel().locator('.cm-line').first()).toHaveText('> [!theorem] Work and energy')
})

test('names callouts in the interface language', async () => {
  await fs.writeFile(path.join(workspace, 'callouts.md'), NOTE)
  await app.close()
  await launch('zh-CN')
  await treeItem('callouts.md').click()
  await panel().getByText('last line').click()
  await expect(lines('.cm-callout-title')).toHaveText(['Work and energy', '提示', 'Lab-note', '证明'])
})

test('follows a change of the interface language without a restart', async () => {
  await fs.writeFile(path.join(workspace, 'callouts.md'), `${NOTE}\n\`\`\`python\nprint(1)\n\`\`\`\n`)
  await treeItem('callouts.md').click()
  await panel().getByText('last line').click()
  await expect(lines('.cm-callout-title')).toHaveText(['Work and energy', 'Tip', 'Lab-note', 'Proof'])
  await expect(panel().locator('.cm-code-action-run')).toHaveText('Run block alone')

  await page.locator('.title-bar').getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'General', exact: true }).click()
  await page.getByRole('combobox', { name: 'Language' }).selectOption('zh-CN')
  await page.locator('.dv-tab', { hasText: 'callouts.md' }).click()
  await expect(lines('.cm-callout-title')).toHaveText(['Work and energy', '提示', 'Lab-note', '证明'])
  await expect(panel().locator('.cm-code-action-run')).toHaveText('单独运行')
  await expect(panel().locator('.cm-code-action-run')).toHaveAttribute('title', /只运行当前代码块.*Notebook/)
  await expect(page.locator('.status-bar')).toContainText('行')
})

test('folds callouts marked with a minus and opens them with the arrow', async () => {
  await fs.writeFile(
    path.join(workspace, 'folds.md'),
    [
      '> [!proof]- Long proof',
      '> First step.',
      '> Second step.',
      '',
      '> [!example]+ Open example',
      '> Shown at first.',
      '',
      '> [!note] Plain',
      '> Cannot fold.',
      '',
      'last line',
      ''
    ].join('\n')
  )
  await treeItem('folds.md').click()
  const note = editor('folds.md')
  await note.getByText('last line').click()

  // "-" starts folded, "+" starts open, and without a sign there is no arrow.
  await expect(note.locator('.cm-callout-fold')).toHaveCount(2)
  await expect(note.locator('.cm-callout-fold').first()).toHaveAttribute('aria-expanded', 'false')
  await expect(note.locator('.cm-content')).not.toContainText('First step.')
  await expect(note.locator('.cm-content')).toContainText('Shown at first.')
  // A folded callout is a single rounded line.
  await expect(note.locator('.cm-line.cm-callout-title').first()).toHaveClass(/cm-callout-last/)

  await note.locator('.cm-callout-fold').first().click()
  await expect(note.locator('.cm-content')).toContainText('First step.')
  await expect(note.locator('.cm-callout-fold').first()).toHaveAttribute('aria-expanded', 'true')

  await note.locator('.cm-callout-fold').nth(1).click()
  await expect(note.locator('.cm-content')).not.toContainText('Shown at first.')

  // Folding only hides: the file keeps every line.
  expect(await readFile('folds.md')).toContain('> Shown at first.')

  // Searching into a folded callout opens it.
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+f' : 'Control+f')
  await page.keyboard.type('Shown at')
  await page.keyboard.press('Enter')
  await expect(note.locator('.cm-content')).toContainText('Shown at first.')
})

const NESTED = [
  '> [!note] Outer',
  '> Outer text.',
  '> > [!tip] Inner',
  '> > Inner text.',
  '> ',
  '> Outer again.',
  '',
  'last line',
  ''
].join('\n')

test('shows a callout inside a callout as a box inside the box', async () => {
  await fs.writeFile(path.join(workspace, 'nested.md'), NESTED)
  await treeItem('nested.md').click()
  const note = editor('nested.md')
  await note.getByText('last line').click()

  await expect(note.locator('.cm-callout-mark')).toHaveCount(2)
  await expect(note.locator('.cm-content')).not.toContainText('[!')
  const inner = note.locator('.cm-line.cm-callout-inner-title')
  await expect(inner).toHaveText('Inner')
  // The inner box is teal, inside the outer blue one, and its text moves in.
  await expect(inner).toHaveClass(/cm-callout-blue/)
  expect(await inner.evaluate((node) => getComputedStyle(node).color)).not.toBe(
    await note
      .locator('.cm-line.cm-callout-title')
      .evaluate((node) => getComputedStyle(node).color)
  )
  const indent = (text: string) =>
    note
      .locator('.cm-line', { hasText: text })
      .evaluate((node) => parseFloat(getComputedStyle(node).paddingLeft))
  expect(await indent('Inner text.')).toBeGreaterThan(await indent('Outer text.'))
  expect(await indent('Outer again.')).toBe(await indent('Outer text.'))
  await expect(note.locator('.cm-line.cm-callout-nested')).toHaveCount(2)
})

test('keeps a code block in a callout when Enter is pressed in it', async () => {
  await fs.writeFile(path.join(workspace, 'code.md'), '> [!note]\n> ```python\n\nlast line\n')
  await treeItem('code.md').click()
  const note = editor('code.md')
  await note.getByText('python').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('def f():')
  await page.keyboard.press('Enter')
  await page.keyboard.type('return 1')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.type('```')
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('code.md')).toBe(
    '> [!note]\n> ```python\n> def f():\n>     return 1\n> ```\n\nlast line\n'
  )
  await expect(note.locator('.cm-line.cm-callout')).toHaveCount(5)
  // Away from the block, the quote marks hide but the code keeps its indentation.
  await note.getByText('last line').click()
  await expect(note.locator('.cm-line', { hasText: 'return 1' })).toHaveText('    return 1')
})

test('opens brackets in a callout code block as outside one, and keeps pasted code in it', async () => {
  // On Windows both saves may overlap with clangd starting.
  test.setTimeout(60_000)
  await fs.writeFile(path.join(workspace, 'code.md'), '> [!note]\n> ```c++\n\nlast line\n')
  await treeItem('code.md').click()
  const note = editor('code.md')
  await note.getByText('c++').click()
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.type('int main()')
  await page.keyboard.press('Enter')
  await page.keyboard.type('{')
  await page.keyboard.press('Enter')
  await page.keyboard.type('return 0;')
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('code.md')).toBe('> [!note]\n> ```c++\n> int main()\n> {\n>     return 0;\n> }\n\nlast line\n')

  // Below the block, pasted code gets the quote marks on every line.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.evaluate(() => {
    const data = new DataTransfer()
    data.setData('text/plain', 'void f()\n{\n    g();\n}')
    document.querySelector('.editor-panel[data-path="code.md"] .cm-content')!.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true })
    )
  })
  await page.keyboard.press('Enter')
  await page.keyboard.type('```')
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
  expect(await readFile('code.md')).toBe(
    '> [!note]\n> ```c++\n> int main()\n> {\n>     return 0;\n> }\n> void f()\n> {\n>     g();\n> }\n> ```\n\nlast line\n'
  )
  await expect(note.locator('.cm-line.cm-callout')).toHaveCount(11)
})

test('draws `---` under the title of a callout as a rule', async () => {
  await fs.writeFile(path.join(workspace, 'rule.md'), '> [!note] 笔记\n> ---\n> after\n\nlast line\n')
  await treeItem('rule.md').click()
  const note = editor('rule.md')
  await note.getByText('last line').click()
  await expect(note.locator('.cm-callout-title')).toHaveText('笔记')
  await expect(note.locator('.cm-callout .cm-hr')).toHaveCount(1)
})

test('shows the formula being edited in a callout below its source', async () => {
  test.setTimeout(60_000)
  await fs.writeFile(
    path.join(workspace, 'formula.md'),
    '> [!note]\n> $$\n> e^{x} \\approx 1 + x\n> $$\n> after\n\nlast line\n'
  )
  await treeItem('formula.md').click()
  const note = editor('formula.md')
  await note.getByText('last line').click()
  await expect(note.locator('.cm-math-display')).toHaveCount(1)
  await expect(note.locator('.cm-math-preview')).toHaveCount(0)

  await note.locator('.cm-math-display').click()
  const preview = note.locator('.cm-callout-frame .cm-math-preview')
  await expect(preview).toHaveCount(1)
  await expect(preview.locator('.katex')).toHaveCount(1)
  // The quote marks are not shown as part of the formula's source.
  await expect(note.locator('.cm-math-source', { hasText: '>' })).toHaveCount(0)

  await page.keyboard.press('End')
  await page.keyboard.type(' + y')
  await expect(preview).toContainText('y')
  // Let the last edit reach disk before closing Electron in teardown.
  await expect(note).toHaveAttribute('data-save-state', 'saved', { timeout: 15_000 })
})

test('ends a proof with ∎ unless it has one', async () => {
  await fs.writeFile(
    path.join(workspace, 'proofs.md'),
    ['> [!proof]', '> Clear.', '', '> [!proof]', '> Also clear. $\\blacksquare$', '', '> [!theorem]', '> True.', '', 'last line'].join('\n')
  )
  await treeItem('proofs.md').click()
  const note = editor('proofs.md')
  await note.getByText('last line').click()
  const qed = note.locator('.cm-line.cm-callout-qed')
  await expect(qed).toHaveCount(1)
  await expect(qed).toHaveText('Clear.')
  expect(await qed.evaluate((node) => getComputedStyle(node, '::after').content)).toBe('"■"')
})

test('mutes the formulas of a plain quote with its text, but not those of a callout', async () => {
  const note = ['> A quote with $a = b$ in it.', '> $$', '> c = d', '> $$', '', '> [!note]', '> A callout with $e = f$.', '', 'last line', ''].join('\n')
  await fs.writeFile(path.join(workspace, 'callouts.md'), note)
  await treeItem('callouts.md').click()
  await panel().getByText('last line').click()
  const color = (locator: ReturnType<typeof page.locator>) => locator.evaluate((element) => getComputedStyle(element).color)
  const muted = await page.evaluate(() => {
    const probe = document.createElement('span')
    probe.style.color = 'var(--text-muted)'
    document.body.append(probe)
    const value = getComputedStyle(probe).color
    probe.remove()
    return value
  })
  const katex = panel().locator('.cm-content .katex')
  await expect(katex).toHaveCount(3)
  expect(await color(lines('').filter({ hasText: 'A quote with' }))).toBe(muted)
  expect(await color(katex.nth(0))).toBe(muted)
  expect(await color(katex.nth(1))).toBe(muted)
  expect(await color(katex.nth(2))).not.toBe(muted)
})

test('draws a selection over several lines along the text, even below a nested callout', async () => {
  // Enough lines of a callout inside another that the first line rendered is one of them.
  const nested = Array.from({ length: 80 }, (_, index) => `> > Line ${index} of the tip.`)
  const note = ['> [!note] Outer', '> > [!tip] Inner', ...nested, '', 'first', 'second', 'third', '', 'end', ''].join('\n')
  await fs.writeFile(path.join(workspace, 'callouts.md'), note)
  await treeItem('callouts.md').click()
  await panel().getByText('Outer').click()
  await page.keyboard.press(`${modifier}+End`)
  await expect(panel().locator('.cm-content > .cm-line').first()).toHaveClass(/cm-callout-nested/)

  // From the end of "third" back to the start of "first".
  for (let count = 0; count < 3; count++) await page.keyboard.press('ArrowUp')
  await page.keyboard.press('End')
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press('Shift+ArrowUp')
  await page.keyboard.press('Shift+Home')

  const textLeft = await panel()
    .locator('.cm-line', { hasText: /^first$/ })
    .evaluate((line) => line.getBoundingClientRect().left + parseFloat(getComputedStyle(line).paddingLeft))
  const pieces = () =>
    panel()
      .locator('.cm-selectionBackground')
      .evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect()).filter((rect) => rect.width > 0).map((rect) => rect.left)
      )
  // The first line's piece, the second line's, and the last line's: all start
  // where the text does. The layer is drawn a frame after the key, so wait for
  // it: until then it can still show the selection from the end of "first".
  const offsets = async () =>
    (await pieces()).map((left) => (Math.abs(left - textLeft) < 1 ? 0 : Math.round(left - textLeft)))
  await expect.poll(offsets).toEqual([0, 0, 0])
})

test('keeps the theme and custom emphasis colors inside a callout and a quote', async () => {
  await page.evaluate(() => window.stemma.settings.update({ theme: 'light', colorTheme: 'catppuccin' }))
  await fs.writeFile(path.join(workspace, 'callouts.md'), [
    '> [!note] Title',
    '> Plain **important** and *emphasis*.',
    '',
    '> Ordinary **quoted** text.',
    '',
    'last line'
  ].join('\n'))
  await treeItem('callouts.md').click()
  await panel().getByText('last line').click()
  const word = (text: string) => panel().getByText(text, { exact: true })
  await expect(word('important')).toHaveCSS('color', 'rgb(230, 69, 83)')
  await expect(word('emphasis')).toHaveCSS('color', 'rgb(136, 57, 239)')
  await expect(word('quoted')).toHaveCSS('color', 'rgb(230, 69, 83)')
  await page.evaluate(() => window.stemma.settings.update({
    styleColors: { light: { 'bold-color': '#13579b' }, dark: {} }
  }))
  await expect(word('important')).toHaveCSS('color', 'rgb(19, 87, 155)')
})

test('keeps the selection visible through themed callout titles and bodies', async () => {
  await page.evaluate(() => window.stemma.settings.update({ themeCallouts: true, formatBar: false }))
  await fs.writeFile(path.join(workspace, 'callouts.md'), 'Start\n\n> [!tip] Title\n> Body\n\nEnd')
  await treeItem('callouts.md').click()
  await panel().getByText('Start', { exact: true }).click()

  // Sample empty space inside the selected lines, away from the source
  // markers that appear when the selection reaches the callout.
  const sample = async (selector: string) => {
    const { x, y, width, height } = (await lines(selector).boundingBox())!
    return page.screenshot({ clip: { x: x + width * 0.7, y: y + height / 2, width: 4, height: 4 } })
  }
  for (const colorTheme of ['stemma', 'paper', 'blueprint', 'porcelain'] as const) {
    await page.evaluate((colorTheme) => window.stemma.settings.update({ colorTheme }), colorTheme)
    await expect(page.locator('html')).toHaveAttribute('data-color-theme', colorTheme)
    const title = await sample('.cm-callout-title')
    const body = await sample('.cm-callout-last')
    await page.keyboard.press(`${modifier}+a`)
    await expect(panel().locator('.cm-stemmaSelectionLayer .cm-selectionBackground').first()).toBeVisible()
    expect(await sample('.cm-callout-title'), colorTheme).not.toEqual(title)
    expect(await sample('.cm-callout-last'), colorTheme).not.toEqual(body)
    await page.keyboard.press('ArrowLeft')
    await expect(panel().locator('.cm-stemmaSelectionLayer .cm-selectionBackground')).toHaveCount(0)
  }
})
