import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { app, chooseFromNextMenu, editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const NOTE = [
  '# HW 13',
  '',
  '$$',
  'v = u\\ln\\frac{M}{m}',
  '$$',
  '',
  '## Problem 1',
  '',
  '> [!given]',
  '> $k := 2$',
  '',
  '$$',
  'y = \\sqrt{x^2} = x',
  '$$',
  '',
  '$$',
  'a = (b + c)^2 = b^2 + c^2',
  '$$',
  '',
  '$$',
  'K = \\frac12 m v^2 = \\frac12 u^2 m \\ln^2\\frac{M}{m}',
  '$$',
  '',
  '## Problem 2',
  '',
  'Momentum is $p = mv = 2mv$ here.',
  '',
  'last line',
  ''
].join('\n')

const panel = () => editor('hw13.md')
const flagged = () => panel().locator('.cm-math-flagged')

async function openNote(note: string): Promise<void> {
  await fs.writeFile(path.join(workspace, 'hw13.md'), note)
  await treeItem('hw13.md').click()
  await panel().getByText('last line').click()
}

async function openCheckedHomework(): Promise<void> {
  await openNote(NOTE)
  // Wait for the first full check, including symbolic verification on a cold start.
  await expect(page.getByRole('button', { name: '2 errors and 1 warning', exact: true })).toBeVisible({ timeout: 10_000 })
  await expect(flagged()).toHaveCount(3)
}

/** Hovers over the marked step in the source being shown. */
async function hoverMark(): Promise<void> {
  const mark = panel().locator('.cm-lintRange-error, .cm-lintRange-warning').first()
  await expect(mark).toBeVisible()
  await mark.hover()
  await expect(page.locator('.cm-tooltip-lint')).toBeVisible()
}

test('marks the steps that are wrong, and nothing else', async () => {
  await openCheckedHomework()
  // The square that lost its middle term, the step that holds for positive x only, and 2mv.
  await expect(flagged().nth(0)).toContainText('x')
  await expect(flagged().nth(1)).toContainText('b')
  await expect(flagged().nth(2)).toContainText('2mv')
  // The definition in the Given callout shows as ≔.
  await expect(panel().locator('.cm-callout-gray .cm-math-inline')).toContainText('≔')
  // The kinetic energy that uses v from above the problem is right.
  await expect(panel().locator('.cm-math', { hasText: 'K' }).first()).not.toHaveClass(/cm-math-flagged/)
})

test('paints inline checks on the typeset math and explains them before editing', async () => {
  const note = [
    'Momentum is $p = mv = 2mv$.',
    'Check $y = \\sqrt{x^2} = x$.',
    '',
    '> [!given]',
    '> $z, w \\in \\mathbb{C}$',
    '',
    'Branches: $L = \\log(z w) = \\log z + \\log w$.',
    '',
    'last line'
  ].join('\n')
  await openNote(note)
  const marks = panel().locator('.cm-math-inline.cm-math-flagged')
  await expect(marks).toHaveCount(3)
  await expect(marks.first()).toHaveAttribute('aria-description', /The two sides of this step are not equal/)
  await expect(marks.nth(1)).toHaveAttribute('aria-description', /can fail when x is negative/)
  await expect(marks.last()).toHaveAttribute('aria-description', /choice of branch/)

  await marks.first().locator('.katex-html > .katex-base').first().hover()
  const card = page.locator('.cm-tooltip-lint')
  await expect(card.locator('.check-head')).toContainText('Step check')
  await expect(card.locator('.check-example')).toContainText('≠')
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)

  // A decoration on the wrapper alone is invisible across KaTeX's inline blocks.
  const [error, warning, hint] = await marks.evaluateAll((nodes) => nodes.map((node) => {
    const piece = node.querySelector('.katex-html > .katex-base')!
    const line = getComputedStyle(piece, '::after')
    return { tint: getComputedStyle(piece).backgroundColor, color: line.backgroundColor, mask: line.maskImage }
  }))
  expect(error.mask).toContain('image/svg+xml')
  expect(warning.mask).toEqual(error.mask)
  expect(warning.color).not.toEqual(error.color)
  expect(hint.mask).toContain('radial-gradient')
  expect(hint.tint).toBe('rgba(0, 0, 0, 0)')
  expect(error.tint).not.toEqual(hint.tint)
  expect(warning.tint).not.toEqual(hint.tint)
})

test('keeps the last counterexample reachable when a formula has several incorrect steps', async () => {
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1000, 640))
  await openNote('\n'.repeat(20) + '$A = t = 2t = 3t = 4t = 5t = 6t$\n\nlast line' + '\n'.repeat(20))
  await expect(flagged()).toBeVisible()
  // A formula near the middle leaves less room on either side than the
  // card's usual maximum height. The list must fit inside the shorter host.
  await flagged().evaluate((el) => {
    el.closest('.cm-scroller')!.scrollTop += el.getBoundingClientRect().top - window.innerHeight / 2
  })
  await flagged().locator('.katex-html > .katex-base').first().hover()
  const card = panel().locator('.cm-tooltip-hover')
  const list = card.locator('.cm-tooltip-lint')
  await expect(list.locator('.check-example')).toHaveCount(4)
  // CodeMirror mounts the examples off screen before fitting the card to the viewport.
  await expect(card).toBeInViewport()
  const before = await card.boundingBox()
  await list.evaluate((el) => { el.scrollTop = el.scrollHeight })
  await expect(list.locator('.check-example').last()).toBeInViewport({ ratio: 1 })
  expect(await card.boundingBox()).toEqual(before)
})

test('says why a step is wrong, and leaves it alone when told to', async () => {
  await openCheckedHomework()
  // The cursor at the start of the formula shows its source.
  await panel().getByText('Momentum is').click()
  await page.keyboard.press('Home')
  for (let i = 0; i < 'Momentum is '.length; i++) await page.keyboard.press('ArrowRight')
  await hoverMark()
  await expect(page.locator('.cm-tooltip-lint')).toContainText('The two sides of this step are not equal.')
  await page.locator('.cm-tooltip-lint .cm-diagnosticAction', { hasText: 'Ignore' }).click()
  await expect.poll(() => readFile('hw13.md')).toContain('$p = mv = 2mv$%%nocheck%%')
  await panel().getByText('last line').click()
  await expect(flagged()).toHaveCount(2)
})

test('writes that a symbol is positive into the problem’s Given callout', async () => {
  await openCheckedHomework()
  await panel().locator('.cm-math-display', { hasText: 'x' }).first().click()
  await hoverMark()
  await expect(page.locator('.cm-tooltip-lint')).toContainText('can fail when x is negative')
  await page.locator('.cm-tooltip-lint .cm-diagnosticAction', { hasText: 'Assume positive' }).click()
  await expect.poll(() => readFile('hw13.md')).toContain('> [!given]\n> $k := 2$\n> $x > 0$\n')
  await panel().getByText('last line').click()
  await expect(flagged()).toHaveCount(2)
})

for (const hasGiven of [true, false]) {
  test(`Assume positive ${hasGiven ? 'updates' : 'creates'} the Given in the current answer`, async () => {
    const before = [
      '## Working',
      '',
      '> [!given]',
      '> $M = 3$',
      '',
      '> [!exercise] Check the sign %%re /x > 0/%%',
      '> Explain $\\sqrt{x^2} = x$ and try $x > 0$.',
      ''
    ]
    const answer = ['$$', 'y = \\sqrt{x^2} = x', '$$', '', 'last line']
    const given = ['> [!given]', '> $x \\in \\mathbb{R}$']
    await openNote([...before, ...(hasGiven ? [...given, ''] : []), ...answer].join('\n'))
    await expect(flagged()).toHaveCount(1)
    await expect(panel().locator('.cm-exercise-badge')).toHaveAttribute('data-state', 'open')
    await flagged().click()
    await hoverMark()
    await page.locator('.cm-tooltip-lint .cm-diagnosticAction', { hasText: 'Assume positive' }).click()
    const expected = [...before, ...(hasGiven ? given : ['> [!given]']), '> $x > 0$', '', ...answer]
    await expect.poll(() => readFile('hw13.md')).toBe(expected.join('\n'))
    await panel().getByText('last line').click()
    await expect(flagged()).toHaveCount(0)
    await expect(panel().locator('.cm-exercise-badge')).toHaveAttribute('data-state', 'done')
  })
}

const UNITS = [
  '## Problem 3',
  '',
  '> [!given]',
  '> $[m] = \\mathrm{kg}$, $[v] = LT^{-1}$, $[g] = LT^{-2}$, $[h] = L$',
  '',
  '$$',
  'E = \\frac12 mv^2 + mgh',
  '$$',
  '',
  '$$',
  'W = \\frac12 mv^2 + mg',
  '$$',
  '',
  'last line',
  ''
].join('\n')

test('marks what adds things of different units', async () => {
  await fs.writeFile(path.join(workspace, 'units.md'), UNITS)
  await treeItem('units.md').click()
  const note = editor('units.md')
  await note.getByText('last line').click()
  const marked = note.locator('.cm-math-flagged')
  await expect(marked).toHaveCount(1)
  await expect(marked.first()).toContainText('W')
  await marked.first().click()
  const mark = note.locator('.cm-lintRange-error').first()
  await expect(mark).toBeVisible()
  await mark.hover()
  await expect(page.locator('.cm-tooltip-lint .check-message')).toContainText('Things with different units are added here: J and N.')
})

test('checks working with complex numbers, and only hints where a branch is the difference', async () => {
  const note = [
    '> [!given]',
    '> $z, w \\in \\mathbb{C}$',
    '',
    '$$',
    'C = (2 + i)^2 = 4 + 4i + i^2 = 5 + 4i',
    '$$',
    '',
    '$$',
    'L_1 = \\operatorname{Log}(z w) = \\operatorname{Log} z + \\operatorname{Log} w',
    '$$',
    '',
    '$$',
    'L_2 = \\log(z w) = \\log z + \\log w',
    '$$',
    '',
    'last line',
    ''
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'complex.md'), note)
  await treeItem('complex.md').click()
  const panel = editor('complex.md')
  await panel.getByText('last line').click()
  await expect(panel.locator('.cm-math-flagged:not(.cm-math-flagged-hint)')).toHaveCount(2)
  const hint = panel.locator('.cm-math-flagged-hint')
  await expect(hint).toHaveCount(1)
  await expect(hint).toContainText('log')
  await expect(hint).toHaveAttribute('aria-description', /choice of branch/)
})

test('folds ignore markers into the formula and restores checks without touching nearby text', async () => {
  const text = [
    '%%ordinary comment%%',
    '',
    '%%nocheck%%',
    '$$',
    'a = (b+c)^2 = b^2 + c^2',
    '$$',
    '',
    'Momentum is $p = mv = 2mv$%%nocheck%%.',
    '',
    '> [!note]',
    '> %%nocheck%%',
    '> $$',
    '> y = \\sqrt{x^2} = x',
    '> $$',
    '',
    'last line'
  ].join('\n')
  await fs.writeFile(path.join(workspace, 'hw13.md'), text)
  await treeItem('hw13.md').click()
  await panel().getByText('last line').click()
  const content = panel().locator('.cm-content')
  const badge = panel().getByRole('button', { name: 'Ignored', exact: true })
  await expect(badge).toHaveCount(3)
  await expect(content).not.toContainText('%%nocheck%%')
  await expect(content).toContainText('%%ordinary comment%%')
  await expect(badge.first()).toHaveText('Ignored')
  await expect(badge.nth(1)).toHaveText('')
  await expect(badge.nth(1)).toHaveAttribute('title', 'Checking is turned off for this formula.')
  await panel().locator('.cm-math-inline .katex-html').click()
  await expect(content).toContainText('%%nocheck%%')
  await panel().getByText('last line').click()
  await expect(badge).toHaveCount(3)
  await expect.poll(() => readFile('hw13.md')).toBe(text)

  let expected = text
  for (const marker of ['%%nocheck%%\n', '%%nocheck%%', '> %%nocheck%%\n']) {
    await chooseFromNextMenu('Resume checking')
    await badge.first().click()
    expected = expected.replace(marker, '')
    await expect.poll(() => readFile('hw13.md')).toBe(expected)
  }
  await expect(badge).toHaveCount(0)
  await expect(flagged()).toHaveCount(3)
})
