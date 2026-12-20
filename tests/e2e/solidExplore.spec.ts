import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, readFile, storedSettings, sympyPython, treeItem, useWorkspace, workspace } from './harness'
import { readPlot } from '../../src/shared/plot/read'
import { buildSolidScene } from '../../src/shared/plot/solid'
import { boxOf } from '../../src/shared/plot/solidInspect'
import { DEFAULT_CAMERA, viewOf } from '../../src/shared/plot/solidDraw'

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

async function usePython(pythonPath: string) {
  await page.evaluate((path) => window.stemma.settings.update({ pythonPath: path }), pythonPath)
  await expect.poll(async () => (await storedSettings()).pythonPath).toBe(pythonPath)
}

test('finds a tangent missed by the mesh, snaps to it and updates the exact solution after a slider edit', async () => {
  await usePython(sympyPython())
  const text = await open('z = (x-1/3)^2 + (y-1/5)^2\nz = h\nh = 0, -1 \\le h \\le 1')
  const result = plot().locator('.cm-plot-intersection-results')
  const row = result.locator('.cm-plot-solution')
  await plot().locator('.cm-plot-intersections').click()
  await expect(result).toHaveAttribute('data-mode', 'exact', { timeout: 15000 })
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Exact point')
  await expect(row).toHaveAttribute('data-latex', /\\frac\{1\}\{3\}.*\\frac\{1\}\{5\}.*0/)
  await expect(row.locator('.katex')).toBeVisible()

  const spec = readPlot(text.split('```plot3d\n')[1].split('```')[0], new Map(), { dimension: 3, local: false })
  const scene = buildSolidScene(spec)
  const canvas = plot().locator('canvas')
  await expect.poll(async () => {
    const { width, height } = (await canvas.boundingBox())!
    const [x, y] = viewOf(scene, DEFAULT_CAMERA, width, height).project(boxOf(scene, [1 / 3, 1 / 5, 0]))
    await canvas.hover({ position: { x: x + 4, y } })
    return plot().locator('.cm-plot-readout').textContent()
  }).toContain('Intersection  x = 0.3333, y = 0.2, z = 0')
  await expect(row).toHaveClass(/cm-plot-active/)
  expect(await readFile('Space.md')).toBe(text)

  const slider = plot().getByRole('slider')
  const sliderOffset = () => slider.evaluate(el => el.getBoundingClientRect().top - el.closest('.cm-plot')!.getBoundingClientRect().top)
  const offset = await sliderOffset()
  await slider.press('ArrowRight')
  await expect(row).toContainText('Exact curve', { timeout: 10000 })
  await expect(row.locator('.katex')).toBeVisible()
  await slider.press('ArrowLeft')
  await slider.press('ArrowLeft')
  await expect(result).toContainText('No intersections detected', { timeout: 10000 })
  await expect(row).toHaveCount(0)
  expect(await sliderOffset()).toBeCloseTo(offset, 0)
})

test('keeps mesh intersections usable when Python is unavailable', async () => {
  await usePython(path.join(workspace, 'missing-python'))
  const text = await open('z = x\nz = -x')
  await plot().locator('.cm-plot-intersections').click()
  await expect(plot().locator('.cm-plot-intersection-results')).toHaveAttribute('data-mode', 'numeric', { timeout: 10000 })
  await expect(plot().locator('.cm-plot-intersection-status')).toContainText('can miss tangencies')
  await nearCentre()
  await expect(plot().locator('.cm-plot-readout')).toContainText('Intersection curve')
  await expect(plot().locator('.cm-plot-solution')).toHaveCount(0)
  expect(await readFile('Space.md')).toBe(text)
})

test('keeps an exact line of contact alongside numerical curves from an unsupported surface', async () => {
  await usePython(sympyPython())
  await open('z = (x-1/3)^2\nz = 0\nz = \\sin y + x')
  await plot().locator('.cm-plot-intersections').click()
  const result = plot().locator('.cm-plot-intersection-results')
  await expect(result).toHaveAttribute('data-mode', 'mixed', { timeout: 15000 })
  await expect(result.locator('.cm-plot-solution')).toHaveAttribute('data-latex', /\\frac\{1\}\{3\}.*t.*0/)
  await expect(result).toContainText('estimated from the mesh')
  await plot().locator('.cm-plot-intersections').click()
  await expect(result).toBeHidden()
})
