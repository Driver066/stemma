import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { editor, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

const panel = () => editor('work.md')

test('draws a commutative diagram in place, and opens its source on a click', async () => {
  const note = ['Square', '', '```tikzcd', 'A \\arrow[r, "f"] \\arrow[d, "g"\'] & B \\arrow[d, "h"] \\\\', 'C \\arrow[r, "k"\'] & D', '```', '', 'last line'].join('\n')
  await fs.writeFile(path.join(workspace, 'work.md'), note)
  await treeItem('work.md').click()
  await panel().getByText('last line').click()
  const diagram = panel().locator('.cm-diagram:not(.cm-diagram-preview) .diagram')
  await expect(diagram.locator('.diagram-node')).toHaveCount(4)
  // Four arrows, each a line and a head.
  await expect(diagram.locator('svg.diagram-arrows path')).toHaveCount(8)
  // f sits above the top arrow, between A and B.
  const [a, b, f] = await Promise.all([
    diagram.locator('[data-cell="0,0"] .diagram-node').boundingBox(),
    diagram.locator('[data-cell="0,1"] .diagram-node').boundingBox(),
    diagram.locator('[data-label="0,0"]').boundingBox()
  ])
  expect(f!.x).toBeGreaterThan(a!.x + a!.width)
  expect(f!.x + f!.width).toBeLessThan(b!.x)
  expect(f!.y + f!.height).toBeLessThanOrEqual(a!.y + a!.height / 2 + 1)
  // A click shows the source, with the diagram below it.
  await diagram.click()
  await expect(panel().locator('.cm-diagram-preview')).toHaveCount(1)
  await expect(panel().locator('.cm-line', { hasText: '\\arrow[r, "k"' })).toBeVisible()
  await page.keyboard.press('Escape')
})
