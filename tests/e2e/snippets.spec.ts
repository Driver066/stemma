import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, editor, modifier, page, readFile, storedSettings, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')
const content = () => panel().locator('.cm-content')
const saved = async (): Promise<string | null> => {
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  return readFile('work.md')
}

/** Opens a note and puts the cursor at the end of its last line. */
async function openNote(text = 'Work\n\nstart'): Promise<void> {
  await fs.writeFile(path.join(workspace, 'work.md'), text)
  await treeItem('work.md').click()
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
}

test('writes a formula with snippets and leaves it with Tab', async () => {
  await openNote()

  await page.keyboard.type(' mk')
  // The new formula holds a placeholder that the first key replaces.
  await expect(content()).toContainText('start $□$')
  await page.keyboard.type('E = mcsr')
  await expect(content()).toContainText('$E = mc^{2}$')
  await page.keyboard.press('Tab')
  await page.keyboard.type(' and mk')
  await page.keyboard.type('a/b')
  await expect(content()).toContainText('$\\frac{a}{b}$')
  // The first Tab goes behind the fraction, the second out of the formula.
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.type(' done')

  expect(await saved()).toBe('Work\n\nstart $E = mc^{2}$ and $\\frac{a}{b}$ done')
  // With the cursor outside, both formulas are typeset.
  await expect(panel().locator('.cm-math-inline')).toHaveCount(2)
  await expect(panel().locator('.cm-math-inline').first().locator('annotation')).toHaveText(
    'E = mc^{2}'
  )
})

test('walks through the stops of a snippet and shows where Tab goes next', async () => {
  await openNote()

  await page.keyboard.type(' mkdint')
  // Inside $…$ the space at the end of the snippet is left out, as in LaTeX Suite.
  await expect(content()).toContainText('$\\int_{0}^{1}  \\, dx$')
  // The stops still ahead are marked.
  await expect(panel().locator('.cm-snippet-placeholder')).toHaveText(['1', 'x'])
  await page.keyboard.type('a')
  await page.keyboard.press('Tab')
  await page.keyboard.type('b')
  await page.keyboard.press('Tab')
  await page.keyboard.type('xsr')
  await page.keyboard.press('Tab')
  await page.keyboard.type('t')
  await page.keyboard.press('Tab')
  await expect(panel().locator('.cm-snippet-placeholder, .cm-snippet-stop')).toHaveCount(0)
  await page.keyboard.press('Tab')
  await page.keyboard.type('.')

  expect(await saved()).toBe('Work\n\nstart $\\int_{a}^{b} x^{2} \\, dt$.')
})

test('counts snippet stops and matrix keys only when they do the requested work', async () => {
  const keys = ['next-stop', 'previous-stop', 'next-cell', 'next-row', 'leave-environment']
  await openNote(keys.map((id) => `> [!exercise] ${id} %%key ${id}%%`).join('\n\n') + '\n\nstart')
  const badges = panel().locator('.cm-exercise-badge')
  const todo = '○ To do'
  const done = '✓ Done'
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Shift+Enter')
  await page.keyboard.type('mk')
  await expect(content()).toContainText('$□$')
  await expect(badges).toHaveText([todo, todo, todo, todo, todo])

  await page.keyboard.type('//1')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Shift+Tab')
  await expect(badges).toHaveText([done, done, todo, todo, todo])
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('dm')
  await page.keyboard.type('pmat')
  await page.keyboard.type('1')
  await page.keyboard.press('Tab')
  await page.keyboard.type('2')
  await page.keyboard.press('Enter')
  await page.keyboard.type('3')
  await page.keyboard.press('Shift+Enter')
  await expect(badges).toHaveText([done, done, done, done, done])
})

test('writes a block with a matrix, using Tab and Enter for cells and rows', async () => {
  await openNote()

  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('dm')
  await page.keyboard.type('A = pmat')
  await page.keyboard.type('1')
  await page.keyboard.press('Tab')
  await page.keyboard.type('0')
  await page.keyboard.press('Enter')
  await page.keyboard.type('0')
  await page.keyboard.press('Tab')
  await page.keyboard.type('1')
  // The block is typeset below its source while it is being written.
  await expect(panel().locator('.cm-math-preview annotation')).toContainText('\\begin{pmatrix}')
  await expect(panel().locator('.cm-math-preview .katex-error')).toHaveCount(0)

  await page.keyboard.press('Shift+Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('after')

  expect(await saved()).toBe(
    [
      'Work',
      '',
      'start',
      '',
      '$$',
      'A = \\begin{pmatrix}',
      '1 & 0 \\\\',
      '0 & 1',
      '\\end{pmatrix}',
      '$$',
      'after'
    ].join('\n')
  )
  await expect(panel().locator('.cm-math-display:not(.cm-math-preview)')).toHaveCount(1)
})

test('brings back what was typed with Undo, and leaves text and Tab outside math alone', async () => {
  await openNote()

  await page.keyboard.type(' mk')
  await page.keyboard.type('alpha')
  await expect(content()).toContainText('$\\alpha$')
  await page.keyboard.press(`${modifier}+z`)
  await expect(content()).toContainText('$alpha$')
  await page.keyboard.press('Tab')

  // Outside math the same words stay as they are, and Tab indents.
  await page.keyboard.type(' alpha sum')
  await page.keyboard.press('Enter')
  await page.keyboard.press('Tab')
  await page.keyboard.type('x')
  expect(await saved()).toBe('Work\n\nstart $alpha$ alpha sum\n    x')
})

test('can be turned off in the settings', async () => {
  await openNote()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  await page.getByRole('switch', { name: 'Use math snippets' }).uncheck()

  await page.locator('.dv-tab', { hasText: 'work.md' }).click()
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(' mk $xsr')
  expect(await saved()).toBe('Work\n\nstart mk $xsr')
})

test('imports snippets from LaTeX Suite and uses them instead of the built-in ones', async () => {
  const data = path.join(workspace, '..', `latex-suite-${Date.now()}.json`)
  await fs.writeFile(
    data,
    JSON.stringify({
      snippets: [
        '[',
        '  // Mine',
        '  {trigger: "mk", replacement: "$$0$", options: "tA"},',
        '  {trigger: "qq", replacement: "\\\\quad ", options: "mA"},',
        '  {trigger: /iden(\\d)/, replacement: (match) => "I_{" + match[1] + "}", options: "mA"},',
        '  {trigger: "(${MINE})", replacement: "\\\\[[0]]", options: "rmA"},',
        ']'
      ].join('\n'),
      // LaTeX Suite keeps the variables as a module.
      snippetVariables: 'export default {\n\t"${MINE}": "(?:nabla|hbar)",\n}',
      autofractionEnabled: false,
      autoEnlargeBrackets: true
    })
  )
  await app.evaluate(({ dialog }, file) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [file] })) as typeof dialog.showOpenDialog
  }, data)

  await openNote()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  await expect(page.locator('.snippet-status')).toHaveText('No snippets of your own yet.')
  await page.getByRole('button', { name: 'Import from LaTeX Suite…' }).click()
  await expect(page.locator('.snippet-note')).toContainText('Imported from latex-suite-')
  await expect(page.locator('.snippet-status')).toHaveText('Snippets ready to save: 4.')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.snippet-status')).toHaveText('Snippets in use: 4.')
  await expect.poll(async () => (await storedSettings()).builtInSnippets).toBe(false)
  await expect(page.getByRole('switch', { name: 'Use the snippets that come with Stemma' })).not.toBeChecked()
  // LaTeX Suite's switches come along.
  await expect.poll(async () => (await storedSettings()).autoFraction).toBe(false)
  await expect(page.getByRole('switch', { name: 'Make fractions with /' })).not.toBeChecked()
  await expect(page.getByRole('switch', { name: 'Grow brackets around sums, integrals and fractions' })).toBeChecked()
  // The list shows only these now, marked as the user's.
  await expect(page.locator('.cheat-table tbody tr')).toHaveCount(2)
  await expect(page.locator('.cheat-badge-mine')).toHaveCount(2)

  await page.locator('.dv-tab', { hasText: 'work.md' }).click()
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(' mkqqiden3 hbar xsr a/b')
  // sr comes with the app, which is now off, and so is / for fractions.
  expect(await saved()).toBe('Work\n\nstart $\\quad I_{3} \\hbar xsr a/b$')

  // Importing again after only the switches changed in LaTeX Suite can still be saved.
  const json = JSON.parse(await fs.readFile(data, 'utf8')) as Record<string, unknown>
  await fs.writeFile(data, JSON.stringify({ ...json, autofractionEnabled: true }))
  await page.locator('.dv-tab', { hasText: 'Settings' }).click()
  await page.getByRole('button', { name: 'Import from LaTeX Suite…' }).click()
  await expect(page.locator('.snippet-note')).toContainText('Imported from latex-suite-')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(async () => (await storedSettings()).autoFraction).toBe(true)
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeDisabled()
})

test('checks snippets as they are typed and applies them when saved', async () => {
  await openNote()
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  const code = page.getByRole('textbox', { name: 'Your snippets' })
  await code.click()
  await page.keyboard.insertText('[\n  {trigger: "zz" replacement: "\\\\zeta"}\n]')
  await expect(page.locator('.snippet-status')).toContainText('Problems found: 1.')
  await expect(page.locator('.snippet-problems')).toContainText('Line 2')
  await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeEnabled()

  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText('[\n  {trigger: "zz", replacement: "\\\\zeta", options: "mA"}\n]')
  await expect(page.locator('.snippet-status')).toHaveText('Snippets ready to save: 1.')
  await page.keyboard.press(`${modifier}+s`)
  await expect(page.locator('.snippet-status')).toHaveText('Snippets in use: 1.')
  // The built-in snippets stay on beside it.
  await expect(page.getByRole('switch', { name: 'Use the snippets that come with Stemma' })).toBeChecked()

  await page.locator('.dv-tab', { hasText: 'work.md' }).click()
  await content().click()
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.type(' mkzz+xsr')
  await page.keyboard.press('Tab')
  expect(await saved()).toBe('Work\n\nstart $\\zeta+x^{2}$')
})

test('keeps snippets that are not saved yet while another settings page is shown', async () => {
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  await page.getByRole('textbox', { name: 'Your snippets' }).click()
  await page.keyboard.insertText('[{trigger: "qq", replacement: "\\\\quad", options: "mA"}]')
  await expect(page.locator('.snippet-status')).toHaveText('Snippets ready to save: 1.')

  await page.getByRole('tab', { name: 'Editor', exact: true }).click()
  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  await expect(page.getByRole('textbox', { name: 'Your snippets' })).toContainText('trigger: "qq"')
  await expect(page.locator('.snippet-status')).toHaveText('Snippets ready to save: 1.')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('.snippet-status')).toHaveText('Snippets in use: 1.')
})

test('finds and replaces in the snippet editor', async () => {
  await page.getByRole('button', { name: 'Settings' }).click()
  await page.getByRole('tab', { name: 'Math', exact: true }).click()
  const code = page.getByRole('textbox', { name: 'Your snippets' })
  await code.click()
  await page.keyboard.press(`${modifier}+a`)
  await page.keyboard.insertText(
    '[\n  {trigger: "aa", replacement: "\\\\alpha", options: "mA"},\n  {trigger: "bb", replacement: "\\\\beta", options: "mA"},\n]'
  )
  const editorBox = page.locator('.snippet-editor .snippet-code').first()

  // Cmd/Ctrl+F in the box opens the same find bar as in notes.
  await page.keyboard.press(`${modifier}+f`)
  const bar = editorBox.locator('.find-bar')
  await expect(bar).toBeVisible()
  await page.keyboard.insertText('mA')
  await expect(bar.locator('.find-count')).toHaveText('1/2')
  await page.keyboard.press('Escape')
  await expect(bar).toHaveCount(0)

  // The toolbar button opens it with the replace row showing.
  await page.getByRole('button', { name: 'Find and Replace' }).click()
  await expect(bar).toBeVisible()
  await expect(bar.getByRole('textbox', { name: 'Replace' })).toBeFocused()
  await page.keyboard.insertText('mAw')
  await bar.getByRole('button', { name: 'Replace All' }).click()
  await expect(code).toContainText('options: "mAw"},')
  await expect(code).not.toContainText('"mA"')
  await expect(page.locator('.snippet-status')).toHaveText('Snippets ready to save: 2.')
  await page.getByRole('button', { name: 'Discard changes' }).click()
})

test('leaves the two cursors of an environment name with Enter or an arrow', async () => {
  await openNote()

  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('dm')
  await page.keyboard.type('begalign*')
  await expect(panel().locator('.cm-cursor')).toHaveCount(2)
  // Enter goes on into the environment with one cursor.
  await page.keyboard.press('Enter')
  await expect(panel().locator('.cm-cursor')).toHaveCount(1)
  await page.keyboard.type('a')
  // An arrow key away from the name leaves one cursor too.
  await page.keyboard.press(`${modifier}+End`)
  await page.keyboard.press('Enter')
  await page.keyboard.press('Enter')
  await page.keyboard.type('dm')
  await page.keyboard.type('begcases')
  await expect(panel().locator('.cm-cursor')).toHaveCount(2)
  await page.keyboard.press('ArrowRight')
  await expect(panel().locator('.cm-cursor')).toHaveCount(1)
  await page.keyboard.type('!')

  expect(await saved()).toBe(
    'Work\n\nstart\n\n$$\n\\begin{align*}\na\n\\end{align*}\n$$\n\n$$\n\\begin{cases}!\n\n\\end{cases}\n$$'
  )
})
