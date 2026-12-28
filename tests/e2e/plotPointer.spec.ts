import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

async function openPlot(body: string) {
  const source = 'Plot\n\n```plot\n' + body + '\n```\n\nEnd'
  await fs.writeFile(path.join(workspace, 'work.md'), source)
  await treeItem('work.md').click()
  const plot = editor('work.md').locator('.cm-plot:not(.cm-plot-preview)')
  await plot.scrollIntoViewIfNeeded()
  const svg = plot.locator('.cm-plot-figure > svg')
  const box = (await svg.boundingBox())!
  return { plot, svg, box, source }
}

test('identifies the hovered member of a family and its legend, and removes the pin even a few pixels away', async () => {
  const { plot, box, source } = await openPlot(
    'y = x^2 + c, \\quad c \\in \\{-1, 0, 1\\}\ny = 2x\nx \\in [-3, 3]\ny \\in [-3, 6]'
  )
  // (−1, 2) is on the third parabola.
  const x = box.x + box.width / 3
  const y = box.y + box.height * 4 / 9
  await page.mouse.move(x, y)
  const labels = plot.locator('.cm-plot-label')
  await expect(labels).toContainText('c = 1')
  await expect(plot.locator('path.cm-plot-active')).toHaveCount(1)
  await expect(plot.locator('.cm-plot-legend-item').first()).toHaveClass(/cm-plot-active/)
  await page.mouse.click(x, y)
  await expect(plot.locator('.cm-plot-label-pinned')).toHaveCount(1)
  await expect(plot.getByRole('button', { name: 'Add to the block as a point' }).locator('svg')).toBeVisible()
  await expect(plot.getByRole('button', { name: 'Remove pinned point' }).locator('svg')).toBeVisible()
  // The label and dot already present are picked, without another label beside them.
  await page.mouse.move(x, y + 10)
  await expect(plot.locator('.cm-plot-dot-target')).toHaveCount(1)
  await expect(labels).toHaveCount(1)
  await page.mouse.click(x, y + 10)
  await expect(plot.locator('.cm-plot-label-pinned')).toHaveCount(0)
  await page.mouse.click(x, y)
  await plot.locator('.cm-plot-label-remove').click()
  await expect(plot.locator('.cm-plot-label-pinned')).toHaveCount(0)
  await page.mouse.move(0, 0)
  await expect(plot.locator('.cm-plot-active')).toHaveCount(0)
  expect(await readFile('work.md')).toBe(source)
})

test('keeps the label controls in a narrow plot and can follow the curve without snapping to a crossing', async () => {
  const { plot, svg, box } = await openPlot('y = x\ny = 2 - x\nx \\in [-4, 4]\ny \\in [-2, 2]')
  const x = box.x + box.width * 5 / 8
  const y = box.y + box.height / 4
  await page.mouse.click(x, y)
  await expect(plot.locator('.cm-plot-label-pinned')).toContainText('Intersection')
  await plot.evaluate((node) => { node.style.maxWidth = '260px' })
  await expect.poll(async () => {
    const bounds = (await svg.boundingBox())!
    const label = (await plot.locator('.cm-plot-label-pinned').boundingBox())!
    return bounds.width <= 260 && label.x >= bounds.x && label.x + label.width <= bounds.x + bounds.width
  }).toBe(true)
  await plot.locator('.cm-plot-label-remove').click()
  await plot.evaluate((node) => { node.style.removeProperty('max-width') })
  await plot.hover()
  await plot.locator('.cm-plot-options').click()
  await plot.locator('.cm-plot-snap').click()
  await page.keyboard.press('Escape')
  await plot.scrollIntoViewIfNeeded()
  const after = (await svg.boundingBox())!
  await page.mouse.move(after.x + after.width * 5 / 8 + 4, after.y + after.height / 4 - 4)
  await expect(plot.locator('.cm-plot-label')).toBeVisible()
  await expect(plot.locator('.cm-plot-label-kind, .cm-plot-mark')).toHaveCount(0)
})
