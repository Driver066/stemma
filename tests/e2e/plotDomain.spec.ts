import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('refines a domain map off the UI thread on opening and after zooming', async () => {
  const name = 'domain.md'
  await fs.writeFile(path.join(workspace, name), 'Map\n\n```plot\nw = \\frac{z - 1}{z + 1}\n```\n\n')
  await treeItem(name).click()
  const figure = editor(name).locator('.cm-plot-figure')
  const map = figure.locator('svg > image')
  await expect(map).toHaveCount(1)
  // Read the width in the PNG header, not the size the SVG stretches it to.
  const width = () => map.evaluate((node) => {
    const header = (node.getAttribute('href') ?? '').split(',')[1]?.slice(0, 32)
    if (!header) return 0
    const bytes = Uint8Array.from(atob(header), (c) => c.charCodeAt(0))
    return new DataView(bytes.buffer).getUint32(16)
  })
  await expect.poll(width, { timeout: 10000 }).toBeGreaterThanOrEqual(960)
  await expect(figure.locator('text', { hasText: 'Re z' })).toHaveCSS('paint-order', /stroke/)
  const original = await map.elementHandle()
  await figure.hover()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -50)
  await page.keyboard.up('Control')
  await expect(editor(name).locator('.cm-plot-reset')).toBeVisible()
  // The old, already sharpened picture may still be on screen until the
  // next frame arrives. Check the replacement and its own refinement.
  await expect.poll(() => original.evaluate((node) => node.isConnected)).toBe(false)
  await expect.poll(width, { timeout: 10000 }).toBeGreaterThanOrEqual(960)
  // Five wheel deltas before the next frame have the same effect as one
  // of their sum at the same point.
  const grid = () => figure.locator('svg > path').first().getAttribute('d')
  const zoom = (count: number) => figure.evaluate((node, count) => {
    const box = node.getBoundingClientRect()
    for (let i = 0; i < count; i++) {
      node.dispatchEvent(new WheelEvent('wheel', {
        clientX: Math.floor(box.left + box.width / 2), clientY: Math.floor(box.top + box.height / 2),
        ctrlKey: true, deltaY: -50 / count, cancelable: true
      }))
    }
  }, count)
  await editor(name).locator('.cm-plot-reset').click()
  const start = await grid()
  await zoom(1)
  await expect.poll(grid).not.toBe(start)
  const zoomed = await grid()
  await editor(name).locator('.cm-plot-reset').click()
  await zoom(5)
  await expect.poll(grid).toBe(zoomed)
})

test('inspects the visible curve until the next domain frame is painted', async () => {
  const name = 'slider.md'
  await fs.writeFile(path.join(workspace, name), 'Map\n\n```plot\nw = z + a\na = 1\ny = a x\n```\n\n')
  await treeItem(name).click()
  const plot = editor(name).locator('.cm-plot:not(.cm-plot-preview)')
  const figure = plot.locator('.cm-plot-figure')
  await expect(figure.locator('svg > image')).toHaveCount(1)
  // The visible y = x goes through (1, 1) on the default [-2, 2] square.
  // Move the slider before the hover callback runs, but inspect the label
  // before the new frame can replace the first one.
  const hit = await figure.evaluate((node) => {
    const box = node.getBoundingClientRect()
    node.dispatchEvent(new PointerEvent('pointermove', {
      clientX: box.left + box.width * 3 / 4, clientY: box.top + box.height / 4
    }))
    const result = new Promise<boolean>((resolve) => {
      requestAnimationFrame(() => resolve(!!node.querySelector('.cm-plot-label')))
    })
    const slider = node.closest('.cm-plot')!.querySelector<HTMLInputElement>('.cm-plot-range')!
    slider.value = '2'
    slider.dispatchEvent(new Event('input'))
    return result
  })
  expect(hit).toBe(true)
  await expect(plot.locator('.cm-plot-local')).toContainText('a = 2')
  // The new y = 2x passes through (0.5, 1).
  const box = (await figure.boundingBox())!
  await page.mouse.move(box.x + box.width * 5 / 8, box.y + box.height / 4)
  await expect(figure.locator('.cm-plot-label')).toBeVisible()
})
