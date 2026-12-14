import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, modifier, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = (file: string) => editor(file)

test('colors the brackets of math by level and outlines the pair at the cursor', async () => {
  await fs.writeFile(path.join(workspace, 'rainbow.md'), 'Before\n\n$$\n\\frac{a}{\\sqrt{b}} + [0, 1)\n$$\n\nAfter\n')
  await treeItem('rainbow.md').click()
  const view = panel('rainbow.md')
  // The cursor in the formula shows its source.
  await view.locator('.cm-math-display:not(.cm-math-preview) .katex-html').first().click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Home')

  const line = view.locator('.cm-line').filter({ hasText: '\\frac' })
  await expect(line.locator('.cm-tex-depth-0')).toHaveCount(6)
  await expect(line.locator('.cm-tex-depth-1')).toHaveCount(2)
  // The two levels take different colors.
  const colors = await Promise.all(
    ['.cm-tex-depth-0', '.cm-tex-depth-1'].map((selector) => line.locator(selector).first().evaluate((node) => getComputedStyle(node).color))
  )
  expect(colors[0]).not.toBe(colors[1])
  // A half-open interval pairs: no mistake is shown.
  await expect(line.locator('.cm-tex-unmatched')).toHaveCount(0)

  // After the closing bracket of the interval: it and [ are outlined.
  await page.keyboard.press('End')
  await expect(view.locator('.cm-matchingBracket')).toHaveText(['[', ')'])
  await expect(view.locator('.cm-nonmatchingBracket')).toHaveCount(0)

  // A brace left alone is a mistake. The closing one comes by itself, and is taken away.
  await page.keyboard.type(' + {x')
  await expect(line.locator('.cm-tex-unmatched')).toHaveCount(0)
  await page.keyboard.press('Delete')
  await expect(view.locator('.cm-line').filter({ hasText: '\\frac' }).locator('.cm-tex-unmatched')).toHaveCount(1)
})

test('leaves the colors out when the setting is off', async () => {
  await fs.writeFile(path.join(workspace, 'plain.md'), 'Text $\\frac{a}{(b)}$ end\n')
  await treeItem('plain.md').click()
  const view = panel('plain.md')
  // Right after the opening dollar: the source shows.
  await view.locator('.cm-math-inline .katex-html').first().click()
  const level0 = view.locator('.cm-tex-depth-0').first()
  const level1 = view.locator('.cm-tex-depth-1').first()
  await expect(level1).toBeVisible()
  const on = await level1.evaluate((node) => getComputedStyle(node).color)
  await page.evaluate(() => window.stemma.settings.update({ rainbowBrackets: false }))
  await expect.poll(() => page.evaluate(() => document.documentElement.dataset.rainbowBrackets)).toBe('false')
  const off0 = await level0.evaluate((node) => getComputedStyle(node).color)
  const off1 = await level1.evaluate((node) => getComputedStyle(node).color)
  expect(off0).toBe(off1)
  expect(off1).not.toBe(on)
  await page.evaluate(() => window.stemma.settings.update({ rainbowBrackets: true }))
})

test('selects a column with Alt and a drag, and adds cursors on the lines below', async () => {
  await fs.writeFile(path.join(workspace, 'columns.md'), 'x + 1\nx + 2\nx + 3\n\na\nb\nc\n')
  await treeItem('columns.md').click()
  const view = panel('columns.md')
  const lines = view.locator('.cm-line')
  await expect(lines.nth(2)).toHaveText('x + 3')

  // From the start of the first line down to the start of the third.
  const first = await lines.nth(0).boundingBox()
  const third = await lines.nth(2).boundingBox()
  if (!first || !third) throw new Error('no lines')
  const left = await lines.nth(0).evaluate((node) => {
    const style = getComputedStyle(node)
    return node.getBoundingClientRect().left + parseFloat(style.paddingLeft)
  })
  await page.mouse.move(left + 1, first.y + first.height / 2)
  await page.keyboard.down('Alt')
  await page.mouse.down()
  await page.mouse.move(left + 1, third.y + third.height / 2, { steps: 6 })
  await page.mouse.up()
  await page.keyboard.up('Alt')
  await expect(page.locator('.status-cursors')).toContainText('3')
  await page.keyboard.type('2')
  await expect.poll(() => readFile('columns.md')).toBe('2x + 1\n2x + 2\n2x + 3\n\na\nb\nc\n')

  // Cmd/Ctrl+Alt+Down adds a cursor on the line below.
  await page.keyboard.press('Escape')
  await view.locator('.cm-line').filter({ hasText: /^a$/ }).click()
  await page.keyboard.press('Home')
  await page.keyboard.press(`${modifier}+Alt+ArrowDown`)
  await page.keyboard.press(`${modifier}+Alt+ArrowDown`)
  await page.keyboard.type('n_')
  await expect.poll(() => readFile('columns.md')).toBe('2x + 1\n2x + 2\n2x + 3\n\nn_a\nn_b\nn_c\n')
})
