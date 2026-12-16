import { expect, test } from '@playwright/test'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { chooseFromNextMenu, editor, modifier, page, treeItem, useWorkspace, workspace } from './harness'

useWorkspace()

test('keeps the hover in its split pane, highlights the name and dismisses it with Escape', async () => {
  test.setTimeout(60000)
  const file = 'energy.py'
  await fs.writeFile(path.join(workspace, file), [
    'def energy(x: float) -> float:',
    '    """Compute the energy of a particle moving in a constant field."""',
    '    return 2 * x',
    '',
    'print("energy for this sample =", energy(3))'
  ].join('\n'))
  await treeItem(file).click({ modifiers: [modifier] })
  await treeItem('README.md').click({ modifiers: [modifier] })
  await chooseFromNextMenu('Split Right')
  await page.locator('.dv-tab', { hasText: 'README.md' }).click({ button: 'right' })
  const pane = editor(file)
  const call = pane.locator('.cm-line').last().getByText('energy', { exact: true })
  const card = pane.locator('.cm-lsp-hover-tooltip')
  await expect(async () => {
    await page.mouse.move(0, 0)
    await call.hover()
    await expect(card).toContainText('constant field', { timeout: 3000 })
  }).toPass({ timeout: 40000 })
  await expect(pane.locator('.cm-code-hover-name')).toHaveText('energy')
  await expect(card.locator('.cm-code-definition-link')).toBeVisible()
  await expect.poll(() => card.evaluate((el) => {
    const pane = el.closest('.cm-editor')!.getBoundingClientRect()
    const tip = el.getBoundingClientRect()
    return tip.left >= pane.left && tip.right <= pane.right
  })).toBe(true)
  // Escape in a different editor belongs to that editor.
  await editor('README.md').locator('.cm-content').first().focus()
  await page.keyboard.press('Escape')
  await expect(card).toBeVisible()
  await card.hover()
  // A press in the inactive pane must not steal the selection for its editor.
  const text = card.locator('p').first()
  const box = await text.boundingBox()
  if (!box) throw new Error('No documentation paragraph')
  await page.mouse.move(box.x + 1, box.y + 6)
  await page.mouse.down()
  await page.mouse.move(box.x + 90, box.y + 6, { steps: 5 })
  await page.mouse.up()
  expect(await page.evaluate(() => window.getSelection()?.toString())).toContain('Compute')
  await page.keyboard.press('Escape')
  await expect(card).toHaveCount(0)
  await expect(pane.locator('.cm-code-hover-name')).toHaveCount(0)
})
