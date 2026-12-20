import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const plot = () => editor('Space.md').locator('.cm-plot:not(.cm-plot-preview)')

async function open(source: string): Promise<string> {
  const text = 'Surfaces\n\n```plot3d\n' + source + '\nx \\in [-2,2]\ny \\in [-2,2]\nz \\in [-2,2]\n```\n'
  await fs.writeFile(path.join(workspace, 'Space.md'), text)
  await treeItem('Space.md').click()
  await expect(plot().locator('canvas')).toBeVisible()
  return text
}

async function nearCentre(): Promise<void> {
  const canvas = plot().locator('canvas')
  await canvas.scrollIntoViewIfNeeded()
  await expect.poll(async () => {
    const box = (await canvas.boundingBox())!
    await page.mouse.move(box.x + box.width / 2 + 6, box.y + box.height / 2)
    return plot().locator('.cm-plot-readout').textContent()
  }).toContain('z =')
}

test('snaps to a surface minimum and returns to free inspection without editing the note', async () => {
  const text = await open('z = 0.05(x^2 + y^2)')
  await nearCentre()
  await expect(plot().locator('.cm-plot-readout')).toContainText('Minimum  x = 0, y = 0, z = 0')
  await expect(plot().locator('.cm-plot-dot')).toBeVisible()
  await expect(plot().locator('.cm-plot-intersections')).toHaveCount(0)
  await plot().locator('.cm-plot-options').click()
  await plot().locator('.cm-plot-snap').uncheck()
  await nearCentre()
  await expect(plot().locator('.cm-plot-readout')).not.toContainText('Minimum')
  await expect(plot().locator('.cm-plot-mark')).toHaveCount(0)
  expect(await readFile('Space.md')).toBe(text)
})

test('shows intersections on demand and switches back to the regular transparent view', async () => {
  const text = await open('z = x\nz = -x')
  const button = plot().locator('.cm-plot-intersections')
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await nearCentre()
  await expect(plot().locator('.cm-plot-readout')).toContainText('Intersection curve')
  await plot().locator('.cm-plot-clear').click()
  await expect(button).toHaveAttribute('aria-pressed', 'false')
  await nearCentre()
  await expect(plot().locator('.cm-plot-readout')).not.toContainText('Intersection curve')
  expect(await readFile('Space.md')).toBe(text)
})

test('reports an empty intersection view when the surfaces are disjoint', async () => {
  await open('z = 1\nz = -1')
  await plot().locator('.cm-plot-intersections').click()
  await expect(plot().locator('.cm-plot-intersection-status')).toContainText('No intersections detected')
  await plot().locator('.cm-plot-intersections').click()
  await expect(plot().locator('.cm-plot-intersection-status')).toBeHidden()
})
