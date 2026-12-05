import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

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
  await expect(content()).toContainText('$\\int_{0}^{1}  \\, dx $')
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
