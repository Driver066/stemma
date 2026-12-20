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
  await figure.hover()
  await page.keyboard.down('Control')
  await page.mouse.wheel(0, -50)
  await page.keyboard.up('Control')
  await expect(editor(name).locator('.cm-plot-reset')).toBeVisible()
  await expect.poll(width, { timeout: 10000 }).toBeGreaterThanOrEqual(960)
})
