import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  'Newton says $F = ma$ and $a_i * b_j$ here.',
  '',
  '$$',
  '\\int_0^1 x\\,dx = \\frac{1}{2}',
  '$$',
  '',
  'A mistake $\\frac{a}{$ here.',
  '',
  'A price of $5 and $10.',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('math.md')
const content = () => panel().locator('.cm-content')
const inline = () => panel().locator('.cm-math-inline')
const block = () => panel().locator('.cm-math-display:not(.cm-math-preview)')
const preview = () => panel().locator('.cm-math-preview')

async function openNote(): Promise<void> {
  await fs.writeFile(path.join(workspace, 'math.md'), NOTE)
  await treeItem('math.md').click()
  await panel().getByText('last line').click()
}

test('typesets math in place while the cursor is elsewhere', async () => {
  await openNote()

  await expect(inline()).toHaveCount(3)
  await expect(block()).toHaveCount(1)
  // KaTeX keeps the source in an annotation next to the typeset formula.
  await expect(inline().first().locator('annotation')).toHaveText('F = ma')
  await expect(inline().nth(1).locator('annotation')).toHaveText('a_i * b_j')
  await expect(block().locator('annotation')).toContainText('\\int_0^1')
  await expect(block().locator('.katex-display')).toBeVisible()

  // The dollars are gone from view, except where they are prices.
  await expect(panel().locator('.cm-line').first()).not.toContainText('$')
  await expect(content()).toContainText('A price of $5 and $10')
  // A formula with a mistake says so instead of disappearing.
  await expect(inline().nth(2).locator('.katex-error')).toBeVisible()

  // The fonts for math come with the app.
  const fontLoaded = await page.evaluate(async () => {
    await document.fonts.ready
    return [...document.fonts].some(
      (font) => font.family.includes('KaTeX') && font.status === 'loaded'
    )
  })
  expect(fontLoaded).toBe(true)
  expect(await readFile('math.md')).toBe(NOTE)
})

test('shows the source of a formula under the cursor and typesets it again afterwards', async () => {
  await openNote()

  await inline().first().locator('.katex-html').click()
  await expect(panel().locator('.cm-line').first()).toContainText('$F = ma$')
  await expect(inline()).toHaveCount(2)

  // The cursor is inside the formula, right after the opening dollar.
  await page.keyboard.type('2')
  await panel().getByText('last line').click()
  await expect(inline()).toHaveCount(3)
  await expect(inline().first().locator('annotation')).toHaveText('2F = ma')
  await expect(panel()).toHaveAttribute('data-save-state', 'saved', { timeout: 5000 })
  expect(await readFile('math.md')).toBe(NOTE.replace('$F = ma$', '$2F = ma$'))
})

test('previews a block formula below its source while it is edited', async () => {
  await openNote()
  await expect(preview()).toHaveCount(0)

  await block().locator('.katex-html').first().click()
  await expect(block()).toHaveCount(0)
  await expect(content()).toContainText('\\int_0^1 x\\,dx')
  await expect(preview().locator('annotation')).toContainText('\\int_0^1')

  // The preview follows what is typed.
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('End')
  await page.keyboard.type(' + c')
  await expect(preview().locator('annotation')).toContainText('\\frac{1}{2} + c')

  await panel().getByText('last line').click()
  await expect(preview()).toHaveCount(0)
  await expect(block().locator('annotation')).toContainText('\\frac{1}{2} + c')
})

test('typesets math in both live modes and leaves the source modes alone', async () => {
  await openNote()
  const switchMode = async (label: string): Promise<void> => {
    await chooseFromNextMenu(label)
    await page.locator('.mode-button').click()
  }

  await switchMode('Live Preview with Markers')
  await expect(panel()).toHaveAttribute('data-mode', 'live-marks')
  await expect(inline()).toHaveCount(3)

  for (const [label, mode] of [
    ['Source with Highlighting', 'source-highlight'],
    ['Plain Source', 'source']
  ]) {
    await switchMode(label)
    await expect(panel()).toHaveAttribute('data-mode', mode)
    await expect(panel().locator('.cm-math')).toHaveCount(0)
    await expect(panel().locator('.cm-line').first()).toContainText('$F = ma$ and $a_i * b_j$')
    // The stars in the formula are not emphasis.
    await expect(panel().locator('.cm-line').first()).toHaveCSS('font-style', 'normal')
  }
})

test('reads a quote mark in a formula as the quote it is in, and a greater-than sign as math', async () => {
  const note = ['$$', 'x', '> y', '$$', '', '> $$', '> a', '> > b', '> $$', '', 'last line', ''].join('\n')
  await fs.writeFile(path.join(workspace, 'math.md'), note)
  await treeItem('math.md').click()
  await panel().getByText('last line').click()

  await expect(block()).toHaveCount(2)
  await expect(block().first().locator('annotation')).toHaveText('\nx\n> y\n')
  await expect(block().nth(1).locator('annotation')).toHaveText('\na\n> b\n')
})


test('shows a block formula indented under a list item as part of the item', async () => {
  const note = [
    '- Bayes',
    '    - The rule:',
    '      $$',
    '      P(A \\mid B) = \\frac{P(B \\mid A)}{P(B)}',
    '      $$',
    '',
    '$$',
    'x',
    '$$',
    '',
    'last line',
    ''
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'math.md'), note)
  await treeItem('math.md').click()
  await panel().getByText('last line').click()

  // Typeset as a block of its own, as far in as its indentation.
  await expect(block()).toHaveCount(2)
  const left = async (locator: ReturnType<typeof block>): Promise<number> =>
    (await locator.boundingBox())?.x ?? NaN
  const indent = panel().locator('.cm-math-indent')
  await expect(indent).toHaveCount(1)
  expect(await left(block().first())).toBeGreaterThan((await left(block().nth(1))) + 10)
  // No line of spaces is left above it.
  const item = await panel().locator('.cm-line', { hasText: 'The rule:' }).boundingBox()
  const formula = await block().first().boundingBox()
  expect(formula!.y - (item!.y + item!.height)).toBeLessThan(4)

  // While it is edited, its lines start where its first line does, and the
  // preview is as far in.
  await block().first().locator('.katex-html').click()
  await expect(preview()).toHaveCount(1)
  const lines = panel().locator('.cm-line .cm-math-source')
  await expect(lines).toHaveCount(3)
  const starts = await Promise.all([0, 1, 2].map(async (n) => left(lines.nth(n))))
  expect(Math.abs(starts[1] - starts[0])).toBeLessThan(1)
  expect(Math.abs(starts[2] - starts[0])).toBeLessThan(1)
  await expect(preview().locator('xpath=..').locator('.cm-math-indent')).toHaveCount(1)
})

test('shows the formula being typed inside a line above it', async () => {
  await openNote()
  const tooltip = () => panel().locator('.cm-math-tooltip')
  await expect(tooltip()).toHaveCount(0)

  // Into the formula: its source shows, and above it the result.
  await inline().first().locator('.katex-html').click()
  await expect(tooltip().locator('annotation')).toHaveText('F = ma')
  const above = await tooltip().boundingBox()
  const source = await panel().locator('.cm-math-source').first().boundingBox()
  // Within a rounding of the line box, which differs between systems' fonts.
  expect(above!.y + above!.height).toBeLessThanOrEqual(source!.y + 2)

  // It follows the typing.
  await page.keyboard.type('c')
  await expect(tooltip().locator('annotation')).toContainText('c')
  // A formula with a mistake shows the mistake.
  await page.keyboard.type('}')
  await expect(tooltip().locator('.katex-error')).toBeVisible()

  // Out of the formula, the preview goes.
  await panel().getByText('last line').click()
  await expect(tooltip()).toHaveCount(0)
})
