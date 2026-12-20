import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function openPlot(body: string) {
  const source = 'Work\n\n```plot\n' + body + '\n```\n\nEnd'
  await fs.writeFile(path.join(workspace, 'plot.md'), source)
  await treeItem('plot.md').click()
  const plot = editor('plot.md').locator('.cm-plot')
  await expect(plot).toBeVisible()
  return { plot, source }
}

test('fixes the scale through a slider edit, and can resume automatic fitting', async () => {
  const { plot } = await openPlot('y = a \\sin x\na = 1\nx \\in [0, 2\\pi]')
  const lock = plot.locator('.cm-plot-lock')
  const ranges = plot.locator('.cm-plot-bounds')
  await expect(ranges).toContainText('x ∈ [0, 2π]')
  const before = await ranges.textContent()
  await lock.click()
  const slider = plot.getByRole('slider')
  await slider.press('ArrowLeft')
  await expect.poll(() => readFile('plot.md')).toContain('a = 0.95')
  await expect(lock).toHaveAttribute('aria-pressed', 'true')
  expect(await ranges.textContent()).toBe(before)
  await lock.click()
  await expect(lock).toHaveAttribute('aria-pressed', 'false')
  await expect(ranges).not.toHaveText(before!)
})

test('keeps the formula, local parameters and computed values in view without source', async () => {
  const { plot } = await openPlot('g = 9.8\nb = g/2\nv = gt\nt \\in [0, 3]')
  await expect(plot.locator('.cm-plot-local')).toContainText('g = 9.8')
  await expect(plot.locator('.cm-plot-local')).toContainText('b = 4.9')
  await expect(plot.locator('.cm-plot-bounds')).toContainText('t ∈ [0, 3]')
  await expect(plot.locator('.cm-plot-legend-item')).toHaveCount(1)
  await expect(plot.locator('.cm-plot-from-note')).toHaveCount(0)
})

test('shows single-series fit results, changing precision without editing the file', async () => {
  const { plot, source } = await openPlot(
    'S = \\{(1, 2.0), (2, 2.9), (3, 4.2), (4, 4.8), (5, 6.1), (6, 6.9)\\}\n\\operatorname{scatter}(S), \\text{fit}'
  )
  const legend = plot.locator('.cm-plot-legend-item')
  await expect(legend).toContainText('0.9938')
  await plot.locator('.cm-plot-options').click()
  await plot.locator('.cm-plot-digits').selectOption('10')
  await expect(legend).toContainText('0.9914285714')
  expect(await readFile('plot.md')).toBe(source)
})

test('recovers from a missing value with the keyboard, without an empty drawing', async () => {
  const { plot } = await openPlot('y = k x')
  await expect(plot.locator('.cm-plot-figure')).toBeHidden()
  await plot.locator('.cm-plot-add').focus()
  await page.keyboard.press('Enter')
  await expect(plot.getByRole('slider')).toBeFocused()
  await expect(plot.locator('.cm-plot-figure')).toBeVisible()
  await expect.poll(() => readFile('plot.md')).toContain('k = 1')
})
